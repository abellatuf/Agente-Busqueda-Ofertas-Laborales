/**
 * HU-05 CA1 · La misma oferta en dos fuentes aparece una sola vez (id = empresa + título normalizados).
 * Al unificar se conserva la versión más completa (la que trae descripción) y se completan
 * los campos que le falten con las otras; los links de las demás fuentes quedan en `alsoAt`.
 */
import { fuenteDeLaUrl } from "../fuentes.ts";
import { normalizar, type Job } from "../job.ts";
import { LUGAR_OK } from "./hard-filters.ts";

function completitud(j: Job): number {
  return (j.description ? 10 : 0) + (j.salary ? 2 : 0) + (j.workplace ? 1 : 0) + (j.location ? 1 : 0);
}

/** La fuente dice que se puede trabajar desde Argentina (a Himalayas se le piden solo ofertas elegibles desde acá). */
const abiertaAArgentina = (j: Job) => j.source === "himalayas" || [j.location ?? "", ...j.locationRestrictions].some((l) => LUGAR_OK.test(l));

/**
 * Las fuentes pueden contradecirse (Himalayas: "Argentina"; We Work Remotely: "North America Only").
 * Alcanza con que una la dé por abierta: se descarta solo ante evidencia clara (HU-06).
 */
function paises(a: Job, b: Job): string[] {
  const abierta = [a, b].find(abiertaAArgentina);
  return abierta ? abierta.locationRestrictions : [...new Set([...a.locationRestrictions, ...b.locationRestrictions])];
}

function fusionar(base: Job, otra: Job): Job {
  const alsoAt = [...(base.alsoAt ?? [])];
  for (const url of [otra.url, ...(otra.alsoAt ?? [])]) {
    if (url !== base.url && !alsoAt.includes(url)) alsoAt.push(url);
  }
  return {
    ...base,
    description: base.description ?? otra.description,
    salary: base.salary ?? otra.salary,
    seniority: base.seniority ?? otra.seniority,
    location: base.location ?? otra.location,
    workplace: base.workplace ?? otra.workplace,
    timezoneRestrictions: base.timezoneRestrictions ?? otra.timezoneRestrictions,
    locationRestrictions: paises(base, otra),
    alsoAt: alsoAt.length ? alsoAt : undefined,
  };
}

export function unificar(ofertas: Job[]): Job[] {
  const porId = new Map<string, Job>();
  for (const job of ofertas) {
    const previa = porId.get(job.id);
    if (!previa) {
      porId.set(job.id, job);
    } else {
      const [base, otra] = completitud(job) > completitud(previa) ? [job, previa] : [previa, job];
      porId.set(job.id, fusionar(base, otra));
    }
  }
  return [...porId.values()];
}

/** Sufijos societarios: "OneClick Data, Inc." = "OneClick Data". */
const SUFIJOS = /\b(?:inc|llc|ltd|limited|s a|s r l|srl|corp|corporation|gmbh)\b/g;
/** Palabras de nivel. "semi senior" y "mid level" van antes que "senior" y "mid" para sacarlas enteras. */
const NIVELES = /\b(?:semi senior|semisenior|ssr|senior|sr|junior|jr|mid level|mid|lead|staff|principal|associate|i|ii|iii)\b/g;
const espacios = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * HU-05 CA3 (aprobado por Abel el 2026-12-09): clave para reconocer la misma oferta en otra fuente cuando el título
 * difiere solo en el nivel o en un paréntesis ("Senior PM, Messaging" en Himalayas = "PM, Messaging" en LinkedIn).
 * Lo que va después de " - " o " | " se mantiene: separa equipos distintos de una misma empresa.
 */
export function claveAmplia(j: Pick<Job, "company" | "title">): string {
  const empresa = espacios(normalizar(j.company).replace(SUFIJOS, " "));
  const titulo = espacios(normalizar(j.title.replace(/\([^)]*\)/g, " ")).replace(NIVELES, " "));
  return `${empresa}|${titulo}`;
}

/** Fuentes en las que ya está la oferta: la propia y las de sus "también en". */
export function fuentesDe(j: Job): Set<string> {
  return new Set([j.source, ...(j.alsoAt ?? []).map(fuenteDeLaUrl).filter((f): f is string => f !== undefined)]);
}
