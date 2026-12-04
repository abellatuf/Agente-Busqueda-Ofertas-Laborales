/**
 * H9 · Get on Board (API pública, sin clave). https://api-doc.getonbrd.com
 * Reglas: https://www.getonbrd.com/help/how-can-i-use-get-on-board-public-api-to-show-jobs-on-my-site
 * Permite puntuar con IA; pide nombrar la fuente, linkear a la oferta original, actualizar cada 24 h
 * y sacar las que ya no están publicadas (lo último se aplica en pipeline/seleccion.ts).
 */
import { htmlATexto, idDeOferta, type Job } from "../job.ts";
import { conJornada, convertir, pedir, type OpcionesFuente, type Reintentos } from "./comun.ts";
import type { ResultadoRecoleccion } from "./tipos.ts";

export const URL_GETONBRD = "https://www.getonbrd.com/api/v0/search/jobs";
const EXPANDIR = JSON.stringify(["company", "location_tenants", "location_regions", "modality", "seniority"]);
const MAX_PAGINAS = 5;

type Nombrado = { attributes?: { name?: string; locale_key?: string } };
interface OfertaGetOnBrd {
  id: string;
  attributes: {
    title: string;
    description?: string | null;
    projects?: string | null;
    functions?: string | null;
    benefits?: string | null;
    desirable?: string | null;
    remote_modality?: string | null;
    countries?: string[] | null;
    min_salary?: number | null;
    max_salary?: number | null;
    published_at: number;
    company: { data: Nombrado };
    location_tenants?: { data?: Nombrado[] };
    location_regions?: { data?: Nombrado[] };
    modality?: { data?: Nombrado | null };
    seniority?: { data?: Nombrado | null };
  };
  links: { public_url: string };
}

const MODALIDADES: Record<string, Job["workplace"]> = { fully_remote: "remoto", remote_local: "remoto", hybrid: "hibrido", no_remote: "presencial" };

export function aJobGetOnBrd(o: OfertaGetOnBrd): Job {
  const a = o.attributes;
  const empresa = a.company.data.attributes!.name!;
  const workplace = MODALIDADES[a.remote_modality ?? ""];
  // "remote_local": remoto, pero solo para quienes viven en esos países o regiones.
  const lugares = [...(a.location_tenants?.data ?? []), ...(a.location_regions?.data ?? [])].flatMap((l) => l.attributes?.name ?? []);
  const ciudadesOPaises = (a.countries ?? []).filter((c) => c !== "Remote");
  const descripcion = [a.projects, a.functions, a.description, a.desirable, a.benefits].flatMap((h) => (h ? htmlATexto(h) : [])).join("\n\n");
  const jornada = a.modality?.data?.attributes?.locale_key;
  return {
    id: idDeOferta(empresa, a.title),
    source: "getonbrd",
    url: o.links.public_url,
    title: a.title.trim(),
    company: empresa.trim(),
    description: conJornada(descripcion || undefined, jornada),
    locationRestrictions: workplace === "remoto" ? lugares : [],
    location: workplace !== "remoto" && ciudadesOPaises.length ? ciudadesOPaises.join(", ") : undefined,
    workplace,
    seniority: a.seniority?.data?.attributes?.name,
    // Get on Board publica los salarios en dólares por mes.
    salary: a.min_salary || a.max_salary ? { min: a.min_salary ?? undefined, max: a.max_salary ?? undefined, currency: "USD", period: "monthly" } : undefined,
    publishedAt: new Date(a.published_at * 1000).toISOString(),
  };
}

export async function recolectarGetOnBrd(opciones: OpcionesFuente & { busquedas: readonly string[]; pausaMs?: number; reintentos?: Reintentos }): Promise<ResultadoRecoleccion> {
  // El 2026-12-04 respondió 403 desde GitHub Actions (el día anterior, no): se reintenta, sin cambiar cómo se pide.
  const { busquedas, fetchImpl, pausaMs = 500, reintentos = { esperasMs: [30_000, 90_000] } } = opciones;
  const crudas = new Map<string, OfertaGetOnBrd>();
  for (const q of busquedas) {
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
      const params = new URLSearchParams({ query: q, per_page: "50", page: String(pagina), expand: EXPANDIR });
      const datos = (await (await pedir(`${URL_GETONBRD}?${params}`, fetchImpl, reintentos)).json()) as { data?: OfertaGetOnBrd[]; meta?: { total_pages?: number } };
      if (!Array.isArray(datos.data)) throw new Error("respuesta inesperada: falta data");
      for (const o of datos.data) crudas.set(o.id, o);
      if (pagina >= (datos.meta?.total_pages ?? 1)) break;
      await new Promise((r) => setTimeout(r, pausaMs));
    }
  }
  return convertir("getonbrd", [...crudas.values()], (o) => o.attributes.title, aJobGetOnBrd);
}
