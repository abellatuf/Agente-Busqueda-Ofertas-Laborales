/**
 * H5 · `npm run eval` (HU-12 CA2–CA3, HU-08 CA2): corre el scoring sobre el set de evaluación y lo compara con las etiquetas de Abel.
 *   npm run eval                    → cadena completa (Gemini → GitHub Models → Groq)
 *   npm run eval -- --solo groq     → un solo proveedor, para comparar modelos
 * Aprueba si: ninguna "aplicaria" queda debajo de 70 (o de su scoreMinimo, si Abel la marcó como dudosa aceptable) y todas las "project" (incluido el caso testigo) salen project o mixed (con aviso).
 */
import { cargarDataset, type CasoDeEvaluacion } from "../src/evals/dataset.ts";
import { leerEnvModelos } from "../src/env.ts";
import { crearCadena } from "../src/llm/proveedores.ts";
import { aplicarFiltrosDuros } from "../src/pipeline/hard-filters.ts";
import { puntuarOfertas, type JobScore } from "../src/pipeline/scoring.ts";

const UMBRAL = 70;
const i = process.argv.indexOf("--solo");
const solo = i > 0 ? process.argv[i + 1] : process.env.EVAL_PROVEEDOR || undefined;

const dataset = await cargarDataset();
const casos = dataset.casos.filter((c): c is CasoDeEvaluacion & { job: NonNullable<CasoDeEvaluacion["job"]> } => !!c.job);
const cadena = crearCadena(leerEnvModelos(), { solo: solo === "cadena" ? undefined : solo, log: (l) => console.log(l) });

console.log(`Evaluando ${casos.length} casos${solo && solo !== "cadena" ? ` solo con ${solo}` : " con la cadena de respaldo"}…\n`);
const r = await puntuarOfertas(
  casos.map((c) => ({ job: c.job, advertencias: aplicarFiltrosDuros(c.job).advertencias })),
  cadena,
  { log: (l) => console.log(l) },
);
for (const e of r.errores) console.error(`❌ ${e}`);

const porId = new Map<string, JobScore>(r.scores.map((s) => [s.jobId, s]));
const fallas: string[] = [];
const filas = casos.map((c) => {
  const s = porId.get(c.job.id);
  let veredicto = "·";
  if (!s) {
    veredicto = "sin evaluar";
    fallas.push(`${c.caso}: no se evaluó`);
  } else if (c.etiqueta === "aplicaria" && s.score < (c.scoreMinimo ?? UMBRAL)) {
    veredicto = "❌ falso negativo";
    fallas.push(`${c.caso}: aplicaría, pero score ${s.score}${c.scoreMinimo ? ` (piso de dudosa: ${c.scoreMinimo})` : ""}`);
  } else if (c.etiqueta === "aplicaria" && s.score < UMBRAL) {
    veredicto = `✅ dudosa (piso ${c.scoreMinimo})`;
  } else if (c.etiqueta === "project" && s.roleType === "product") {
    veredicto = "❌ no detectó project";
    fallas.push(`${c.caso}: es project, pero roleType = ${s.roleType}`);
  } else if (c.etiqueta === "no_aplicaria" && s.score >= UMBRAL) {
    veredicto = "⚠️ aparecería en el resumen";
  } else veredicto = "✅";
  return { c, s, veredicto };
});

const orden = { aplicaria: 0, project: 1, no_aplicaria: 2 } as const;
filas.sort((a, b) => orden[a.c.etiqueta ?? "aplicaria"] - orden[b.c.etiqueta ?? "aplicaria"] || (b.s?.score ?? -1) - (a.s?.score ?? -1));
console.log("\n| Caso | Etiqueta | Score | Rol | Seniority | Resultado |");
console.log("|---|---|---|---|---|---|");
for (const { c, s, veredicto } of filas) {
  console.log(`| ${c.caso} | ${c.etiqueta} | ${s?.score ?? "—"}${s?.preliminary ? " (prelim.)" : ""} | ${s?.roleType ?? "—"} | ${s?.seniorityFit ?? "—"} | ${veredicto} |`);
}

console.log("\nDetalle:");
for (const { c, s } of filas) {
  if (!s) continue;
  console.log(`\n[${s.score}] ${c.job.title} — ${c.job.company} (${c.etiqueta}) · ${s.evaluadoPor}`);
  if (s.productCultureSignals.length) console.log(`  ✅ ${s.productCultureSignals.join(" · ")}`);
  if (s.redFlags.length) console.log(`  ⚠️ ${s.redFlags.join(" · ")}`);
  if (s.topes.length) console.log(`  ⛔ ${s.topes.join(" · ")}`);
  console.log(`  Por qué aplicar: ${s.whyApply}`);
}

const usados = Object.entries(cadena.uso.pedidos).map(([p, n]) => `${p}: ${n}`).join(", ");
console.log(`\nPedidos usados: ${usados || "ninguno"}`);
if (fallas.length) {
  console.log(`\n❌ No aprueba (${fallas.length}):\n${fallas.map((f) => `  - ${f}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("\n✅ Aprueba: cero falsos negativos y todos los project detectados como project o mixto (HU-12 CA2, HU-08 CA2).");
}
