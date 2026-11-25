import { describe, expect, it } from "vitest";
import { idDeOferta, type Job } from "../src/job.ts";
import { unificar } from "../src/pipeline/dedupe.ts";

const job = (source: string, cambios: Partial<Job> = {}): Job => ({
  id: idDeOferta("Pomelo", "Product Manager"),
  source,
  url: `https://${source}.example/pm`,
  title: "Product Manager",
  company: "Pomelo",
  locationRestrictions: [],
  publishedAt: "2026-11-25T00:00:00.000Z",
  ...cambios,
});

describe("unificar (HU-05 CA1)", () => {
  it("la misma oferta en dos fuentes queda una sola vez, con la versión más completa", () => {
    const linkedin = job("linkedin", { workplace: "remoto", location: "Argentina" });
    const himalayas = job("himalayas", { description: "Discovery, OKRs…", locationRestrictions: ["Argentina"] });

    const [unica, ...resto] = unificar([linkedin, himalayas]);
    expect(resto).toEqual([]);
    expect(unica).toMatchObject({
      source: "himalayas",
      url: "https://himalayas.example/pm",
      description: "Discovery, OKRs…",
      workplace: "remoto", // completado desde LinkedIn
      location: "Argentina",
      alsoAt: ["https://linkedin.example/pm"],
    });
  });

  it("ofertas distintas no se tocan", () => {
    const otra = job("linkedin", { id: idDeOferta("Pomelo", "Product Owner"), title: "Product Owner" });
    expect(unificar([job("linkedin"), otra])).toHaveLength(2);
  });
});
