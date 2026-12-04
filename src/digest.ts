/**
 * H6 · `npm run digest`: arma los emails a partir del estado (data/jobs.json) y los envía a tu propia cuenta.
 *   npm run digest -- --preview            → escribe preview/*.html y *.txt, sin enviar nada
 *   npm run digest -- --preview --ejemplo  → lo mismo con un estado de ejemplo (6 ofertas del set de evaluación)
 *   npm run digest -- --prueba             → envía un resumen y un email de alertas marcados [Prueba] con las mejores puntuadas
 *   npm run digest -- --alertas            → envía las alertas pendientes (score ≥ 90, no preliminar), todas en un email — HU-10
 *   npm run digest -- --resumen            → envía el resumen semanal si hay ofertas ≥ 70 — HU-09
 *   npm run digest -- --diaria             → la corrida automática (H7): lee tus respuestas (H10), alertas, resumen si toca (lunes) y fuentes caídas
 *   npm run digest -- --error corrida.log  → avisa que la corrida falló, con los errores del log — HU-11
 * Los envíos reales (--alertas, --resumen, --diaria) marcan las ofertas para no repetirlas y guardan el estado.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { crearEnviador, crearTransporteGmail, type MensajeAMiMismo } from "./email/smtp.ts";
import { crearClienteImap, leerEnviadosAMiMismo } from "./email/imap.ts";
import { leerEmailRespuesta, registrarRespuestas } from "./email/respuestas.ts";
import { alertasDelDia, errorDeCorrida, fuenteCaida, motivoDelLog, respuestasNoEntendidas, resumenSemanal } from "./email/templates.ts";
import { leerEnvGmail } from "./env.ts";
import { fechaArgentina } from "./llm/cadena.ts";
import { fuentesCaidas, tocaResumen } from "./pipeline/diaria.ts";
import { asignarCodigos, embudo, marcarEnviadas, mejoresPuntuadas, ofertasDelResumen, ofertasParaAlertar } from "./pipeline/seleccion.ts";
import { cargarEstado, guardarEstado, type Estado } from "./state/store.ts";

const args = new Set(process.argv.slice(2));
const ahora = new Date();
const RUTA_EJEMPLO = new URL("../test/fixtures/estado-ejemplo.json", import.meta.url);
const CARPETA_PREVIEW = new URL("../preview/", import.meta.url);

async function previsualizar(): Promise<void> {
  const ejemplo = args.has("--ejemplo");
  const estado = await cargarEstado(ejemplo ? RUTA_EJEMPLO : undefined);
  const cuando = ejemplo ? new Date("2026-11-27T12:00:00Z") : ahora; // el ejemplo es de esa semana
  const mejores = mejoresPuntuadas(estado, cuando);
  const delResumen = ofertasDelResumen(estado, cuando);
  const alertas = ofertasParaAlertar(estado, cuando).length ? ofertasParaAlertar(estado, cuando) : mejores.slice(0, 3);
  asignarCodigos(estado, [...alertas, ...delResumen]); // solo para mostrarlos: la vista previa no guarda el estado
  const mensajes: Record<string, MensajeAMiMismo | undefined> = {
    resumen: resumenSemanal(delResumen, { ahora: cuando, embudo: embudo(estado, cuando) }),
    alerta: alertasDelDia(alertas, { ahora: cuando }),
    error: errorDeCorrida({ motivo: "Ningún modelo pudo responder: gemini: cuota diaria agotada (ejemplo)", urlCorrida: "https://github.com/" }),
  };
  await mkdir(CARPETA_PREVIEW, { recursive: true });
  for (const [nombre, m] of Object.entries(mensajes)) {
    if (!m) {
      console.log(`${nombre}: no hay ofertas para este email (no se enviaría nada)`);
      continue;
    }
    await writeFile(new URL(`${nombre}.html`, CARPETA_PREVIEW), m.html, "utf8");
    await writeFile(new URL(`${nombre}.txt`, CARPETA_PREVIEW), m.texto, "utf8");
    console.log(`${nombre}: "${m.asunto}" → ${fileURLToPath(new URL(`${nombre}.html`, CARPETA_PREVIEW))}`);
  }
}

const DIA = 24 * 60 * 60 * 1000;

/**
 * H10 · HU-13: lee las respuestas de Abel en Enviados y registra el seguimiento. Si Gmail no responde, la corrida
 * sigue sin el seguimiento (queda en el log). Devuelve las líneas que no se entendieron.
 */
async function leerSeguimiento(estado: Estado, usuario: string, contrasena: string): Promise<string[]> {
  const ultima = estado.ultimaLecturaRespuestas;
  const desde = new Date((ultima ? Date.parse(ultima) : ahora.getTime() - 13 * DIA) - DIA); // un día de margen
  const cliente = crearClienteImap(usuario, contrasena);
  try {
    await cliente.connect();
    const enviados = await leerEnviadosAMiMismo(cliente, usuario, desde);
    const emails = await Promise.all(enviados.map((e) => leerEmailRespuesta(e.fuente, e.fecha)));
    const r = registrarRespuestas(estado, emails, ahora);
    estado.ultimaLecturaRespuestas = ahora.toISOString();
    console.log(`Seguimiento: ${r.registradas} registro(s) nuevo(s)${r.noEntendidas.length ? `, ${r.noEntendidas.length} línea(s) sin entender` : ""}.`);
    return r.noEntendidas;
  } catch (e) {
    console.error(`⚠️ Seguimiento: no se pudieron leer tus respuestas (${(e as Error).message}). Se reintenta en la próxima corrida.`);
    return [];
  } finally {
    await cliente.logout().catch(() => {});
  }
}

async function enviar(): Promise<void> {
  const env = leerEnvGmail();
  const enviador = crearEnviador(env.gmailUser, crearTransporteGmail(env.gmailUser, env.gmailAppPassword));
  const enviarUno = async (m: MensajeAMiMismo) => {
    await enviador.enviarAMiMismo(m);
    console.log(`📧 Enviado: ${m.asunto}`);
  };
  const urlCorrida = process.env.URL_CORRIDA;

  if (args.has("--error")) {
    // No lee el estado: puede ser justamente lo que falló.
    const ruta = process.argv[process.argv.indexOf("--error") + 1];
    const log = ruta ? await readFile(ruta, "utf8").catch(() => "") : "";
    await enviarUno(errorDeCorrida({ motivo: motivoDelLog(log), urlCorrida }));
    return;
  }

  const estado = await cargarEstado();

  if (args.has("--prueba")) {
    // No marca nada: las ofertas siguen disponibles para los envíos reales.
    const mejores = mejoresPuntuadas(estado, ahora);
    if (!mejores.length) throw new Error("No hay ofertas puntuadas en el estado: corré antes `npm run collect -- --puntuar`.");
    await enviarUno(resumenSemanal(mejores, { ahora, prueba: true })!);
    await enviarUno(alertasDelDia(mejores.slice(0, 3), { ahora, prueba: true })!);
    return;
  }

  const diaria = args.has("--diaria");
  if (diaria) {
    const noEntendidas = await leerSeguimiento(estado, env.gmailUser, env.gmailAppPassword);
    await guardarEstado(estado); // lo registrado no se pierde si después falla un envío
    if (noEntendidas.length) await enviarUno(respuestasNoEntendidas(noEntendidas));
  }
  asignarCodigos(estado); // las enviadas antes del H10 reciben su código
  if (diaria || args.has("--alertas")) {
    const alertas = ofertasParaAlertar(estado, ahora);
    asignarCodigos(estado, alertas);
    const m = alertasDelDia(alertas, { ahora }); // todas en un solo email (pedido de Abel, 2026-12-04)
    if (m) {
      await enviarUno(m);
      marcarEnviadas(estado, alertas, "alerta", ahora);
      await guardarEstado(estado); // si después falla el resumen, las alertas no se repiten
    } else console.log("Alertas: ninguna oferta nueva con 90 o más.");
  }
  if (args.has("--resumen") || (diaria && tocaResumen(estado, ahora))) {
    const ofertas = ofertasDelResumen(estado, ahora);
    asignarCodigos(estado, ofertas);
    const m = resumenSemanal(ofertas, { ahora, embudo: embudo(estado, ahora) });
    if (m) {
      await enviarUno(m);
      marcarEnviadas(estado, ofertas, "resumen", ahora);
    } else console.log("Resumen: ninguna oferta con 70 o más esta semana, no se envía (HU-09 CA3).");
    estado.ultimoResumen = fechaArgentina(ahora);
  } else if (diaria) {
    estado.ultimoResumen ??= fechaArgentina(ahora); // primera corrida: el resumen empieza el próximo lunes
    console.log("Resumen: hoy no toca.");
  }
  await guardarEstado(estado);
  if (diaria) for (const f of fuentesCaidas(estado, ahora)) await enviarUno(fuenteCaida(f, urlCorrida));
}

if (args.has("--preview")) await previsualizar();
else if (["--prueba", "--alertas", "--resumen", "--diaria", "--error"].some((a) => args.has(a))) await enviar();
else {
  console.error("Indicá qué hacer: --preview [--ejemplo], --prueba, --alertas, --resumen, --diaria o --error <log>.");
  process.exitCode = 1;
}
