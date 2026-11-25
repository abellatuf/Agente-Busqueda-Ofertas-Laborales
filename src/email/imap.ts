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
