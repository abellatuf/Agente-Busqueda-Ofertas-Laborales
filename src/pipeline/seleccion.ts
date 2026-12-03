/**
 * H6 · Qué ofertas van en cada email (HU-09, HU-10), a partir del estado guardado.
 * Solo entran las que pasan los filtros duros y tienen puntaje; cada una sale una sola vez por tipo de email.
 */
import { criterios } from "../../config/criterios.ts";
import type { OfertaParaEmail } from "../email/templates.ts";
import { nombreFuente } from "../fuentes.ts";
import type { Estado, OfertaGuardada } from "../state/store.ts";

export const MAXIMO_EN_RESUMEN = 10;
const DIA = 24 * 60 * 60 * 1000;

/** La fuente publicó un vencimiento y ya pasó: no va en ningún email (decisión de Abel del 2026-12-02). */
const vencida = (o: OfertaGuardada, ahora: Date) => o.job.expiresAt !== undefined && Date.parse(o.job.expiresAt) <= ahora.getTime();

/** Fuentes que publican su listado completo: si una oferta falta en la última lectura sin errores, puede haber cerrado. */
const LISTADO_COMPLETO = new Set(["himalayas", "remotive", "getonbrd"]);
const desaparecida = (o: OfertaGuardada, e: Estado) => {
  const ultima = e.ultimaLectura?.[o.job.source];
  return LISTADO_COMPLETO.has(o.job.source) && ultima !== undefined && Date.parse(o.lastSeenAt) < Date.parse(ultima);
};

/** Get on Board exige actualizar cada 24 h y sacar las ofertas que su API ya no devuelve (HU-04 CA1). */
export const fueraDeGetOnBrd = (o: OfertaGuardada, e: Estado, ahora: Date) =>
  o.job.source === "getonbrd" && (desaparecida(o, e) || ahora.getTime() - Date.parse(o.lastSeenAt) > DIA);

/** Es un indicio, no una prueba (la búsqueda de Himalayas tiene un tope de páginas): se avisa, no se excluye. */
const avisoDesaparecida = (o: OfertaGuardada, e: Estado): string[] =>
  desaparecida(o, e) ? [`ya no aparece en el listado de ${nombreFuente(o.job.source)}: puede que haya cerrado, confirmá antes de aplicar`] : [];

const paraEmail = (e: Estado) => (o: OfertaGuardada): OfertaParaEmail => ({
  job: o.job,
  score: o.score!,
  advertencias: [...avisoDesaparecida(o, e), ...(o.filtro?.advertencias ?? [])],
});
const puntuadas = (e: Estado, ahora: Date) => Object.values(e.jobs).filter((o) => o.filtro?.pasa && o.score && !vencida(o, ahora) && !fueraDeGetOnBrd(o, e, ahora));
const porScore = (a: OfertaGuardada, b: OfertaGuardada) => b.score!.score - a.score!.score || a.firstSeenAt.localeCompare(b.firstSeenAt);

/** Siguen publicadas: vistas en la última semana. Las de LinkedIn llegan una sola vez por alerta, así que no tienen límite de días. */
const vigente = (o: OfertaGuardada, ahora: Date) => o.job.source === "linkedin" || Date.parse(o.lastSeenAt) >= ahora.getTime() - 7 * DIA;

/**
 * Cola de puntaje (RNF-05): sale del estado y no solo de lo leído hoy, para no perder lo que ayer quedó sin puntuar.
 * Una preliminar que ahora tiene descripción se vuelve a puntuar.
 */
export function colaDePuntaje(estado: Estado, ahora = new Date()): Array<{ job: OfertaGuardada["job"]; advertencias: string[] }> {
  return Object.values(estado.jobs)
    .filter((o) => o.filtro?.pasa && (!o.score || (o.score.preliminary && o.job.description)) && vigente(o, ahora) && !vencida(o, ahora) && !fueraDeGetOnBrd(o, estado, ahora))
    .map((o) => ({ job: o.job, advertencias: o.filtro!.advertencias }));
}

/**
 * HU-09 CA1: hasta 10 con score ≥ 70, ordenadas por score, que no salieron en un resumen anterior
 * y, si no son de LinkedIn, aparecieron en la fuente en la última semana. Las de LinkedIn no tienen límite de días
 * (decisión de Abel del 2026-12-02): el email muestra la fecha de la alerta y avisa si es vieja.
 */
export function ofertasDelResumen(estado: Estado, ahora = new Date()): OfertaParaEmail[] {
  return puntuadas(estado, ahora)
    .filter((o) => o.score!.score >= criterios.umbrales.resumenSemanal && !o.enviado?.resumen && vigente(o, ahora))
    .sort(porScore)
    .slice(0, MAXIMO_EN_RESUMEN)
    .map(paraEmail(estado));
}

/** HU-10 CA1: score ≥ 90, no preliminar y sin alerta enviada. CA2: igual quedan para el resumen. */
export function ofertasParaAlertar(estado: Estado, ahora = new Date()): OfertaParaEmail[] {
  return puntuadas(estado, ahora)
    .filter((o) => o.score!.score >= criterios.umbrales.alertaInmediata && !o.score!.preliminary && !o.enviado?.alerta)
    .sort(porScore)
    .map(paraEmail(estado));
}

/** Para el email de prueba: las mejores puntuadas, aunque no lleguen al umbral o ya se hayan enviado. */
export function mejoresPuntuadas(estado: Estado, ahora = new Date(), cuantas = MAXIMO_EN_RESUMEN): OfertaParaEmail[] {
  return puntuadas(estado, ahora).sort(porScore).slice(0, cuantas).map(paraEmail(estado));
}

export function marcarEnviadas(estado: Estado, ofertas: OfertaParaEmail[], tipo: "resumen" | "alerta", ahora = new Date()): void {
  for (const o of ofertas) {
    const g = estado.jobs[o.job.id];
    if (g) g.enviado = { ...g.enviado, [tipo]: ahora.toISOString() };
  }
}
