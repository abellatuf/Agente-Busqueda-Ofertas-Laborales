/**
 * H5 · Scoring (HU-07) y detector de rol de proyecto (HU-08).
 * El modelo puntúa lotes de hasta 10 ofertas contra el perfil y las reglas de la Fase 2.
 * El código valida el JSON y aplica lo determinístico: topes, preliminar, salario bajo y el tope de project.
 */
import { readFileSync } from "node:fs";
import { criterios } from "../../config/criterios.ts";
import type { Job } from "../job.ts";
import { RespuestaInvalidaError, SinProveedoresError, type Cadena } from "../llm/cadena.ts";
import type { EsquemaJson, Proveedor } from "../llm/tipos.ts";

export type RoleType = "product" | "project" | "mixed";
export type SeniorityFit = "under" | "fit" | "over";

export interface JobScore {
  jobId: string;
  score: number;
  /** Sin descripción (LinkedIn): el puntaje sale solo del título, la empresa y la ubicación. */
  preliminary: boolean;
  roleType: RoleType;
  productCultureSignals: string[];
  redFlags: string[];
  /** under = le falta seniority para lo que piden; over = tiene más de lo que piden. */
  seniorityFit: SeniorityFit;
  /** Señales de "tope" encontradas (dejan el score en ≤ 40). */
  topes: string[];
  whyApply: string;
  /** Quién lo evaluó: "proveedor/modelo" (cada modelo puntúa distinto). */
  evaluadoPor: string;
  evaluadoEn: string;
}

/** Tope de puntaje de un rol de proyecto (HU-08 CA3): queda debajo del resumen, con advertencia. */
export const SCORE_MAXIMO_PROJECT = 65;
export const TAMANO_DE_LOTE = 10;

export const ESQUEMA: EsquemaJson = {
  type: "object",
  properties: {
    scores: {
      type: "array",
      items: {
        type: "object",
        properties: {
          jobId: { type: "string" },
          score: { type: "integer" },
          roleType: { type: "string", enum: ["product", "project", "mixed"] },
          productCultureSignals: { type: "array", items: { type: "string" } },
          redFlags: { type: "array", items: { type: "string" } },
          seniorityFit: { type: "string", enum: ["under", "fit", "over"] },
          topes: { type: "array", items: { type: "string" } },
          whyApply: { type: "string" },
        },
        required: ["jobId", "score", "roleType", "productCultureSignals", "redFlags", "seniorityFit", "topes", "whyApply"],
      },
    },
  },
  required: ["scores"],
};

const lista = (xs: readonly string[]) => xs.map((x) => `- ${x}`).join("\n");

export function instrucciones(perfil = readFileSync(new URL("../../config/perfil.md", import.meta.url), "utf8")): string {
  const s = criterios.senales;
  return `Sos el asistente de búsqueda laboral de un Product Manager / Product Owner. Evaluás ofertas que ya pasaron filtros duros (rol de producto, remoto o híbrido flexible, elegible desde Argentina, horario compatible) y decidís cuánto le conviene aplicar.

# Perfil del candidato
${perfil}

# Cómo puntuar (score de 0 a 100)
- 90–100: calce excelente. Rol de producto real, dominio o tipo de producto donde es fuerte (fintech, finanzas, APIs/plataformas, AI), remoto desde Argentina, seniority acorde. Usá la franja de verdad: si se cumplen esas cuatro condiciones, empezá en 95 y restá solo por las señales que restan. A partir de 90 el candidato recibe una alerta inmediata, así que no la dejes vacía por cautela ni pongas ahí una oferta que no cumple las cuatro.
- 70–89: aplicaría. Rol de producto real y viable, aunque el dominio sea otro, falten datos o haya advertencias menores.
- 40–69: dudosa. Solo por estos motivos: rol de proyecto, híbrido atado a una oficina lejos de Tandil, un puesto de jerarquía Director/VP o un título junior/trainee, o un rol de consultor/analista que implementa o integra un producto enlatado de terceros para clientes.
- 0–39: no le sirve.
Perder una oferta buena es peor que mostrar una de más: si dudás entre 65 y 75 en un rol de producto viable, elegí 70 o más. El candidato aplica a la mayoría de los roles de PM/PO remotos aunque el dominio sea nuevo.

Cuánto pesan las señales que restan (calibrado con las ofertas que el candidato etiquetó):
- Consultora o staffing, empresa grande, dominio nuevo, contrato corto, rol secundario (Product Analyst / Business Analyst que escribe PRDs, historias o maneja backlog), roles de ejecución (backlog, UAT, delivery): restan unos 5 puntos cada una. Por sí solas **no** bajan de 70 a un rol de producto viable: el candidato marcó como "aplicaría" ofertas de consultoras, de empresas grandes, de Product Analyst y de PO de ejecución.
- **Las restas no se acumulan por debajo de 70.** Aunque una oferta junte varias (ej.: consultora + contrato corto + 10+ años, o consultora + herramienta excluyente + rol mixto), un rol de producto viable queda en 70 o más. El candidato las etiquetó "aplicaría" igual. Solo los motivos de la franja 40–69 bajan de 70.
- Requisitos que no cumple del todo: años de experiencia (más o menos que los suyos), experiencia previa en un dominio (ej.: biotecnología) o en una herramienta o producto puntual (ej.: Microsoft Dynamics), aunque digan "excluyente" o "required": restan unos 5 puntos y **no** bajan de 70 a un rol de producto viable. El candidato decide si aplica igual; mostralo en redFlags. Solo los idiomas excluyentes descartan, y eso ya lo hizo el filtro.
- Producto enlatado: si el rol es Product Owner/Manager de un producto construido sobre un enlatado (ej.: Microsoft Dynamics), resta poco. Si el rol es de consultor o analista que implementa, integra o configura el enlatado para clientes (ej.: "Salesforce Integration Business Analyst"), va en 40–69.

No restan nada ni son red flag: un salario alto, que pidan un título universitario afín o una herramienta reemplazable por otra que ya usa (ej.: Looker en lugar de Power BI).

Señales que suman:
${lista(s.suman)}

Señales que restan:
${lista(s.restan)}

Señales que se marcan como red flag (no bajan mucho el score, pero se muestran):
${lista(s.advierten)}

Señales de tope (ponelas en "topes"; el código deja el score en ${criterios.scoreMaximoConTope} como máximo):
${lista(s.tope)}

# Rol de producto vs. rol de proyecto (roleType)
- "project": el centro del rol es cumplir alcance, plazos, presupuesto e hitos, o tomar requerimientos de clientes a pedido y tratar cada pedido como un proyecto. Ejemplos: "gestión del producto y del proyecto… garantizar el cumplimiento de los hitos", "own execution against the approved schedule and budget" como responsabilidad central, puesto que se llama "Product & Project Manager".
- "mixed": tiene responsabilidades reales de producto (discovery, roadmap, outcomes, estrategia) y también de proyecto con peso real (gestionar presupuesto, cronograma, hitos, entregas de proyectos de clientes). El código lo muestra con aviso, pero sin bajar el puntaje: puntualo como cualquier rol de producto.
- "product": discovery, estrategia, outcomes, métricas de producto, experimentos.
- Importante: coordinar al equipo, escribir historias, refinar backlog o hacer UAT **no** convierte un rol en project ni en mixed. Mencionar presupuesto o plazos una vez tampoco.
- Ante la duda entre project y mixed, elegí mixed. Ante la duda entre mixed y product cuando la oferta pide explícitamente gestionar presupuesto, plazos o hitos, elegí mixed.
- Si es "project", sumá a redFlags "posible rol de proyecto" con el motivo, y puntuá entre 40 y ${SCORE_MAXIMO_PROJECT}.

# Otras reglas
- seniorityFit: "under" si piden bastante más experiencia o jerarquía que la suya (ej.: Director, VP, 10+ años); "over" si piden bastante menos (ej.: junior, 1–3 años); si no, "fit". Es informativo: "under" u "over" por años no baja de 70 (ver "Requisitos que no cumple del todo"); solo la jerarquía Director/VP o un título junior/trainee van a 40–69.
- Las "advertencias del filtro" de cada oferta ya se le muestran al candidato y ya se evaluaron (horario, país, modalidad): no las repitas en redFlags ni restes por ellas, salvo el híbrido (regla de abajo).
- Híbrido: si la oferta es de una empresa local con oficina en una ciudad que no es Tandil y no ofrece 100% remoto, restá fuerte (score ≤ 55). Si es una empresa internacional que contrata en muchos países y solo menciona híbrido para algunas sedes, restá poco.
- Ofertas sin descripción (solo título, empresa y ubicación): puntuá por el título y la empresa, sé generoso y no inventes requisitos.
- productCultureSignals: señales concretas de cultura de producto que aparecen en el texto (cortas, 2 a 6 palabras cada una, en español).
- redFlags: problemas concretos que aparecen en el texto (cortos, en español).
- whyApply: 1 o 2 frases en español, en segunda persona ("tu experiencia en…"), que conecten la oferta con logros medibles de su experiencia (KPIs, outcomes). Si no le conviene, decí por qué en una frase.
- No inventes datos que la oferta no dice.
- Sobre el candidato, usá solo lo que dice su perfil: no le atribuyas cargos, dominios ni logros que no estén ahí (ej.: no digas que fue fundador si el perfil no lo dice), aunque la oferta los pida.
- Tampoco le niegues experiencia que sí tiene: trabajó en pagos (CEDIP y eCheq en USD, y el middleware que conecta al BCRA, cámaras compensadoras, bancos y billeteras). Si la oferta pide algo más específico de pagos (ej.: orquestación o ruteo de tarjetas), nombrá esa brecha puntual.

Respondé un objeto JSON {"scores": [...]} con exactamente un elemento por oferta, usando el jobId que se te da.`;
}

export interface OfertaParaPuntuar {
  job: Job;
  /** Advertencias de los filtros duros (HU-06). */
  advertencias: string[];
}

export function textoDelLote(lote: OfertaParaPuntuar[], caracteresPorOferta = 6000): string {
  const ofertas = lote.map(({ job, advertencias }) => ({
    jobId: job.id,
    titulo: job.title,
    empresa: job.company,
    fuente: job.source,
    ubicacion: job.location,
    modalidad: job.workplace,
    paises: job.locationRestrictions.length > 8 ? `${job.locationRestrictions.length} países, incluida Argentina` : job.locationRestrictions,
    seniority: job.seniority,
    salario: job.salary,
    advertenciasDelFiltro: advertencias,
    descripcion: job.description ? job.description.slice(0, caracteresPorOferta) : "(sin descripción: la fuente solo publica título, empresa y ubicación)",
  }));
  return `Evaluá estas ${ofertas.length} ofertas:\n${JSON.stringify(ofertas, null, 1)}`;
}

type ScoreDelModelo = Omit<JobScore, "preliminary" | "evaluadoPor" | "evaluadoEn">;

const ROLES = ["product", "project", "mixed"];
const SENIORITIES = ["under", "fit", "over"];
const esListaDeTextos = (x: unknown): x is string[] => Array.isArray(x) && x.every((y) => typeof y === "string");

/** Valida la respuesta del modelo contra el lote. Cualquier problema → RespuestaInvalidaError (se reintenta). */
export function validarRespuesta(texto: string, ids: string[]): ScoreDelModelo[] {
  let datos: unknown;
  try {
    datos = JSON.parse(texto.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new RespuestaInvalidaError(`la respuesta no es JSON: ${texto.slice(0, 120)}`);
  }
  const scores = (datos as { scores?: unknown })?.scores;
  if (!Array.isArray(scores)) throw new RespuestaInvalidaError('falta el array "scores"');

  const porId = new Map<string, ScoreDelModelo>();
  for (const s of scores as Record<string, unknown>[]) {
    const id = String(s?.jobId ?? "");
    if (!ids.includes(id)) continue; // ignora ids que no pedimos
    const score = Number(s.score);
    const problemas = [
      !Number.isFinite(score) || score < 0 || score > 100 ? "score fuera de 0–100" : "",
      !ROLES.includes(s.roleType as string) ? "roleType inválido" : "",
      !SENIORITIES.includes(s.seniorityFit as string) ? "seniorityFit inválido" : "",
      !esListaDeTextos(s.productCultureSignals) || !esListaDeTextos(s.redFlags) ? "listas inválidas" : "",
      typeof s.whyApply !== "string" ? "falta whyApply" : "",
    ].filter(Boolean);
    if (problemas.length) throw new RespuestaInvalidaError(`${id}: ${problemas.join(", ")}`);
    porId.set(id, {
      jobId: id,
      score: Math.round(score),
      roleType: s.roleType as RoleType,
      productCultureSignals: s.productCultureSignals as string[],
      redFlags: s.redFlags as string[],
      seniorityFit: s.seniorityFit as SeniorityFit,
      topes: esListaDeTextos(s.topes) ? s.topes : [],
      whyApply: s.whyApply as string,
    });
  }
  const faltan = ids.filter((id) => !porId.has(id));
  if (faltan.length) throw new RespuestaInvalidaError(`faltan ${faltan.length} de ${ids.length} ofertas en la respuesta`);
  return ids.map((id) => porId.get(id)!);
}

/** Salario mensual en la moneda publicada, si se puede calcular. */
function salarioMensual(j: Job): { monto: number; moneda: string } | undefined {
  const s = j.salary;
  const monto = s?.max ?? s?.min;
  if (!s || !monto || !s.currency) return undefined;
  const porMes: Record<string, number> = { monthly: 1, annual: 1 / 12, yearly: 1 / 12, hourly: 160 };
  const factor = porMes[s.period ?? "monthly"];
  return factor ? { monto: monto * factor, moneda: s.currency } : undefined;
}

/** Reglas determinísticas sobre lo que devolvió el modelo. */
export function ajustar(m: ScoreDelModelo, job: Job, evaluadoPor: string, ahora = new Date()): JobScore {
  const r: JobScore = { ...m, redFlags: [...m.redFlags], preliminary: !job.description, evaluadoPor, evaluadoEn: ahora.toISOString() };
  if (r.topes.length) r.score = Math.min(r.score, criterios.scoreMaximoConTope);
  if (r.roleType === "project") {
    r.score = Math.min(r.score, SCORE_MAXIMO_PROJECT);
    if (!r.redFlags.some((f) => /rol de proyecto/i.test(f))) r.redFlags.push("posible rol de proyecto");
  }
  // Mixto (decisión de Abel, 2026-11-26): aviso, sin tope; ej.: LURECRUITER, que aceptaría si no tuviera nada mejor.
  if (r.roleType === "mixed" && !r.redFlags.some((f) => /rol mixto/i.test(f))) r.redFlags.push("rol mixto producto/proyecto");
  const sal = salarioMensual(job);
  const minimo = sal && (criterios.salarioMinimo as Record<string, number>)[sal.moneda];
  if (sal && minimo && sal.monto < minimo) r.redFlags.push(`salario publicado por debajo de tu mínimo (${sal.moneda} ${Math.round(sal.monto)}/mes)`);
  return r;
}

export interface ResultadoScoring {
  scores: JobScore[];
  /** Ofertas que no se pudieron evaluar hoy: quedan en cola para la próxima corrida. */
  pendientes: Job[];
  errores: string[];
}

/** Puntúa en lotes mientras haya presupuesto; lo que no entra queda en cola. Cada proveedor usa su tamaño de lote. */
export async function puntuarOfertas(
  ofertas: OfertaParaPuntuar[],
  cadena: Cadena,
  opciones: { tamanoDeLote?: number; ahora?: () => Date; log?: (l: string) => void } = {},
): Promise<ResultadoScoring> {
  const tope = opciones.tamanoDeLote ?? TAMANO_DE_LOTE;
  const log = opciones.log ?? (() => {});
  const resultado: ResultadoScoring = { scores: [], pendientes: [], errores: [] };
  const sistema = instrucciones();
  let cola = [...ofertas];
  let numero = 0;

  while (cola.length) {
    if (!cadena.proximo) {
      resultado.errores.push(`sin presupuesto de pedidos por hoy: ${cola.length} ofertas quedan en cola`);
      break;
    }
    try {
      const r = await cadena.pedir((p: Proveedor) => {
        const lote = cola.slice(0, Math.min(tope, p.ofertasPorPedido));
        const ids = lote.map((o) => o.job.id);
        return {
          pedido: { sistema, usuario: textoDelLote(lote, p.caracteresPorOferta), esquema: ESQUEMA },
          validar: (t: string) => ({ lote, scores: validarRespuesta(t, ids) }),
        };
      });
      const ahora = opciones.ahora?.() ?? new Date();
      const { lote, scores } = r.valor;
      scores.forEach((m, k) => resultado.scores.push(ajustar(m, lote[k]!.job, `${r.proveedor}/${r.modelo}`, ahora)));
      const hechos = new Set(lote.map((o) => o.job.id));
      cola = cola.filter((o) => !hechos.has(o.job.id));
      log(`Lote ${++numero}: ${lote.length} ofertas evaluadas con ${r.proveedor}/${r.modelo}`);
    } catch (e) {
      if (!(e instanceof SinProveedoresError)) throw e;
      resultado.errores.push(e.message);
      break;
    }
  }
  resultado.pendientes = cola.map((o) => o.job);
  return resultado;
}
