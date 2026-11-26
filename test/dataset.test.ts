import { describe, expect, it } from "vitest";
import { cargarDataset, erroresDeForma, pendientes, type Dataset } from "../src/evals/dataset.ts";
import { aplicarFiltrosDuros } from "../src/pipeline/hard-filters.ts";

const dataset = await cargarDataset();

describe("set de evaluación (HU-12)", () => {
  it("tiene forma válida", () => {
    expect(erroresDeForma(dataset)).toEqual([]);
  });

  it("ninguna oferta que Abel aplicaría se pierde en los filtros duros", () => {
    const perdidas = dataset.casos
      .filter((c) => c.etiqueta === "aplicaria" && c.job)
      .map((c) => ({ caso: c.caso, r: aplicarFiltrosDuros(c.job!) }))
      .filter(({ r }) => !r.pasa)
      .map(({ caso, r }) => `${caso}: ${r.descartes.join("; ")}`);
    expect(perdidas).toEqual([]);
  });

  it("informa lo que falta para cerrar el H4", () => {
    const vacio: Dataset = { version: 1, descripcion: "", casos: [] };
    expect(pendientes(vacio)).toEqual([
      'hay 0 ofertas reales etiquetadas "project": hacen falta al menos 3',
      "falta reconstruir el caso testigo",
    ]);
  });
});
