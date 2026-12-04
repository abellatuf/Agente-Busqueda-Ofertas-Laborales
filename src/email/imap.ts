import { ImapFlow } from "imapflow";

/**
 * Acceso de SOLO LECTURA al buzón de Gmail (HU-02 CA3, RNF-03 b).
 * El buzón se abre con readOnly: true (EXAMINE), así que no se marca nada como leído
 * ni se mueve o borra ningún email.
 */
export const REMITENTES_ALERTAS_LINKEDIN = [
  "jobalerts-noreply@linkedin.com",
  "jobs-noreply@linkedin.com",
] as const;

export function crearClienteImap(usuario: string, contrasenaApp: string): ImapFlow {
  return new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: usuario, pass: contrasenaApp },
    logger: false,
  });
}

/**
 * Gmail nombra "Todos" / "All Mail" según el idioma de la cuenta.
 * Se busca por el atributo especial \All para que funcione en cualquier idioma.
 */
export async function buscarCarpetaTodos(cliente: ImapFlow): Promise<string> {
  const carpetas = await cliente.list();
  const todos = carpetas.find((c) => c.specialUse === "\\All");
  return todos?.path ?? "INBOX";
}

export interface ResumenAlertas {
  carpeta: string;
  totalAlertas: number;
  porRemitente: Record<string, number>;
}

export interface EmailAlerta {
  uid: number;
  fecha: string;
  asunto: string;
  /** Email completo (RFC 822). Se lee con BODY.PEEK: no se marca como leído. */
  fuente: Buffer;
}

/**
 * HU-02 · Trae los emails de alertas de LinkedIn recibidos desde `desde`, en solo lectura.
 * `maximo` limita cuántos se traen (los más recientes), para no bajar meses de alertas de una vez.
 */
export async function leerAlertasLinkedIn(
  cliente: ImapFlow,
  desde: Date,
  maximo = 50,
): Promise<EmailAlerta[]> {
  const carpeta = await buscarCarpetaTodos(cliente);
  const lock = await cliente.getMailboxLock(carpeta, { readOnly: true });
  try {
    const uids = new Set<number>();
    for (const remitente of REMITENTES_ALERTAS_LINKEDIN) {
      for (const uid of (await cliente.search({ from: remitente, since: desde }, { uid: true })) || []) {
        uids.add(uid);
      }
    }
    const elegidos = [...uids].sort((a, b) => a - b).slice(-maximo);
    if (elegidos.length === 0) return [];

    const emails: EmailAlerta[] = [];
    // imapflow pide el contenido con BODY.PEEK[], y además el buzón está abierto con EXAMINE.
    for await (const m of cliente.fetch(elegidos, { uid: true, envelope: true, source: true }, { uid: true })) {
      if (!m.source) continue;
      emails.push({
        uid: m.uid,
        fecha: new Date(m.envelope?.date ?? Date.now()).toISOString(),
        asunto: m.envelope?.subject ?? "",
        fuente: m.source,
      });
    }
    return emails;
  } finally {
    lock.release();
  }
}

/**
 * H10 · Los emails que Abel se mandó a sí mismo desde `desde`, leídos de la carpeta Enviados (atributo \\Sent),
 * en solo lectura. Que estén en Enviados prueba que salieron de su cuenta: alguien que se haga pasar por él no llega ahí.
 * Incluye los del propio agente (también salen de su cuenta); se descartan después porque no responden a nada.
 */
export async function leerEnviadosAMiMismo(cliente: ImapFlow, usuario: string, desde: Date, maximo = 100): Promise<EmailAlerta[]> {
  const carpeta = (await cliente.list()).find((c) => c.specialUse === "\\Sent")?.path;
  if (!carpeta) throw new Error("no se encontró la carpeta Enviados");
  const lock = await cliente.getMailboxLock(carpeta, { readOnly: true });
  try {
    const uids = ((await cliente.search({ to: usuario, since: desde }, { uid: true })) || []).sort((a, b) => a - b).slice(-maximo);
    if (uids.length === 0) return [];
    const emails: EmailAlerta[] = [];
    for await (const m of cliente.fetch(uids, { uid: true, envelope: true, source: true }, { uid: true })) {
      if (!m.source) continue;
      emails.push({ uid: m.uid, fecha: new Date(m.envelope?.date ?? Date.now()).toISOString(), asunto: m.envelope?.subject ?? "", fuente: m.source });
    }
    return emails;
  } finally {
    lock.release();
  }
}

/** Cuenta (sin abrir ni modificar) los emails de alertas de LinkedIn. */
export async function contarAlertasLinkedIn(cliente: ImapFlow): Promise<ResumenAlertas> {
  const carpeta = await buscarCarpetaTodos(cliente);
  const lock = await cliente.getMailboxLock(carpeta, { readOnly: true });
  try {
    const porRemitente: Record<string, number> = {};
    for (const remitente of REMITENTES_ALERTAS_LINKEDIN) {
      const uids = await cliente.search({ from: remitente }, { uid: true });
      porRemitente[remitente] = uids ? uids.length : 0;
    }
    const totalAlertas = Object.values(porRemitente).reduce((a, b) => a + b, 0);
    return { carpeta, totalAlertas, porRemitente };
  } finally {
    lock.release();
  }
}
