/**
 * H9 · Working Nomads (API pública: una selección corta de las últimas ofertas).
 * https://www.workingnomads.com/api/exposed_jobs/
 */
import { htmlATexto, idDeOferta, type Job } from "../job.ts";
import { convertir, pedir, type OpcionesFuente } from "./comun.ts";
import type { ResultadoRecoleccion } from "./tipos.ts";

export const URL_WORKINGNOMADS = "https://www.workingnomads.com/api/exposed_jobs/";

interface OfertaWorkingNomads {
  url: string;
  title: string;
  description?: string | null;
  company_name: string;
  location?: string | null;
  pub_date: string;
}

export function aJobWorkingNomads(o: OfertaWorkingNomads): Job {
  return {
    id: idDeOferta(o.company_name, o.title),
    source: "workingnomads",
    url: o.url,
    title: o.title.trim(),
    company: o.company_name.trim(),
    description: o.description ? htmlATexto(o.description) : undefined,
    locationRestrictions: (o.location ?? "").split(",").map((l) => l.trim()).filter(Boolean),
    workplace: "remoto",
    publishedAt: new Date(o.pub_date).toISOString(),
  };
}

export async function recolectarWorkingNomads({ fetchImpl }: OpcionesFuente = {}): Promise<ResultadoRecoleccion> {
  const datos = (await (await pedir(URL_WORKINGNOMADS, fetchImpl)).json()) as OfertaWorkingNomads[];
  if (!Array.isArray(datos)) throw new Error("respuesta inesperada: no es una lista");
  return convertir("workingnomads", datos, (o) => o.title, aJobWorkingNomads);
}
