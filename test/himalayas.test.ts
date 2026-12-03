import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recolectarHimalayas, URL_BUSQUEDA } from "../src/collectors/himalayas.ts";
import type { Fetch } from "../src/collectors/tipos.ts";

const grabada = JSON.parse(
  readFileSync(new URL("./fixtures/himalayas-busqueda.json", import.meta.url), "utf8"),
);

const sinEspera = async () => {};

function fetchFalso(responder: (url: URL) => Response | Promise<Response>) {
  const urls: URL[] = [];
  const impl = (async (entrada: string | URL | Request) => {
    const url = new URL(String(entrada));
    urls.push(url);
    return responder(url);
  }) as Fetch;
  return { impl, urls };
}

const json = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { "content-type": "application/json" } });

describe("recolectarHimalayas", () => {
  it("convierte la respuesta grabada al esquema Job", async () => {
    const { impl, urls } = fetchFalso(() => json(grabada));
    const r = await recolectarHimalayas({ busquedas: ["Product Manager"], fetchImpl: impl, esperar: sinEspera });

    expect(r.errores).toEqual([]);
    expect(urls[0]!.origin + urls[0]!.pathname).toBe(URL_BUSQUEDA);
    expect(urls[0]!.searchParams.get("country")).toBe("AR");
    expect(urls[0]!.searchParams.get("q")).toBe("Product Manager");

    expect(r.ofertas).toHaveLength(2);
    const conSalario = r.ofertas.find((j) => j.salary)!;
    expect(conSalario).toMatchObject({
      source: "himalayas",
      title: "E-commerce Product Manager",
      company: "Hire Hangar",
      salary: { min: 2800, max: 3500, currency: "USD", period: "monthly" },
    });
    expect(conSalario.id).toMatch(/^[0-9a-f]{16}$/);
    expect(conSalario.locationRestrictions).toContain("Argentina");
    expect(conSalario.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // La descripción llega como texto plano, sin etiquetas HTML.
    expect(conSalario.description).not.toMatch(/<[a-z]/i);
  });

  it("una página incompleta no corta la paginación si faltan ofertas", async () => {
    const { impl, urls } = fetchFalso((url) => {
      const n = Number(url.searchParams.get("page"));
      const jobs = Array.from({ length: n === 1 ? 19 : 15 }, (_, i) => ({ ...grabada.jobs[0], title: `PM ${n}-${i}` }));
      return json({ totalCount: 35, jobs });
    });
    const r = await recolectarHimalayas({ busquedas: ["PM"], fetchImpl: impl, esperar: sinEspera });
    expect(urls).toHaveLength(2);
    expect(r.ofertas).toHaveLength(34);
  });

  it("guarda el vencimiento publicado, si viene", async () => {
    const jobs = [1764590400, null].map((expiryDate, i) => ({ ...grabada.jobs[0], title: `PM ${i}`, expiryDate }));
    const { impl } = fetchFalso(() => json({ totalCount: 2, jobs }));
    const r = await recolectarHimalayas({ busquedas: ["PM"], fetchImpl: impl, esperar: sinEspera });
    expect(r.ofertas.map((j) => j.expiresAt)).toEqual(["2025-12-01T12:00:00.000Z", undefined]);
  });

  it("pagina hasta completar totalCount y no repite ofertas entre búsquedas", async () => {
    const pagina = (n: number) =>
      Array.from({ length: 20 }, (_, i) => ({
        ...grabada.jobs[0],
        title: `PM ${n}-${i}`,
        guid: `https://himalayas.app/x/${n}-${i}`,
      }));
    const { impl, urls } = fetchFalso((url) => {
      const n = Number(url.searchParams.get("page"));
      return json({ totalCount: 30, jobs: n === 1 ? pagina(1) : pagina(2).slice(0, 10) });
    });

    const r = await recolectarHimalayas({
      busquedas: ["Product Manager", "Product Owner"],
      fetchImpl: impl,
      esperar: sinEspera,
    });

    expect(urls).toHaveLength(4); // 2 páginas × 2 búsquedas
    expect(r.ofertas).toHaveLength(30); // la segunda búsqueda trae las mismas: no se duplican
  });

  it("respeta el tope de páginas", async () => {
    const lleno = { totalCount: 1000, jobs: Array.from({ length: 20 }, (_, i) => ({ ...grabada.jobs[0], guid: `g${Math.random()}${i}` })) };
    const { impl, urls } = fetchFalso(() => json(lleno));
    await recolectarHimalayas({ busquedas: ["Product Manager"], maxPaginas: 3, fetchImpl: impl, esperar: sinEspera });
    expect(urls).toHaveLength(3);
  });

  it("si la API falla, informa el error y conserva lo que ya trajo (RNF-05)", async () => {
    const { impl } = fetchFalso((url) =>
      url.searchParams.get("q") === "Product Owner" ? json({ error: "x" }, 503) : json(grabada),
    );
    const r = await recolectarHimalayas({
      busquedas: ["Product Manager", "Product Owner"],
      fetchImpl: impl,
      esperar: sinEspera,
    });
    expect(r.ofertas).toHaveLength(2);
    expect(r.errores).toEqual(['Himalayas "Product Owner" página 1: HTTP 503']);
  });

  it("un error de red tampoco corta la recolección", async () => {
    const impl = (async () => {
      throw new Error("ECONNRESET");
    }) as Fetch;
    const r = await recolectarHimalayas({ busquedas: ["Product Manager"], fetchImpl: impl, esperar: sinEspera });
    expect(r.ofertas).toEqual([]);
    expect(r.errores[0]).toContain("ECONNRESET");
  });

  it("hace una pausa entre pedidos para no abusar de la API", async () => {
    const pausas: number[] = [];
    const { impl } = fetchFalso(() => json(grabada));
    await recolectarHimalayas({
      busquedas: ["Product Manager", "Product Owner"],
      fetchImpl: impl,
      esperar: async (ms) => {
        pausas.push(ms);
      },
    });
    expect(pausas).toEqual([1000]); // 2 pedidos → 1 pausa
  });
});
