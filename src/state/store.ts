/**
 * HU-11 CA3 · Estado entre corridas: las ofertas vistas, guardadas como JSON en el repo.
 * Cada oferta guarda cuándo se vio por primera y última vez (RNF-06).
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Job } from "../job.ts";
import type { UsoDiario } from "../llm/cadena.ts";
import { unificar } from "../pipeline/dedupe.ts";
import type { ResultadoFiltro } from "../pipeline/hard-filters.ts";
import type { JobScore } from "../pipeline/scoring.ts";

export interface OfertaGuardada {
  job: Job;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Resultado de los filtros duros de la última corrida (RNF-06). */
  filtro?: ResultadoFiltro;
  /** Puntaje del modelo (H5). Sin puntaje y pasando los filtros = en cola. */
  score?: JobScore;
  /** Cuándo salió en cada email (H6): no se repite en otro resumen ni en otra alerta. */
  enviado?: { resumen?: string; alerta?: string };
}

export interface Estado {
  version: 1;
  jobs: Record<string, OfertaGuardada>;
  /** Última lectura exitosa de cada fuente (ISO), para no releer todo el buzón. */
  ultimaLectura?: Record<string, string>;
  /** Desde cuándo falla cada fuente (ISO); se borra cuando vuelve a leerse sin errores. Sirve para avisar una caída (H7). */
  fallandoDesde?: Record<string, string>;
  /** Pedidos a los modelos usados hoy, para respetar el presupuesto diario entre corridas (RNF-02). */
  usoModelos?: UsoDiario;
  /** Día (AAAA-MM-DD, hora Argentina) del último resumen semanal resuelto: enviado, o sin ofertas para enviar. */
  ultimoResumen?: string;
}

export const RUTA_POR_DEFECTO = new URL("../../data/jobs.json", import.meta.url);

export function estadoVacio(): Estado {
  return { version: 1, jobs: {} };
}

export async function cargarEstado(ruta: URL | string = RUTA_POR_DEFECTO): Promise<Estado> {
  try {
    const datos = JSON.parse(await readFile(ruta, "utf8")) as Estado;
    if (datos.version !== 1 || typeof datos.jobs !== "object") {
      throw new Error("formato desconocido");
    }
    return datos;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return estadoVacio();
    throw new Error(`No se pudo leer el estado (${String(ruta)}): ${(e as Error).message}`);
  }
}

/** Escribe en un archivo temporal y lo renombra: una corrida cortada no deja el JSON a medias. */
export async function guardarEstado(estado: Estado, ruta: URL | string = RUTA_POR_DEFECTO): Promise<void> {
  const destino = typeof ruta === "string" ? ruta : fileURLToPath(ruta);
  await mkdir(dirname(destino), { recursive: true });
  const tmp = `${destino}.tmp`;
  await writeFile(tmp, JSON.stringify(estado, null, 2) + "\n", "utf8");
  await rename(tmp, destino);
}

/**
 * Otra fuente trae la misma oferta sin descripción (ej.: LinkedIn, un día en que Himalayas no respondió): se conserva
 * la versión completa, que es la que leyeron los filtros y el modelo. Get on Board no: pide no retener lo que su API ya no devuelve.
 */
function conservarCompleta(previa: Job, job: Job, ahora: Date): boolean {
  const vencida = previa.expiresAt !== undefined && Date.parse(previa.expiresAt) <= ahora.getTime();
  return Boolean(previa.description) && !job.description && previa.source !== job.source && previa.source !== "getonbrd" && !vencida;
}

/** Suma las ofertas al estado. Devuelve las que no se habían visto nunca. */
export function registrarOfertas(estado: Estado, ofertas: Job[], ahora = new Date()): Job[] {
  const cuando = ahora.toISOString();
  const nuevas: Job[] = [];
  for (const job of ofertas) {
    const previa = estado.jobs[job.id];
    if (previa) {
      // LinkedIn: si la misma publicación vuelve en otra alerta, vale la fecha de la primera (cuánto lleva abierta).
      const mismaAlerta = job.source === "linkedin" && previa.job.url === job.url && previa.job.publishedAt < job.publishedAt;
      if (mismaAlerta) previa.job = { ...job, publishedAt: previa.job.publishedAt };
      else previa.job = conservarCompleta(previa.job, job, ahora) ? unificar([previa.job, job])[0]! : job;
      previa.lastSeenAt = cuando;
    } else {
      estado.jobs[job.id] = { job, firstSeenAt: cuando, lastSeenAt: cuando };
      nuevas.push(job);
    }
  }
  return nuevas;
}
