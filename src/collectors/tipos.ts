import type { Job } from "../job.ts";

/** Lo que devuelve cada recolector. Un error no corta la corrida (RNF-05): se informa y se sigue. */
export interface ResultadoRecoleccion {
  fuente: string;
  ofertas: Job[];
  errores: string[];
}

export type Fetch = typeof fetch;
