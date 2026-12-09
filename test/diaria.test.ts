import { describe, expect, it } from "vitest";
import { fuenteCaida, motivoDelLog } from "../src/email/templates.ts";
import type { Job } from "../src/job.ts";
import { depurar, fuentesCaidas, tocaResumen } from "../src/pipeline/diaria.ts";
import type { JobScore } from "../src/pipeline/scoring.ts";
import { colaDePuntaje } from "../src/pipeline/seleccion.ts";
import { estadoVacio, registrarOfertas, type Estado } from "../src/state/store.ts";

const ahora = new Date("2026-12-07T11:00:00Z"); // lunes
const hace = (dias: number) => new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000);
// Títulos distintos: si no, la regla de HU-05 CA3 une las de distintas fuentes.
const job = (id: string, cambios: Partial<Job> = {}): Job => ({
  id, source: "himalayas", url: `https://example.com/${id}`, title: `Product Manager ${id}`, company: "Empresa", description: "d",
  locationRestrictions: [], publishedAt: "2026-12-01T00:00:00.000Z", ...cambios,
});
const guardar = (e: Estado, j: Job, visto = ahora, pasa = true) => {
  registrarOfertas(e, [j], visto);
  e.jobs[j.id]!.filtro = { pasa, descartes: [], advertencias: ["aviso"] };
  return e.jobs[j.id]!;
};
const puntaje = (preliminary: boolean) => ({ score: 80, preliminary }) as JobScore;

describe("cuándo toca el resumen semanal", () => {
  const toca = (dia: string, ultimoResumen?: string) => tocaResumen({ ...estadoVacio(), ultimoResumen }, new Date(dia));

  it("los lunes, una sola vez", () => {
    expect(toca("2026-12-07T11:00:00Z", "2026-11-30")).toBe(true);
    expect(toca("2026-12-07T15:00:00Z", "2026-12-07")).toBe(false);
    expect(toca("2026-12-10T11:00:00Z", "2026-12-07")).toBe(false);
    expect(toca("2026-12-13T11:00:00Z", "2026-12-07")).toBe(false); // domingo
  });
  it("si el lunes falló, sale en la corrida siguiente", () => {
    expect(toca("2026-12-08T11:00:00Z", "2026-11-30")).toBe(true);
    expect(toca("2026-12-14T11:00:00Z", "2026-12-08")).toBe(true);
  });
  it("sin resúmenes previos espera al lunes", () => {
    expect(toca("2026-12-04T11:00:00Z")).toBe(false);
    expect(toca("2026-12-07T11:00:00Z")).toBe(true);
  });
  it("cuenta el día en hora argentina", () => {
    expect(toca("2026-12-07T02:00:00Z", "2026-11-30")).toBe(false); // domingo 23:00 en Argentina
  });
});

describe("cola de puntaje", () => {
  it("incluye lo que quedó sin puntuar en otra corrida, aunque hoy no se haya leído (RNF-05)", () => {
    const e = estadoVacio();
    guardar(e, job("ayer", { source: "linkedin", description: undefined }), hace(10));
    guardar(e, job("hoy"));
    guardar(e, job("vieja"), hace(8));
    guardar(e, job("vencida", { expiresAt: hace(1).toISOString() }));
    guardar(e, job("descartada"), ahora, false);
    guardar(e, job("puntuada")).score = puntaje(false);
    expect(colaDePuntaje(e, ahora).map((o) => o.job.id)).toEqual(["ayer", "hoy"]);
    expect(colaDePuntaje(e, ahora)[0]!.advertencias).toEqual(["aviso"]);
  });
  it("vuelve a puntuar una preliminar solo cuando aparece la descripción", () => {
    const e = estadoVacio();
    guardar(e, job("a", { source: "linkedin", description: undefined })).score = puntaje(true);
    expect(colaDePuntaje(e, ahora)).toEqual([]);
    guardar(e, job("a"));
    expect(colaDePuntaje(e, ahora)).toHaveLength(1);
  });
});

describe("qué se guarda", () => {
  it("si otra fuente trae la oferta sin descripción, se conserva la versión completa con los dos links", () => {
    const e = estadoVacio();
    guardar(e, job("a"), hace(1));
    guardar(e, job("a", { source: "linkedin", url: "https://linkedin.com/x", description: undefined }));
    expect(e.jobs.a!.job).toMatchObject({ source: "himalayas", description: "d", alsoAt: ["https://linkedin.com/x"] });
    // Vencida o de Get on Board: vale la nueva.
    for (const cambios of [{ expiresAt: hace(0.5).toISOString() }, { source: "getonbrd" }]) {
      const otro = estadoVacio();
      guardar(otro, job("a", cambios), hace(1));
      guardar(otro, job("a", { source: "linkedin", description: undefined }));
      expect(otro.jobs.a!.job).toMatchObject({ source: "linkedin", description: undefined });
    }
  });
  it("depura Get on Board y las descripciones viejas", () => {
    const e = estadoVacio();
    guardar(e, job("gob-sigue", { source: "getonbrd" }));
    guardar(e, job("gob-cerrada", { source: "getonbrd" }), hace(2));
    guardar(e, job("gob-enviada", { source: "getonbrd" }), hace(2)).enviado = { alerta: "x" };
    guardar(e, job("vieja"), hace(31));
    guardar(e, job("reciente"), hace(29));
    depurar(e, ahora);
    expect(Object.keys(e.jobs)).toEqual(["gob-sigue", "gob-enviada", "vieja", "reciente"]);
    expect(Object.values(e.jobs).map((o) => o.job.description)).toEqual(["d", undefined, undefined, "d"]);
  });
});

describe("avisos de falla", () => {
  it("avisa una fuente caída el tercer día y no los demás", () => {
    const caidas = (dias: number) => fuentesCaidas({ ...estadoVacio(), fallandoDesde: { linkedin: hace(dias).toISOString() } }, ahora);
    expect([0, 1, 2, 2.97, 3.03, 4, 10].map((d) => caidas(d).length)).toEqual([0, 0, 0, 1, 1, 0, 0]);
    expect(fuenteCaida("linkedin", "https://github.com/x").texto).toContain("LinkedIn no se lee bien hace 3 días");
  });
  it("toma del log solo las líneas de error", () => {
    expect(motivoDelLog("himalayas: 180 ofertas\n❌ linkedin: sin acceso\nError: x\n     ⚠️ híbrido")).toBe("❌ linkedin: sin acceso\nError: x");
    expect(motivoDelLog("fatal: sin conexión")).toBe("fatal: sin conexión");
    expect(motivoDelLog("")).toMatch(/Sin detalle/);
  });
});
