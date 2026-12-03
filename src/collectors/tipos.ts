import type { Job } from "../job.ts";

/** Lo que devuelve cada recolector. Un error no corta la corrida (RNF-05): se informa y se sigue. */
export interface ResultadoRecoleccion {
  fuente: string;
  ofertas: Job[];
  errores: string[];
  /**
   * Descripciones (por id de oferta) que solo se leen para los filtros duros de esta corrida:
   * no se guardan ni se mandan al modelo (We Work Remotely, decisión de Abel del 2026-12-03).
   */
  textosSoloParaFiltrar?: Map<string, string>;
  /** Dato extra para el log (ej.: cuántos emails se leyeron). */
  detalle?: string;
}

export type Fetch = typeof fetch;
