/**
 * Convierte un email de alerta de LinkedIn (.eml descargado de Gmail) en un caso de prueba anonimizado.
 *
 *   node scripts/anonimizar-alerta.ts <entrada.eml> <salida.eml> --quitar "Nombre,Apellido"
 *
 * Quita: imágenes (píxeles de seguimiento), parámetros de seguimiento de todos los links,
 * links que no son de ofertas, direcciones de email, el pie "Este email está dirigido a…"
 * y las palabras pasadas en --quitar (nombre y apellido). No guarda en el repo nada de eso.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { simpleParser } from "mailparser";

export function anonimizarHtml(html: string, quitar: string[]): string {
  let s = html
    .replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/href="([^"]*)"/gi, (_, url: string) => {
      const id = url.match(/jobs\/view\/(\d+)/)?.[1];
      return id ? `href="https://www.linkedin.com/comm/jobs/view/${id}/"` : 'href="https://www.linkedin.com/"';
    })
    .replace(/>[^<]*dirigido a[^<]*</gi, "><")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "persona@example.com")
    .replace(/(https?:\/\/[^\s"'<>?]+)\?[^\s"'<>]*/g, "$1");
  for (const palabra of quitar) {
    s = s.replace(new RegExp(palabra.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "Persona");
  }
  return s;
}

async function main() {
  const [entrada, salida, flag, lista] = process.argv.slice(2);
  if (!entrada || !salida) {
    console.error('Uso: node scripts/anonimizar-alerta.ts <entrada.eml> <salida.eml> --quitar "Nombre,Apellido"');
    process.exit(1);
  }
  const quitar = flag === "--quitar" && lista ? lista.split(",").map((p) => p.trim()).filter(Boolean) : [];
  const email = await simpleParser(readFileSync(entrada));
  let asunto = email.subject ?? "";
  for (const p of quitar) asunto = asunto.replace(new RegExp(p, "gi"), "Persona");
  const de = email.from?.value[0]?.address ?? "jobalerts-noreply@linkedin.com";
  const html = anonimizarHtml(typeof email.html === "string" ? email.html : "", quitar);

  const eml = [
    `From: LinkedIn <${de}>`,
    "To: persona@example.com",
    `Subject: =?UTF-8?B?${Buffer.from(asunto, "utf8").toString("base64")}?=`,
    `Date: ${(email.date ?? new Date()).toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    html,
  ].join("\r\n");
  writeFileSync(salida, eml, "utf8");
  console.log(`✅ ${salida} (${Math.round(eml.length / 1024)} KB)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
