import { describe, expect, it } from "vitest";
import { EnvError, GEMINI_MODEL_POR_DEFECTO, leerEnv } from "../src/env.ts";

const completo = {
  GMAIL_USER: "persona@example.com",
  GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
  GEMINI_API_KEY: "clave-de-prueba",
};

describe("leerEnv", () => {
  it("lee las variables y quita los espacios de la contraseña de aplicación", () => {
    const env = leerEnv(completo);
    expect(env.gmailUser).toBe("persona@example.com");
    expect(env.gmailAppPassword).toBe("abcdefghijklmnop");
    expect(env.geminiModel).toBe(GEMINI_MODEL_POR_DEFECTO);
    expect(env.openrouterApiKey).toBeUndefined();
  });

  it("permite elegir otro modelo de Gemini", () => {
    expect(leerEnv({ ...completo, GEMINI_MODEL: "otro-modelo" }).geminiModel).toBe("otro-modelo");
  });

  it("lista todas las variables que faltan, sin mostrar valores", () => {
    try {
      leerEnv({ GMAIL_USER: "persona@example.com", GEMINI_API_KEY: "   " });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      expect((e as EnvError).faltantes).toEqual(["GMAIL_APP_PASSWORD", "GEMINI_API_KEY"]);
      expect((e as Error).message).not.toContain("persona@example.com");
    }
  });

  it("rechaza un GMAIL_USER que no es un email", () => {
    expect(() => leerEnv({ ...completo, GMAIL_USER: "no-es-email" })).toThrow(/GMAIL_USER/);
  });
});
