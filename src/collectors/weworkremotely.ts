/**
 * H9 · We Work Remotely (RSS público de Product). https://weworkremotely.com/remote-job-rss-feed
 * Cualquiera puede usar el RSS si los links van a We Work Remotely. Los términos de su API prohíben almacenar datos
 * y no aclaran si alcanzan al RSS: por las dudas la descripción no se guarda ni se manda al modelo; solo la leen
 * los filtros duros en el momento (decisión de Abel, 2026-12-03). El puntaje queda preliminar, como en LinkedIn.
 */
import { htmlATexto, idDeOferta, type Job } from "../job.ts";
import { conJornada, convertir, pedir, type OpcionesFuente } from "./comun.ts";
import type { ResultadoRecoleccion } from "./tipos.ts";

export const URL_WWR = "https://weworkremotely.com/categories/remote-product-jobs.rss";

function campo(item: string, nombre: string): string {
  const crudo = item.match(new RegExp(`<${nombre}>([\\s\\S]*?)</${nombre}>`))?.[1] ?? "";
  return crudo
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&(?:apos|#39);/g, "'").replace(/&amp;/g, "&")
    .trim();
}

/**
 * Casi todo figura como "Anywhere in the World", aunque el empleador contrate en un solo país.
 * El lugar real suele estar en "country" o en "Headquarters" ("Remote - United States").
 */
export function lugaresWwr(region: string, paises: string, sede: string): string[] {
  if (region && !/anywhere/i.test(region)) return [region];
  const lista = paises.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, "").split(",").map((p) => p.replace(/^\s*and\s+/i, "").trim()).filter(Boolean);
  // Una sede sin "remote" es solo la dirección de la empresa: no restringe.
  const sedeRestringe = /remote/i.test(sede) && /[a-z]/i.test(sede.replace(/\b(?:fully|remote|roles?|eligible|any|only|first|company|position|100%)\b/gi, ""));
  return sedeRestringe ? [...lista, sede] : lista;
}

/** Incluye la descripción: `recolectarWwr` la separa antes de devolver la oferta. */
function aJobWwr(item: string): Job {
  const [empresa, ...resto] = campo(item, "title").split(": ");
  const titulo = resto.join(": ").trim();
  const url = campo(item, "link");
  if (!empresa || !titulo || !url) throw new Error("falta empresa, título o link");
  const html = campo(item, "description");
  const sede = htmlATexto(html.match(/Headquarters:\s*<\/strong>([^<]*)/i)?.[1] ?? "");
  const vence = Date.parse(campo(item, "expires_at"));
  return {
    id: idDeOferta(empresa, titulo),
    source: "weworkremotely",
    url,
    title: titulo,
    company: empresa.trim(),
    description: conJornada(htmlATexto(html) || undefined, campo(item, "type")),
    locationRestrictions: lugaresWwr(campo(item, "region"), campo(item, "country"), sede),
    workplace: "remoto",
    publishedAt: new Date(campo(item, "pubDate")).toISOString(),
    expiresAt: Number.isNaN(vence) ? undefined : new Date(vence).toISOString(),
  };
}

export async function recolectarWwr({ fetchImpl }: OpcionesFuente = {}): Promise<ResultadoRecoleccion> {
  const xml = await (await pedir(URL_WWR, fetchImpl)).text();
  if (!/<rss\b/.test(xml)) throw new Error("respuesta inesperada: no es un RSS");
  const r = convertir("weworkremotely", xml.split("<item>").slice(1), (i) => campo(i, "title").split(": ").slice(1).join(": "), aJobWwr);
  const textosSoloParaFiltrar = new Map<string, string>();
  const ofertas = r.ofertas.map(({ description, ...job }) => {
    if (description) textosSoloParaFiltrar.set(job.id, description);
    return job;
  });
  return { ...r, ofertas, textosSoloParaFiltrar };
}
