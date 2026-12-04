import { describe, expect, it } from "vitest";
import { recolectarGetOnBrd } from "../src/collectors/getonbrd.ts";
import { recolectarRemoteOk } from "../src/collectors/remoteok.ts";
import { recolectarRemotive } from "../src/collectors/remotive.ts";
import type { Fetch } from "../src/collectors/tipos.ts";
import { lugaresWwr, recolectarWwr } from "../src/collectors/weworkremotely.ts";
import { recolectarWorkingNomads } from "../src/collectors/workingnomads.ts";
import { fuenteDelLink } from "../src/fuentes.ts";
import type { Job } from "../src/job.ts";
import { unificar } from "../src/pipeline/dedupe.ts";
import { aplicarFiltrosDuros, filtrarConTextoAparte } from "../src/pipeline/hard-filters.ts";

// Respuestas mínimas con la forma real de cada fuente (vista el 2026-12-03), con empresas inventadas.
const responde = (cuerpo: unknown, status = 200) =>
  (async () => new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status })) as unknown as Fetch;
const nombrado = (name: string, locale_key?: string) => ({ attributes: { name, locale_key } });

describe("Get on Board", () => {
  const oferta = (id: string, cambios: object = {}) => ({
    id,
    attributes: {
      title: `Product Manager ${id}`, description: "<p>Deseable</p>", functions: "<ul><li>Discovery</li></ul>", remote_modality: "fully_remote", countries: ["Remote"],
      min_salary: 4500, max_salary: 5000, published_at: 1796254181, company: { data: nombrado("Acme") }, location_tenants: { data: [] }, location_regions: { data: [] },
      modality: { data: nombrado("Full time", "full_time") }, seniority: { data: nombrado("Senior") }, ...cambios,
    },
    links: { public_url: `https://www.getonbrd.com/jobs/${id}` },
  });
  const traer = async (...data: object[]) =>
    (await recolectarGetOnBrd({ busquedas: ["pm"], fetchImpl: responde({ data, meta: { total_pages: 1 } }) })).ofertas;

  it("convierte la oferta, con salario mensual en dólares y sin restricción si es 100% remota", async () => {
    const [j] = await traer(oferta("a"));
    expect(j).toMatchObject({ source: "getonbrd", company: "Acme", workplace: "remoto", locationRestrictions: [], seniority: "Senior", url: "https://www.getonbrd.com/jobs/a" });
    expect(j!.salary).toEqual({ min: 4500, max: 5000, currency: "USD", period: "monthly" });
    expect(j!.description).toContain("- Discovery");
    expect(aplicarFiltrosDuros(j!).pasa).toBe(true);
  });

  it("descarta el remoto local de otro país, el híbrido de afuera y el medio tiempo", async () => {
    const ofertas = await traer(
      oferta("chile", { remote_modality: "remote_local", location_tenants: { data: [nombrado("Chile")] } }),
      oferta("hibrida", { remote_modality: "hybrid", countries: ["Chile"] }),
      oferta("medio", { modality: { data: nombrado("Part time", "part_time") } }),
      oferta("argentina", { remote_modality: "remote_local", location_tenants: { data: [nombrado("Chile"), nombrado("Argentina")] } }),
    );
    expect(ofertas.map((j) => aplicarFiltrosDuros(j).descartes[0])).toEqual([
      "solo para Chile",
      "híbrido fuera de Argentina (Chile)",
      "medio tiempo: buscás un puesto de tiempo completo",
      undefined,
    ]);
  });
});

describe("Remotive", () => {
  it("separa países de husos y filtra por título, porque la API devuelve todos los rubros", async () => {
    const base = { url: "https://remotive.com/x", title: "Product Owner", company_name: "Acme", publication_date: "2026-11-24T10:31:32", salary: "$57K", description: "<p>Hola</p>" };
    const r = await recolectarRemotive({
      fetchImpl: responde({ jobs: [{ ...base, candidate_required_location: "Americas, LATAM, USA timezones" }, { ...base, title: "Full-Stack Developer" }] }),
    });
    expect(r.ofertas).toHaveLength(1);
    expect(r.ofertas[0]).toMatchObject({ locationRestrictions: ["Americas", "LATAM"], publishedAt: "2026-11-24T10:31:32.000Z" });
    expect(r.ofertas[0]!.description).toContain("Salario publicado: $57K");
  });
});

describe("We Work Remotely", () => {
  const item = (sede: string, titulo = "Acme: Product Manager: Pagos &amp;amp; APIs".replace("&amp;amp;", "&amp;")) => `<item><title>${titulo}</title><region>Anywhere in the World</region><country></country><type>Full-Time</type><description>&lt;p&gt;&lt;strong&gt;Headquarters:&lt;/strong&gt; ${sede}&lt;/p&gt;&lt;div&gt;A&amp;nbsp;B&lt;/div&gt;</description><pubDate>Thu, 03 Dec 2026 11:00:11 +0000</pubDate><expires_at>Sat, 02 Jan 2027 11:00:05 +0000</expires_at><link>https://weworkremotely.com/remote-jobs/x</link></item>`;

  it("lee título, empresa y vencimiento del RSS, sin guardar la descripción", async () => {
    const r = await recolectarWwr({ fetchImpl: responde("<rss>" + item("Remote")) });
    expect(r.errores).toEqual([]);
    expect(r.ofertas[0]).toMatchObject({ company: "Acme", title: "Product Manager: Pagos & APIs", locationRestrictions: [], expiresAt: "2027-01-02T11:00:05.000Z" });
    expect(r.ofertas[0]!.description).toBeUndefined(); // no se guarda (términos de We Work Remotely)
  });

  it("la descripción solo sirve para descartar: no queda en la oferta, en el motivo ni en las advertencias", async () => {
    const correr = async (texto: string) => {
      const r = await recolectarWwr({ fetchImpl: responde("<rss>" + item("Remote").replace("A&amp;nbsp;B", texto)) });
      const job = r.ofertas[0]!;
      return { job, filtro: filtrarConTextoAparte(job, r.textosSoloParaFiltrar!.get(job.id)) };
    };
    const eeuu = await correr("You must be located in the United States zzz");
    expect(eeuu.filtro).toEqual({ pasa: false, descartes: ["exige estar o trabajar legalmente en United States (según la descripción)"], advertencias: [] });
    expect((await correr("Proficiency in Mandarin zzz")).filtro.pasa).toBe(false);
    expect((await correr("Overlap with US business hours zzz")).filtro).toEqual({ pasa: true, descartes: [], advertencias: [] });
    expect(JSON.stringify(eeuu)).not.toMatch(/zzz|must be located/);
    // Con descripción de otra fuente, vale esa.
    expect(filtrarConTextoAparte({ ...eeuu.job, description: "Remote" }, "You must be located in the United States").pasa).toBe(true);
  });

  it("toma el lugar real del país o de la sede cuando dice Anywhere in the World", () => {
    const mundo = "Anywhere in the World";
    expect(lugaresWwr(mundo, "", "Remote - United States")).toEqual(["Remote - United States"]);
    expect(lugaresWwr(mundo, "", "Remote")).toEqual([]);
    expect(lugaresWwr(mundo, "", "San Francisco, CA")).toEqual([]); // dirección de la empresa, no restricción
    expect(lugaresWwr(mundo, "🇦🇹 Austria, and 🇺🇦 Ukraine", "Vienna")).toEqual(["Austria", "Ukraine"]);
    expect(lugaresWwr("USA Only", "", "Remote")).toEqual(["USA Only"]);
  });

  it("el mismo puesto con un aviso por país junta los países", async () => {
    const r = await recolectarWwr({ fetchImpl: responde("<rss>" + item("Remote US") + item("Remote Argentina")) });
    expect(r.ofertas.map((j) => j.locationRestrictions)).toEqual([["Remote US", "Remote Argentina"]]);
  });
});

describe("Remote OK y Working Nomads", () => {
  it("Remote OK: saltea el aviso legal, repara la codificación y no guarda la descripción", async () => {
    const r = await recolectarRemoteOk({
      fetchImpl: responde([{ legal: "x" }, { position: "Product Manager â\u0080\u0093 Pagos", company: "Acme", date: "2026-12-02T13:00:19+00:00", location: "Latin America", salary_min: 0, salary_max: 0, description: "<p>largo</p>", url: "https://remoteOK.com/x" }]),
    });
    expect(r.ofertas).toHaveLength(1);
    expect(r.ofertas[0]).toMatchObject({ title: "Product Manager – Pagos", locationRestrictions: ["Latin America"] });
    expect(r.ofertas[0]!.description).toBeUndefined();
    expect(r.ofertas[0]!.salary).toBeUndefined();
  });

  it("Working Nomads: convierte la oferta", async () => {
    const r = await recolectarWorkingNomads({
      fetchImpl: responde([{ url: "https://www.workingnomads.com/job/go/1/", title: "Product Owner", company_name: "Acme", location: "Europe, LATAM", pub_date: "2026-12-03T07:15:02-05:00", description: "<p>x</p>" }]),
    });
    expect(r.ofertas[0]).toMatchObject({ source: "workingnomads", locationRestrictions: ["Europe", "LATAM"], publishedAt: "2026-12-03T12:15:02.000Z" });
  });
});

it("una fuente caída o con otro formato falla con un error claro, y collect.ts sigue con las demás (RNF-05)", async () => {
  for (const traer of [recolectarRemotive, recolectarWwr, recolectarRemoteOk, recolectarWorkingNomads]) {
    await expect(traer({ fetchImpl: responde("x", 503) })).rejects.toThrow("HTTP 503");
    await expect(traer({ fetchImpl: responde({ otra: "cosa" }) })).rejects.toThrow("respuesta inesperada");
  }
});

it("Get on Board: reintenta un bloqueo pasajero y, si sigue, informa que fue Cloudflare", async () => {
  const esperas: number[] = [];
  const reintentos = { esperasMs: [30_000, 90_000], esperar: async (ms: number) => void esperas.push(ms) };
  const respuestas = [403, 403, 200];
  const impl = (async () =>
    respuestas.shift() === 200 ? new Response(JSON.stringify({ data: [], meta: { total_pages: 1 } })) : new Response("", { status: 403, headers: { "cf-mitigated": "challenge" } })) as unknown as Fetch;
  expect((await recolectarGetOnBrd({ busquedas: ["pm"], fetchImpl: impl, pausaMs: 0, reintentos })).errores).toEqual([]);
  expect(esperas).toEqual([30_000, 90_000]);
  const bloqueado = (async () => new Response("", { status: 403, headers: { "cf-mitigated": "challenge" } })) as unknown as Fetch;
  await expect(recolectarGetOnBrd({ busquedas: ["pm"], fetchImpl: bloqueado, pausaMs: 0, reintentos })).rejects.toThrow("HTTP 403 (Cloudflare bloqueó el pedido: challenge)");
  const noEncontrado = (async () => new Response("", { status: 404 })) as unknown as Fetch;
  esperas.length = 0;
  await expect(recolectarGetOnBrd({ busquedas: ["pm"], fetchImpl: noEncontrado, pausaMs: 0, reintentos })).rejects.toThrow("HTTP 404");
  expect(esperas).toEqual([]); // un 404 no es pasajero: no se reintenta
});

it("al unificar, alcanza con que una fuente la dé por abierta a Argentina", () => {
  const job = (source: string, locationRestrictions: string[], cambios: Partial<Job> = {}): Job => ({ id: "x", source, url: `https://${source}.com/x`, title: "Product Manager", company: "Acme", description: "d", locationRestrictions, publishedAt: "2026-12-01T00:00:00.000Z", ...cambios });
  const wwr = job("weworkremotely", ["North America Only"], { workplace: "remoto" });
  for (const abierta of [job("himalayas", ["Argentina"]), job("himalayas", []), job("linkedin", [], { location: "Argentina", description: undefined })]) {
    expect(aplicarFiltrosDuros(unificar([abierta, wwr])[0]!).pasa).toBe(true);
    expect(aplicarFiltrosDuros(unificar([wwr, abierta])[0]!).pasa).toBe(true);
  }
  expect(aplicarFiltrosDuros(unificar([wwr, job("remoteok", ["US Only"])])[0]!).pasa).toBe(false);
});

it("nombra la fuente de cada link", () => {
  expect(fuenteDelLink("https://remoteOK.com/remote-jobs/x")).toBe("Remote OK");
  expect(fuenteDelLink("https://www.getonbrd.com/jobs/x")).toBe("Get on Board");
  expect(fuenteDelLink("https://otro.com/getonbrd.com")).toBe("otra fuente");
});
