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

  /** HU-06 CA4: todo el horario exigido tiene que entrar en esta franja (hora local). */
  horario: {
    zonaHoraria: "America/Argentina/Buenos_Aires",
    desde: 8,
    hasta: 19,
    /** Una jornada que se pasa hasta esta cantidad de horas pasa con advertencia; más, se descarta. */
    toleranciaConAdvertencia: 1,
  },

  /** HU-06 CA3: roles excluidos cuando son el rol principal. */
  rolesExcluidos: [
    "project manager",
    "pmo",
    "delivery manager",
    "scrum master",
  ],

  /**
   * HU-06 · Familia de rol por título (texto normalizado: minúsculas, sin acentos ni signos).
   * Pasa si el título contiene algo de `incluye` y nada de `excluye`. El contenido real del rol
   * (producto vs. proyecto) lo evalúa el modelo en el H5.
   */
  familiaDeRol: {
    incluye: [
      "product manager",
      "product owner",
      "product analyst",
      "business analyst",
      "product lead",
      "lead product",
      "head of product",
      "director of product",
      "product director",
      "vp of product",
      "vp product",
      "vice president of product",
      "chief product officer",
      "product management",
      "product development manager",
      "product discovery",
      "product associate",
      "po",
      "director of products",
      "head of products",
      "vp products",
      "vice president products",
      "gerente de producto",
      "jefe de producto",
      "jefa de producto",
      "dueno de producto",
      "analista de producto",
      "analista de negocio",
      "lider de producto",
      "responsable de producto",
    ],
    excluye: [
      "product marketing",
      "product designer",
      "product design",
      "product support",
      "product engineer",
      "product specialist",
      "product control",
      "product operations",
    ],
  },

  /** HU-07: roles secundarios. Pasan los filtros, pero puntúan menos que PM/PO. */
  rolesSecundarios: ["product analyst", "business analyst"],

  /**
   * HU-07: señales de preferencia (entrevista del 2026-11-25).
   * El modelo las aplica al puntuar; "tope" deja la oferta por debajo del umbral del resumen.
   */
  senales: {
    suman: [
      "AI Product Manager / Technical Product Manager",
      "startup o scale-up",
      "producto propio",
      "producto de usuario final",
      "APIs / plataformas (experiencia fuerte)",
      "fintech / finanzas corporativas",
      "contractor que respeta los feriados de Argentina",
    ],
    restan: [
      "rol secundario (Product Analyst / Business Analyst)",
      "consultora o staffing con cliente final",
      "corporación grande y burocrática (ej.: banco global multinacional)",
      "implementar o configurar un producto enlatado de terceros (Salesforce, SAP…): poco margen de mejora para un PM",
    ],
    advierten: [
      "guardias (on-call): mostrar la frecuencia",
      "viajes de más de 1 vez por mes",
      "Director / VP of Product",
    ],
    tope: [
      "trabajo regular los fines de semana",
    ],
  },

  /** HU-07: tope de score para las señales de "tope" (no llegan al resumen semanal). */
  scoreMaximoConTope: 40,

  /** HU-07: salario mínimo de referencia (bruto mensual). Por debajo no se descarta: solo advierte. */
  salarioMinimo: {
    USD: 2500,
    ARS: 4_700_000,
  },

  /**
   * HU-06 (decisiones del 2026-11-26), aplicadas como filtros duros en src/pipeline/hard-filters.ts:
   * se descartan las pasantías y el medio tiempo, y las ofertas que exigen un idioma que no sea inglés o español.
   * Un idioma "deseable" o "plus" no descarta.
   */
  jornada: "tiempo completo",
  idiomas: ["inglés", "español"],

  /** HU-03: búsquedas en las APIs públicas. */
  busquedas: ["Product Manager", "Product Owner"],
  /** HU-04: Get on Board busca en todo el texto y tiene muchas ofertas en español. */
  busquedasGetOnBrd: ["product manager", "product owner", "product analyst", "business analyst", "producto"],
} as const;

export type Criterios = typeof criterios;
