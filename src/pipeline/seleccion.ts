/**
 * H6 · Qué ofertas van en cada email (HU-09, HU-10), a partir del estado guardado.
 * Solo entran las que pasan los filtros duros y tienen puntaje; cada una sale una sola vez por tipo de email.
 */
import { criterios } from "../../config/criterios.ts";
import type { OfertaParaEmail } from "../email/templates.ts";
import type { Estado, OfertaGuardada } from "../state/store.ts";

export const MAXIMO_EN_RESUMEN = 10;
const DIA = 24 * 60 * 60 * 1000;

const paraEmail = (o: OfertaGuardada): OfertaParaEmail => ({ job: o.job, score: o.score!, advertencias: o.filtro?.advertencias ?? [] });
const puntuadas = (e: Estado) => Object.values(e.jobs).filter((o) => o.filtro?.pasa && o.score);
const porScore = (a: OfertaGuardada, b: OfertaGuardada) => b.score!.score - a.score!.score || a.firstSeenAt.localeCompare(b.firstSeenAt);

/**
 * HU-09 CA1: hasta 10 con score ≥ 70, ordenadas por score, que no salieron en un resumen anterior
 * y, si no son de LinkedIn, aparecieron en la fuente en la última semana. Las de LinkedIn no tienen límite de días
 * (decisión de Abel del 2026-12-02): el email muestra la fecha de la alerta y avisa si es vieja.
 */
export function ofertasDelResumen(estado: Estado, ahora = new Date()): OfertaParaEmail[] {
  const desde = ahora.getTime() - 7 * DIA;
  return puntuadas(estado)
    .filter((o) => o.score!.score >= criterios.umbrales.resumenSemanal && !o.enviado?.resumen && (o.job.source === "linkedin" || Date.parse(o.lastSeenAt) >= desde))
    .sort(porScore)
    .slice(0, MAXIMO_EN_RESUMEN)
    .map(paraEmail);
}

/** HU-10 CA1: score ≥ 90, no preliminar y sin alerta enviada. CA2: igual quedan para el resumen. */
export function ofertasParaAlertar(estado: Estado): OfertaParaEmail[] {
  return puntuadas(estado)
    .filter((o) => o.score!.score >= criterios.umbrales.alertaInmediata && !o.score!.preliminary && !o.enviado?.alerta)
    .sort(porScore)
    .map(paraEmail);
}

/** Para el email de prueba: las mejores puntuadas, aunque no lleguen al umbral o ya se hayan enviado. */
export function mejoresPuntuadas(estado: Estado, cuantas = MAXIMO_EN_RESUMEN): OfertaParaEmail[] {
  return puntuadas(estado).sort(porScore).slice(0, cuantas).map(paraEmail);
}

export function marcarEnviadas(estado: Estado, ofertas: OfertaParaEmail[], tipo: "resumen" | "alerta", ahora = new Date()): void {
  for (const o of ofertas) {
    const g = estado.jobs[o.job.id];
    if (g) g.enviado = { ...g.enviado, [tipo]: ahora.toISOString() };
  }
}
