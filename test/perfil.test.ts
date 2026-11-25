import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** RNF-03: el perfil que se envía al modelo no puede tener datos de contacto. */
describe("config/perfil.md", () => {
  const perfil = readFileSync(new URL("../config/perfil.md", import.meta.url), "utf8");

  it("no tiene emails", () => {
    expect(perfil).not.toMatch(/[^\s@]+@[^\s@]+\.[a-z]{2,}/i);
  });

  it("no tiene teléfonos (10 dígitos o más seguidos, con separadores)", () => {
    const candidatos = perfil.match(/\+?\d[\d\s().-]{8,}\d/g) ?? [];
    const telefonos = candidatos.filter((c) => c.replace(/\D/g, "").length >= 10);
    expect(telefonos).toEqual([]);
  });

  it("el detector de teléfonos sí detecta uno real", () => {
    const ejemplo = "(+549) 249-4000000";
    const digitos = (ejemplo.match(/\+?\d[\d\s().-]{8,}\d/g) ?? [])[0]?.replace(/\D/g, "") ?? "";
    expect(digitos.length).toBeGreaterThanOrEqual(10);
  });

  it("no tiene links personales", () => {
    expect(perfil).not.toMatch(/linkedin\.com|github\.com|https?:\/\//i);
  });
});
