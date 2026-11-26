/**
 * H5 · Cadena de respaldo (RNF-02): Gemini → GitHub Models → Groq.
 * - 429 (cuota) o error de configuración: se pasa al siguiente sin reintentar.
 * - Otro error o respuesta inválida: se reintenta una vez con el mismo; si vuelve a fallar, al siguiente.
 * - Cada proveedor respeta su pausa entre pedidos y su presupuesto diario.
 * - Si fallan todos, el lote queda en cola para la próxima corrida.
 */
import { LlmError, type PedidoJson, type Proveedor } from "./tipos.ts";

/** Pedidos usados hoy por proveedor (se guarda en el estado para respetar el presupuesto entre corridas). */
export interface UsoDiario {
  fecha: string; // AAAA-MM-DD, hora Argentina
  pedidos: Record<string, number>;
}

export interface Respuesta<T> {
  valor: T;
  proveedor: string;
  modelo: string;
}

export class SinProveedoresError extends Error {
  readonly motivos: string[];
  constructor(motivos: string[]) {
    super(`Ningún modelo pudo responder: ${motivos.join(" | ")}`);
    this.name = "SinProveedoresError";
    this.motivos = motivos;
  }
}

/** Respuesta que no cumple el formato pedido (JSON roto, campos faltantes…). */
export class RespuestaInvalidaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "RespuestaInvalidaError";
  }
}

export const fechaArgentina = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" });

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface OpcionesCadena {
  uso?: UsoDiario;
  ahora?: () => Date;
  esperar?: (ms: number) => Promise<void>;
  log?: (linea: string) => void;
}

export class Cadena {
  readonly uso: UsoDiario;
  private readonly proveedores: Proveedor[];
  private readonly ahora: () => Date;
  private readonly esperar: (ms: number) => Promise<void>;
  private readonly log: (linea: string) => void;
  private readonly fuera = new Map<string, string>(); // proveedor → motivo
  private readonly ultimoPedido = new Map<string, number>();

  constructor(proveedores: Proveedor[], opciones: OpcionesCadena = {}) {
    this.proveedores = proveedores;
    this.ahora = opciones.ahora ?? (() => new Date());
    this.esperar = opciones.esperar ?? dormir;
    this.log = opciones.log ?? (() => {});
    const hoy = fechaArgentina(this.ahora());
    this.uso = opciones.uso?.fecha === hoy ? opciones.uso : { fecha: hoy, pedidos: {} };
  }

  /** Pedidos que quedan hoy entre todos los proveedores disponibles. */
  get pedidosDisponibles(): number {
    return this.proveedores
      .filter((p) => !this.fuera.has(p.nombre))
      .reduce((n, p) => n + Math.max(0, p.presupuestoDiario - (this.uso.pedidos[p.nombre] ?? 0)), 0);
  }

  /** El próximo proveedor que se va a usar (para armar el lote a su medida). */
  get proximo(): Proveedor | undefined {
    return this.proveedores.find((p) => !this.fuera.has(p.nombre) && (this.uso.pedidos[p.nombre] ?? 0) < p.presupuestoDiario);
  }

  /** `armar` recibe el proveedor y devuelve el pedido a su medida y cómo validar la respuesta. */
  async pedir<T>(armar: (p: Proveedor) => { pedido: PedidoJson; validar: (texto: string) => T }): Promise<Respuesta<T>> {
    const motivos: string[] = [];
    for (const p of this.proveedores) {
      const fuera = this.fuera.get(p.nombre);
      if (fuera) {
        motivos.push(`${p.nombre}: ${fuera}`);
        continue;
      }
      for (let intento = 1; intento <= 2; intento++) {
        if ((this.uso.pedidos[p.nombre] ?? 0) >= p.presupuestoDiario) {
          this.fuera.set(p.nombre, `presupuesto diario usado (${p.presupuestoDiario} pedidos)`);
          break;
        }
        await this.respetarPausa(p);
        this.uso.pedidos[p.nombre] = (this.uso.pedidos[p.nombre] ?? 0) + 1;
        try {
          const { pedido, validar } = armar(p);
          const texto = await p.generarJson(pedido);
          return { valor: validar(texto), proveedor: p.nombre, modelo: p.modelo };
        } catch (e) {
          const err = e as Error;
          if (err instanceof LlmError && (err.esCuota || err.esConfiguracion)) {
            this.fuera.set(p.nombre, err.message);
            this.log(`⚠️  ${p.nombre}: ${err.message} → paso al siguiente modelo`);
            break;
          }
          this.log(`⚠️  ${p.nombre} (intento ${intento}): ${err.message}`);
          if (intento === 2) motivos.push(`${p.nombre}: ${err.message}`);
        }
      }
      const motivo = this.fuera.get(p.nombre);
      if (motivo && !motivos.some((m) => m.startsWith(`${p.nombre}:`))) motivos.push(`${p.nombre}: ${motivo}`);
    }
    throw new SinProveedoresError(motivos);
  }

  private async respetarPausa(p: Proveedor): Promise<void> {
    const ultimo = this.ultimoPedido.get(p.nombre);
    const ahora = this.ahora().getTime();
    if (ultimo !== undefined && ahora - ultimo < p.pausaMs) await this.esperar(p.pausaMs - (ahora - ultimo));
    this.ultimoPedido.set(p.nombre, this.ahora().getTime());
  }
}
