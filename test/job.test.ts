import { describe, expect, it } from "vitest";
import { htmlATexto, idDeOferta, normalizar } from "../src/job.ts";

describe("idDeOferta", () => {
  it("da el mismo id para la misma oferta escrita distinto (para el dedupe entre fuentes)", () => {
    expect(idDeOferta("Pomelo", "Product Manager")).toBe(idDeOferta("  POMELO ", "Product  Manager"));
    expect(idDeOferta("Mercado Pagó", "Sr. Product Owner – Pagos")).toBe(
      idDeOferta("mercado pago", "sr product owner pagos"),
    );
  });

  it("distingue ofertas distintas", () => {
    expect(idDeOferta("Pomelo", "Product Manager")).not.toBe(idDeOferta("Pomelo", "Product Owner"));
  });

  it("normaliza acentos y signos", () => {
    expect(normalizar("Diseño & Producto (Sr.)")).toBe("diseno producto sr");
  });
});

describe("htmlATexto", () => {
  it("convierte listas, párrafos y entidades a texto plano", () => {
    const html = "<h3>Rol</h3><p>Buscamos un <strong>PM</strong> &amp; líder.</p><ul><li>Discovery</li><li>OKRs</li></ul>";
    expect(htmlATexto(html)).toBe("Rol\nBuscamos un PM & líder.\n\n- Discovery\n- OKRs");
  });
});
