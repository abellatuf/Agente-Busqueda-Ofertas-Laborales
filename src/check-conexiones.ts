/**
 * H0 · npm run check:conexiones
 *
 * Prueba las tres conexiones del agente sin tocar nada:
 *   1. IMAP (solo lectura): cuenta las alertas de LinkedIn que hay en el buzón.
 *   2. Gemini: un pedido mínimo (consume 1 pedido de la cuota diaria).
 *   3. SMTP: se envía un email de prueba a sí mismo con el resultado de 1 y 2.
 *
 * Nunca imprime credenciales.
 */
import { leerEnv, EnvError, type Env } from "./env.ts";
import { crearClienteImap, contarAlertasLinkedIn, type ResumenAlertas } from "./email/imap.ts";
import { crearEnviador, crearTransporteGmail } from "./email/smtp.ts";
import { generarTexto } from "./llm/gemini.ts";

type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

async function intentar<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, valor: await fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function probarImap(env: Env): Promise<ResumenAlertas> {
  const cliente = crearClienteImap(env.gmailUser, env.gmailAppPassword);
  await cliente.connect();
  try {
    return await contarAlertasLinkedIn(cliente);
  } finally {
    await cliente.logout().catch(() => {});
  }
}

async function probarGemini(env: Env): Promise<string> {
  const texto = await generarTexto({
    apiKey: env.geminiApiKey,
    modelo: env.geminiModel,
    prompt: 'Respondé solo con la palabra "ok".',
  });
  return texto.trim().slice(0, 50);
}

function linea(nombre: string, r: Resultado<unknown>, detalle: string): string {
  return r.ok ? `✅ ${nombre}: ${detalle}` : `❌ ${nombre}: ${r.error}`;
}

async function main(): Promise<number> {
  let env: Env;
  try {
    env = leerEnv();
  } catch (e) {
    console.error(`❌ ${e instanceof EnvError || e instanceof Error ? e.message : String(e)}`);
    return 1;
  }

  console.log("Probando conexiones del Agente de Ofertas…\n");

  const imap = await intentar(() => probarImap(env));
  const imapDetalle = imap.ok
    ? `buzón abierto en solo lectura (${imap.valor.carpeta}); ${imap.valor.totalAlertas} emails de alertas de LinkedIn ` +
      `(${Object.entries(imap.valor.porRemitente)
        .map(([r, n]) => `${r}: ${n}`)
        .join(", ")})`
    : "";
  console.log(linea("Gmail IMAP", imap, imapDetalle));

  const gemini = await intentar(() => probarGemini(env));
  console.log(linea(`Gemini (${env.geminiModel})`, gemini, gemini.ok ? `respondió "${gemini.valor}"` : ""));

  const resumenTexto = [
    "Prueba de conexiones del Agente de Ofertas (H0).",
    "",
    linea("Gmail IMAP", imap, imapDetalle),
    linea(`Gemini (${env.geminiModel})`, gemini, gemini.ok ? `respondió "${gemini.valor}"` : ""),
    "✅ Gmail SMTP: si estás leyendo esto, el envío funciona.",
    "",
    "Límites de la capa gratuita de Gemini: https://aistudio.google.com/usage",
  ].join("\n");

  const enviador = crearEnviador(env.gmailUser, crearTransporteGmail(env.gmailUser, env.gmailAppPassword));
  const smtp = await intentar(() =>
    enviador.enviarAMiMismo({
      asunto: "✅ Agente Ofertas: prueba de conexiones",
      texto: resumenTexto,
      html: `<pre style="font-family:system-ui,sans-serif;white-space:pre-wrap">${escaparHtml(resumenTexto)}</pre>`,
    }),
  );
  console.log(linea("Gmail SMTP", smtp, "email de prueba enviado a la propia cuenta"));

  const todoOk = imap.ok && gemini.ok && smtp.ok;
  console.log(todoOk ? "\nTodo OK." : "\nHay conexiones con error (ver arriba).");
  return todoOk ? 0 : 1;
}

function escaparHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

process.exitCode = await main();
