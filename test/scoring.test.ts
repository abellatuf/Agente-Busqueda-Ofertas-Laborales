import { describe, expect, it } from "vitest";
import type { Job } from "../src/job.ts";
import { Cadena, RespuestaInvalidaError } from "../src/llm/cadena.ts";
import type { Proveedor } from "../src/llm/tipos.ts";
import { ajustar, instrucciones, puntuarOfertas, textoDelLote, validarRespuesta } from "../src/pipeline/scoring.ts";

const job = (id: string, cambios: Partial<Job> = {}): Job => ({
  id,
  source: "himalayas",
  url: `https://example.com/${id}`,
  title: "Senior Product Manager",
  company: "Empresa",
  description: "Discovery, OKRs y experimentos.",
  locationRestrictions: ["Argentina"],
  publishedAt: "2026-11-26T00:00:00.000Z",
  ...cambios,
});

const score = (jobId: string, cambios: Record<string, unknown> = {}) => ({
  jobId,
  score: 80,
  roleType: "product",
  productCultureSignals: ["discovery"],
  redFlags: [],
  seniorityFit: "fit",
  topes: [],
  whyApply: "Encaja con su experiencia en fintech.",
  ...cambios,
});

describe("prompt", () => {
  it("lleva el perfil sin datos de contacto, las señales y la regla de project", () => {
    const t = instrucciones();
    expect(t).toContain("Product Manager / Product Owner con **6+ años**");
    expect(t).toContain("AI Product Manager");
    expect(t).toMatch(/coordinar al equipo, escribir historias, refinar backlog o hacer UAT \*\*no\*\* convierte/);
    expect(t).toContain("Ante la duda entre project y mixed, elegí mixed");
    expect(t).toContain("Las restas no se acumulan por debajo de 70.");
    expect(t).toMatch(/Requisitos que no cumple del todo[\s\S]*\*\*no\*\* bajan de 70/);
    expect(t).toContain("empezá en 95");
    expect(t).toContain("usá solo lo que dice su perfil");
    expect(t).toContain("implementar o configurar un producto enlatado");
    expect(t).not.toMatch(/@|https?:\/\//);
  });

  it("recorta cada descripción al tamaño del proveedor y avisa cuando no hay descripción", () => {
    const largo = textoDelLote([{ job: job("a", { description: "x".repeat(5000) }), advertencias: [] }], 100);
    expect(largo).toContain(`"${"x".repeat(100)}"`);
    expect(largo).not.toContain("x".repeat(101));
    expect(textoDelLote([{ job: job("b", { description: undefined }), advertencias: ["híbrido"] }])).toMatch(/híbrido[\s\S]*sin descripción/);
  });
});

describe("validarRespuesta", () => {
  it("acepta el JSON (también envuelto en ```json) y lo ordena como el lote", () => {
    const texto = "```json\n" + JSON.stringify({ scores: [score("b"), score("a", { score: 91.4 })] }) + "\n```";
    expect(validarRespuesta(texto, ["a", "b"]).map((s) => [s.jobId, s.score])).toEqual([["a", 91], ["b", 80]]);
  });

  it("rechaza JSON roto, ofertas faltantes y valores inválidos (para reintentar)", () => {
    expect(() => validarRespuesta("hola", ["a"])).toThrow(RespuestaInvalidaError);
    expect(() => validarRespuesta(JSON.stringify({ scores: [score("a")] }), ["a", "b"])).toThrow(/faltan 1 de 2/);
    expect(() => validarRespuesta(JSON.stringify({ scores: [score("a", { score: 140 })] }), ["a"])).toThrow(/score/);
    expect(() => validarRespuesta(JSON.stringify({ scores: [score("a", { roleType: "pm" })] }), ["a"])).toThrow(/roleType/);
  });
});

describe("ajustar: reglas determinísticas", () => {
  const base = validarRespuesta(JSON.stringify({ scores: [score("a")] }), ["a"])[0]!;

  it("sin descripción → preliminar", () => {
    expect(ajustar(base, job("a", { description: undefined }), "gemini/x").preliminary).toBe(true);
    expect(ajustar(base, job("a"), "gemini/x").preliminary).toBe(false);
  });

  it("señal de tope → score ≤ 40", () => {
    expect(ajustar({ ...base, score: 85, topes: ["trabajo regular los fines de semana"] }, job("a"), "g").score).toBe(40);
  });

  it("rol de proyecto → score ≤ 65 y advertencia (HU-08 CA3)", () => {
    const r = ajustar({ ...base, score: 82, roleType: "project" }, job("a"), "g");
    expect(r.score).toBe(65);
    expect(r.redFlags).toContain("posible rol de proyecto");
  });

  it("el aviso de tipo de rol sale aunque otro aviso mencione la palabra proyecto (HU-08 CA3)", () => {
    const con = (roleType: string) => ajustar({ ...score("a", { roleType, redFlags: ["baselines de proyecto"] }) } as never, job("a"), "x").redFlags;
    expect(con("mixed")).toContain("rol mixto producto/proyecto");
    expect(con("project")).toContain("posible rol de proyecto");
  });

  it("rol mixto → aviso sin bajar el score", () => {
    const r = ajustar({ ...base, score: 78, roleType: "mixed" }, job("a"), "g");
    expect(r.score).toBe(78);
    expect(r.redFlags).toContain("rol mixto producto/proyecto");
  });

  it("salario publicado debajo del mínimo → advertencia, sin bajar el score", () => {
    const r = ajustar(base, job("a", { salary: { min: 2000, max: 2200, currency: "USD", period: "monthly" } }), "g");
    expect(r.score).toBe(80);
    expect(r.redFlags[0]).toMatch(/debajo de tu mínimo \(USD 2200\/mes\)/);
    expect(ajustar(base, job("a", { salary: { min: 150000, max: 160000, currency: "USD", period: "annual" } }), "g").redFlags).toEqual([]);
  });
});

describe("puntuarOfertas", () => {
  function proveedor(nombre: string, ofertasPorPedido: number, presupuestoDiario = 10): Proveedor & { lotes: number[] } {
    const lotes: number[] = [];
    return {
      nombre,
      modelo: "m",
      pausaMs: 0,
      presupuestoDiario,
      ofertasPorPedido,
      caracteresPorOferta: 1000,
      lotes,
      async generarJson(p) {
        const ids = [...p.usuario.matchAll(/"jobId": "([^"]+)"/g)].map((m) => m[1]!);
        lotes.push(ids.length);
        return JSON.stringify({ scores: ids.map((id) => score(id)) });
      },
    };
  }
  const ofertas = (n: number) => Array.from({ length: n }, (_, i) => ({ job: job(`j${i}`), advertencias: [] }));
  const sinEsperas = { esperar: async () => {} };

  it("arma lotes del tamaño de cada proveedor", async () => {
    const g = proveedor("gemini", 10);
    const r = await puntuarOfertas(ofertas(23), new Cadena([g], sinEsperas));
    expect(g.lotes).toEqual([10, 10, 3]);
    expect(r.scores).toHaveLength(23);
    expect(r.scores[0]!.evaluadoPor).toBe("gemini/m");
    expect(r.pendientes).toEqual([]);
  });

  it("cuando se acaba el presupuesto, el resto queda en cola", async () => {
    const g = proveedor("gemini", 10, 1);
    const r = await puntuarOfertas(ofertas(15), new Cadena([g], sinEsperas));
    expect(r.scores).toHaveLength(10);
    expect(r.pendientes.map((j) => j.id)).toEqual(["j10", "j11", "j12", "j13", "j14"]);
    expect(r.errores[0]).toMatch(/quedan en cola/);
  });

  it("si cae al respaldo, usa lotes más chicos", async () => {
    const g = proveedor("gemini", 10, 1);
    const groq = proveedor("groq", 3);
    const r = await puntuarOfertas(ofertas(16), new Cadena([g, groq], sinEsperas));
    expect(g.lotes).toEqual([10]);
    expect(groq.lotes).toEqual([3, 3]);
    expect(r.scores).toHaveLength(16);
  });
});
