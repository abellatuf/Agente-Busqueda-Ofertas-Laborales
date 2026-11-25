/**
 * HU-05 CA1 · La misma oferta en dos fuentes aparece una sola vez (id = empresa + título normalizados).
 * Al unificar se conserva la versión más completa (la que trae descripción) y se completan
 * los campos que le falten con las otras; los links de las demás fuentes quedan en `alsoAt`.
 */
import type { Job } from "../job.ts";

function completitud(j: Job): number {
  return (j.description ? 10 : 0) + (j.salary ? 2 : 0) + (j.workplace ? 1 : 0) + (j.location ? 1 : 0);
}

function fusionar(base: Job, otra: Job): Job {
  const alsoAt = [...(base.alsoAt ?? [])];
  for (const url of [otra.url, ...(otra.alsoAt ?? [])]) {
    if (url !== base.url && !alsoAt.includes(url)) alsoAt.push(url);
  }
  return {
    ...base,
    description: base.description ?? otra.description,
    salary: base.salary ?? otra.salary,
    seniority: base.seniority ?? otra.seniority,
    location: base.location ?? otra.location,
    workplace: base.workplace ?? otra.workplace,
    timezoneRestrictions: base.timezoneRestrictions ?? otra.timezoneRestrictions,
    locationRestrictions: base.locationRestrictions.length ? base.locationRestrictions : otra.locationRestrictions,
    alsoAt: alsoAt.length ? alsoAt : undefined,
  };
}

export function unificar(ofertas: Job[]): Job[] {
  const porId = new Map<string, Job>();
  for (const job of ofertas) {
    const previa = porId.get(job.id);
    if (!previa) {
      porId.set(job.id, job);
    } else {
      const [base, otra] = completitud(job) > completitud(previa) ? [job, previa] : [previa, job];
      porId.set(job.id, fusionar(base, otra));
    }
  }
  return [...porId.values()];
}
