/** H7 · Reglas de la corrida diaria (HU-11): cuándo toca el resumen, qué se deja de guardar y qué fuente está caída. */
import { fechaArgentina } from "../llm/cadena.ts";
import type { Estado } from "../state/store.ts";
import { fueraDeGetOnBrd } from "./seleccion.ts";

const DIA = 24 * 60 * 60 * 1000;

/**
 * El resumen sale los lunes (hora Argentina). Si el lunes no hubo corrida o falló, sale en la siguiente.
 * Sin resúmenes previos, espera al primer lunes.
 */
export function tocaResumen(estado: Estado, ahora = new Date()): boolean {
  const hoy = new Date(`${fechaArgentina(ahora)}T12:00:00Z`);
  const desdeElLunes = (hoy.getUTCDay() + 6) % 7;
  if (!estado.ultimoResumen) return desdeElLunes === 0;
  return estado.ultimoResumen < new Date(hoy.getTime() - desdeElLunes * DIA).toISOString().slice(0, 10);
}

/**
 * Fuentes que cumplen hoy 3 días fallando, desde la primera falla: también avisa una fuente que nunca se leyó bien. Se avisa ese día y no todos los siguientes:
 * una fuente caída no corta la corrida (RNF-05), pero tampoco puede quedar caída sin que Abel se entere.
 */
export function fuentesCaidas(estado: Estado, ahora = new Date()): string[] {
  return Object.entries(estado.fallandoDesde ?? {})
    .filter(([, cuando]) => Math.round((ahora.getTime() - Date.parse(cuando)) / DIA) === 3)
    .map(([fuente]) => fuente);
}

/**
 * Lo que no hace falta seguir guardando:
 * - Get on Board pide sacar lo que su API ya no devuelve. Si ya salió en un email queda el registro, sin la descripción.
 * - Descripciones de ofertas que no se ven hace 30 días, para que el archivo no crezca sin límite.
 */
export function depurar(estado: Estado, ahora = new Date()): void {
  for (const [id, o] of Object.entries(estado.jobs)) {
    if (fueraDeGetOnBrd(o, estado, ahora)) {
      if (o.enviado) delete o.job.description;
      else delete estado.jobs[id];
    } else if (ahora.getTime() - Date.parse(o.lastSeenAt) > 30 * DIA) {
      delete o.job.description;
    }
  }
}
