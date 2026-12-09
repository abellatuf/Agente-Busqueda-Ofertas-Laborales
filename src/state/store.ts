/**
 * HU-11 CA3 · Estado entre corridas: las ofertas vistas, guardadas como JSON en el repo.
 * Cada oferta guarda cuándo se vio por primera y última vez (RNF-06).
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Job } from "../job.ts";
import type { UsoDiario } from "../llm/cadena.ts";
import { claveAmplia, fuentesDe, unificar } from "../pipeline/dedupe.ts";
import type { ResultadoFiltro } from "../pipeline/hard-filters.ts";
import type { JobScore } from "../pipeline/scoring.ts";

/** H10 · HU-13: qué hizo Abel con la oferta. */
export type EtapaSeguimiento = "aplique" | "entrevista" | "rechazado" | "oferta" | "descarto";
export interface EventoSeguimiento {
  etapa: EtapaSeguimiento;
  /** Fecha del email en que lo respondió (ISO). */
  fecha: string;
  motivo?: string;
}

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
  /** H10: número corto que identifica la oferta en los emails (#12). Se asigna la primera vez que sale en uno. */
  codigo?: number;
  /** H10: lo que Abel registró respondiendo los emails, en orden. Con seguimiento, la oferta no vuelve a salir. */
  seguimiento?: EventoSeguimiento[];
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
  /** H10: próximo código libre para las ofertas (empieza en 1). */
  proximoCodigo?: number;
  /** H10: Message-ID de las respuestas ya procesadas → fecha del email (se guardan 60 días). */
  respuestasLeidas?: Record<string, string>;
  /** H10: última lectura sin errores de la carpeta Enviados (ISO). */
  ultimaLecturaRespuestas?: string;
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

/**
 * Suma las ofertas al estado. Devuelve las que no se habían visto nunca.
 * HU-05 CA3: una oferta nueva que ya está guardada desde otra fuente con un título casi igual (ver `claveAmplia`)
 * se une a la guardada, que conserva su id (y con él su código, puntaje, envíos y seguimiento). En `alias` queda
 * id de hoy → id guardado, para que la corrida filtre la oferta guardada.
 */
export function registrarOfertas(estado: Estado, ofertas: Job[], ahora = new Date(), alias = new Map<string, string>()): Job[] {
  const cuando = ahora.toISOString();
  const nuevas: Job[] = [];
  const porClave = new Map<string, OfertaGuardada[]>();
  const indexar = (o: OfertaGuardada) => {
    const k = claveAmplia(o.job);
    porClave.set(k, [...(porClave.get(k) ?? []), o]);
  };
  for (const o of Object.values(estado.jobs)) indexar(o);
  for (const job of ofertas) {
    const previa = estado.jobs[job.id];
    // Solo entre fuentes distintas: dentro de una misma fuente, "Senior PM" y "PM" son dos publicaciones.
    const parecida = previa ? undefined : porClave.get(claveAmplia(job))?.find((o) => !fuentesDe(o.job).has(job.source));
    if (parecida) {
      parecida.job = unificar([parecida.job, { ...job, id: parecida.job.id }])[0]!;
      parecida.lastSeenAt = cuando;
      alias.set(job.id, parecida.job.id);
    } else if (previa) {
      // LinkedIn: si la misma publicación vuelve en otra alerta, vale la fecha de la primera (cuánto lleva abierta).
      const mismaAlerta = job.source === "linkedin" && previa.job.url === job.url && previa.job.publishedAt < job.publishedAt;
      if (mismaAlerta) previa.job = { ...job, publishedAt: previa.job.publishedAt };
      else previa.job = conservarCompleta(previa.job, job, ahora) ? unificar([previa.job, job])[0]! : job;
      previa.lastSeenAt = cuando;
    } else {
      estado.jobs[job.id] = { job, firstSeenAt: cuando, lastSeenAt: cuando };
      indexar(estado.jobs[job.id]!);
      nuevas.push(job);
    }
  }
  return nuevas;
}

/**
 * HU-05 CA3: une una sola vez los pares que entraron antes de la regla (ASAPP y DistroKid, 2026-12-09).
 * Se conserva la que ya salió por email (o la vista primero); la otra pasa a ser un link en "también en".
 * Devuelve cuántas se unieron.
 */
export function unirParecidasGuardadas(estado: Estado): number {
  const porClave = new Map<string, OfertaGuardada[]>();
  for (const o of Object.values(estado.jobs)) {
    const k = claveAmplia(o.job);
    porClave.set(k, [...(porClave.get(k) ?? []), o]);
  }
  const prioridad = (o: OfertaGuardada) => [o.codigo === undefined ? 1 : 0, o.enviado ? 0 : 1, o.firstSeenAt] as const;
  let unidas = 0;
  for (const grupo of porClave.values()) {
    if (grupo.length < 2) continue;
    grupo.sort((a, b) => {
      const [x, y] = [prioridad(a), prioridad(b)];
      return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]);
    });
    const [base, ...resto] = grupo;
    for (const otra of resto) {
      if ([...fuentesDe(otra.job)].some((f) => fuentesDe(base!.job).has(f))) continue; // misma fuente: son distintas
      base!.job = unificar([base!.job, { ...otra.job, id: base!.job.id }])[0]!;
      if (otra.seguimiento?.length) base!.seguimiento = [...(base!.seguimiento ?? []), ...otra.seguimiento].sort((a, b) => a.fecha.localeCompare(b.fecha));
      if (otra.lastSeenAt > base!.lastSeenAt) base!.lastSeenAt = otra.lastSeenAt;
      delete estado.jobs[otra.job.id];
      unidas++;
    }
  }
  return unidas;
}
