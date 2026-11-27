/**
 * H4 · Set de evaluación (HU-12): ofertas reales etiquetadas por Abel, más el caso testigo reconstruido.
 * `npm run eval:estado` muestra qué falta para cerrarlo; el H5 lo usa en `npm run eval`.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Job } from "../job.ts";

export const ETIQUETAS = ["aplicaria", "no_aplicaria", "project"] as const;
export type Etiqueta = (typeof ETIQUETAS)[number];

export interface CasoDeEvaluacion {
  caso: string;
  origen: string;
  capturado: string | null;
  /** null = falta que Abel la etiquete. */
  etiqueta: Etiqueta | null;
  /** Fecha en que Abel puso la etiqueta. */
  etiquetado?: string;
  notaDeAbel: string;
  /**
   * Solo para "aplicaria": Abel la tomaría si no hubiera nada mejor (decisión del 2026-11-27).
   * La evaluación acepta un score desde este piso, aunque quede debajo de 70.
   */
  scoreMinimo?: number;
  /** Caso testigo: oferta armada con las respuestas de Abel, no capturada. */
  reconstruido?: boolean;
  /** null solo mientras el caso testigo no está reconstruido. */
  job: Job | null;
}

export interface Dataset {
  version: 1;
  descripcion: string;
  casos: CasoDeEvaluacion[];
}

export const RUTA_DATASET = fileURLToPath(new URL("../../evals/dataset.json", import.meta.url));

export async function cargarDataset(ruta = RUTA_DATASET): Promise<Dataset> {
  return JSON.parse(await readFile(ruta, "utf8")) as Dataset;
}

/** Errores de forma (ids repetidos, etiquetas inválidas…). Tienen que ser cero siempre. */
export function erroresDeForma(d: Dataset): string[] {
  const errores: string[] = [];
  const vistos = new Set<string>();
  for (const c of d.casos) {
    if (vistos.has(c.caso)) errores.push(`caso repetido: ${c.caso}`);
    vistos.add(c.caso);
    if (c.etiqueta !== null && !ETIQUETAS.includes(c.etiqueta)) errores.push(`${c.caso}: etiqueta inválida "${c.etiqueta}"`);
    if (!c.job && !c.reconstruido) errores.push(`${c.caso}: falta la oferta`);
    if (c.scoreMinimo !== undefined && (c.etiqueta !== "aplicaria" || !(c.scoreMinimo > 0 && c.scoreMinimo < 70)))
      errores.push(`${c.caso}: scoreMinimo solo vale para "aplicaria" y entre 1 y 69`);
    if (c.job && (!c.job.title || !c.job.company || !c.job.description)) errores.push(`${c.caso}: la oferta no tiene título, empresa o descripción`);
  }
  return errores;
}

/** Lo que falta para cerrar el H4 (HU-12 CA1). Vacío = listo. */
export function pendientes(d: Dataset): string[] {
  const p: string[] = [];
  const sinEtiqueta = d.casos.filter((c) => c.etiqueta === null);
  if (sinEtiqueta.length) p.push(`${sinEtiqueta.length} ofertas sin etiquetar: ${sinEtiqueta.map((c) => c.caso.slice(0, 2)).join(", ")}`);
  const project = d.casos.filter((c) => c.etiqueta === "project" && !c.reconstruido).length;
  if (project < 3) p.push(`hay ${project} ofertas reales etiquetadas "project": hacen falta al menos 3`);
  const testigo = d.casos.find((c) => c.reconstruido);
  if (!testigo?.job) p.push("falta reconstruir el caso testigo");
  return p;
}
