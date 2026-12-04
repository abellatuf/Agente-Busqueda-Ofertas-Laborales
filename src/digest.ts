/**
 * H6 · `npm run digest`: arma los emails a partir del estado (data/jobs.json) y los envía a tu propia cuenta.
 *   npm run digest -- --preview            → escribe preview/*.html y *.txt, sin enviar nada
 *   npm run digest -- --preview --ejemplo  → lo mismo con un estado de ejemplo (6 ofertas del set de evaluación)
 *   npm run digest -- --prueba             → envía un resumen y un email de alertas marcados [Prueba] con las mejores puntuadas
 *   npm run digest -- --alertas            → envía las alertas pendientes (score ≥ 90, no preliminar), todas en un email — HU-10
 *   npm run digest -- --resumen            → envía el resumen semanal si hay ofertas ≥ 70 — HU-09
 *   npm run digest -- --diaria             → la corrida automática (H7): alertas, resumen si toca (lunes) y fuentes caídas
 *   npm run digest -- --error corrida.log  → avisa que la corrida falló, con los errores del log — HU-11
 * Los envíos reales (--alertas, --resumen, --diaria) marcan las ofertas para no repetirlas y guardan el estado.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { crearEnviador, crearTransporteGmail, type MensajeAMiMismo } from "./email/smtp.ts";
import { alertasDelDia, errorDeCorrida, fuenteCaida, motivoDelLog, resumenSemanal } from "./email/templates.ts";
import { leerEnvGmail } from "./env.ts";
import { fechaArgentina } from "./llm/cadena.ts";
import { fuentesCaidas, tocaResumen } from "./pipeline/diaria.ts";
import { marcarEnviadas, mejoresPuntuadas, ofertasDelResumen, ofertasParaAlertar } from "./pipeline/seleccion.ts";
import { cargarEstado, guardarEstado } from "./state/store.ts";

const args = new Set(process.argv.slice(2));
const ahora = new Date();
const RUTA_EJEMPLO = new URL("../test/fixtures/estado-ejemplo.json", import.meta.url);
const CARPETA_PREVIEW = new URL("../preview/", import.meta.url);

async function previsualizar(): Promise<void> {
  const ejemplo = args.has("--ejemplo");
  const estado = await cargarEstado(ejemplo ? RUTA_EJEMPLO : undefined);
  const cuando = ejemplo ? new Date("2026-11-27T12:00:00Z") : ahora; // el ejemplo es de esa semana
  const mejores = mejoresPuntuadas(estado, cuando);
  const mensajes: Record<string, MensajeAMiMismo | undefined> = {
    resumen: resumenSemanal(ofertasDelResumen(estado, cuando), { ahora: cuando }),
    alerta: alertasDelDia(ofertasParaAlertar(estado, cuando).length ? ofertasParaAlertar(estado, cuando) : mejores.slice(0, 3), { ahora: cuando }),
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
  if (diaria || args.has("--alertas")) {
    const alertas = ofertasParaAlertar(estado, ahora);
    const m = alertasDelDia(alertas, { ahora }); // todas en un solo email (pedido de Abel, 2026-12-04)
    if (m) {
      await enviarUno(m);
      marcarEnviadas(estado, alertas, "alerta", ahora);
      await guardarEstado(estado); // si después falla el resumen, las alertas no se repiten
    } else console.log("Alertas: ninguna oferta nueva con 90 o más.");
  }
  if (args.has("--resumen") || (diaria && tocaResumen(estado, ahora))) {
    const ofertas = ofertasDelResumen(estado, ahora);
    const m = resumenSemanal(ofertas, { ahora });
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
