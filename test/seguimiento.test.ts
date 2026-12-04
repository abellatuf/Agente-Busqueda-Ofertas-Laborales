import { describe, expect, it } from "vitest";
import { interpretarRespuesta, leerEmailRespuesta, registrarRespuestas, type EmailRespuesta } from "../src/email/respuestas.ts";
import { alertasDelDia, respuestasNoEntendidas, resumenSemanal } from "../src/email/templates.ts";
import type { Job } from "../src/job.ts";
import type { JobScore } from "../src/pipeline/scoring.ts";
import { asignarCodigos, colaDePuntaje, embudo, ofertasDelResumen, ofertasParaAlertar } from "../src/pipeline/seleccion.ts";
import { estadoVacio, type Estado } from "../src/state/store.ts";

const ahora = new Date("2026-12-07T11:00:00Z"); // lunes
const hace = (dias: number) => new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000).toISOString();
const job = (id: string): Job => ({
  id, source: "himalayas", url: `https://example.com/${id}`, title: `PM ${id}`, company: `Empresa ${id}`,
  description: "Discovery.", locationRestrictions: [], publishedAt: hace(1),
});
const score = (n: number) => ({ score: n, preliminary: false, productCultureSignals: [], redFlags: [], topes: [], whyApply: "Encaja." }) as unknown as JobScore;

function estado(ofertas: Array<{ id: string; n: number; enviado?: { alerta?: string; resumen?: string }; codigo?: number }>): Estado {
  const e = estadoVacio();
  for (const o of ofertas) {
    e.jobs[o.id] = {
      job: job(o.id), firstSeenAt: hace(1), lastSeenAt: hace(0), filtro: { pasa: true, motivos: [], advertencias: [] } as never, score: score(o.n),
      ...(o.enviado ? { enviado: o.enviado } : {}), ...(o.codigo !== undefined ? { codigo: o.codigo } : {}),
    };
  }
  return e;
}

const respuesta = (texto: string, id = "<r1@mail.gmail.com>", fecha = hace(0), esRespuesta = true): EmailRespuesta => ({ messageId: id, fecha, esRespuesta, texto });

describe("H10 · interpretar las respuestas (HU-13 CA2)", () => {
  it("entiende los estados, sus variantes y el motivo; ignora lo citado y lo que no empieza con #", () => {
    const r = interpretarRespuesta(`Hola!
#12 apliqué
#3 Me postulé.
#14: Entrevista
#15 descarto: pide inglés nativo: C2
#16 - NO
#17 rechazado
#18 oferta
gracias

El vie, 4 dic 2026 a las 8:00, Agente Ofertas <yo@example.com>
escribió:
> #20 · [92] PM — ASAPP
#21 apliqué`);
    expect(r.lineas.map((l) => [l.codigo, l.etapa, l.motivo])).toEqual([
      [12, "aplique", undefined],
      [3, "aplique", undefined],
      [14, "entrevista", undefined],
      [15, "descarto", "pide inglés nativo: C2"],
      [16, "descarto", undefined],
      [17, "rechazado", undefined],
      [18, "oferta", undefined],
    ]);
    expect(r.noEntendidas).toEqual([]);
  });

  it("una línea con código y un estado desconocido se informa", () => {
    expect(interpretarRespuesta("#12 me encantó\n#13 apliqué").noEntendidas).toEqual(["#12 me encantó"]);
  });

  it("lee el texto de un email real (RFC 822) y reconoce si es una respuesta", async () => {
    const crudo = [
      "From: Yo <yo@example.com>", "To: yo@example.com", "Subject: Re: ⭐ 8 ofertas excelentes hoy", "Message-ID: <abc@mail.gmail.com>",
      "In-Reply-To: <orig@example.com>", "Date: Sat, 05 Dec 2026 12:00:00 +0000", "Content-Type: text/plain; charset=utf-8", "", "#2 apliqué", "",
    ].join("\r\n");
    const e = await leerEmailRespuesta(crudo);
    expect(e).toMatchObject({ messageId: "<abc@mail.gmail.com>", esRespuesta: true, fecha: "2026-12-05T12:00:00.000Z" });
    expect(e.texto.trim()).toBe("#2 apliqué");
    const delAgente = await leerEmailRespuesta(crudo.replace("In-Reply-To: <orig@example.com>\r\n", ""));
    expect(delAgente.esRespuesta).toBe(false);
  });
});

describe("H10 · registrar el seguimiento", () => {
  it("guarda el historial, procesa cada email una sola vez e informa códigos inexistentes (CA5)", () => {
    const e = estado([{ id: "a", n: 92, codigo: 1 }, { id: "b", n: 85, codigo: 2 }]);
    const r = registrarRespuestas(e, [
      respuesta("#1 apliqué\n#9 apliqué", "<1>", hace(3)),
      respuesta("#1 entrevista\n#2 descarto: es de proyecto", "<2>", hace(1)),
      respuesta("#2 apliqué", "<3>", hace(0), false), // un email del propio agente: no responde a nada
    ], ahora);
    expect(r).toEqual({ registradas: 3, noEntendidas: ["#9 apliqué (no hay ninguna oferta con el código #9)"] });
    expect(e.jobs.a!.seguimiento!.map((s) => s.etapa)).toEqual(["aplique", "entrevista"]);
    expect(e.jobs.b!.seguimiento).toEqual([{ etapa: "descarto", fecha: hace(1), motivo: "es de proyecto" }]);
    expect(registrarRespuestas(e, [respuesta("#1 apliqué", "<1>", hace(3))], ahora).registradas).toBe(0); // ya leído
    expect(e.jobs.a!.seguimiento).toHaveLength(2);
  });

  it("una oferta con seguimiento no vuelve a salir (CA3) ni se vuelve a puntuar", () => {
    const e = estado([{ id: "a", n: 95, codigo: 1 }, { id: "b", n: 95 }]);
    e.jobs.a!.seguimiento = [{ etapa: "aplique", fecha: hace(0) }];
    expect(ofertasParaAlertar(e, ahora).map((o) => o.job.id)).toEqual(["b"]);
    expect(ofertasDelResumen(e, ahora).map((o) => o.job.id)).toEqual(["b"]);
    delete e.jobs.a!.score;
    expect(colaDePuntaje(e, ahora)).toEqual([]);
  });
});

describe("H10 · códigos y emails", () => {
  it("numera primero las ya enviadas sin código, después las nuevas; cada oferta conserva su número", () => {
    const e = estado([
      { id: "vieja2", n: 90, enviado: { alerta: hace(2) } },
      { id: "vieja1", n: 90, enviado: { alerta: hace(3) } },
      { id: "nueva", n: 91 },
      { id: "otra", n: 80 },
    ]);
    const alertas = ofertasParaAlertar(e, ahora);
    asignarCodigos(e, alertas);
    expect([e.jobs.vieja1!.codigo, e.jobs.vieja2!.codigo, e.jobs.nueva!.codigo, e.jobs.otra!.codigo]).toEqual([1, 2, 3, undefined]);
    expect(alertas[0]!.codigo).toBe(3);
    asignarCodigos(e, ofertasDelResumen(e, ahora));
    expect([e.jobs.nueva!.codigo, e.jobs.otra!.codigo, e.proximoCodigo]).toEqual([3, 4, 5]);
  });

  it("las tarjetas muestran el código y el email explica cómo responder", () => {
    const o = (id: string, codigo?: number) => ({ job: job(id), score: score(92), advertencias: [], ...(codigo ? { codigo } : {}) });
    const m = alertasDelDia([o("a", 7), o("b", 8)], { ahora })!;
    expect(m.texto).toContain("#7 · [92] PM a");
    expect(m.texto).toContain("respondé este email con una línea por oferta");
    expect(m.html).toContain(">#7</span>");
    const sinCodigo = alertasDelDia([o("a"), o("b")], { ahora })!; // emails de prueba: sin códigos ni ayuda
    expect(sinCodigo.texto).not.toContain("respondé este email");
  });

  it("el resumen muestra el embudo de la semana y el acumulado (CA4)", () => {
    const e = estado([{ id: "a", n: 90, codigo: 1 }, { id: "b", n: 90, codigo: 2 }, { id: "c", n: 90, codigo: 3 }]);
    e.jobs.a!.seguimiento = [{ etapa: "aplique", fecha: hace(20) }, { etapa: "entrevista", fecha: hace(2) }];
    e.jobs.b!.seguimiento = [{ etapa: "aplique", fecha: hace(1) }];
    e.jobs.c!.seguimiento = [{ etapa: "descarto", fecha: hace(10) }];
    const linea = embudo(e, ahora)!;
    expect(linea).toBe("Esta semana: 1 aplicada · 1 entrevista. Desde el 17/11: 2 aplicadas · 1 entrevista · 1 descartada.");
    expect(embudo(estadoVacio(), ahora)).toBeUndefined();
    const m = resumenSemanal([{ job: job("x"), score: score(80), advertencias: [], codigo: 4 }], { ahora, embudo: linea })!;
    expect(m.texto).toContain(`📊 ${linea}`);
  });

  it("aviso de líneas no entendidas", () => {
    const m = respuestasNoEntendidas(["#12 me encantó"]);
    expect(m.asunto).toBe("❓ No entendí una línea de tu respuesta");
    expect(m.texto).toContain("• #12 me encantó");
  });
});
