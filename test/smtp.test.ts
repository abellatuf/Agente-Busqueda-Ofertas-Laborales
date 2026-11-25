import { describe, expect, it } from "vitest";
import { crearEnviador, type Transporte } from "../src/email/smtp.ts";

function transporteFalso() {
  const enviados: Parameters<Transporte["sendMail"]>[0][] = [];
  const transporte: Transporte = {
    async sendMail(opciones) {
      enviados.push(opciones);
      return { messageId: "<id-de-prueba>" };
    },
  };
  return { transporte, enviados };
}

describe("enviarAMiMismo (RNF-03 c)", () => {
  it("siempre envía a la propia cuenta, como remitente y destinatario", async () => {
    const { transporte, enviados } = transporteFalso();
    const enviador = crearEnviador("persona@example.com", transporte);

    const id = await enviador.enviarAMiMismo({ asunto: "Hola", html: "<p>Hola</p>", texto: "Hola" });

    expect(id).toBe("<id-de-prueba>");
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.to).toBe("persona@example.com");
    expect(enviados[0]?.from).toContain("persona@example.com");
  });

  it("no ofrece forma de elegir otro destinatario", async () => {
    const { transporte, enviados } = transporteFalso();
    const enviador = crearEnviador("persona@example.com", transporte);

    // Aunque alguien pase un campo "to", la API lo ignora.
    await enviador.enviarAMiMismo({
      asunto: "x",
      html: "x",
      texto: "x",
      ...({ to: "otra@example.com" } as object),
    });

    expect(enviados[0]?.to).toBe("persona@example.com");
  });
});
