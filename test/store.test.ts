import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Job } from "../src/job.ts";
import { cargarEstado, estadoVacio, guardarEstado, registrarOfertas } from "../src/state/store.ts";

const job = (id: string, title = "Product Manager"): Job => ({
  id,
  source: "himalayas",
  url: `https://example.com/${id}`,
  title,
  company: "Empresa",
  locationRestrictions: [],
  publishedAt: "2026-11-25T00:00:00.000Z",
});

describe("store", () => {
  it("devuelve solo las ofertas nuevas y actualiza las ya vistas", () => {
    const estado = estadoVacio();
    const dia1 = new Date("2026-11-25T11:00:00Z");
    const dia2 = new Date("2026-11-26T11:00:00Z");

    expect(registrarOfertas(estado, [job("a"), job("b")], dia1).map((j) => j.id)).toEqual(["a", "b"]);
    const nuevas = registrarOfertas(estado, [job("b", "Product Manager (editada)"), job("c")], dia2);

    expect(nuevas.map((j) => j.id)).toEqual(["c"]);
    expect(estado.jobs.b).toMatchObject({
      firstSeenAt: dia1.toISOString(),
      lastSeenAt: dia2.toISOString(),
      job: { title: "Product Manager (editada)" },
    });
  });

  it("LinkedIn: si la misma publicación se repite en otra alerta, conserva la primera fecha", () => {
    const estado = estadoVacio();
    const li = (url: string, publishedAt: string) => ({ id: "li", source: "linkedin", url, title: "PM", company: "E", locationRestrictions: [], publishedAt });
    registrarOfertas(estado, [li("u1", "2026-11-20T00:00:00.000Z")]);
    registrarOfertas(estado, [li("u1", "2026-11-27T00:00:00.000Z")]);
    expect(estado.jobs.li!.job.publishedAt).toBe("2026-11-20T00:00:00.000Z");
    registrarOfertas(estado, [li("u2", "2026-11-30T00:00:00.000Z")]); // otra publicación: vale la fecha nueva
    expect(estado.jobs.li!.job.publishedAt).toBe("2026-11-30T00:00:00.000Z");
  });

  it("guarda y vuelve a cargar el estado; si no existe el archivo, arranca vacío", async () => {
    const dir = await mkdtemp(join(tmpdir(), "agente-ofertas-"));
    const ruta = join(dir, "data", "jobs.json");

    expect(await cargarEstado(ruta)).toEqual(estadoVacio());

    const estado = estadoVacio();
    registrarOfertas(estado, [job("a")]);
    await guardarEstado(estado, ruta);

    expect(await cargarEstado(ruta)).toEqual(estado);
    expect(await readFile(ruta, "utf8")).toMatch(/\n$/);
  });

  it("falla con un mensaje claro si el archivo está corrupto (no lo pisa en silencio)", async () => {
    const dir = await mkdtemp(join(tmpdir(), "agente-ofertas-"));
    const ruta = join(dir, "jobs.json");
    await writeFile(ruta, "{ esto no es json");
    await expect(cargarEstado(ruta)).rejects.toThrow(/No se pudo leer el estado/);
  });
});
