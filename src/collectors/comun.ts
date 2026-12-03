/** H9 · Lo que comparten los recolectores de las fuentes públicas (HU-04). */
import type { Job } from "../job.ts";
import type { Fetch, ResultadoRecoleccion } from "./tipos.ts";

export interface OpcionesFuente {
  fetchImpl?: Fetch;
}

export async function pedir(url: string, fetchImpl: Fetch = fetch): Promise<Response> {
  const res = await fetchImpl(url, { headers: { "User-Agent": "agente-ofertas (uso personal)" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

/**
 * Estas fuentes mezclan todos los rubros: se guardan solo los títulos que podrían ser de producto.
 * Es una red amplia; la decisión (con su motivo) la siguen tomando los filtros duros.
 */
const POSIBLE_PRODUCTO = /\bprodu(?:ct|to)|\bowner\b|\bbusiness analyst\b|\bpo\b|\banalista de neg[oó]cio/i;
export const puedeSerProducto = (titulo: string) => POSIBLE_PRODUCTO.test(titulo);

/** El filtro de jornada lee la descripción: si la fuente la publica en un campo aparte, se agrega como línea. */
export function conJornada(descripcion: string | undefined, jornada: string | null | undefined): string | undefined {
  return /part[-_ ]?time/i.test(jornada ?? "") ? `${descripcion ?? ""}\nJornada publicada: puesto de medio tiempo`.trim() : descripcion;
}

/** Dos avisos con el mismo id (uno por país): valen los países de los dos. Uno sin restricción deja la oferta abierta. */
function unirPaises(a: Job, b: Job): Job {
  const abierta = !a.locationRestrictions.length || !b.locationRestrictions.length;
  const restricciones = abierta ? [] : [...new Set([...a.locationRestrictions, ...b.locationRestrictions])];
  const base = !b.locationRestrictions.length && a.locationRestrictions.length ? b : a; // el link del aviso abierto
  return { ...base, locationRestrictions: restricciones };
}

/** Convierte las ofertas crudas. Una inválida se informa y no corta las demás (RNF-05). */
export function convertir<T>(fuente: string, crudas: T[], titulo: (o: T) => string, aJob: (o: T) => Job): ResultadoRecoleccion {
  const porId = new Map<string, Job>();
  const errores: string[] = [];
  for (const o of crudas) {
    try {
      if (!puedeSerProducto(titulo(o))) continue;
      const job = aJob(o);
      const previa = porId.get(job.id);
      porId.set(job.id, previa ? unirPaises(previa, job) : job);
    } catch (e) {
      errores.push(`${fuente}: oferta inválida: ${(e as Error).message}`);
    }
  }
  return { fuente, ofertas: [...porId.values()], errores, detalle: `de ${crudas.length} publicadas, con título de producto` };
}
