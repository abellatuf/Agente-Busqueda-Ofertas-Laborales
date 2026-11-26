/**
 * H5 · Tipos comunes de la capa de modelos (RNF-02): cada proveedor sabe generar un JSON
 * a partir de un prompt; la cadena de respaldo decide a cuál pedirle.
 */
export type Fetch = typeof fetch;

/** Esquema JSON (subconjunto OpenAPI que aceptan Gemini y los clientes compatibles con OpenAI). */
export type EsquemaJson = Record<string, unknown>;

export interface PedidoJson {
  /** Instrucciones fijas: perfil, reglas y formato de salida. */
  sistema: string;
  /** Las ofertas del lote. */
  usuario: string;
  esquema: EsquemaJson;
}

export interface Proveedor {
  /** "gemini" | "github-models" | "groq" */
  nombre: string;
  modelo: string;
  /** Pausa mínima entre pedidos, para no pasar el límite por minuto. */
  pausaMs: number;
  /** Pedidos por día que el agente se permite usar (por debajo del límite de la capa gratuita). */
  presupuestoDiario: number;
  /** Cuántas ofertas entran en un pedido y cuánto texto de cada una (los respaldos aceptan pedidos más chicos). */
  ofertasPorPedido: number;
  caracteresPorOferta: number;
  generarJson(pedido: PedidoJson): Promise<string>;
}

export class LlmError extends Error {
  readonly proveedor: string;
  readonly status: number;
  constructor(proveedor: string, status: number, mensaje: string) {
    super(mensaje);
    this.name = "LlmError";
    this.proveedor = proveedor;
    this.status = status;
  }
  /** 429: cuota agotada → se pasa al siguiente proveedor sin reintentar. */
  get esCuota(): boolean {
    return this.status === 429;
  }
  /** 401/403/404: credencial o modelo mal configurados; 413: pedido más grande de lo que acepta. No sirve reintentar. */
  get esConfiguracion(): boolean {
    return [401, 403, 404, 413].includes(this.status);
  }
  /** 5xx: el modelo está saturado o caído ("high demand"). Se reintenta después de una espera, sin gastar presupuesto. */
  get esSaturacion(): boolean {
    return this.status >= 500;
  }
}

/** Lee el cuerpo de una respuesta 200 como JSON; si no lo es (ej.: un proxy que responde "OK"), es un error de configuración. */
export async function leerJson<T>(proveedor: string, respuesta: Response): Promise<T> {
  const texto = await respuesta.text();
  try {
    return JSON.parse(texto) as T;
  } catch {
    const tipo = respuesta.headers.get("content-type") ?? "sin content-type";
    throw new LlmError(proveedor, 404, `${proveedor} devolvió algo que no es JSON (${tipo}): "${texto.slice(0, 80).trim()}". Revisá la URL, el token y el modelo.`);
  }
}

/** Mensaje de error de una API (JSON con `error.message` o texto), recortado y sin secretos. */
export function mensajeDeError(cuerpo: string): string {
  try {
    const json = JSON.parse(cuerpo) as { error?: { message?: string } | string };
    const e = json.error;
    return (typeof e === "string" ? e : e?.message) ?? cuerpo.slice(0, 200);
  } catch {
    return cuerpo.slice(0, 200);
  }
}
