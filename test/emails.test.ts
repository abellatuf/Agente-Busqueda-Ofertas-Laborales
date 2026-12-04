import { describe, expect, it } from "vitest";
import { alertaInmediata, alertasDelDia, antiguedad, errorDeCorrida, minutosDeLectura, resumenSemanal, type OfertaParaEmail } from "../src/email/templates.ts";
import type { Job } from "../src/job.ts";
import type { JobScore } from "../src/pipeline/scoring.ts";
import { marcarEnviadas, mejoresPuntuadas, ofertasDelResumen, ofertasParaAlertar } from "../src/pipeline/seleccion.ts";
import { cargarEstado, type Estado } from "../src/state/store.ts";

const ahora = new Date("2026-11-30T11:00:00Z");

const job = (id: string, cambios: Partial<Job> = {}): Job => ({
  id,
  source: "himalayas",
  url: `https://example.com/${id}`,
  title: `Product Manager ${id}`,
  company: "Empresa",
  description: "Discovery y OKRs.",
  locationRestrictions: ["Argentina"],
  publishedAt: "2026-11-28T00:00:00.000Z",
  ...cambios,
});

const score = (jobId: string, n: number, cambios: Partial<JobScore> = {}): JobScore => ({
  jobId,
  score: n,
  preliminary: false,
  roleType: "product",
  productCultureSignals: ["discovery"],
  redFlags: [],
  seniorityFit: "fit",
  topes: [],
  whyApply: "Encaja con tu experiencia en fintech.",
  evaluadoPor: "gemini/x",
  evaluadoEn: "2026-11-28T00:00:00.000Z",
  ...cambios,
});

function estado(ofertas: Array<{ id: string; n?: number; pasa?: boolean; visto?: string; cambios?: Partial<JobScore> }>): Estado {
  const e: Estado = { version: 1, jobs: {} };
  for (const o of ofertas) {
    e.jobs[o.id] = {
      job: job(o.id),
      firstSeenAt: "2026-11-28T11:00:00.000Z",
      lastSeenAt: o.visto ?? "2026-11-29T11:00:00.000Z",
      filtro: { pasa: o.pasa ?? true, descartes: [], advertencias: [] },
      ...(o.n === undefined ? {} : { score: score(o.id, o.n, o.cambios) }),
    };
  }
  return e;
}

const oferta = (id: string, n: number, cambios: Partial<JobScore> = {}, advertencias: string[] = []): OfertaParaEmail => ({ job: job(id), score: score(id, n, cambios), advertencias });

describe("qué ofertas van en cada email", () => {
  it("resumen: hasta 10 con score ≥ 70, que pasan el filtro, ordenadas, vistas en la última semana (HU-09 CA1)", () => {
    const e = estado([
      ...Array.from({ length: 12 }, (_, i) => ({ id: `a${i}`, n: 70 + i })),
      { id: "baja", n: 69 },
      { id: "descartada", n: 95, pasa: false },
      { id: "en-cola" },
      { id: "vieja", n: 99, visto: "2026-11-10T11:00:00.000Z" },
    ]);
    const r = ofertasDelResumen(e, ahora);
    expect(r).toHaveLength(10);
    expect(r.map((o) => o.score.score)).toEqual([81, 80, 79, 78, 77, 76, 75, 74, 73, 72]);
  });

  it("las de LinkedIn no tienen límite de días: se avisa la antigüedad en lugar de excluirlas", () => {
    const e = estado([{ id: "li", n: 80, visto: "2026-11-10T11:00:00.000Z" }]);
    expect(ofertasDelResumen(e, ahora)).toEqual([]);
    e.jobs.li!.job.source = "linkedin";
    expect(ofertasDelResumen(e, ahora).map((o) => o.job.id)).toEqual(["li"]);
  });

  it("las vencidas no van en ningún email (HU-09 CA6)", () => {
    const e = estado([{ id: "vencida", n: 95 }, { id: "vigente", n: 94 }, { id: "sin-fecha", n: 93 }]);
    e.jobs.vencida!.job.expiresAt = "2026-11-30T10:59:00.000Z";
    e.jobs.vigente!.job.expiresAt = "2026-11-30T11:01:00.000Z";
    for (const elegir of [ofertasDelResumen, ofertasParaAlertar, mejoresPuntuadas]) {
      expect(elegir(e, ahora).map((o) => o.job.id)).toEqual(["vigente", "sin-fecha"]);
    }
  });

  it("avisa si ya no aparece en la última lectura de Himalayas, sin excluirla (HU-09 CA6)", () => {
    const e = estado([{ id: "sigue", n: 92, visto: "2026-11-30T10:00:00.000Z" }, { id: "falta", n: 91 }, { id: "li", n: 90 }]);
    e.jobs.li!.job.source = "linkedin";
    const avisadas = () => ofertasDelResumen(e, ahora).filter((o) => o.advertencias.join().includes("ya no aparece")).map((o) => o.job.id);
    expect(avisadas()).toEqual([]); // sin una lectura registrada no se puede saber
    e.ultimaLectura = { himalayas: "2026-11-30T10:00:00.000Z", linkedin: "2026-11-30T10:00:00.000Z" };
    expect(avisadas()).toEqual(["falta"]);
    expect(ofertasDelResumen(e, ahora)).toHaveLength(3);
    expect(resumenSemanal(ofertasDelResumen(e, ahora), { ahora })!.html).toContain("ya no aparece en el listado de Himalayas");
  });

  it("Get on Board: salen las que su API ya no devuelve y las que no se actualizan hace más de 24 h (HU-04 CA1)", () => {
    const e = estado([{ id: "sigue", n: 92, visto: "2026-11-30T10:00:00.000Z" }, { id: "falta", n: 91, visto: "2026-11-29T20:00:00.000Z" }, { id: "atrasada", n: 90, visto: "2026-11-29T10:00:00.000Z" }]);
    for (const o of Object.values(e.jobs)) o.job.source = "getonbrd";
    expect(ofertasDelResumen(e, ahora).map((o) => o.job.id)).toEqual(["sigue", "falta"]); // sin lectura registrada, solo cuenta el plazo
    e.ultimaLectura = { getonbrd: "2026-11-30T10:00:00.000Z" };
    expect(ofertasDelResumen(e, ahora).map((o) => o.job.id)).toEqual(["sigue"]);
  });

  it("una oferta que ya salió en un resumen no se repite", () => {
    const e = estado([{ id: "a", n: 80 }, { id: "b", n: 75 }]);
    marcarEnviadas(e, ofertasDelResumen(e, ahora).slice(0, 1), "resumen", ahora);
    expect(ofertasDelResumen(e, ahora).map((o) => o.job.id)).toEqual(["b"]);
  });

  it("alerta: score ≥ 90 y no preliminar, una sola vez; igual queda para el resumen (HU-10)", () => {
    const e = estado([{ id: "top", n: 93 }, { id: "prelim", n: 95, cambios: { preliminary: true } }, { id: "buena", n: 89 }]);
    const alertas = ofertasParaAlertar(e);
    expect(alertas.map((o) => o.job.id)).toEqual(["top"]);
    marcarEnviadas(e, alertas, "alerta", ahora);
    expect(ofertasParaAlertar(e)).toEqual([]);
    expect(ofertasDelResumen(e, ahora).map((o) => o.job.id)).toEqual(["prelim", "top", "buena"]);
  });
});

describe("plantillas", () => {
  it("resumen: muestra todo lo de HU-09 CA2 y avisa si el puntaje es preliminar", () => {
    const m = resumenSemanal(
      [oferta("a", 91, { productCultureSignals: ["OKRs"], redFlags: ["consultora"] }, ["horario: CST"]), oferta("b", 72, { preliminary: true })],
      { ahora },
    )!;
    expect(m.asunto).toBe("🗂️ 2 ofertas de Producto para aplicar · semana del 30/11");
    for (const parte of ["[91]", "Product Manager a — Empresa", "Himalayas", "✅ OKRs", "⚠️ consultora", "⚠️ horario: CST", "Por qué aplicar: Encaja", "https://example.com/a", "[72?]", "Puntaje preliminar"]) {
      expect(m.texto).toContain(parte);
    }
    expect(m.html).toContain('href="https://example.com/a"');
  });

  it("muestra la antigüedad y avisa si la alerta de LinkedIn es vieja (HU-09 CA5)", () => {
    const de = (source: string, publishedAt: string) => antiguedad(job("a", { source, publishedAt }), ahora);
    expect(de("linkedin", "2026-11-26T11:00:00Z")).toBe("📅 Alerta del 26/11, hace 4 días. Confirmá que siga abierta.");
    expect(de("linkedin", "2026-11-20T11:00:00Z")).toBe("⚠️ Alerta del 20/11, hace 10 días: puede que ya no acepte solicitudes. Confirmá que siga abierta.");
    expect(de("himalayas", "2026-11-20T11:00:00Z")).toBe("📅 Publicada el 20/11, hace 10 días");
    expect(de("himalayas", new Date(0).toISOString())).toBeUndefined();
    const o = oferta("a", 95);
    o.job = { ...o.job, source: "linkedin", publishedAt: "2026-11-20T11:00:00Z" };
    for (const m of [resumenSemanal([o], { ahora })!, alertaInmediata(o, { ahora })]) {
      expect(m.texto).toContain("hace 10 días");
      expect(m.html).toContain("hace 10 días");
    }
  });

  it("sin ofertas no hay resumen (HU-09 CA3)", () => {
    expect(resumenSemanal([], { ahora })).toBeUndefined();
  });

  it("no repite un aviso que el modelo copió del filtro", () => {
    const m = resumenSemanal([oferta("a", 80, { redFlags: ["Horario: CST", "consultora"] }, ["horario: CST"])], { ahora })!;
    expect(m.texto.match(/horario: CST/gi)).toHaveLength(1);
  });

  it("escapa el HTML de la oferta y no acepta links que no sean http(s)", () => {
    const o = oferta("a", 95);
    o.job.title = '<img src=x onerror="alert(1)">';
    o.job.url = "javascript:alert(1)";
    const m = alertaInmediata(o);
    expect(m.html).not.toContain("<img");
    expect(m.html).toContain("&lt;img");
    expect(m.html).not.toContain("javascript:");
  });

  it("10 ofertas se leen en menos de 15 minutos (HU-09 CA4)", () => {
    const largas = Array.from({ length: 10 }, (_, i) => oferta(`o${i}`, 90 - i, { whyApply: "palabra ".repeat(60), productCultureSignals: ["a", "b", "c", "d"], redFlags: ["x", "y"] }));
    const m = resumenSemanal(largas, { ahora })!;
    expect(minutosDeLectura(m.texto)).toBeLessThanOrEqual(15);
    expect(m.texto).toMatch(/Lectura: ~\d+ min/);
  });

  it("alerta y prueba: asuntos claros", () => {
    expect(alertaInmediata(oferta("a", 96)).asunto).toBe("⭐ 96 · Product Manager a — Empresa");
    expect(alertaInmediata(oferta("a", 96), { prueba: true }).asunto).toMatch(/^\[Prueba\] ⭐/);
    expect(resumenSemanal([oferta("a", 80)], { ahora, prueba: true })!.asunto).toMatch(/^\[Prueba\] 🗂️ 1 oferta /);
  });

  it("alertas del día: un solo email, agrupadas por empresa, la mejor empresa primero", () => {
    const de = (id: string, n: number, company: string) => {
      const o = oferta(id, n);
      o.job.company = company;
      return o;
    };
    const m = alertasDelDia([de("m", 90, "Alpaca"), de("a", 92, "ASAPP"), de("t", 91, "Alpaca "), de("j", 90, "Jeeves"), de("c", 90, "CookUnity")], { ahora })!;
    expect(m.asunto).toBe("⭐ 5 ofertas excelentes hoy · ASAPP, Alpaca, Jeeves y 1 más");
    expect(m.texto).toContain("== Alpaca · 2 ofertas ==");
    expect(m.texto.indexOf("[92]")).toBeLessThan(m.texto.indexOf("[91]"));
    expect(m.texto.indexOf("[91]")).toBeLessThan(m.texto.indexOf("Product Manager m"));
    expect(m.html.match(/<h2/g)).toHaveLength(4);
    expect(alertasDelDia([de("a", 95, "ASAPP")], { ahora })!.asunto).toBe("⭐ 95 · Product Manager a — ASAPP"); // una sola: el formato de siempre
    expect(alertasDelDia([], { ahora })).toBeUndefined();
  });

  it("error: motivo y link a la corrida (HU-11 CA2)", () => {
    const m = errorDeCorrida({ motivo: "Ningún modelo pudo responder", urlCorrida: "https://github.com/o/r/actions/runs/1" });
    expect(m.asunto).toBe("❌ El agente de ofertas falló");
    expect(m.texto).toContain("Motivo: Ningún modelo pudo responder");
    expect(m.html).toContain('href="https://github.com/o/r/actions/runs/1"');
  });

  it("el estado de ejemplo de --preview --ejemplo arma un resumen y una alerta", async () => {
    const e = await cargarEstado(new URL("./fixtures/estado-ejemplo.json", import.meta.url));
    const r = ofertasDelResumen(e, new Date("2026-11-27T12:00:00Z"));
    expect(r.map((o) => o.score.score)).toEqual([96, 95, 88, 84, 78, 72]);
    expect(ofertasParaAlertar(e).map((o) => o.score.score)).toEqual([96, 95]);
  });
});
