/**
 * H9 · Remotive (API pública). https://remotive.com/api-documentation
 * Pide nombrar a Remotive, linkear a su página, no republicar en terceros y consultar como mucho 4 veces por día.
 * El filtro "category" no funciona (devuelve todos los rubros), así que se trae todo y se filtra por título.
 */
import { htmlATexto, idDeOferta, type Job } from "../job.ts";
import { conJornada, convertir, pedir, type OpcionesFuente } from "./comun.ts";
import type { ResultadoRecoleccion } from "./tipos.ts";

export const URL_REMOTIVE = "https://remotive.com/api/remote-jobs";

interface OfertaRemotive {
  url: string;
  title: string;
  company_name: string;
  job_type?: string | null;
  publication_date: string;
  candidate_required_location?: string | null;
  salary?: string | null;
  description?: string | null;
}

export function aJobRemotive(o: OfertaRemotive): Job {
  const texto = o.description ? htmlATexto(o.description) : undefined;
  // El salario es texto libre ("$57K - $67K"): va en la descripción para que lo lea el modelo.
  const descripcion = texto && o.salary ? `Salario publicado: ${o.salary}\n${texto}` : texto;
  return {
    id: idDeOferta(o.company_name, o.title),
    source: "remotive",
    url: o.url,
    title: o.title.trim(),
    company: o.company_name.trim(),
    description: conJornada(descripcion, o.job_type),
    // "Americas, LATAM, USA timezones": los husos no son países.
    locationRestrictions: (o.candidate_required_location ?? "").split(",").map((l) => l.trim()).filter((l) => l && !/timezones?$/i.test(l)),
    workplace: "remoto",
    publishedAt: new Date(/(?:Z|[+-]\d\d:?\d\d)$/.test(o.publication_date) ? o.publication_date : o.publication_date + "Z").toISOString(),
  };
}

export async function recolectarRemotive({ fetchImpl }: OpcionesFuente = {}): Promise<ResultadoRecoleccion> {
  const datos = (await (await pedir(URL_REMOTIVE, fetchImpl)).json()) as { jobs?: OfertaRemotive[] };
  if (!Array.isArray(datos.jobs)) throw new Error("respuesta inesperada: falta jobs");
  return convertir("remotive", datos.jobs, (o) => o.title, aJobRemotive);
}
