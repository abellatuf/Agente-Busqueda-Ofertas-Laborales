/**
 * Criterios de búsqueda aprobados en la Fase 2 (docs/02-vision-y-requisitos.md).
 * Cambiar algo acá es cambiar la spec: registrarlo en la bitácora del README.
 */
export const criterios = {
  /** HU-09 / HU-10 */
  umbrales: {
    resumenSemanal: 70,
    alertaInmediata: 90,
    maxOfertasEnResumen: 10,
  },

  /** HU-06 CA4: horario en el que Abel puede trabajar (hora local). */
  horario: {
    zonaHoraria: "America/Argentina/Buenos_Aires",
    desde: 8,
    hasta: 19,
    minHorasDeSolapamiento: 4,
  },

  /** HU-06 CA3: roles excluidos cuando son el rol principal. */
  rolesExcluidos: [
    "project manager",
    "pmo",
    "delivery manager",
    "scrum master",
  ],

  /** HU-06: familia de roles de producto (el título no alcanza: el contenido se valida en el scoring). */
  rolesDeProducto: [
    "product manager",
    "product owner",
    "product analyst",
    "technical product manager",
    "ai product manager",
    "group product manager",
  ],

  /** HU-07: salario mínimo de referencia (bruto mensual). Por debajo no se descarta: solo advierte. */
  salarioMinimo: {
    USD: 2500,
    ARS: 4_700_000,
  },

  /** HU-03: búsquedas en las APIs públicas. */
  busquedas: ["Product Manager", "Product Owner"],
} as const;

export type Criterios = typeof criterios;
