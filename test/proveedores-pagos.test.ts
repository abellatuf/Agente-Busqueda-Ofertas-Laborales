import { describe, expect, it } from "vitest";
import { leerEnvModelos } from "../src/env.ts";
import { crearProveedorAnthropic, esquemaEstricto } from "../src/llm/anthropic.ts";
import { crearProveedorOpenAI } from "../src/llm/openai-compatible.ts";
import { proveedoresDisponibles } from "../src/llm/proveedores.ts";
import { LlmError } from "../src/llm/tipos.ts";
import { ESQUEMA } from "../src/pipeline/scoring.ts";

const pedido = { sistema: "s", usuario: "u", esquema: ESQUEMA };

function fetchFalso(status: number, cuerpo: unknown, visto: { url?: string; body?: Record<string, unknown>; headers?: Headers } = {}) {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    visto.url = String(url);
    visto.body = JSON.parse(String(init?.body));
    visto.headers = new Headers(init?.headers);
    return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
}

const mensaje = (texto: string, stop_reason = "end_turn") => ({
  id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason, stop_sequence: null,
  content: [{ type: "text", text: texto }], usage: { input_tokens: 1, output_tokens: 1 },
});

describe("proveedores pagos", () => {
  it("Claude: pide salida estructurada con el esquema estricto y sin temperature", async () => {
    const visto: { url?: string; body?: Record<string, unknown>; headers?: Headers } = {};
    const p = crearProveedorAnthropic({ apiKey: "k", modelo: "claude-haiku-5-5" }, fetchFalso(200, mensaje('{"scores":[]}'), visto));
    expect(await p.generarJson(pedido)).toBe('{"scores":[]}');
    expect(visto.url).toContain("/v1/messages");
    expect(visto.headers?.get("authorization")).toBe("Bearer k"); // así manda la clave el SDK 1.x
    expect(visto.body).not.toHaveProperty("temperature");
    const formato = (visto.body?.output_config as { format: { schema: Record<string, unknown> } }).format;
    expect(formato.schema.additionalProperties).toBe(false);
    expect(p.ofertasPorPedido).toBe(10);
  });

  it("Claude: 529 (saturado) y 429 salen como LlmError con su status", async () => {
    const error = { type: "error", error: { type: "overloaded_error", message: "Overloaded" } };
    const e529 = await crearProveedorAnthropic({ apiKey: "k", modelo: "m" }, fetchFalso(529, error)).generarJson(pedido).catch((e) => e);
    expect(e529).toBeInstanceOf(LlmError);
    expect((e529 as LlmError).esSaturacion).toBe(true);
    const e429 = await crearProveedorAnthropic({ apiKey: "k", modelo: "m" }, fetchFalso(429, error)).generarJson(pedido).catch((e) => e);
    expect((e429 as LlmError).esCuota).toBe(true);
  });

  it("Claude: un rechazo (refusal) es un error, no una respuesta vacía", async () => {
    const e = await crearProveedorAnthropic({ apiKey: "k", modelo: "m" }, fetchFalso(200, mensaje("", "refusal"))).generarJson(pedido).catch((x) => x);
    expect((e as LlmError).message).toMatch(/refusal/);
  });

  it("el esquema estricto cierra todos los objetos", () => {
    const s = esquemaEstricto(ESQUEMA) as { additionalProperties: boolean; properties: { scores: { items: { additionalProperties: boolean } } } };
    expect(s.additionalProperties).toBe(false);
    expect(s.properties.scores.items.additionalProperties).toBe(false);
    expect((ESQUEMA as { additionalProperties?: boolean }).additionalProperties).toBeUndefined();
  });

  it("OpenAI: va a api.openai.com, sin temperature y con lotes de 10", async () => {
    const visto: { url?: string; body?: Record<string, unknown> } = {};
    const p = crearProveedorOpenAI({ token: "t", modelo: "gpt-6-luna" }, fetchFalso(200, { choices: [{ message: { content: '{"scores":[]}' } }] }, visto));
    expect(await p.generarJson(pedido)).toBe('{"scores":[]}');
    expect(visto.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(visto.body).not.toHaveProperty("temperature");
    expect(p.ofertasPorPedido).toBe(10);
  });

  it("los pagos van primero en la cadena solo si tienen clave", () => {
    const base = { GEMINI_API_KEY: "g", GROQ_API_KEY: "q" };
    expect(proveedoresDisponibles(leerEnvModelos(base)).map((p) => p.nombre)).toEqual(["gemini", "groq"]);
    const conPagos = leerEnvModelos({ ...base, ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o" });
    expect(proveedoresDisponibles(conPagos).map((p) => p.nombre)).toEqual(["anthropic", "openai", "gemini", "groq"]);
    expect(proveedoresDisponibles(conPagos, "openai").map((p) => p.modelo)).toEqual(["gpt-6-luna"]);
    expect(conPagos.anthropicModel).toBe("claude-haiku-5-5");
  });
});
