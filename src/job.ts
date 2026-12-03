import { createHash } from "node:crypto";

/** Esquema común de una oferta, venga de la fuente que venga (Fase 3). */
export interface Job {
  /** hash(empresa + título normalizados): la misma oferta en dos fuentes da el mismo id. */
  id: string;
  /** linkedin | himalayas | ... */
  source: string;
  url: string;
  title: string;
  company: string;
  /** Texto plano. Vacío en las alertas de LinkedIn y en Remote OK. */
  description?: string;
  /** Países donde se puede trabajar. Vacío = sin restricción publicada. */
  locationRestrictions: string[];
  /** Husos aceptados, en horas respecto de UTC (ej.: -3). */
  timezoneRestrictions?: number[];
  seniority?: string;
  /** Ubicación tal como la publica la fuente (ej.: "Bogotá, Colombia"). */
  location?: string;
  /** Modalidad según la etiqueta de la fuente. La descripción manda sobre esto (HU-06 CA6). */
  workplace?: "remoto" | "hibrido" | "presencial";
  salary?: { min?: number; max?: number; currency?: string; period?: string };
  /** ISO 8601. */
  publishedAt: string;
  /** ISO 8601. Vencimiento publicado por la fuente (Himalayas y We Work Remotely). */
  expiresAt?: string;
  /** Links de la misma oferta en otras fuentes (HU-05). */
  alsoAt?: string[];
}

/** Minúsculas, sin acentos y sin signos: "Sr. Product Manager – Pagos" → "sr product manager pagos". */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function idDeOferta(empresa: string, titulo: string): string {
  return createHash("sha256")
    .update(`${normalizar(empresa)}|${normalizar(titulo)}`)
    .digest("hex")
    .slice(0, 16);
}

const ENTIDADES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** HTML de una descripción → texto plano legible (listas con guiones, párrafos separados). */
export function htmlATexto(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "\n- ")
    .replace(/<\/\s*(p|div|h[1-6]|ul|ol)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, e: string) => ENTIDADES[e.toLowerCase()] ?? m)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
