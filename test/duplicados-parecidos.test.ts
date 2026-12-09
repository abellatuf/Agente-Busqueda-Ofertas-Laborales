import { describe, expect, it } from "vitest";
import type { Job } from "../src/job.ts";
import { claveAmplia } from "../src/pipeline/dedupe.ts";
import type { JobScore } from "../src/pipeline/scoring.ts";
import { estadoVacio, registrarOfertas, unirParecidasGuardadas } from "../src/state/store.ts";

const URL_DE: Record<string, string> = { himalayas: "https://himalayas.app/j/", linkedin: "https://www.linkedin.com/jobs/view/", weworkremotely: "https://weworkremotely.com/j/" };
const job = (id: string, source: string, title: string, company = "ASAPP", cambios: Partial<Job> = {}): Job => ({
  id, source, url: URL_DE[source] + id, title, company, locationRestrictions: [], publishedAt: "2026-12-01T00:00:00.000Z", ...cambios,
});

describe("HU-05 CA3 · duplicados entre fuentes con títulos parecidos", () => {
  it("la clave ignora el nivel, los paréntesis y los sufijos societarios, pero no el equipo", () => {
    const k = (title: string, company = "ASAPP") => claveAmplia({ title, company });
    expect(k("Senior Product Manager, Messaging Platform & AI Services")).toBe(k("Product Manager, Messaging Platform & AI Services"));
    expect(k("Growth Product Manager (Senior to Staff)")).toBe(k("Growth Product Manager"));
    expect(k("Sr. Product Manager - Semi Senior")).toBe(k("Product Manager"));
    expect(k("Platform Product Owner", "OneClick Data, Inc.")).toBe(k("Platform Product Owner", "OneClick Data"));
    expect(k("Product Manager - Market Data")).not.toBe(k("Product Manager - Derivatives"));
    expect(k("Product Manager")).not.toBe(k("Product Manager", "Otra"));
  });

  it("une la de otra fuente a la guardada, que conserva id, código, puntaje y envíos", () => {
    const e = estadoVacio();
    registrarOfertas(e, [job("h", "himalayas", "Senior Product Manager, Messaging", "ASAPP", { description: "texto" })]);
    Object.assign(e.jobs.h!, { codigo: 4, score: { score: 92 } as JobScore, enviado: { alerta: "2026-12-04T14:17:00.000Z" } });
    const alias = new Map<string, string>();
    const nuevas = registrarOfertas(e, [job("l", "linkedin", "Product Manager, Messaging")], new Date("2026-12-08T00:00:00Z"), alias);
    expect(nuevas).toEqual([]);
    expect(Object.keys(e.jobs)).toEqual(["h"]);
    expect(alias.get("l")).toBe("h");
    expect(e.jobs.h).toMatchObject({ codigo: 4, score: { score: 92 }, enviado: { alerta: "2026-12-04T14:17:00.000Z" }, lastSeenAt: "2026-12-08T00:00:00.000Z" });
    expect(e.jobs.h!.job).toMatchObject({ id: "h", description: "texto", alsoAt: ["https://www.linkedin.com/jobs/view/l"] });
    // Al día siguiente vuelve la misma de LinkedIn: no se duplica el link.
    registrarOfertas(e, [job("l", "linkedin", "Product Manager, Messaging")]);
    expect(e.jobs.h!.job.alsoAt).toHaveLength(1);
  });

  it("dentro de una misma fuente no une: son dos publicaciones", () => {
    const e = estadoVacio();
    registrarOfertas(e, [job("a", "linkedin", "Senior Product Manager", "Velozient"), job("b", "linkedin", "Product Manager", "Velozient")]);
    expect(Object.keys(e.jobs).sort()).toEqual(["a", "b"]);
    // Ni con una que ya trae un link de esa fuente en "también en".
    const e2 = estadoVacio();
    registrarOfertas(e2, [job("h", "himalayas", "Senior Product Manager", "Velozient"), job("l1", "linkedin", "Product Manager", "Velozient"), job("l2", "linkedin", "Sr Product Manager", "Velozient")]);
    expect(Object.keys(e2.jobs).sort()).toEqual(["h", "l2"]);
  });

  it("une una vez los pares guardados antes de la regla y conserva la que ya salió por email", () => {
    const e = estadoVacio();
    registrarOfertas(e, [job("h", "himalayas", "Senior Product Manager, Messaging", "ASAPP", { description: "texto" })]);
    e.jobs.h!.enviado = { alerta: "2026-12-04T14:17:00.000Z" };
    e.jobs.l = { job: job("l", "linkedin", "Product Manager, Messaging"), firstSeenAt: "2026-12-08T00:00:00.000Z", lastSeenAt: "2026-12-08T00:00:00.000Z", seguimiento: [{ etapa: "descarto", fecha: "2026-12-09T00:00:00.000Z" }] };
    e.jobs.v1 = { job: job("v1", "linkedin", "Senior Product Manager", "Velozient"), firstSeenAt: "x", lastSeenAt: "x" };
    e.jobs.v2 = { job: job("v2", "linkedin", "Product Manager", "Velozient"), firstSeenAt: "x", lastSeenAt: "x" };
    expect(unirParecidasGuardadas(e)).toBe(1);
    expect(Object.keys(e.jobs).sort()).toEqual(["h", "v1", "v2"]);
    expect(e.jobs.h!.job.alsoAt).toEqual(["https://www.linkedin.com/jobs/view/l"]);
    expect(e.jobs.h!.seguimiento).toEqual([{ etapa: "descarto", fecha: "2026-12-09T00:00:00.000Z" }]);
    expect(unirParecidasGuardadas(e)).toBe(0);
  });
});
