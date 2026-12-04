/**
 * H10 · HU-13: interpreta las respuestas de Abel a los emails del agente ("#12 apliqué", "#15 descarto: pide inglés nativo")
 * y las guarda como seguimiento de cada oferta. Sin red: la lectura del buzón está en imap.ts.
 */
import { simpleParser } from "mailparser";
import type { Estado, EtapaSeguimiento } from "../state/store.ts";

export interface LineaDeSeguimiento {
  codigo: number;
  etapa: EtapaSeguimiento;
  motivo?: string;
  /** La línea tal como la escribió Abel, para avisarle si el código no existe. */
  original: string;
}

export interface RespuestaInterpretada {
  lineas: LineaDeSeguimiento[];
  /** Líneas que empiezan con #número pero no se entienden (HU-13 CA5). */
  noEntendidas: string[];
}

const normalizar = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Palabras aceptadas, sin tildes ni mayúsculas (diseño de la Fase 3). */
const ETAPAS: Record<string, EtapaSeguimiento> = {
  aplique: "aplique", aplicada: "aplique", aplicado: "aplique", postule: "aplique", "me postule": "aplique", postulado: "aplique", postulada: "aplique",
  entrevista: "entrevista", entrevistado: "entrevista", entrevistada: "entrevista",
  rechazado: "rechazado", rechazada: "rechazado", rechazo: "rechazado", "me rechazaron": "rechazado",
  oferta: "oferta",
  descarto: "descarto", descartada: "descarto", descartado: "descarto", no: "descarto",
};

/** Solo lo que escribió Abel: corta en la primera línea citada (">") o en el encabezado "El … escribió:" / "On … wrote:". */
function textoPropio(texto: string): string[] {
  const lineas = texto.replace(/\r\n?/g, "\n").split("\n");
  const propias: string[] = [];
  for (const l of lineas) {
    if (/^\s*>/.test(l) || /(escribi[oó]|wrote)\s*:\s*$/i.test(l)) break;
    propias.push(l);
  }
  return propias; // si Gmail parte el encabezado en dos líneas, la primera mitad queda, pero no empieza con #
}

export function interpretarRespuesta(texto: string): RespuestaInterpretada {
  const lineas: LineaDeSeguimiento[] = [];
  const noEntendidas: string[] = [];
  for (const cruda of textoPropio(texto)) {
    const l = cruda.trim();
    const m = /^#\s*(\d+)\b\s*(.*)$/.exec(l);
    if (!m) continue; // saludos, firma, etc.
    const [etapaTexto, ...resto] = m[2]!.replace(/^[\s:.\-–—]+/, "").split(":"); // acepta "#12: apliqué" y "#12 - apliqué"
    const etapa = ETAPAS[normalizar(etapaTexto!.replace(/[.,;!]+$/, ""))];
    if (!etapa) {
      noEntendidas.push(l);
      continue;
    }
    const motivo = resto.join(":").trim();
    lineas.push({ codigo: Number(m[1]), etapa, ...(motivo ? { motivo } : {}), original: l });
  }
  return { lineas, noEntendidas };
}

export interface EmailRespuesta {
  messageId: string;
  fecha: string;
  /** Solo las respuestas cuentan: los emails del propio agente también están en Enviados, pero no responden a nada. */
  esRespuesta: boolean;
  texto: string;
}

export async function leerEmailRespuesta(fuente: Buffer | string, fechaImap?: string): Promise<EmailRespuesta> {
  const email = await simpleParser(fuente);
  const html = typeof email.html === "string" ? email.html : "";
  const texto = email.text ?? html.replace(/<br\s*\/?>|<\/(?:p|div)>/gi, "\n").replace(/<[^>]+>/g, "");
  return {
    messageId: email.messageId ?? `${fechaImap ?? ""}|${texto.slice(0, 80)}`,
    fecha: (email.date ?? (fechaImap ? new Date(fechaImap) : new Date())).toISOString(),
    esRespuesta: Boolean(email.inReplyTo || email.references),
    texto,
  };
}

/**
 * Aplica las respuestas al estado. Cada email se procesa una sola vez (por Message-ID).
 * Devuelve las líneas que no se pudieron registrar, para avisarle a Abel (HU-13 CA5).
 */
export function registrarRespuestas(estado: Estado, emails: EmailRespuesta[], ahora = new Date()): { registradas: number; noEntendidas: string[] } {
  const porCodigo = new Map(Object.values(estado.jobs).filter((o) => o.codigo !== undefined).map((o) => [o.codigo!, o]));
  const leidas = (estado.respuestasLeidas ??= {});
  let registradas = 0;
  const noEntendidas: string[] = [];
  for (const e of [...emails].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (!e.esRespuesta || leidas[e.messageId]) continue;
    leidas[e.messageId] = e.fecha;
    const r = interpretarRespuesta(e.texto);
    noEntendidas.push(...r.noEntendidas);
    for (const l of r.lineas) {
      const oferta = porCodigo.get(l.codigo);
      if (!oferta) {
        noEntendidas.push(`${l.original} (no hay ninguna oferta con el código #${l.codigo})`);
        continue;
      }
      (oferta.seguimiento ??= []).push({ etapa: l.etapa, fecha: e.fecha, ...(l.motivo ? { motivo: l.motivo } : {}) });
      registradas++;
    }
  }
  // Los Message-ID se guardan 60 días: alcanza para no releer, y el estado no crece sin límite.
  const limite = ahora.getTime() - 60 * 24 * 60 * 60 * 1000;
  for (const [id, fecha] of Object.entries(leidas)) if (Date.parse(fecha) < limite) delete leidas[id];
  return { registradas, noEntendidas };
}
