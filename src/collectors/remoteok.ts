/**
 * H9 · Remote OK (API pública: las últimas ~100 ofertas). https://remoteok.com/api
 * Pide nombrar a Remote OK y linkear a su página. Su robots.txt limita el uso con IA a "reference"
 * (indexar y citar con link, no reutilizar el contenido completo): por las dudas, no se guarda ni se manda al modelo
 * la descripción. El puntaje queda preliminar, como en LinkedIn.
 */
import { idDeOferta, type Job } from "../job.ts";
import { convertir, pedir, type OpcionesFuente } from "./comun.ts";
import type { ResultadoRecoleccion } from "./tipos.ts";

export const URL_REMOTEOK = "https://remoteok.com/api";

interface OfertaRemoteOk {
  id?: string;
  position: string;
  company: string;
  date: string;
  location?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  url: string;
}

/** La API manda algunos textos con la codificación rota ("â\x80\x93" en lugar de "–"). */
export function repararTexto(s: string): string {
  if (!/[Â-ô][\u0080-¿]/.test(s) || /[^\u0000-ÿ]/.test(s)) return s;
  const bien = Buffer.from(s, "latin1").toString("utf8");
  return bien.includes("�") ? s : bien;
}

export function aJobRemoteOk(o: OfertaRemoteOk): Job {
  const titulo = repararTexto(o.position).trim();
  const empresa = repararTexto(o.company).trim();
  const lugar = repararTexto(o.location ?? "").trim();
  return {
    id: idDeOferta(empresa, titulo),
    source: "remoteok",
    url: o.url,
    title: titulo,
    company: empresa,
    locationRestrictions: lugar ? [lugar] : [],
    workplace: "remoto",
    salary: o.salary_min || o.salary_max ? { min: o.salary_min || undefined, max: o.salary_max || undefined, currency: "USD", period: "annual" } : undefined,
    publishedAt: new Date(o.date).toISOString(),
  };
}

export async function recolectarRemoteOk({ fetchImpl }: OpcionesFuente = {}): Promise<ResultadoRecoleccion> {
  const datos = (await (await pedir(URL_REMOTEOK, fetchImpl)).json()) as OfertaRemoteOk[];
  if (!Array.isArray(datos)) throw new Error("respuesta inesperada: no es una lista");
  return convertir("remoteok", datos.filter((o) => o.position), (o) => o.position, aJobRemoteOk); // el primer elemento es el aviso legal
}
