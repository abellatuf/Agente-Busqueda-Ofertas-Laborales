/**
 * HU-06 · Filtros duros: código determinístico, sin modelo (CA5).
 * Cada descarte guarda su motivo y cada advertencia su texto, para poder auditarlos (RNF-06).
 *
 * Criterio general: descartar solo ante evidencia clara. Lo dudoso pasa con advertencia
 * y lo decide el modelo (H5) o Abel.
 */
import { criterios } from "../../config/criterios.ts";
import { normalizar, type Job } from "../job.ts";

export interface ResultadoFiltro {
  pasa: boolean;
  /** Motivos de descarte (si hay al menos uno, la oferta no pasa). */
  descartes: string[];
  advertencias: string[];
}

/** La oración (o línea) de `texto` que contiene la posición `i`. */
export function oracionDe(texto: string, i = 0): string {
  const ini = Math.max(texto.lastIndexOf(".", i - 1), texto.lastIndexOf("\n", i - 1)) + 1;
  const fines = [texto.indexOf(".", i), texto.indexOf("\n", i)].filter((p) => p >= 0);
  return texto.slice(ini, fines.length ? Math.min(...fines) : texto.length);
}

/** Preferencias u ocasionales: no son exigencias, así que advierten en lugar de descartar. */
const BLANDA =
  /\b(?:prefer\w*|priorit\w*|ideally|nice to have|a plus|bonus|if needed|when needed|as needed|occasional\w*|from time to time|si es necesario|cuando sea necesario|ocasional\w*|deseable|preferente\w*)\b/i;
export const esBlanda = (oracion: string) => BLANDA.test(oracion);

// ─── Familia de rol (CA3) ────────────────────────────────────────────────────

function contieneFrase(texto: string, frase: string): boolean {
  return ` ${texto} `.includes(` ${frase} `);
}

/** "Jefe(a) de Producto", "Dueño/a de Producto" → "Jefe de Producto", "Dueño de Producto". */
const sinDobleGenero = (titulo: string) => titulo.replace(/(?<=\p{L}{3})(?:\s*\((?:a|o|as|os)\)|\/(?:a|o|as|os)(?!\p{L}))/giu, "");

export function revisarRol(job: Job, r: ResultadoFiltro): void {
  const titulo = normalizar(sinDobleGenero(job.title));
  const esProducto =
    criterios.familiaDeRol.incluye.some((f) => contieneFrase(titulo, f)) &&
    !criterios.familiaDeRol.excluye.some((f) => contieneFrase(titulo, f));
  const excluido = criterios.rolesExcluidos.find((f) => contieneFrase(titulo, f));

  if (excluido && !esProducto) r.descartes.push(`rol excluido: "${job.title}" es de ${excluido}`);
  else if (excluido) r.advertencias.push(`título mixto: incluye "${excluido}"`);
  else if (!esProducto) r.descartes.push(`no es un rol de producto (título: "${job.title}")`);
}

// ─── Jornada: solo tiempo completo (decisión del 2026-11-26) ─────────────────

const PASANTIA = /\b(?:intern|internship|pasant[ií]a|pasante|becari[oa])\b/i;
const MEDIO_TIEMPO_TITULO = /\b(?:part[- ]?time|medio tiempo|media jornada|jornada parcial)\b/i;
const MEDIO_TIEMPO_DESCRIPCION =
  /\b(?:(?:this|the)\s+(?:is\s+an?\s+)?(?:role|position|job)\s+is\s+part[- ]?time|part[- ]?time\s+(?:role|position|job|contract)|(?:puesto|trabajo|posici[oó]n)\s+(?:de\s+)?(?:medio tiempo|media jornada|jornada parcial))\b/i;

export function revisarJornada(job: Job, r: ResultadoFiltro): void {
  if (PASANTIA.test(job.title)) r.descartes.push(`pasantía: buscás un puesto de tiempo completo (título: "${job.title}")`);
  else if (MEDIO_TIEMPO_TITULO.test(job.title) || MEDIO_TIEMPO_DESCRIPCION.test(job.description ?? "")) {
    r.descartes.push("medio tiempo: buscás un puesto de tiempo completo");
  }
}

// ─── Idiomas: solo inglés y español (decisión del 2026-11-26) ────────────────

/** Idiomas que Abel no habla, con sus nombres en inglés, español y portugués. */
const IDIOMAS: Record<string, string> = {
  portugués: "portuguese|portugu[eéê]s|portuguesa",
  ruso: "russian|ruso|rusa",
  alemán: "german|alem[aã]n",
  francés: "french|franc[eéê]s|francesa",
  italiano: "italian|italiano",
  japonés: "japanese|japon[eéê]s",
  chino: "chinese|mandarin|cantonese|chino",
  coreano: "korean|coreano",
  neerlandés: "dutch|neerland[eé]s",
  árabe: "arabic|[aá]rabe",
  hebreo: "hebrew|hebreo",
  turco: "turkish|turco",
  ucraniano: "ukrainian|ucraniano",
};
const EXIGE_IDIOMA =
  "fluent|fluency|fluently|native|proficien\\w*|advanced|business[- ]level|required|mandatory|must|essential|excluyente|fluid[oa]|avanzad[oa]|nativ[oa]|indispensable|obligatori[oa]|requisito|fluente";
/** "Portuguese-speaking clients", "Brazilian market": habla del mercado, no pide el idioma. */
const NO_ES_EXIGENCIA = /^\s*-?\s*(?:speaking|market|clients?|customers?|teams?|users?|region)\b/i;
/** "Spanish and/or Portuguese", "English or German": alcanza con el idioma que sí habla. */
const HABLA = "english|spanish|ingl[eé]s|espa[nñ]ol|espanhol";
const CONECTOR = "\\s*(?:and\\/or|y\\/o|e\\/ou|or|o|ou|\\/)\\s*";
/** "Inglés avanzado o portugués": el nivel puede ir en el medio. Acá no vale la barra: "inglés avanzado / portugués avanzado" suele ser una lista. */
const NIVEL = "(?:\\s*\\(?(?:avanzad[oa]|intermedi[oa]|fluid[oa]|nativ[oa]|fluente|advanced|fluent|native|[abc][12])\\b\\)?)?";
const O = "\\s+(?:and\\/or|y\\/o|e\\/ou|or|o|ou)\\s+(?:(?:advanced|fluent|native)\\s+)?";
const esAlternativa = (oracion: string, nombres: string) =>
  new RegExp(`\\b(?:${HABLA})${NIVEL}${O}(?:${nombres})(?!\\p{L})|(?<!\\p{L})(?:${nombres})${NIVEL}${O}(?:${HABLA})(?!\\p{L})`, "iu").test(oracion) ||
  new RegExp(`\\b(?:${HABLA})${CONECTOR}(?:${nombres})\\b|\\b(?:${nombres})${CONECTOR}(?:${HABLA})\\b`, "i").test(oracion);

export function revisarIdiomas(job: Job, r: ResultadoFiltro): void {
  const d = job.description ?? "";
  for (const [idioma, nombres] of Object.entries(IDIOMAS)) {
    const nombre = new RegExp(`\\b(?:${nombres})\\b`, "i");
    if (nombre.test(job.title)) {
      r.descartes.push(`pide ${idioma} (título: "${job.title}"): solo hablás inglés y español`);
      continue;
    }
    const cerca = new RegExp(
      `\\b(?:${EXIGE_IDIOMA})\\b[^.;:\\n]{0,30}?\\b(?:${nombres})\\b|\\b(?:${nombres})\\b[^.;:\\n]{0,25}?\\b(?:${EXIGE_IDIOMA})\\b`,
      "gi",
    );
    for (const m of d.matchAll(cerca)) {
      const n = m[0].match(nombre)!;
      const despues = d.slice(m.index + n.index! + n[0].length);
      if (NO_ES_EXIGENCIA.test(despues)) continue;
      if (esAlternativa(oracionDe(d, m.index), nombres)) continue;
      if (esBlanda(oracionDe(d, m.index))) continue; // "Portuguese is a plus": neutro
      r.descartes.push(`pide ${idioma} excluyente ("${m[0].trim()}"): solo hablás inglés y español`);
      break;
    }
  }
}

// ─── Modalidad (CA1, CA6) ────────────────────────────────────────────────────

const DIAS_FIJOS =
  /\b(\d|one|two|three|four|five|uno|dos|tres|cuatro|cinco)\s*(?:\+\s*)?(?:days?|d[ií]as?)\s*(?:a|per|each|every|por|a la|por la)?\s*(?:week|semana)[^.]{0,40}?\b(?:in|at|from|en|desde)\s+(?:the|our|la|nuestra|nuestras)?\s*(?:office|oficinas?|hq|headquarters)/i;
const PRESENCIAL =
  /\b(?:100\s*%\s*(?:on[- ]?site|presencial|in[- ]office)|fully\s+on[- ]?site|(?:this|the)\s+(?:is\s+an?\s+)?(?:role|position|job)\s+is\s+(?:fully\s+)?on[- ]?site|on[- ]?site\s+(?:role|position)|modalidad\s+presencial|trabajo\s+presencial|puesto\s+presencial)\b/i;
const HIBRIDO = /\b(?:hybrid|h[ií]brid[oa])\b/i;

export function revisarModalidad(job: Job, r: ResultadoFiltro): void {
  const d = job.description ?? "";
  const etiqueta = job.workplace;

  let segunDescripcion: Job["workplace"];
  if (DIAS_FIJOS.test(d)) {
    r.descartes.push("híbrido con días fijos de oficina (según la descripción)");
    segunDescripcion = "hibrido";
  } else if (PRESENCIAL.test(d)) {
    r.descartes.push("presencial (según la descripción)");
    segunDescripcion = "presencial";
  } else if (HIBRIDO.test(d)) {
    r.advertencias.push("híbrido: confirmar si admite 100% remoto desde Tandil");
    segunDescripcion = "hibrido";
  }

  if (segunDescripcion && etiqueta === "remoto") {
    r.advertencias.push(`modalidad contradictoria: la publicación dice remoto, la descripción dice ${segunDescripcion === "hibrido" ? "híbrido" : "presencial"}`);
  }

  // Sin señales en la descripción (o sin descripción, como en LinkedIn), decide la etiqueta.
  if (!segunDescripcion) {
    if (etiqueta === "presencial") r.descartes.push("presencial (según la publicación)");
    else if (etiqueta === "hibrido") r.advertencias.push("híbrido: confirmar si admite 100% remoto desde Tandil");
    else if (!etiqueta && !job.description) r.advertencias.push("modalidad no publicada: confirmar si es remoto");
  }
}

// ─── Elegibilidad (CA2) ──────────────────────────────────────────────────────

export const LUGAR_OK = /argentin|buenos aires|latam|latin ?america|am[eé]rica latina|latinoam[eé]rica|south america|sudam[eé]rica|sur ?am[eé]rica|americas\b|anywhere|worldwide|todo el mundo|global/i;

/** Países o regiones que, si se exigen, dejan afuera a alguien que vive en Argentina. */
const LUGARES_AJENOS =
  /\b(?:the\s+)?(united states|u\.?s\.?a?\.?|us|canada|north america|united kingdom|uk|great britain|england|european union|eu|europe|emea|germany|spain|portugal|france|italy|netherlands|ireland|poland|israel|india|philippines|singapore|australia|new zealand|japan|mexico|brazil|brasil|colombia|chile|peru|uruguay|estados unidos|espa[nñ]a|europa|m[eé]xico|reino unido)\b/i;

const EXIGE_RESIDENCIA = [
  /\b(?:must|should|need to|needs to|required to|have to)\s+(?:be\s+)?(?:currently\s+)?(?:based|located|reside|residing|live|living)\s+(?:in|within)\s+([^.;:\n]{2,40})/gi,
  /\b(?:only\s+(?:open\s+to\s+)?(?:candidates|applicants|residents)\s+(?:based|located|residing|living)?\s*in)\s+([^.;:\n]{2,40})/gi,
  /\b(?:authori[sz]ed|authori[sz]ation|eligible|eligibility|legally\s+able|right)\s+to\s+work\s+in\s+([^.;:\n]{2,40})/gi,
  /\b(?:residir|residencia|vivir)\s+en\s+([^.;:\n]{2,40})/gi,
];
/**
 * Requisito suelto en una lista: "- Located in US or Europe". Solo advierte, porque la publicación puede aceptar Argentina.
 * Exige que la línea termine ahí, para no confundirlo con la empresa ("Based in London, we build…").
 */
const UBICACION_EN_LISTA =
  /(?:^|\n|\s[-–•*·])\s*(?:[-–•*·]\s*)?(?:currently\s+)?(?:located|based|residing)\s+in\s+([^.;:,\n]{2,40}?)(?=\s*(?:[.;\n]|$|\s[-–•*·]\s))/gi;
const SOLO_RESIDENTES = /\b(us|u\.s\.|usa|eu|uk|canada|canadian|european|american)[- ](?:based\s+)?(?:residents?|citizens?|candidates?)\s+only\b/i;
const CIUDADANIA_EEUU = /\b(?:us|u\.s\.)\s+(?:citizen(?:ship)?|work authori[sz]ation|green card|person)\b|\bsecurity clearance\b/i;

export function revisarElegibilidad(job: Job, r: ResultadoFiltro): void {
  const restricciones = job.locationRestrictions;
  if (restricciones.length > 0 && !restricciones.some((p) => LUGAR_OK.test(p))) {
    r.descartes.push(`solo para ${restricciones.slice(0, 3).join(", ")}${restricciones.length > 3 ? "…" : ""}`);
  }

  const tz = job.timezoneRestrictions;
  if (tz?.length && !tz.some((h) => h >= -4 && h <= -2)) {
    r.descartes.push(`husos aceptados (UTC${tz.slice(0, 4).map((h) => (h >= 0 ? `+${h}` : h)).join(", ")}…) no incluyen Argentina`);
  }

  const d = job.description ?? "";
  for (const patron of EXIGE_RESIDENCIA) {
    for (const m of d.matchAll(patron)) {
      const lugar = m[1]!;
      if (LUGAR_OK.test(lugar)) continue;
      const ajeno = lugar.match(LUGARES_AJENOS);
      if (!ajeno) continue;
      const cita = `"${m[0].trim().slice(0, 80)}"`;
      if (esBlanda(oracionDe(d, m.index))) {
        r.advertencias.push(`prefiere candidatos que puedan trabajar en ${ajeno[1]} (${cita}), no lo exige`);
        continue;
      }
      r.descartes.push(`exige estar o trabajar legalmente en ${ajeno[1]} (${cita})`);
      return;
    }
  }
  const solo = SOLO_RESIDENTES.exec(d);
  if (solo && !esBlanda(oracionDe(d, solo.index))) {
    r.descartes.push(`solo residentes de ${solo[1]} ("${solo[0]}")`);
    return;
  }
  const ciudadania = CIUDADANIA_EEUU.exec(d);
  if (ciudadania && !esBlanda(oracionDe(d, ciudadania.index))) {
    r.descartes.push(`exige ciudadanía o autorización de EE.UU. ("${ciudadania[0]}")`);
    return;
  }

  for (const m of d.matchAll(UBICACION_EN_LISTA)) {
    const lugar = m[1]!.trim();
    if (LUGAR_OK.test(lugar) || !LUGARES_AJENOS.test(lugar)) continue;
    r.advertencias.push(`la descripción pide estar en ${lugar}: confirmar si contrata desde Argentina`);
    break;
  }

  // LinkedIn: sin descripción, solo hay la ubicación publicada.
  if (job.location && !LUGAR_OK.test(job.location)) {
    if (job.workplace === "hibrido" || job.workplace === "presencial") {
      r.descartes.push(`${job.workplace === "hibrido" ? "híbrido" : "presencial"} fuera de Argentina (${job.location})`);
    } else {
      r.advertencias.push(`publicada para ${job.location}: confirmar si contrata desde Argentina`);
    }
  }
}

// ─── Horario (CA4) ───────────────────────────────────────────────────────────

const ZONAS: Array<[RegExp, string]> = [
  [/^(?:cet|cest|central europe(?:an)?(?: time)?)$/i, "Europe/Berlin"],
  [/^(?:eet|eest)$/i, "Europe/Athens"],
  [/^(?:et|est|edt|eastern(?: time)?|us eastern|new york)$/i, "America/New_York"],
  [/^(?:ct|cst|cdt|central(?: time)?|us central)$/i, "America/Chicago"],
  [/^(?:mt|mst|mdt|mountain(?: time)?|us mountain)$/i, "America/Denver"],
  [/^(?:pt|pst|pdt|pacific(?: time)?|us pacific)$/i, "America/Los_Angeles"],
  [/^(?:gmt|bst|uk(?: time)?|london)$/i, "Europe/London"],
  [/^(?:ist|india(?:n)?(?: time)?)$/i, "Asia/Kolkata"],
  [/^(?:art|argentina(?: time)?|buenos aires)$/i, "America/Argentina/Buenos_Aires"],
  [/^(?:brt|brasilia|bras[ií]lia)$/i, "America/Sao_Paulo"],
];
const TZ =
  "(?:utc|gmt)\\s*[+-−]\\s*\\d{1,2}(?::?\\d{2})?|cest|cet|eest|eet|edt|est|cdt|cst|mdt|mst|pdt|pst|bst|gmt|ist|art|brt|et|ct|mt|pt|uk time|london|new york|buenos aires|argentina|brasilia|bras[ií]lia|central europe(?:an)?(?: time)?|(?:us\\s+)?(?:eastern|central|mountain|pacific)(?: time)?|india(?:n)?(?: time)?";

/** Offset en horas respecto de UTC de una zona (IANA o "UTC±H") en una fecha. */
export function offsetDe(zona: string, fecha: Date): number | undefined {
  const fijo = zona.match(/^(?:utc|gmt)\s*([+-−])\s*(\d{1,2})(?::?(\d{2}))?$/i);
  if (fijo) return (fijo[1] === "+" ? 1 : -1) * (Number(fijo[2]) + Number(fijo[3] ?? 0) / 60);
  const iana = zona.includes("/") ? zona : ZONAS.find(([re]) => re.test(zona.trim()))?.[1];
  if (!iana) return undefined;
  const nombre = new Intl.DateTimeFormat("en-US", { timeZone: iana, timeZoneName: "shortOffset" })
    .formatToParts(fecha)
    .find((p) => p.type === "timeZoneName")!.value; // "GMT-5", "GMT+5:30", "GMT"
  const m = nombre.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  return m ? (m[1] === "+" ? 1 : -1) * (Number(m[2]) + Number(m[3] ?? 0) / 60) : 0;
}

function aHora24(h: number, sufijo?: string): number {
  const s = sufijo?.replace(/\./g, "").toLowerCase();
  if (s === "pm" && h < 12) return h + 12;
  if (s === "am" && h === 12) return 0;
  return h;
}

const fmt = (h: number) => {
  const n = ((h % 24) + 24) % 24;
  const hh = Math.floor(n);
  const mm = Math.round((n - hh) * 60);
  return mm ? `${hh}:${String(mm).padStart(2, "0")}` : `${hh}`;
};

const RANGO = new RegExp(
  `\\b(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?\\s*(?:-|–|—|to|a|hasta)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?\\s*\\(?\\s*(${TZ})\\b`,
  "gi",
);
const SOLAPAMIENTO_N = new RegExp(
  `\\b(\\d{1,2})\\s*\\+?\\s*(?:hours?|hrs?|horas?)\\s+(?:of\\s+)?(?:daily\\s+)?(?:overlap|overlapping|solapamiento|superposici[oó]n)\\s+(?:with|con)\\s+(?:the\\s+)?(?:el\\s+)?(?:horario\\s+(?:de\\s+)?)?(${TZ})\\b|\\b(?:overlap|solapamiento)\\s+of\\s+(\\d{1,2})\\s*\\+?\\s*(?:hours?|hrs?|horas?)\\s+(?:with\\s+)?(?:the\\s+)?(${TZ})\\b`,
  "gi",
);
const JORNADA_EN_ZONA = new RegExp(
  `\\b(?:work(?:ing)?|available|availability|aligned|align|match|during|within|trabajar|disponibilidad)\\b[^.\\n]{0,30}?\\b((?:${TZ})(?:\\s*(?:\\/|or|o|y|and)\\s*(?:${TZ}))*)\\s*(?:business\\s+|working\\s+|office\\s+|core\\s+)?(?:hours|time\\s*zone|timezone|schedule)\\b`,
  "gi",
);
const AMBIGUO =
  /\b(?:overlap|overlapping|solapamiento|superposici[oó]n)\b[^.\n]{0,60}?\b(?:hours|time\s*zones?|horario|business|est|pst|cet|et|pt|ct|mt|u\.s\.)\b/i;

export function revisarHorario(job: Job, r: ResultadoFiltro): void {
  const d = job.description ?? "";
  if (!d) return;
  const fecha = new Date(job.publishedAt);
  const { desde, hasta, toleranciaConAdvertencia: tol, zonaHoraria } = criterios.horario;
  const offAr = offsetDe(zonaHoraria, fecha) ?? -3;

  /** Exceso sobre 8–19 → nada, advertencia o descarte. Si la frase es ocasional o preferida, nunca descarta. */
  const decidir = (exceso: number, texto: string, blanda: boolean) => {
    if (exceso === 0) return;
    if (exceso <= tol) r.advertencias.push(`horario ${texto}: se pasa ${fmt(exceso)} h de 8–19`);
    else if (blanda) r.advertencias.push(`horario ${texto}: fuera de 8–19, pero es ocasional o preferido`);
    else r.descartes.push(`horario ${texto}: fuera de 8–19`);
  };

  // 1) Jornada explícita: "9am–5pm PST", "10-18 CET".
  for (const m of d.matchAll(RANGO)) {
    const off = offsetDe(m[7]!, fecha);
    if (off === undefined) continue;
    let ini = aHora24(Number(m[1]), m[3] ?? (m[6]?.toLowerCase().startsWith("a") ? "am" : undefined)) + Number(m[2] ?? 0) / 60;
    let fin = aHora24(Number(m[4]), m[6]) + Number(m[5] ?? 0) / 60;
    if (fin <= ini) fin += 12;
    if (fin - ini > 14 || fin - ini < 1) continue; // no parece un horario laboral
    ini += offAr - off;
    fin += offAr - off;
    decidir(Math.max(desde - ini, fin - hasta, 0), `${m[0].trim()} = ${fmt(ini)}–${fmt(fin)} hora Argentina`, esBlanda(oracionDe(d, m.index)));
    return;
  }

  // 2) N horas de solapamiento con una zona.
  for (const m of d.matchAll(SOLAPAMIENTO_N)) {
    const n = Number(m[1] ?? m[3]);
    const zona = (m[2] ?? m[4])!;
    const off = offsetDe(zona, fecha);
    if (off === undefined || !n) continue;
    const ini = 9 + offAr - off;
    const fin = 17 + offAr - off;
    const comun = Math.max(0, Math.min(fin, hasta) - Math.max(ini, desde));
    if (comun < n) {
      const texto = `pide ${n} h de solapamiento con ${zona.toUpperCase()}, pero dentro de 8–19 AR solo hay ${fmt(comun)} h`;
      if (esBlanda(oracionDe(d, m.index))) r.advertencias.push(`${texto} (es preferido u ocasional)`);
      else r.descartes.push(texto);
    }
    return;
  }

  // 3) "Trabajar en horario PST" (jornada completa en esa zona), salvo que hable de solapamiento.
  //    Si nombra varias zonas ("EST/MST"), vale la más conveniente.
  for (const m of d.matchAll(JORNADA_EN_ZONA)) {
    if (/overlap|solapamiento|superposici/i.test(m[0])) continue;
    const zonas = m[1]!.split(/\s*(?:\/|\bor\b|\bo\b|\by\b|\band\b)\s*/i).filter(Boolean);
    let mejor: { exceso: number; ini: number; fin: number } | undefined;
    for (const z of zonas) {
      const off = offsetDe(z, fecha);
      if (off === undefined) continue;
      const ini = 9 + offAr - off;
      const fin = 17 + offAr - off;
      const exceso = Math.max(desde - ini, fin - hasta, 0);
      if (!mejor || exceso < mejor.exceso) mejor = { exceso, ini, fin };
    }
    if (!mejor) continue;
    decidir(mejor.exceso, `"${m[0].trim()}" (9–17 = ${fmt(mejor.ini)}–${fmt(mejor.fin)} hora Argentina)`, esBlanda(oracionDe(d, m.index)));
    return;
  }

  // 4) Exigencia ambigua.
  if (AMBIGUO.test(d)) r.advertencias.push("confirmar horario: pide solapamiento sin decir cuántas horas");
}

// ─── Todo junto ──────────────────────────────────────────────────────────────

export function aplicarFiltrosDuros(job: Job): ResultadoFiltro {
  const r: ResultadoFiltro = { pasa: true, descartes: [], advertencias: [] };
  revisarRol(job, r);
  revisarJornada(job, r);
  revisarIdiomas(job, r);
  revisarModalidad(job, r);
  revisarElegibilidad(job, r);
  revisarHorario(job, r);
  r.pasa = r.descartes.length === 0;
  return r;
}

/** "rol excluido: \"IT Project Manager\" es de project manager" → "rol excluido (project manager)": agrupa y saca las citas. */
export function motivoCorto(descarte: string): string {
  if (descarte.startsWith("horario")) return "horario fuera de 8–19";
  const excluido = descarte.match(/^rol excluido: .* es de (.+)$/);
  if (excluido) return `rol excluido (${excluido[1]})`;
  return descarte.replace(/:\s.*$/s, "").replace(/\s*[("].*$/s, "");
}

/**
 * Filtra leyendo un texto que no se puede guardar ni mandar al modelo (We Work Remotely).
 * Ese texto solo puede descartar, con el motivo sin citas. No agrega advertencias, porque llegan al modelo.
 * Si la oferta ya trae descripción de otra fuente, vale esa.
 */
export function filtrarConTextoAparte(job: Job, texto: string | undefined): ResultadoFiltro {
  const r = aplicarFiltrosDuros(job);
  if (!texto || job.description) return r;
  const porTexto = aplicarFiltrosDuros({ ...job, description: texto }).descartes.filter((d) => !r.descartes.includes(d));
  const descartes = [...r.descartes, ...new Set(porTexto.map((d) => `${motivoCorto(d)} (según la descripción)`))];
  return { ...r, descartes, pasa: descartes.length === 0 };
}
