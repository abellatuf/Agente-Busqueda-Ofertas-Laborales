/**
 * HU-03 · Recolector de Himalayas (API JSON pública, sin cuenta ni clave).
 * https://himalayas.app/api — búsqueda paginada de a 20, filtrada por país elegible (AR).
 */
import { htmlATexto, idDeOferta, type Job } from "../job.ts";
import type { Fetch, ResultadoRecoleccion } from "./tipos.ts";

export const URL_BUSQUEDA = "https://himalayas.app/jobs/api/search";
const POR_PAGINA = 20;

/** Lo que usamos de cada oferta de la API (hay más campos). */
interface OfertaHimalayas {
  title: string;
  companyName: string;
  description?: string | null;
  excerpt?: string | null;
  minSalary?: number | null;
  maxSalary?: number | null;
  currency?: string | null;
  salaryPeriod?: string | null;
  seniority?: string[] | null;
  locationRestrictions?: string[] | null;
  timezoneRestrictions?: number[] | null;
  pubDate?: number | null;
  expiryDate?: number | null;
  applicationLink?: string | null;
  guid: string;
}

interface RespuestaBusqueda {
  totalCount?: number;
  jobs?: OfertaHimalayas[];
}

export interface OpcionesHimalayas {
  busquedas: readonly string[];
  /** Código ISO del país donde vive el candidato: la API devuelve solo ofertas elegibles desde ahí. */
  pais?: string;
  /** Tope de páginas por búsqueda, para no abusar de la API. */
  maxPaginas?: number;
  /** Pausa entre pedidos (ms). */
  pausaMs?: number;
  fetchImpl?: Fetch;
  esperar?: (ms: number) => Promise<void>;
}

export function aJob(o: OfertaHimalayas): Job {
  const tieneSalario = o.minSalary != null || o.maxSalary != null;
  return {
    id: idDeOferta(o.companyName, o.title),
    source: "himalayas",
    url: o.guid,
    title: o.title.trim(),
    company: o.companyName.trim(),
    description: o.description ? htmlATexto(o.description) : (o.excerpt ?? undefined),
    locationRestrictions: o.locationRestrictions ?? [],
    timezoneRestrictions: o.timezoneRestrictions?.length ? o.timezoneRestrictions : undefined,
    seniority: o.seniority?.length ? o.seniority.join(", ") : undefined,
    salary: tieneSalario
      ? {
          min: o.minSalary ?? undefined,
          max: o.maxSalary ?? undefined,
          currency: o.currency ?? undefined,
          period: o.salaryPeriod ?? undefined,
        }
      : undefined,
    publishedAt: new Date((o.pubDate ?? 0) * 1000).toISOString(),
    expiresAt: o.expiryDate ? new Date(o.expiryDate * 1000).toISOString() : undefined,
  };
}

export async function recolectarHimalayas(opciones: OpcionesHimalayas): Promise<ResultadoRecoleccion> {
  const {
    busquedas,
    pais = "AR",
    maxPaginas = 10,
    pausaMs = 1000,
    fetchImpl = fetch,
    esperar = (ms) => new Promise((r) => setTimeout(r, ms)),
  } = opciones;

  // Por id (empresa + título): la misma oferta publicada dos veces cuenta una sola vez.
  const porId = new Map<string, Job>();
  const errores: string[] = [];
  let primerPedido = true;

  for (const q of busquedas) {
    for (let pagina = 1; pagina <= maxPaginas; pagina++) {
      if (!primerPedido) await esperar(pausaMs);
      primerPedido = false;

      const url = `${URL_BUSQUEDA}?${new URLSearchParams({ q, country: pais, page: String(pagina) })}`;
      let datos: RespuestaBusqueda;
      try {
        const res = await fetchImpl(url, { headers: { "User-Agent": "agente-ofertas (uso personal)" } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        datos = (await res.json()) as RespuestaBusqueda;
      } catch (e) {
        errores.push(`Himalayas "${q}" página ${pagina}: ${(e as Error).message}`);
        break; // se pasa a la búsqueda siguiente; lo ya traído se conserva
      }

      const ofertas = datos.jobs ?? [];
      for (const o of ofertas) {
        try {
          const job = aJob(o);
          if (!porId.has(job.id)) porId.set(job.id, job);
        } catch (e) {
          errores.push(`Himalayas: oferta inválida (${o?.guid ?? "sin link"}): ${(e as Error).message}`);
        }
      }

      // Una página puede venir con menos de 20 y no ser la última (visto el 2026-12-03: 19 en la primera de 9).
      if (ofertas.length === 0 || pagina * POR_PAGINA >= (datos.totalCount ?? Infinity)) break;
    }
  }

  return { fuente: "himalayas", ofertas: [...porId.values()], errores };
}
