/**
 * Cliente de Gemini (API REST de Google AI Studio).
 * H0: verificar la conexión (`generarTexto`). H5: proveedor principal del scoring (`crearProveedorGemini`).
 */
import { leerJson, LlmError, mensajeDeError, type Fetch, type PedidoJson, type Proveedor } from "./tipos.ts";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiError extends LlmError {
  constructor(status: number, mensaje: string) {
    super("gemini", status, mensaje);
    this.name = "GeminiError";
  }
}

async function llamar(apiKey: string, modelo: string, cuerpo: unknown, fetchImpl: Fetch): Promise<string> {
  const respuesta = await fetchImpl(`${BASE_URL}/${encodeURIComponent(modelo)}:generateContent`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // La clave va en un header, nunca en la URL (no queda en logs).
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(cuerpo),
  });

  if (!respuesta.ok) {
    const detalle = mensajeDeError(await respuesta.text().catch(() => ""));
    const pista =
      respuesta.status === 429
        ? " (cuota de la capa gratuita agotada: se reintenta en la próxima corrida)"
        : respuesta.status === 400 || respuesta.status === 403
          ? " (revisá GEMINI_API_KEY y el nombre del modelo)"
          : "";
    throw new GeminiError(respuesta.status, `Gemini respondió ${respuesta.status}${pista}: ${detalle}`);
  }

  const datos = await leerJson<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>("gemini", respuesta);
  const texto = datos.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!texto) throw new GeminiError(200, "Gemini respondió sin texto.");
  return texto;
}

export async function generarTexto(
  opciones: { apiKey: string; modelo: string; prompt: string },
  fetchImpl: Fetch = fetch,
): Promise<string> {
  return llamar(opciones.apiKey, opciones.modelo, { contents: [{ parts: [{ text: opciones.prompt }] }] }, fetchImpl);
}

/**
 * Capa gratuita (verificada el 2026-11-25): 20 pedidos/día y 5 por minuto por proyecto de Google Cloud.
 * El agente usa hasta 15 por día (deja 5 de reserva) y uno cada 15 s.
 */
export function crearProveedorGemini(
  opciones: { apiKey: string; modelo: string },
  fetchImpl: Fetch = fetch,
): Proveedor {
  return {
    nombre: "gemini",
    modelo: opciones.modelo,
    pausaMs: 15_000,
    presupuestoDiario: 15,
    ofertasPorPedido: 10,
    caracteresPorOferta: 6000,
    generarJson: (p: PedidoJson) =>
      llamar(
        opciones.apiKey,
        opciones.modelo,
        {
          systemInstruction: { parts: [{ text: p.sistema }] },
          contents: [{ role: "user", parts: [{ text: p.usuario }] }],
          generationConfig: { responseMimeType: "application/json", responseSchema: p.esquema, temperature: 0.2 },
        },
        fetchImpl,
      ),
  };
}
