/**
 * Proveedor pago: Claude (API de Anthropic) con el SDK oficial.
 * Usa salida estructurada (`output_config.format`): la respuesta es JSON que cumple el esquema.
 * Los reintentos los maneja la cadena, no el SDK (maxRetries: 0), para que cada intento cuente en el presupuesto.
 */
import Anthropic from "@anthropic-ai/sdk";
import { LlmError, type EsquemaJson, type Fetch, type PedidoJson, type Proveedor } from "./tipos.ts";

/** La salida estructurada exige `additionalProperties: false` en cada objeto del esquema. */
export function esquemaEstricto(e: EsquemaJson): EsquemaJson {
  const copia: EsquemaJson = { ...e };
  if (copia.type === "object") copia.additionalProperties = false;
  if (copia.properties && typeof copia.properties === "object") {
    copia.properties = Object.fromEntries(
      Object.entries(copia.properties as Record<string, EsquemaJson>).map(([k, v]) => [k, esquemaEstricto(v)]),
    );
  }
  if (copia.items && typeof copia.items === "object") copia.items = esquemaEstricto(copia.items as EsquemaJson);
  return copia;
}

/** Pago por uso (USD 0,10 / 0,50 por millón de tokens en Haiku 5.5): sin límite diario práctico; el presupuesto es un tope de seguridad. */
export function crearProveedorAnthropic(opciones: { apiKey: string; modelo: string }, fetchImpl?: Fetch): Proveedor {
  const cliente = new Anthropic({ apiKey: opciones.apiKey, maxRetries: 0, timeout: 180_000, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  return {
    nombre: "anthropic",
    modelo: opciones.modelo,
    pausaMs: 2_000,
    presupuestoDiario: 50,
    ofertasPorPedido: 10,
    caracteresPorOferta: 6000,
    async generarJson(p: PedidoJson) {
      let respuesta: Anthropic.Message;
      try {
        respuesta = await cliente.messages.create({
          model: opciones.modelo,
          max_tokens: 16_000,
          system: p.sistema,
          messages: [{ role: "user", content: p.usuario }],
          output_config: { effort: "medium", format: { type: "json_schema", schema: esquemaEstricto(p.esquema) } },
        });
      } catch (e) {
        // Sin conexión: se propaga tal cual (la cadena espera y reintenta). Con status: 429 cuota, 529/5xx saturado, 4xx configuración.
        if (e instanceof Anthropic.APIError && typeof e.status === "number") {
          throw new LlmError("anthropic", e.status, `Claude (${opciones.modelo}) respondió ${e.status}: ${e.message.slice(0, 200)}`);
        }
        throw e;
      }
      if (respuesta.stop_reason === "refusal") throw new LlmError("anthropic", 200, "Claude rechazó el pedido (refusal).");
      const texto = respuesta.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      if (!texto) throw new LlmError("anthropic", 200, "Claude respondió sin texto.");
      return texto;
    },
  };
}
