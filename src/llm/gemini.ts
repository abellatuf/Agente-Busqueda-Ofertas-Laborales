/**
 * Cliente mínimo de Gemini (API REST de Google AI Studio).
 * En el H0 solo se usa para verificar la conexión; el scoring llega en el H5.
 */
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiError extends Error {
  readonly status: number;
  constructor(status: number, mensaje: string) {
    super(mensaje);
    this.name = "GeminiError";
    this.status = status;
  }
}

type Fetch = typeof fetch;

export async function generarTexto(
  opciones: { apiKey: string; modelo: string; prompt: string },
  fetchImpl: Fetch = fetch,
): Promise<string> {
  const respuesta = await fetchImpl(`${BASE_URL}/${encodeURIComponent(opciones.modelo)}:generateContent`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // La clave va en un header, nunca en la URL (no queda en logs).
      "x-goog-api-key": opciones.apiKey,
    },
    body: JSON.stringify({ contents: [{ parts: [{ text: opciones.prompt }] }] }),
  });

  if (!respuesta.ok) {
    const cuerpo = await respuesta.text().catch(() => "");
    const detalle = extraerMensajeDeError(cuerpo);
    const pista =
      respuesta.status === 429
        ? " (cuota de la capa gratuita agotada: se reintenta en la próxima corrida)"
        : respuesta.status === 400 || respuesta.status === 403
          ? " (revisá GEMINI_API_KEY y el nombre del modelo)"
          : "";
    throw new GeminiError(respuesta.status, `Gemini respondió ${respuesta.status}${pista}: ${detalle}`);
  }

  const datos = (await respuesta.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const texto = datos.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!texto) throw new GeminiError(200, "Gemini respondió sin texto.");
  return texto;
}

function extraerMensajeDeError(cuerpo: string): string {
  try {
    const json = JSON.parse(cuerpo) as { error?: { message?: string } };
    return json.error?.message ?? cuerpo.slice(0, 200);
  } catch {
    return cuerpo.slice(0, 200);
  }
}
