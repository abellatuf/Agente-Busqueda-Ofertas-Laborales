import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  parsearEmailLinkedIn,
  parsearSalario,
  modalidadDelTitulo, separarEmpresaYUbicacion,
} from "../src/collectors/linkedin.ts";
import { anonimizarHtml } from "../scripts/anonimizar-alerta.ts";

const dir = new URL("./fixtures/linkedin/", import.meta.url);
const leer = (nombre: string) => readFileSync(new URL(nombre, dir));

describe("parsearEmailLinkedIn (emails reales anonimizados)", () => {
  it("alerta propia de Argentina: 6 ofertas con empresa, ubicación y modalidad", async () => {
    const ofertas = await parsearEmailLinkedIn(leer("alerta-argentina.eml"));
    expect(ofertas).toHaveLength(6);
    expect(ofertas[0]).toMatchObject({
      source: "linkedin",
      title: "Product Analyst",
      company: "Bridgenext",
      location: "Argentina",
      workplace: "remoto",
      url: "https://www.linkedin.com/jobs/view/4494080175/",
      locationRestrictions: [],
    });
    expect(ofertas[0]!.description).toBeUndefined(); // sin descripción → puntaje preliminar
    expect(ofertas[0]!.publishedAt).toBe("2026-11-25T14:45:18.000Z");
    // Sin modalidad publicada: queda sin definir (no se asume remoto).
    expect(ofertas.find((j) => j.company === "ExxonMobil")).toMatchObject({ location: "Buenos Aires", workplace: undefined });
  });

  it("email de alerta recién creada (otro formato de encabezado)", async () => {
    const ofertas = await parsearEmailLinkedIn(leer("alerta-creada-pm-latam.eml"));
    expect(ofertas.map((j) => j.company)).toEqual(["BRQ Digital Solutions", "Cashea", "Optive", "NielsenIQ", "Keppri", "CookUnity"]);
    expect(ofertas.find((j) => j.company === "NielsenIQ")!.location).toBe("Bogotá, Distrito Capital, Colombia");
    // Este formato no publica la modalidad aparte: se toma del título si la dice, si no queda sin definir.
    const modalidad = Object.fromEntries(ofertas.map((j) => [j.company, j.workplace]));
    expect(modalidad).toMatchObject({ Optive: "remoto", Keppri: "remoto", Cashea: undefined, NielsenIQ: undefined });
  });

  it("recomendaciones (jobs-noreply, HTML distinto): modalidad híbrida y salario", async () => {
    const ofertas = await parsearEmailLinkedIn(leer("recomendaciones-remoto.eml"));
    expect(ofertas).toHaveLength(6);
    expect(ofertas[0]).toMatchObject({
      title: "Product Manager | Remote",
      company: "Crossing Hurdles",
      location: "Estados Unidos",
      workplace: "remoto",
      salary: { min: 120000, max: 200000, currency: "USD", period: "annual" },
    });
    expect(ofertas.find((j) => j.company === "Lime Talent")!.workplace).toBe("hibrido");
  });

  it("un email sin ofertas no devuelve nada", async () => {
    const eml = "From: x@linkedin.com\r\nContent-Type: text/html\r\n\r\n<p>Hola</p><a href=\"https://www.linkedin.com/\">Ayuda</a>";
    expect(await parsearEmailLinkedIn(eml)).toEqual([]);
  });
});

describe("helpers", () => {
  it("separa empresa, ubicación y modalidad", () => {
    expect(separarEmpresaYUbicacion("Lime Talent · Miami, FL (Híbrido)")).toEqual({
      company: "Lime Talent",
      location: "Miami, FL",
      workplace: "hibrido",
    });
    // Un paréntesis que no es modalidad se conserva.
    expect(separarEmpresaYUbicacion("Acme · Córdoba (Capital)")).toEqual({
      company: "Acme",
      location: "Córdoba (Capital)",
      workplace: undefined,
    });
  });

  it("toma la modalidad del título solo cuando la dice", () => {
    expect(modalidadDelTitulo("Product Owner for Health tech SaaS | 100% Remote")).toBe("remoto");
    expect(modalidadDelTitulo("Product Owner para Banco (Remoto) K526")).toBe("remoto");
    expect(modalidadDelTitulo("Product Manager - Hybrid")).toBe("hibrido");
    expect(modalidadDelTitulo("Senior Product Manager - Compras")).toBeUndefined();
    expect(modalidadDelTitulo("Remotely Product Manager")).toBeUndefined();
  });

  it("interpreta los salarios del email", () => {
    expect(parsearSalario("80 mil US$-180 mil US$ / año")).toEqual({ min: 80000, max: 180000, currency: "USD", period: "annual" });
    expect(parsearSalario("Solicitud sencilla")).toBeUndefined();
  });
});

describe("casos de prueba anonimizados (RNF-03)", () => {
  const archivos = readdirSync(dir).filter((f) => f.endsWith(".eml"));

  it.each(archivos)("%s no tiene datos personales ni de seguimiento", (archivo) => {
    const texto = leer(archivo).toString("utf8");
    const emails = texto.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? [];
    expect(emails.filter((e) => !/@(linkedin\.com|example\.com)$/.test(e))).toEqual([]);
    expect(texto).not.toMatch(/https?:\/\/[^\s"'<>]*\?/); // ningún link con parámetros
    expect(texto).not.toMatch(/dirigido a/i);
    expect(texto).not.toMatch(/<img\b/i);
  });

  it("el anonimizador quita nombre, emails, imágenes y parámetros", () => {
    const html =
      '<img src="https://px.example/t.gif"><a href="https://www.linkedin.com/comm/jobs/view/123/?trackingId=abc">PM</a>' +
      '<a href="https://www.linkedin.com/unsubscribe?x=1">Baja</a><p>Este email está dirigido a Juana Pérez</p><p>juana@correo.com Hola Juana</p>';
    const r = anonimizarHtml(html, ["Juana"]);
    expect(r).toContain('href="https://www.linkedin.com/comm/jobs/view/123/"');
    expect(r).not.toMatch(/Juana|juana@|trackingId|<img|dirigido|unsubscribe/);
  });
});
