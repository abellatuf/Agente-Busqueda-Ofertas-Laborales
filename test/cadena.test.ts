import { describe, expect, it } from "vitest";
import { Cadena, RespuestaInvalidaError, SinProveedoresError } from "../src/llm/cadena.ts";
import { crearProveedorGemini } from "../src/llm/gemini.ts";
import { crearProveedorGroq } from "../src/llm/openai-compatible.ts";
import { LlmError, type Proveedor } from "../src/llm/tipos.ts";

/** Proveedor falso que responde con la lista de respuestas dada (texto o error). */
function falso(nombre: string, respuestas: Array<string | Error>, extra: Partial<Proveedor> = {}) {
  const llamadas: string[] = [];
  const p: Proveedor = {
    nombre,
    modelo: `${nombre}-modelo`,
    pausaMs: 0,
    presupuestoDiario: 10,
    ofertasPorPedido: 10,
    caracteresPorOferta: 6000,
    async generarJson(pedido) {
      llamadas.push(pedido.usuario);
      const r = respuestas.shift() ?? new Error("sin más respuestas");
      if (r instanceof Error) throw r;
      return r;
    },
    ...extra,
  };
  return { p, llamadas };
}

const pedido = { pedido: { sistema: "s", usuario: "u", esquema: {} }, validar: (t: string) => JSON.parse(t) as { ok: boolean } };
const armar = () => pedido;
const sinEsperas = { esperar: async () => {} };

describe("cadena de respaldo (RNF-02)", () => {
  it("usa el primer proveedor si responde bien", async () => {
    const a = falso("gemini", ['{"ok":true}']);
    const b = falso("groq", ['{"ok":true}']);
    const r = await new Cadena([a.p, b.p], sinEsperas).pedir(armar);
    expect(r).toEqual({ valor: { ok: true }, proveedor: "gemini", modelo: "gemini-modelo" });
    expect(b.llamadas).toEqual([]);
  });

  it("ante un 429 pasa al siguiente sin reintentar, y no vuelve a usarlo en la corrida", async () => {
    const a = falso("gemini", [new LlmError("gemini", 429, "cuota")]);
    const b = falso("groq", ['{"ok":1}', '{"ok":2}']);
    const cadena = new Cadena([a.p, b.p], sinEsperas);
    expect((await cadena.pedir(armar)).proveedor).toBe("groq");
    expect((await cadena.pedir(armar)).proveedor).toBe("groq");
    expect(a.llamadas).toHaveLength(1);
  });

  it("ante un error de red o respuesta inválida reintenta una vez con el mismo", async () => {
    const a = falso("gemini", [new Error("timeout"), '{"ok":true}']);
    expect((await new Cadena([a.p], sinEsperas).pedir(armar)).proveedor).toBe("gemini");

    const b = falso("gemini", ["no es json", "tampoco"]);
    const c = falso("groq", ['{"ok":true}']);
    expect((await new Cadena([b.p, c.p], sinEsperas).pedir(armar)).proveedor).toBe("groq");
    expect(b.llamadas).toHaveLength(2);
  });

  it("si fallan todos, lanza SinProveedoresError con los motivos", async () => {
    const a = falso("gemini", [new LlmError("gemini", 429, "cuota agotada")]);
    const b = falso("groq", [new LlmError("groq", 401, "token inválido")]);
    await expect(new Cadena([a.p, b.p], sinEsperas).pedir(armar)).rejects.toThrow(SinProveedoresError);
  });

  it("respeta el presupuesto diario y lo cuenta por día (hora Argentina)", async () => {
    const a = falso("gemini", ['{"ok":1}', '{"ok":2}', '{"ok":3}'], { presupuestoDiario: 2 });
    const ahora = () => new Date("2026-11-27T02:00:00Z"); // 23:00 del 26 en Argentina
    const cadena = new Cadena([a.p], { ...sinEsperas, ahora, uso: { fecha: "2026-11-26", pedidos: { gemini: 1 } } });
    await cadena.pedir(armar);
    await expect(cadena.pedir(armar)).rejects.toThrow(/presupuesto diario/);
    expect(cadena.uso).toEqual({ fecha: "2026-11-26", pedidos: { gemini: 2 } });

    const otroDia = new Cadena([a.p], { ...sinEsperas, ahora: () => new Date("2026-11-27T12:00:00Z"), uso: cadena.uso });
    expect(otroDia.uso.pedidos).toEqual({});
  });

  it("espera la pausa entre pedidos al mismo proveedor", async () => {
    const esperas: number[] = [];
    let t = 0;
    const a = falso("gemini", ['{"ok":1}', '{"ok":2}'], { pausaMs: 15_000 });
    const cadena = new Cadena([a.p], { ahora: () => new Date(t), esperar: async (ms) => void esperas.push(ms) });
    await cadena.pedir(armar);
    t = 5_000;
    await cadena.pedir(armar);
    expect(esperas).toEqual([10_000]);
  });

  it("saturado (503): espera, reintenta (cada intento cuenta para la cuota) y responde cuando se libera", async () => {
    const esperas: number[] = [];
    const saturado = () => new LlmError("gemini", 503, "high demand");
    const a = falso("gemini", [saturado(), saturado(), saturado(), '{"ok":true}']);
    const cadena = new Cadena([a.p], { esperar: async (ms) => void esperas.push(ms) });
    expect((await cadena.pedir(armar)).proveedor).toBe("gemini");
    expect(esperas).toEqual([30_000, 60_000, 120_000]);
    expect(cadena.uso.pedidos.gemini).toBe(4);
  });

  it("saturado (503) después de todas las esperas: queda fuera por la corrida", async () => {
    const esperas: number[] = [];
    const saturado = () => new LlmError("gemini", 503, "high demand");
    const a = falso("gemini", Array.from({ length: 4 }, saturado));
    const b = falso("groq", ['{"ok":1}', '{"ok":2}']);
    const cadena = new Cadena([a.p, b.p], { esperar: async (ms) => void esperas.push(ms) });
    expect((await cadena.pedir(armar)).proveedor).toBe("groq");
    expect((await cadena.pedir(armar)).proveedor).toBe("groq");
    expect(a.llamadas).toHaveLength(4); // no lo vuelve a intentar en el segundo lote
    expect(esperas).toEqual([30_000, 60_000, 120_000]);
    expect(cadena.uso.pedidos.gemini).toBe(4);
  });

  it("RespuestaInvalidaError es un error común: se reintenta", () => {
    expect(new RespuestaInvalidaError("x")).toBeInstanceOf(Error);
  });
});

describe("clientes de los proveedores", () => {
  it("Gemini pide JSON con esquema y manda la clave en un header", async () => {
    let cuerpo: Record<string, any> = {};
    let headers: Record<string, string> = {};
    const fetchFalso = (async (_url: string, init: RequestInit) => {
      cuerpo = JSON.parse(String(init.body));
      headers = init.headers as Record<string, string>;
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"scores":[]}' }] } }] }));
    }) as unknown as typeof fetch;
    const p = crearProveedorGemini({ apiKey: "clave", modelo: "gemini-3.6-flash" }, fetchFalso);
    expect(await p.generarJson({ sistema: "s", usuario: "u", esquema: { type: "object" } })).toBe('{"scores":[]}');
    expect(cuerpo.generationConfig).toMatchObject({ responseMimeType: "application/json", responseSchema: { type: "object" } });
    expect(cuerpo.systemInstruction.parts[0].text).toBe("s");
    expect(headers["x-goog-api-key"]).toBe("clave");
  });

  it("Groq (compatible con OpenAI) usa Bearer, json_object, y un 429 sale como cuota", async () => {
    let headers: Record<string, string> = {};
    const ok = (async (_u: string, init: RequestInit) => {
      headers = init.headers as Record<string, string>;
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"scores":[]}' } }] }));
    }) as unknown as typeof fetch;
    expect(await crearProveedorGroq({ token: "t", modelo: "m" }, ok).generarJson({ sistema: "s", usuario: "u", esquema: {} })).toBe('{"scores":[]}');
    expect(headers.authorization).toBe("Bearer t");

    const cuota = (async () => new Response(JSON.stringify({ error: { message: "Rate limit" } }), { status: 429 })) as unknown as typeof fetch;
    const err = await crearProveedorGroq({ token: "t", modelo: "m" }, cuota).generarJson({ sistema: "s", usuario: "u", esquema: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect((err as LlmError).esCuota).toBe(true);
  });

  it("un 200 que no es JSON (ej.: \"OK\") sale como error de configuración, sin reintentos", async () => {
    const ok = (async () => new Response("OK\n", { headers: { "content-type": "text/plain" } })) as unknown as typeof fetch;
    const err = await crearProveedorGroq({ token: "t", modelo: "m" }, ok).generarJson({ sistema: "s", usuario: "u", esquema: {} }).catch((e) => e);
    expect((err as LlmError).esConfiguracion).toBe(true);
    expect((err as LlmError).message).toMatch(/no es JSON \(text\/plain\): "OK"/);
  });
});
