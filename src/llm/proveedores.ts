/** Arma la cadena [Claude → OpenAI, pagos y opcionales] → Gemini → GitHub Models → Groq con los proveedores que tengan credencial. */
import type { EnvModelos } from "../env.ts";
import { Cadena, type OpcionesCadena } from "./cadena.ts";
import { crearProveedorAnthropic } from "./anthropic.ts";
import { crearProveedorGemini } from "./gemini.ts";
import { crearProveedorGithubModels, crearProveedorGroq, crearProveedorOpenAI } from "./openai-compatible.ts";
import type { Proveedor } from "./tipos.ts";

export const NOMBRES_DE_PROVEEDORES = ["anthropic", "openai", "gemini", "github-models", "groq"] as const;

/** `solo`: usar un único proveedor (para comparar modelos con el set de evaluación). */
export function proveedoresDisponibles(env: EnvModelos, solo?: string): Proveedor[] {
  const p: Proveedor[] = [];
  if (env.anthropicApiKey) p.push(crearProveedorAnthropic({ apiKey: env.anthropicApiKey, modelo: env.anthropicModel }));
  if (env.openaiApiKey) p.push(crearProveedorOpenAI({ token: env.openaiApiKey, modelo: env.openaiModel }));
  p.push(crearProveedorGemini({ apiKey: env.geminiApiKey, modelo: env.geminiModel }));
  if (env.githubModelsToken) p.push(crearProveedorGithubModels({ token: env.githubModelsToken, modelo: env.githubModelsModel }));
  if (env.groqApiKey) p.push(crearProveedorGroq({ token: env.groqApiKey, modelo: env.groqModel }));
  if (!solo) return p;
  const elegido = p.filter((x) => x.nombre === solo);
  if (!elegido.length) throw new Error(`El proveedor "${solo}" no está disponible (¿falta su credencial?). Opciones: ${p.map((x) => x.nombre).join(", ")}`);
  return elegido;
}

export function crearCadena(env: EnvModelos, opciones: OpcionesCadena & { solo?: string } = {}): Cadena {
  return new Cadena(proveedoresDisponibles(env, opciones.solo), opciones);
}
