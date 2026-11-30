/**
 * Proveedores con API compatible con OpenAI (chat completions): GitHub Models y Groq (capas gratuitas) y OpenAI (pago).
 * Comparten este cliente; cambian la URL, el token y el modelo.
 */
import { leerJson, LlmError, mensajeDeError, type Fetch, type PedidoJson, type Proveedor } from "./tipos.ts";

interface Config {
  nombre: string;
  url: string;
  token: string;
  modelo: string;
  pausaMs: number;
  presupuestoDiario: number;
  ofertasPorPedido: number;
  caracteresPorOferta: number;
  headers?: Record<string, string>;
  /** Los modelos de razonamiento de OpenAI no aceptan temperature: se omite. */
  sinTemperatura?: boolean;
}

function crear(c: Config, fetchImpl: Fetch): Proveedor {
  return {
    nombre: c.nombre,
    modelo: c.modelo,
    pausaMs: c.pausaMs,
    presupuestoDiario: c.presupuestoDiario,
    ofertasPorPedido: c.ofertasPorPedido,
    caracteresPorOferta: c.caracteresPorOferta,
    async generarJson(p: PedidoJson) {
      const respuesta = await fetchImpl(c.url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${c.token}`, ...c.headers },
        body: JSON.stringify({
          model: c.modelo,
          ...(c.sinTemperatura ? {} : { temperature: 0.2 }),
          // json_object lo aceptan los dos proveedores; el esquema va en el prompt y se valida al recibir.
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: `${p.sistema}\n\nRespondé solo con un JSON que cumpla este esquema:\n${JSON.stringify(p.esquema)}` },
            { role: "user", content: p.usuario },
          ],
        }),
      });
      if (!respuesta.ok) {
        const detalle = mensajeDeError(await respuesta.text().catch(() => ""));
        throw new LlmError(c.nombre, respuesta.status, `${c.nombre} (${c.modelo}) respondió ${respuesta.status}: ${detalle}`);
      }
      const datos = await leerJson<{ choices?: { message?: { content?: string } }[] }>(c.nombre, respuesta);
      const texto = datos.choices?.[0]?.message?.content ?? "";
      if (!texto) throw new LlmError(c.nombre, 200, `${c.nombre} respondió sin texto.`);
      return texto;
    },
  };
}

/**
 * Capa gratuita: ~150 pedidos/día y 15 por minuto en modelos chicos, con hasta 8.000 tokens de entrada por pedido.
 * En Actions alcanza el GITHUB_TOKEN con `models: read`.
 */
export function crearProveedorGithubModels(opciones: { token: string; modelo: string }, fetchImpl: Fetch = fetch): Proveedor {
  return crear(
    {
      nombre: "github-models",
      url: "https://models.github.ai/inference/chat/completions",
      token: opciones.token,
      modelo: opciones.modelo,
      pausaMs: 5_000,
      presupuestoDiario: 100,
      ofertasPorPedido: 4,
      caracteresPorOferta: 2500,
      headers: { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
    },
    fetchImpl,
  );
}

/** Capa gratuita: ~1.000 pedidos/día y 30 por minuto, pero solo ~8.000 tokens por minuto y ~200.000 por día: pedidos chicos y espaciados. */
export function crearProveedorGroq(opciones: { token: string; modelo: string }, fetchImpl: Fetch = fetch): Proveedor {
  return crear(
    {
      nombre: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      token: opciones.token,
      modelo: opciones.modelo,
      pausaMs: 60_000,
      presupuestoDiario: 40,
      ofertasPorPedido: 3,
      caracteresPorOferta: 2000,
    },
    fetchImpl,
  );
}

/** Pago por uso (gpt-6-luna: USD 0,10 / 0,50 por millón de tokens). Acepta pedidos grandes: lotes de 10 con la oferta completa, como Gemini. */
export function crearProveedorOpenAI(opciones: { token: string; modelo: string }, fetchImpl: Fetch = fetch): Proveedor {
  return crear(
    {
      nombre: "openai",
      url: "https://api.openai.com/v1/chat/completions",
      token: opciones.token,
      modelo: opciones.modelo,
      pausaMs: 2_000,
      presupuestoDiario: 50,
      ofertasPorPedido: 10,
      caracteresPorOferta: 6000,
      sinTemperatura: true,
    },
    fetchImpl,
  );
}
