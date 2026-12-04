/** H9 · Lo que comparten los recolectores de las fuentes públicas (HU-04). */
import type { Job } from "../job.ts";
import type { Fetch, ResultadoRecoleccion } from "./tipos.ts";

export interface OpcionesFuente {
  fetchImpl?: Fetch;
}

export interface Reintentos {
  /** Esperas antes de cada reintento, en ms (ej.: [30_000, 90_000] = hasta 2 reintentos). */
  esperasMs: readonly number[];
  esperar?: (ms: number) => Promise<void>;
}

/** Respuestas que pueden ser pasajeras: un bloqueo o un límite de pedidos, o el servidor caído. */
const PASAJERO = new Set([403, 429, 500, 502, 503, 504]);

function errorHttp(res: Response): Error {
  // Cloudflare marca así sus bloqueos: sirve para saber que no es un error del agente ni de la API.
  const cloudflare = res.headers.get("cf-mitigated");
  return new Error(`HTTP ${res.status}${cloudflare ? ` (Cloudflare bloqueó el pedido: ${cloudflare})` : ""}`);
}

export async function pedir(url: string, fetchImpl: Fetch = fetch, reintentos?: Reintentos): Promise<Response> {
  const esperas = reintentos?.esperasMs ?? [];
  for (let intento = 0; ; intento++) {
    const res = await fetchImpl(url, { headers: { "User-Agent": "agente-ofertas (uso personal)" }, signal: AbortSignal.timeout(60_000) });
    if (res.ok) return res;
    if (!PASAJERO.has(res.status) || intento >= esperas.length) throw errorHttp(res);
    await (reintentos?.esperar ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))))(esperas[intento]!);
  }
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
