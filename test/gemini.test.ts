import { describe, expect, it } from "vitest";
import { GeminiError, generarTexto } from "../src/llm/gemini.ts";

function fetchFalso(status: number, cuerpo: unknown) {
  const llamadas: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    llamadas.push({ url: String(url), init: init ?? {} });
    return new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status });
  }) as typeof fetch;
  return { impl, llamadas };
}

const opciones = { apiKey: "clave-secreta", modelo: "gemini-3.6-flash", prompt: "hola" };

describe("generarTexto", () => {
  it("devuelve el texto de la respuesta y manda la clave en un header, no en la URL", async () => {
    const { impl, llamadas } = fetchFalso(200, {
      candidates: [{ content: { parts: [{ text: "o" }, { text: "k" }] } }],
    });

    expect(await generarTexto(opciones, impl)).toBe("ok");
    expect(llamadas[0]?.url).not.toContain("clave-secreta");
    expect((llamadas[0]?.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("clave-secreta");
  });

  it("explica el 429 como cuota agotada", async () => {
    const { impl } = fetchFalso(429, { error: { message: "Resource exhausted" } });
    await expect(generarTexto(opciones, impl)).rejects.toThrow(/cuota/);
  });

  it("falla con GeminiError si la respuesta no trae texto", async () => {
    const { impl } = fetchFalso(200, { candidates: [] });
    await expect(generarTexto(opciones, impl)).rejects.toBeInstanceOf(GeminiError);
  });
});
