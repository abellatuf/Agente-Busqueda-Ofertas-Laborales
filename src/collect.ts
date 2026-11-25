/**
 * H1 · `npm run collect`: trae las ofertas de las fuentes, las suma al estado y las muestra en consola.
 * Todavía sin filtros duros (H3) ni modelo (H5).
 */
import { criterios } from "../config/criterios.ts";
import { recolectarHimalayas } from "./collectors/himalayas.ts";
import type { ResultadoRecoleccion } from "./collectors/tipos.ts";
import type { Job } from "./job.ts";
import { cargarEstado, guardarEstado, registrarOfertas } from "./state/store.ts";

const recolectores: Array<{ fuente: string; correr: () => Promise<ResultadoRecoleccion> }> = [
  { fuente: "himalayas", correr: () => recolectarHimalayas({ busquedas: criterios.busquedas }) },
];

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

async function main() {
  const estado = await cargarEstado();
  let huboErrores = false;

  for (const { fuente, correr } of recolectores) {
    let resultado: ResultadoRecoleccion;
    try {
      resultado = await correr();
    } catch (e) {
      // RNF-05: una fuente caída no corta la corrida.
      console.error(`❌ ${fuente}: ${(e as Error).message}`);
      huboErrores = true;
      continue;
    }

    const nuevas = registrarOfertas(estado, resultado.ofertas);
    const idsNuevas = new Set(nuevas.map((j) => j.id));
    console.log(`\n## ${fuente}: ${resultado.ofertas.length} ofertas (${nuevas.length} nuevas)\n`);
    for (const j of resultado.ofertas) {
      const marca = idsNuevas.has(j.id) ? "🆕" : "  ";
      console.log(`${marca} ${j.title} — ${j.company} · ${j.seniority ?? "?"}${salario(j)} · ${lugares(j)}`);
      console.log(`   ${j.url}`);
    }
    for (const err of resultado.errores) {
      console.error(`⚠️  ${err}`);
      huboErrores = true;
    }
  }

  await guardarEstado(estado);
  console.log(`\nEstado guardado: ${Object.keys(estado.jobs).length} ofertas vistas en total (data/jobs.json).`);
  if (huboErrores) process.exitCode = 1;
}

await main();
