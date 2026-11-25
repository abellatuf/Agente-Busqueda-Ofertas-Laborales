/**
 * HU-02 · Recolector de LinkedIn a partir de los emails de alertas (sin scraping, RNF-04).
 * Los emails traen título, empresa, ubicación, modalidad y a veces salario, pero no la descripción:
 * por eso el puntaje de estas ofertas es preliminar (HU-07).
 *
 * El parser se apoya en los links a /jobs/view/<id>: el primer texto de cada link es el título,
 * y el siguiente es "Empresa · Ubicación (Modalidad)". Funciona con las alertas propias
 * (jobalerts-noreply) y con las recomendaciones (jobs-noreply), que tienen HTML distinto.
 */
import { simpleParser } from "mailparser";
import type { ImapFlow } from "imapflow";
import { idDeOferta, type Job } from "../job.ts";
import { leerAlertasLinkedIn } from "../email/imap.ts";
import type { ResultadoRecoleccion } from "./tipos.ts";

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodificar(texto: string): string {
  return texto
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, e: string) => ENTIDADES[e.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

const MODALIDADES: Record<string, Job["workplace"]> = {
  "en remoto": "remoto",
  remoto: "remoto",
  remote: "remoto",
  "híbrido": "hibrido",
  hibrido: "hibrido",
  hybrid: "hibrido",
  presencial: "presencial",
  "on-site": "presencial",
  "in-person": "presencial",
};

/**
 * Modalidad que dice el propio título ("100% Remote", "(Remoto)", "Hybrid"…), para las alertas que no la publican aparte.
 * Solo se usa si la tarjeta no trae modalidad.
 */
export function modalidadDelTitulo(titulo: string): Job["workplace"] {
  if (/\b(?:h[ií]brid[oa]|hybrid)\b/i.test(titulo)) return "hibrido";
  if (/\b(?:remote|remoto|remota|home ?office|teletrabajo)\b/i.test(titulo)) return "remoto";
  return undefined;
}

/** "Cashea · Argentina (En remoto)" → empresa, ubicación y modalidad. */
export function separarEmpresaYUbicacion(linea: string): {
  company: string;
  location?: string;
  workplace?: Job["workplace"];
} {
  const [company = "", ...resto] = linea.split(" · ");
  let location = resto.join(" · ").trim() || undefined;
  let workplace: Job["workplace"];
  const m = location?.match(/\(([^)]+)\)\s*$/);
  if (m && location) {
    const modalidad = MODALIDADES[m[1]!.trim().toLowerCase()];
    if (modalidad) {
      workplace = modalidad;
      location = location.slice(0, m.index).trim() || undefined;
    }
  }
  return { company: company.trim(), location, workplace };
}

/** "120 mil US$-200 mil US$ / año" → { min: 120000, max: 200000, currency: "USD", period: "annual" }. */
export function parsearSalario(linea: string): Job["salary"] | undefined {
  const m = linea.match(/^([\d.,]+)\s*(mil)?\s*(US\$|\$|€|£|ARS)\s*-\s*([\d.,]+)\s*(mil)?\s*(?:US\$|\$|€|£|ARS)?\s*\/\s*(año|mes|hora)/i);
  if (!m) return undefined;
  const numero = (n: string, mil?: string) => Number(n.replace(/\./g, "").replace(",", ".")) * (mil ? 1000 : 1);
  const monedas: Record<string, string> = { "US$": "USD", $: "USD", "€": "EUR", "£": "GBP", ARS: "ARS" };
  const periodos: Record<string, string> = { "año": "annual", mes: "monthly", hora: "hourly" };
  return {
    min: numero(m[1]!, m[2]),
    max: numero(m[4]!, m[5]),
    currency: monedas[m[3]!.toUpperCase()] ?? monedas[m[3]!],
    period: periodos[m[6]!.toLowerCase()],
  };
}

/** Extrae las ofertas del HTML de un email de LinkedIn. */
export function parsearAlertaLinkedIn(html: string, fecha: string): Job[] {
  const limpio = html.replace(/<(style|head|script)\b[\s\S]*?<\/\1>/gi, "");
  const textosPorOferta = new Map<string, string[]>();
  let actual: string | null = null;

  const re = /<a\b[^>]*?href="([^"]*)"[^>]*>|<[^>]+>|([^<]+)/gi;
  for (let m = re.exec(limpio); m; m = re.exec(limpio)) {
    if (m[1] !== undefined) {
      const id = m[1].match(/linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/)?.[1] ?? null;
      if (id && !textosPorOferta.has(id)) textosPorOferta.set(id, []);
      actual = id; // un link que no es de una oferta corta el bloque
    } else if (m[2] !== undefined && actual) {
      const texto = decodificar(m[2]);
      if (texto) textosPorOferta.get(actual)!.push(texto);
    }
  }

  const ofertas: Job[] = [];
  for (const [idLinkedIn, textos] of textosPorOferta) {
    const [titulo, empresaYLugar, ...extras] = textos;
    if (!titulo || !empresaYLugar?.includes(" · ")) continue; // no es una tarjeta de oferta
    const { company, location, workplace } = separarEmpresaYUbicacion(empresaYLugar);
    const salary = extras.map(parsearSalario).find(Boolean);
    ofertas.push({
      id: idDeOferta(company, titulo),
      source: "linkedin",
      url: `https://www.linkedin.com/jobs/view/${idLinkedIn}/`,
      title: titulo,
      company,
      locationRestrictions: [],
      location,
      workplace: workplace ?? modalidadDelTitulo(titulo),
      salary,
      publishedAt: fecha,
    });
  }
  return ofertas;
}

/** Email completo (RFC 822) → ofertas. */
export async function parsearEmailLinkedIn(fuente: Buffer | string, fecha?: string): Promise<Job[]> {
  const email = await simpleParser(fuente);
  const html = typeof email.html === "string" ? email.html : "";
  return parsearAlertaLinkedIn(html, fecha ?? (email.date ?? new Date()).toISOString());
}

export interface OpcionesLinkedIn {
  conectar: () => Promise<ImapFlow>;
  desde: Date;
  maximoEmails?: number;
}

export async function recolectarLinkedIn(opciones: OpcionesLinkedIn): Promise<ResultadoRecoleccion> {
  const errores: string[] = [];
  const porId = new Map<string, Job>();
  let cliente: ImapFlow | undefined;
  let leidos = 0;
  try {
    cliente = await opciones.conectar();
    const emails = await leerAlertasLinkedIn(cliente, opciones.desde, opciones.maximoEmails);
    leidos = emails.length;
    for (const email of emails) {
      try {
        for (const job of await parsearEmailLinkedIn(email.fuente, email.fecha)) {
          if (!porId.has(job.id)) porId.set(job.id, job);
        }
      } catch (e) {
        errores.push(`LinkedIn: no se pudo leer el email "${email.asunto}": ${(e as Error).message}`);
      }
    }
  } catch (e) {
    errores.push(`LinkedIn (IMAP): ${(e as Error).message}`);
  } finally {
    await cliente?.logout().catch(() => {});
  }
  const desde = opciones.desde.toISOString().slice(0, 10);
  return { fuente: "linkedin", ofertas: [...porId.values()], errores, detalle: `${leidos} emails de alertas desde el ${desde}` };
}
