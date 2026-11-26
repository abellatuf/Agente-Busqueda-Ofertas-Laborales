/** `npm run eval:estado`: cuántos casos hay por etiqueta y qué falta para cerrar el H4. */
import { cargarDataset, erroresDeForma, pendientes } from "../src/evals/dataset.ts";

const d = await cargarDataset();
const porEtiqueta = new Map<string, number>();
for (const c of d.casos) porEtiqueta.set(c.etiqueta ?? "sin etiquetar", (porEtiqueta.get(c.etiqueta ?? "sin etiquetar") ?? 0) + 1);
console.log(`${d.casos.length} casos: ${[...porEtiqueta].map(([e, n]) => `${n} ${e}`).join(" · ")}`);

const errores = erroresDeForma(d);
for (const e of errores) console.error(`❌ ${e}`);
const falta = pendientes(d);
console.log(falta.length ? `Falta:\n${falta.map((f) => `  - ${f}`).join("\n")}` : "✅ Set de evaluación completo (HU-12 CA1).");
if (errores.length) process.exitCode = 1;
