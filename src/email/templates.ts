/**
 * H6 · Plantillas de los emails (HU-09, HU-10, HU-11 CA2): resumen semanal, alerta inmediata y error.
 * Cada plantilla devuelve HTML (estilos en línea, para Gmail) y texto plano.
 */
import { fuenteDelLink, nombreFuente } from "../fuentes.ts";
import type { Job } from "../job.ts";
import type { JobScore } from "../pipeline/scoring.ts";
import type { MensajeAMiMismo } from "./smtp.ts";

export interface OfertaParaEmail {
  job: Job;
  score: JobScore;
  /** Advertencias de los filtros duros (HU-06). */
  advertencias: string[];
  /** H10: número para responder el email (#12). */
  codigo?: number;
}

/** H10 · HU-13: cómo registrar qué hizo Abel con cada oferta. Solo si el email tiene códigos. */
const AYUDA_SEGUIMIENTO = "Para registrar qué hiciste, respondé este email con una línea por oferta: #12 apliqué · #12 entrevista · #12 rechazado · #12 oferta · #12 descarto: motivo. Las que registres no vuelven a aparecer.";
const conCodigos = (ofertas: OfertaParaEmail[]) => ofertas.some((o) => o.codigo !== undefined);
const ayudaTexto = (ofertas: OfertaParaEmail[]) => (conCodigos(ofertas) ? ["", AYUDA_SEGUIMIENTO] : []);
const ayudaHtml = (ofertas: OfertaParaEmail[]) =>
  conCodigos(ofertas) ? `\n<p style="color:${COLOR.suave};font-size:13px;border-top:1px solid ${COLOR.borde};padding-top:10px;margin:16px 0 0">${escapar(AYUDA_SEGUIMIENTO)}</p>` : "";
const codigoTexto = (o: OfertaParaEmail) => (o.codigo !== undefined ? `#${o.codigo} · ` : "");


export function escapar(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Solo links http(s): nada de javascript: ni data: en el email. */
const linkSeguro = (url: string) => (/^https?:\/\//i.test(url) ? url : "#");

function donde(j: Job): string {
  if (j.location) return `${j.location}${j.workplace ? ` (${j.workplace})` : ""}`;
  if (j.workplace === "remoto" || j.locationRestrictions.length === 0) return "Remoto";
  const l = j.locationRestrictions;
  return `Remoto · ${l.length > 3 ? `${l.slice(0, 3).join(", ")} y ${l.length - 3} más` : l.join(", ")}`;
}

/** Avisos sin repetir: los del filtro, los del modelo y los topes (el modelo a veces repite los del filtro). */
function avisos(o: OfertaParaEmail): string[] {
  const vistos = new Set<string>();
  return [...o.advertencias, ...o.score.redFlags, ...o.score.topes].filter((a) => {
    const clave = a.toLowerCase().trim();
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

const etiquetaScore = (s: JobScore) => `${s.score}${s.preliminary ? "?" : ""}`;
const notaPreliminar = (j: Job) => `Puntaje preliminar: se calculó sin la descripción de ${nombreFuente(j.source)}. Revisala antes de aplicar.`;

/** Desde cuántos días una alerta de LinkedIn se marca con ⚠️ (decisión de Abel del 2026-12-02: avisar, no excluir). */
export const DIAS_PARA_AVISAR = 7;

/**
 * Antigüedad de la oferta. LinkedIn no avisa cuando cierra una búsqueda y no se lee su web (RNF-04),
 * así que solo se sabe la fecha de la alerta: la oferta lleva abierta al menos esos días.
 */
export function antiguedad(j: Job, ahora: Date): string | undefined {
  const fecha = new Date(j.publishedAt);
  if (!(fecha.getTime() > 0)) return undefined; // sin fecha publicada
  const dias = Math.max(0, Math.floor((ahora.getTime() - fecha.getTime()) / 86_400_000));
  const hace = dias === 0 ? "hace menos de 1 día" : dias === 1 ? "hace 1 día" : `hace ${dias} días`;
  if (j.source !== "linkedin") return `📅 Publicada el ${fechaCorta(fecha)}, ${hace}`;
  return dias >= DIAS_PARA_AVISAR
    ? `⚠️ Alerta del ${fechaCorta(fecha)}, ${hace}: puede que ya no acepte solicitudes. Confirmá que siga abierta.`
    : `📅 Alerta del ${fechaCorta(fecha)}, ${hace}. Confirmá que siga abierta.`;
}

const COLOR = { texto: "#1f2328", suave: "#59636e", borde: "#d1d9e0", fondo: "#f6f8fa", acento: "#0b6bcb", alto: "#1a7f37", medio: "#9a6700" };

function colorDelScore(s: number): string {
  return s >= 90 ? COLOR.alto : s >= 70 ? COLOR.acento : COLOR.medio;
}

function tarjetaHtml(o: OfertaParaEmail, ahora: Date): string {
  const { job: j, score: s } = o;
  const otros = (j.alsoAt ?? []).map((u) => ` · <a href="${escapar(linkSeguro(u))}" style="color:${COLOR.acento}">también en ${escapar(fuenteDelLink(u))}</a>`).join("");
  const filas: string[] = [];
  const edad = antiguedad(j, ahora);
  if (edad) filas.push(`<div style="margin:4px 0;color:${edad.startsWith("⚠️") ? COLOR.medio : COLOR.suave}">${escapar(edad)}</div>`);
  if (s.productCultureSignals.length) filas.push(`<div style="margin:6px 0">✅ ${s.productCultureSignals.map(escapar).join(" · ")}</div>`);
  for (const a of avisos(o)) filas.push(`<div style="margin:4px 0;color:${COLOR.medio}">⚠️ ${escapar(a)}</div>`);
  if (s.preliminary) filas.push(`<div style="margin:4px 0;color:${COLOR.suave}">ℹ️ ${notaPreliminar(j)}</div>`);
  return `<div style="border:1px solid ${COLOR.borde};border-radius:8px;padding:14px 16px;margin:0 0 14px">
  <div style="font-size:16px;line-height:1.35">
    ${o.codigo !== undefined ? `<span style="color:${COLOR.suave};font-weight:600;margin-right:6px">#${o.codigo}</span>` : ""}<span style="display:inline-block;min-width:34px;padding:2px 6px;margin-right:6px;border-radius:6px;background:${colorDelScore(s.score)};color:#fff;font-weight:700;text-align:center">${etiquetaScore(s)}</span>
    <strong>${escapar(j.title)}</strong> — ${escapar(j.company)}
  </div>
  <div style="color:${COLOR.suave};font-size:13px;margin:4px 0 8px">${escapar(donde(j))} · ${escapar(nombreFuente(j.source))}${otros}</div>
  ${filas.join("\n  ")}
  <div style="margin:8px 0"><strong>Por qué aplicar:</strong> ${escapar(s.whyApply)}</div>
  <a href="${escapar(linkSeguro(j.url))}" style="display:inline-block;padding:6px 12px;border-radius:6px;background:${COLOR.acento};color:#fff;text-decoration:none;font-weight:600">Ver oferta →</a>
</div>`;
}

function tarjetaTexto(o: OfertaParaEmail, ahora: Date): string {
  const { job: j, score: s } = o;
  const lineas = [`${codigoTexto(o)}[${etiquetaScore(s)}] ${j.title} — ${j.company} · ${donde(j)} · ${nombreFuente(j.source)}`];
  const edad = antiguedad(j, ahora);
  if (edad) lineas.push(edad);
  if (s.productCultureSignals.length) lineas.push(`✅ ${s.productCultureSignals.join(" · ")}`);
  for (const a of avisos(o)) lineas.push(`⚠️ ${a}`);
  if (s.preliminary) lineas.push(`ℹ️ ${notaPreliminar(j)}`);
  lineas.push(`Por qué aplicar: ${s.whyApply}`, `→ ${j.url}`, ...(j.alsoAt ?? []).map((u) => `→ también en ${fuenteDelLink(u)}: ${u}`));
  return lineas.join("\n");
}

function pagina(titulo: string, cuerpo: string): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(titulo)}</title></head>
<body style="margin:0;padding:16px;background:#ffffff;color:${COLOR.texto};font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.5">
<div style="max-width:640px;margin:0 auto">
${cuerpo}
<p style="color:${COLOR.suave};font-size:12px;margin-top:20px">Lo envió tu agente de búsqueda de ofertas, desde tu propia cuenta.</p>
</div></body></html>`;
}

/** Minutos de lectura estimados (200 palabras por minuto, redondeado hacia arriba). HU-09 CA4: ≤ 15. */
export function minutosDeLectura(texto: string): number {
  return Math.max(1, Math.ceil(texto.split(/\s+/).filter(Boolean).length / 200));
}

const fechaCorta = (d: Date) => d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

/** HU-09: hasta 10 ofertas con score ≥ 70, ya ordenadas por score. Sin ofertas → undefined (CA3: no se envía). */
export function resumenSemanal(ofertas: OfertaParaEmail[], opciones: { ahora?: Date; prueba?: boolean; embudo?: string } = {}): MensajeAMiMismo | undefined {
  if (ofertas.length === 0) return undefined;
  const ahora = opciones.ahora ?? new Date();
  const prefijo = opciones.prueba ? "[Prueba] " : "";
  const cuantas = ofertas.length === 1 ? "1 oferta" : `${ofertas.length} ofertas`;
  const asunto = `${prefijo}🗂️ ${cuantas} de Producto para aplicar · semana del ${fechaCorta(ahora)}`;
  const tarjetas = ofertas.map((o) => tarjetaTexto(o, ahora));
  const minutos = minutosDeLectura(tarjetas.join("\n"));
  const intro = `Las mejores de la semana, ordenadas por puntaje (de 0 a 100). Lectura: ~${minutos} min.`;
  const embudo = opciones.embudo ? `📊 ${opciones.embudo}` : undefined; // H10 · HU-13 CA4
  const texto = [asunto, "", intro, ...(embudo ? [embudo] : []), "", tarjetas.join("\n\n"), ...ayudaTexto(ofertas)].join("\n");
  const html = pagina(asunto, `<h1 style="font-size:20px;margin:0 0 4px">${escapar(cuantas)} para aplicar esta semana</h1>
<p style="color:${COLOR.suave};margin:0 0 ${embudo ? 6 : 16}px">${escapar(intro)}</p>
${embudo ? `<p style="margin:0 0 16px">${escapar(embudo)}</p>\n` : ""}${ofertas.map((o) => tarjetaHtml(o, ahora)).join("\n")}${ayudaHtml(ofertas)}`);
  return { asunto, html, texto };
}

/** HU-10: una oferta con score ≥ 90 (no preliminar), el mismo día en que aparece. */
export function alertaInmediata(o: OfertaParaEmail, opciones: { ahora?: Date; prueba?: boolean } = {}): MensajeAMiMismo {
  const ahora = opciones.ahora ?? new Date();
  const prefijo = opciones.prueba ? "[Prueba] " : "";
  const asunto = `${prefijo}⭐ ${o.score.score} · ${o.job.title} — ${o.job.company}`;
  const intro = "Apareció hoy una oferta excelente para tu perfil: si te interesa, aplicá entre los primeros. También va a estar en el resumen del lunes.";
  const texto = [asunto, "", intro, "", tarjetaTexto(o, ahora), ...ayudaTexto([o])].join("\n");
  const html = pagina(asunto, `<h1 style="font-size:20px;margin:0 0 4px">⭐ Oferta excelente</h1>
<p style="color:${COLOR.suave};margin:0 0 16px">${escapar(intro)}</p>
${tarjetaHtml(o, ahora)}${ayudaHtml([o])}`);
  return { asunto, html, texto };
}

/**
 * HU-10, ajustado por Abel el 2026-12-04: todas las alertas del día en un solo email, agrupadas por empresa
 * (antes, 3 ofertas de Alpaca llegaron en 3 emails). La empresa con la mejor oferta va primero. Sin ofertas → undefined.
 */
export function alertasDelDia(ofertas: OfertaParaEmail[], opciones: { ahora?: Date; prueba?: boolean } = {}): MensajeAMiMismo | undefined {
  if (ofertas.length <= 1) return ofertas[0] && alertaInmediata(ofertas[0], opciones);
  const ahora = opciones.ahora ?? new Date();
  const grupos = new Map<string, OfertaParaEmail[]>();
  for (const o of [...ofertas].sort((a, b) => b.score.score - a.score.score)) {
    const clave = o.job.company.trim().toLowerCase();
    grupos.set(clave, [...(grupos.get(clave) ?? []), o]);
  }
  const empresas = [...grupos.values()].map((g) => g[0]!.job.company.trim());
  const prefijo = opciones.prueba ? "[Prueba] " : "";
  const asunto = `${prefijo}⭐ ${ofertas.length} ofertas excelentes hoy · ${empresas.slice(0, 3).join(", ")}${empresas.length > 3 ? ` y ${empresas.length - 3} más` : ""}`;
  const intro = "Aparecieron hoy ofertas excelentes para tu perfil, agrupadas por empresa: si te interesan, aplicá entre los primeros. También van a estar en el resumen del lunes.";
  const titulo = (g: OfertaParaEmail[]) => `${g[0]!.job.company.trim()}${g.length > 1 ? ` · ${g.length} ofertas` : ""}`;
  const texto = [asunto, "", intro, ...[...grupos.values()].flatMap((g) => ["", `== ${titulo(g)} ==`, "", g.map((o) => tarjetaTexto(o, ahora)).join("\n\n")]), ...ayudaTexto(ofertas)].join("\n");
  const html = pagina(asunto, `<h1 style="font-size:20px;margin:0 0 4px">⭐ ${ofertas.length} ofertas excelentes</h1>
<p style="color:${COLOR.suave};margin:0 0 16px">${escapar(intro)}</p>
${[...grupos.values()].map((g) => `<h2 style="font-size:16px;margin:18px 0 8px">${escapar(titulo(g))}</h2>\n${g.map((o) => tarjetaHtml(o, ahora)).join("\n")}`).join("\n")}${ayudaHtml(ofertas)}`);
  return { asunto, html, texto };
}

/** H10 · HU-13 CA5: líneas de una respuesta que no se pudieron registrar. */
export function respuestasNoEntendidas(lineas: string[]): MensajeAMiMismo {
  const asunto = `❓ No entendí ${lineas.length === 1 ? "una línea" : `${lineas.length} líneas`} de tu respuesta`;
  const intro = "Estas líneas no quedaron registradas. Respondé este email con la línea corregida, por ejemplo: #12 apliqué. Estados: apliqué, entrevista, rechazado, oferta, descarto (con un motivo opcional después de los dos puntos).";
  const texto = [asunto, "", intro, "", ...lineas.map((l) => `• ${l}`)].join("\n");
  const html = pagina(asunto, `<h1 style="font-size:20px;margin:0 0 4px">${escapar(asunto)}</h1>
<p style="color:${COLOR.suave};margin:0 0 16px">${escapar(intro)}</p>
<ul>${lineas.map((l) => `<li><code>${escapar(l)}</code></li>`).join("")}</ul>`);
  return { asunto, html, texto };
}

/** HU-11 CA2: la corrida falló por completo. */
export function errorDeCorrida(e: { motivo: string; urlCorrida?: string }): MensajeAMiMismo {
  const asunto = "❌ El agente de ofertas falló";
  const intro = "La corrida de hoy no terminó. No se pierde nada: las ofertas se vuelven a buscar en la próxima.";
  const link = e.urlCorrida ? linkSeguro(e.urlCorrida) : undefined;
  const texto = [asunto, "", intro, "", `Motivo: ${e.motivo}`, ...(link ? [`Detalle: ${link}`] : [])].join("\n");
  const html = pagina(asunto, `<h1 style="font-size:20px;margin:0 0 4px">${asunto}</h1>
<p style="color:${COLOR.suave};margin:0 0 16px">${escapar(intro)}</p>
<pre style="white-space:pre-wrap;background:${COLOR.fondo};border:1px solid ${COLOR.borde};border-radius:6px;padding:10px">${escapar(e.motivo)}</pre>
${link ? `<a href="${escapar(link)}" style="color:${COLOR.acento}">Ver la corrida en GitHub Actions →</a>` : ""}`);
  return { asunto, html, texto };
}

/** Una fuente lleva 3 días sin leerse bien: el resto del agente sigue andando (RNF-05). */
export function fuenteCaida(fuente: string, urlCorrida?: string): MensajeAMiMismo {
  const nombre = nombreFuente(fuente);
  const asunto = `⚠️ ${nombre} no se lee bien hace 3 días`;
  const intro = `El agente sigue con las demás fuentes, pero puede estar perdiendo ofertas de ${nombre}. Este aviso llega una sola vez por caída.`;
  const link = urlCorrida ? linkSeguro(urlCorrida) : undefined;
  const texto = [asunto, "", intro, ...(link ? ["", `El error está en el log: ${link}`] : [])].join("\n");
  const html = pagina(asunto, `<h1 style="font-size:20px;margin:0 0 4px">${escapar(asunto)}</h1>
<p style="color:${COLOR.suave};margin:0 0 16px">${escapar(intro)}</p>
${link ? `<a href="${escapar(link)}" style="color:${COLOR.acento}">Ver el error en el log de GitHub Actions →</a>` : ""}`);
  return { asunto, html, texto };
}

/** Las líneas de error de un log, para el email: las últimas 8, recortadas. */
export function motivoDelLog(log: string): string {
  const errores = log.split(/\r?\n/).filter((l) => /^(?:❌|⚠️|fatal:|\w*Error\b)/.test(l)).map((l) => l.slice(0, 300));
  return errores.slice(-8).join("\n") || "Sin detalle: mirá el log de la corrida.";
}
