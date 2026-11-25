/**
 * H1–H3 · `npm run collect`: trae las ofertas de las fuentes, saca las repetidas, aplica los filtros duros
 * y lista las que pasan (con advertencias) y las descartadas (con motivo). Todavía sin modelo (H5).
 */
import { criterios } from "../config/criterios.ts";
import { recolectarHimalayas } from "./collectors/himalayas.ts";
import { recolectarLinkedIn } from "./collectors/linkedin.ts";
import { crearClienteImap } from "./email/imap.ts";
import { leerEnv } from "./env.ts";
import type { ResultadoRecoleccion } from "./collectors/tipos.ts";
import type { Job } from "./job.ts";
import { unificar } from "./pipeline/dedupe.ts";
import { aplicarFiltrosDuros, type ResultadoFiltro } from "./pipeline/hard-filters.ts";
import { cargarEstado, guardarEstado, registrarOfertas, type Estado } from "./state/store.ts";

const DIA = 24 * 60 * 60 * 1000;

/** Desde cuándo leer el buzón: un día antes de la última lectura (por las dudas), o 14 días la primera vez. */
function desdeLinkedIn(estado: Estado, ahora: Date): Date {
  const ultima = estado.ultimaLectura?.linkedin;
  return new Date((ultima ? Date.parse(ultima) : ahora.getTime() - 13 * DIA) - DIA);
}

function recolectores(estado: Estado, ahora: Date): Array<{ fuente: string; correr: () => Promise<ResultadoRecoleccion> }> {
  return [
    { fuente: "himalayas", correr: () => recolectarHimalayas({ busquedas: criterios.busquedas }) },
    {
      fuente: "linkedin",
      correr: async () => {
        const env = leerEnv(); // si faltan las variables de Gmail, esta fuente falla y las demás siguen
        return recolectarLinkedIn({
          conectar: async () => {
            const cliente = crearClienteImap(env.gmailUser, env.gmailAppPassword);
            await cliente.connect();
            return cliente;
          },
          desde: desdeLinkedIn(estado, ahora),
        });
      },
    },
  ];
}

function salario(j: Job): string {
  if (!j.salary) return "";
  const { min, max, currency = "", period = "" } = j.salary;
  const rango = min && max ? `${min}–${max}` : String(min ?? max);
  return ` · ${currency} ${rango} ${period}`.trimEnd();
}

function lugares(j: Job): string {
  const l = j.locationRestrictions;
  if (l.length === 0) return "sin restricción de país";
  return l.length > 4 ? `${l.slice(0, 4).join(", ")} y ${l.length - 4} más` : l.join(", ");
}

/** "rol excluido: \"IT Project Manager\" es de project manager" → "rol excluido (project manager)", para agrupar. */
function motivoCorto(descarte: string): string {
  if (descarte.startsWith("horario")) return "horario fuera de 8–19";
  const excluido = descarte.match(/^rol excluido: .* es de (.+)$/);
  if (excluido) return `rol excluido (${excluido[1]})`;
  return descarte.replace(/:\s.*$/, "").replace(/\s*[("].*$/, "");
}

function linea(j: Job): string {
  const donde = j.location ? `${j.location}${j.workplace ? ` (${j.workplace})` : ""}` : lugares(j);
  return `${j.title} — ${j.company} · ${j.seniority ?? "?"}${salario(j)} · ${donde} · ${j.source}`;
}

async function main() {
  const estado = await cargarEstado();
  const ahora = new Date();
  let huboErrores = false;
  const recolectadas: Job[] = [];

  for (const { fuente, correr } of recolectores(estado, ahora)) {
    let resultado: ResultadoRecoleccion;
    try {
      resultado = await correr();
    } catch (e) {
      // RNF-05: una fuente caída no corta la corrida.
      console.error(`❌ ${fuente}: ${(e as Error).message}`);
      huboErrores = true;
      continue;
    }
    console.log(`${fuente}: ${resultado.ofertas.length} ofertas${resultado.detalle ? ` (${resultado.detalle})` : ""}`);
    recolectadas.push(...resultado.ofertas);
    for (const err of resultado.errores) {
      console.error(`⚠️  ${err}`);
      huboErrores = true;
    }
    if (resultado.errores.length === 0) {
      estado.ultimaLectura = { ...estado.ultimaLectura, [fuente]: ahora.toISOString() };
    }
  }

  // HU-05: la misma oferta en varias fuentes cuenta una vez.
  const unicas = unificar(recolectadas);
  const nuevas = new Set(registrarOfertas(estado, unicas, ahora).map((j) => j.id));
  console.log(`\nTotal: ${recolectadas.length} recolectadas → ${unicas.length} distintas (${nuevas.size} nuevas)`);

  // HU-06: filtros duros, cada descarte con su motivo.
  const pasan: Array<[Job, ResultadoFiltro]> = [];
  const descartadas: Array<[Job, ResultadoFiltro]> = [];
  for (const job of unicas) {
    const r = aplicarFiltrosDuros(job);
    estado.jobs[job.id]!.filtro = r;
    (r.pasa ? pasan : descartadas).push([job, r]);
  }

  const marca = (j: Job) => (nuevas.has(j.id) ? "🆕" : "  ");
  console.log(`\n## ✅ Pasan: ${pasan.length}\n`);
  for (const [j, r] of pasan) {
    console.log(`${marca(j)} ${linea(j)}`);
    for (const a of r.advertencias) console.log(`     ⚠️ ${a}`);
    console.log(`     ${j.url}`);
  }

  console.log(`\n## ❌ Descartadas: ${descartadas.length}\n`);
  for (const [j, r] of descartadas) {
    console.log(`${marca(j)} ${linea(j)}`);
    for (const d of r.descartes) console.log(`     ✗ ${d}`);
  }

  const porMotivo = new Map<string, number>();
  for (const [, r] of descartadas) {
    const motivo = motivoCorto(r.descartes[0]!);
    porMotivo.set(motivo, (porMotivo.get(motivo) ?? 0) + 1);
  }
  console.log("\nMotivos de descarte (el primero de cada oferta):");
  for (const [m, n] of [...porMotivo].sort((a, b) => b[1] - a[1])) console.log(`  ${n} · ${m}`);

  await guardarEstado(estado);
  console.log(`\nEstado guardado: ${Object.keys(estado.jobs).length} ofertas vistas en total (data/jobs.json).`);
  if (huboErrores) process.exitCode = 1;
}

await main();
