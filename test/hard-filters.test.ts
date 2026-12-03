import { describe, expect, it } from "vitest";
import type { Job } from "../src/job.ts";
import { aplicarFiltrosDuros, offsetDe } from "../src/pipeline/hard-filters.ts";

/** Fecha sin horario de verano en EE.UU. ni Europa, para que la tabla de la Fase 2 valga tal cual. */
const INVIERNO = "2026-01-15T12:00:00.000Z";
const VERANO = "2026-07-15T12:00:00.000Z";

const oferta = (cambios: Partial<Job> = {}): Job => ({
  id: "x",
  source: "himalayas",
  url: "https://example.com/x",
  title: "Senior Product Manager",
  company: "Empresa",
  description: "We are a remote-first company building payments products.",
  locationRestrictions: ["Argentina", "Brazil"],
  publishedAt: INVIERNO,
  ...cambios,
});

const filtrar = (cambios: Partial<Job> = {}) => aplicarFiltrosDuros(oferta(cambios));

describe("familia de rol (HU-06 CA3)", () => {
  it.each([
    "Senior Product Manager",
    "Product Owner for Health tech SaaS | 100% Remote",
    "Sr. Product Manager, Revenue Engine",
    "Analytics Product Owner",
    "Product Analyst",
    "Business Analyst",
    "Head of Product",
    "Gerente de Producto",
    "Jefe de Producto",
    "Product Development Manager - AdTech",
    "Product Discovery Manager",
    "PO Senior Product CX",
    "Vice President, Products — Diodes",
    "Director of Products - Storage Security",
  ])("pasa: %s", (title) => {
    expect(filtrar({ title }).descartes).toEqual([]);
  });

  it.each([
    "Product Marketing Lead - Trade",
    "Product Support Engineer",
    "Product Control Analyst",
    "Product Designer",
    "AI Consultant",
    "Operations Manager",
    "Senior Product Growth Marketer",
    "Product Operations Manager (LatAm Only)",
    "Product Engineer (PM)",
  ])("se descarta por no ser de producto: %s", (title) => {
    expect(filtrar({ title }).descartes[0]).toMatch(/no es un rol de producto/);
  });

  it("se descartan los roles de proyecto (Project Manager, Scrum Master…)", () => {
    expect(filtrar({ title: "IT Project Manager" }).descartes[0]).toMatch(/rol excluido.*project manager/);
    expect(filtrar({ title: "Scrum Master" }).descartes[0]).toMatch(/scrum master/);
  });

  it("un título mixto (producto + proyecto) pasa con advertencia", () => {
    const r = filtrar({ title: "Product Owner / Scrum Master" });
    expect(r.pasa).toBe(true);
    expect(r.advertencias).toContain('título mixto: incluye "scrum master"');
  });
});

it("reconoce los títulos con doble género", () => {
  for (const title of ["Jefe(a) de Producto y Proyectos", "Jefe/a de Producto", "Dueño (a) de Producto"]) expect(filtrar({ title }).descartes).toEqual([]);
  for (const title of ["Jefe(a) de Ventas", "Diseñador/a de Producto"]) expect(filtrar({ title }).pasa).toBe(false);
});

it("inglés con nivel o portugués: alcanza con inglés; si pide los dos, descarta", () => {
  for (const description of ["Inglés avanzado o portugués", "Inglés (avanzado) o portugués", "English C1 or fluent Portuguese", "Portugués avanzado o inglés"]) {
    expect(filtrar({ description }).descartes, description).toEqual([]);
  }
  for (const description of ["Inglés avanzado y portugués avanzado", "Inglés avanzado / portugués avanzado", "Portugués intermedio o avanzado"]) {
    expect(filtrar({ description }).pasa, description).toBe(false);
  }
});

describe("jornada: solo tiempo completo", () => {
  it.each(["Product Manager Intern, ShopX(Rewards)", "Product Management Intern", "Pasantía Product Owner", "Product Owner (Part-time)"])(
    "se descarta: %s",
    (title) => {
      expect(filtrar({ title }).descartes[0]).toMatch(/tiempo completo/);
    },
  );

  it("medio tiempo en la descripción también descarta; 'internal' no es pasantía", () => {
    expect(filtrar({ description: "This is a part-time role, 20 hours a week." }).pasa).toBe(false);
    expect(filtrar({ title: "Product Manager, Internal Tools" }).pasa).toBe(true);
    expect(filtrar({ title: "Product Owner, International Payments" }).pasa).toBe(true);
  });
});

describe("idiomas: solo inglés y español", () => {
  it("se descarta si el título pide otro idioma (caso Keepgo)", () => {
    expect(filtrar({ title: "Product Manager (Fluent English + Russian)" }).descartes[0]).toMatch(/pide ruso/);
    expect(filtrar({ title: "Middle Product Manager (Fluent Russian + English)" }).pasa).toBe(false);
  });

  it("se descarta si la descripción lo exige", () => {
    for (const description of [
      "Fluent Portuguese is required.",
      "You must be fluent in English and German.",
      "Requisitos: portugués avanzado.",
      "Native or business-level French.",
      "Português fluente.",
    ]) {
      expect(filtrar({ description }).descartes[0], description).toMatch(/excluyente/);
    }
  });

  it("deseable, mercado o clientes no descartan", () => {
    for (const description of [
      "Fluent English required. Portuguese is a plus.",
      "Advanced English; Portuguese would be nice to have.",
      "Inglés avanzado (excluyente), portugués deseable.",
      "Fluent English required, you will work with Portuguese-speaking clients.",
      "Experience with the German market is required.",
      "Proficiency in Spanish and/or Portuguese.", // caso OKX
      "Fluent Portuguese or Spanish required.",
      "Product Manager Senior (Espanhol Fluente)",
    ]) {
      expect(filtrar({ description }).pasa, description).toBe(true);
    }
    expect(filtrar({ title: "Product Manager Senior (Espanhol Fluente)" }).pasa).toBe(true);
  });
});

describe("modalidad (HU-06 CA1 y CA6)", () => {
  it("remoto pasa sin advertencias", () => {
    expect(filtrar()).toEqual({ pasa: true, descartes: [], advertencias: [] });
  });

  it("híbrido con días fijos de oficina se descarta", () => {
    for (const description of [
      "Hybrid model: 3 days a week in the office in Buenos Aires.",
      "Modalidad híbrida, 2 días por semana en la oficina de Palermo.",
    ]) {
      expect(filtrar({ description }).descartes).toContain("híbrido con días fijos de oficina (según la descripción)");
    }
  });

  it("presencial se descarta", () => {
    expect(filtrar({ description: "This is an on-site role in Austin." }).descartes).toContain("presencial (según la descripción)");
    expect(filtrar({ description: "Modalidad presencial en Córdoba." }).descartes).toContain("presencial (según la descripción)");
  });

  it("híbrido flexible o sin detalle pasa con advertencia", () => {
    const r = filtrar({ description: "We work in a flexible hybrid model, come to the office when you want." });
    expect(r.pasa).toBe(true);
    expect(r.advertencias).toContain("híbrido: confirmar si admite 100% remoto desde Tandil");
  });

  it("caso Pomelo: la etiqueta dice remoto y la descripción híbrido → pasa con las dos advertencias", () => {
    const r = filtrar({ source: "linkedin", workplace: "remoto", description: "Trabajamos en un esquema híbrido flexible." });
    expect(r.pasa).toBe(true);
    expect(r.advertencias).toEqual([
      "híbrido: confirmar si admite 100% remoto desde Tandil",
      "modalidad contradictoria: la publicación dice remoto, la descripción dice híbrido",
    ]);
  });

  it("sin descripción (LinkedIn) decide la etiqueta", () => {
    const base = { source: "linkedin", description: undefined, locationRestrictions: [], location: "Argentina" };
    expect(filtrar({ ...base, workplace: "presencial" }).descartes).toContain("presencial (según la publicación)");
    expect(filtrar({ ...base, workplace: "hibrido" }).advertencias).toContain("híbrido: confirmar si admite 100% remoto desde Tandil");
    expect(filtrar({ ...base, workplace: "remoto" })).toEqual({ pasa: true, descartes: [], advertencias: [] });
    expect(filtrar(base).advertencias).toEqual(["modalidad no publicada: confirmar si es remoto"]);
  });
});

describe("elegibilidad (HU-06 CA2)", () => {
  it("se descarta si exige residir o trabajar legalmente fuera de Argentina", () => {
    for (const description of [
      "Candidates must be based in the United States.",
      "You must be authorized to work in the US without sponsorship.",
      "Must reside in Canada.",
      "This role is open to EU residents only.",
      "Requires US citizenship and an active security clearance.",
    ]) {
      expect(filtrar({ description }).pasa, description).toBe(false);
    }
  });

  it("no descarta si el lugar exigido incluye a Argentina o LATAM", () => {
    for (const description of [
      "You must be based in Latin America.",
      "Candidates must be located in Argentina, Brazil or Mexico.",
      "Must be authorized to work in Argentina.",
    ]) {
      expect(filtrar({ description }).pasa, description).toBe(true);
    }
  });

  it("una preferencia no es una exigencia (caso OKX): pasa con advertencia", () => {
    const lista = filtrar({ description: "Requirements\n- User research\n- Located in US or Europe\n- Discovery" });
    expect(lista.pasa).toBe(true);
    expect(lista.advertencias).toContain("la descripción pide estar en US or Europe: confirmar si contrata desde Argentina");
    for (const description of ["Based in London, UK, we build APIs.", "- Located in US or Latin America\n", "Our team is based in Europe."]) {
      expect(filtrar({ description }).advertencias.join()).not.toContain("la descripción pide estar");
    }
    const r = filtrar({ description: "We will be prioritising applicants who have a current right to work in Singapore." });
    expect(r.pasa).toBe(true);
    expect(r.advertencias[0]).toMatch(/prefiere candidatos que puedan trabajar en Singapore/);
  });

  it("restricciones de país de la fuente sin Argentina → descarta", () => {
    expect(filtrar({ locationRestrictions: ["United States", "Canada"] }).descartes[0]).toMatch(/solo para United States, Canada/);
  });

  it("husos aceptados de Himalayas que no incluyen UTC-3 → descarta", () => {
    expect(filtrar({ timezoneRestrictions: [1, 2, 3] }).descartes[0]).toMatch(/no incluyen Argentina/);
    expect(filtrar({ timezoneRestrictions: [-5, -4, -3] }).pasa).toBe(true);
  });

  it("LinkedIn: remoto publicado para otro país pasa con advertencia; híbrido en otro país se descarta", () => {
    const base = { source: "linkedin", description: undefined, locationRestrictions: [] };
    expect(filtrar({ ...base, location: "Estados Unidos", workplace: "remoto" }).advertencias).toContain(
      "publicada para Estados Unidos: confirmar si contrata desde Argentina",
    );
    expect(filtrar({ ...base, location: "Miami, FL", workplace: "hibrido" }).descartes).toContain("híbrido fuera de Argentina (Miami, FL)");
    expect(filtrar({ ...base, location: "Buenos Aires y alrededores", workplace: "remoto" }).advertencias).toEqual([]);
  });
});

describe("horario (HU-06 CA4): todo el horario exigido entra en 8–19 AR", () => {
  const conHorario = (description: string, publishedAt = INVIERNO) => filtrar({ description, publishedAt });

  it("calcula los husos con horario de verano real", () => {
    expect(offsetDe("PST", new Date(INVIERNO))).toBe(-8);
    expect(offsetDe("PST", new Date(VERANO))).toBe(-7);
    expect(offsetDe("America/Argentina/Buenos_Aires", new Date(VERANO))).toBe(-3);
    expect(offsetDe("UTC+5:30", new Date(INVIERNO))).toBe(5.5);
  });

  it("jornada que entra completa: pasa", () => {
    expect(conHorario("Working hours: 9am - 5pm EST.")).toMatchObject({ pasa: true, advertencias: [] });
  });

  it("jornada que se pasa 1 h (US Central): pasa con advertencia", () => {
    const r = conHorario("You will work 9am-5pm CST.");
    expect(r.pasa).toBe(true);
    expect(r.advertencias[0]).toMatch(/12–20 hora Argentina: se pasa 1 h/);
  });

  it("jornada de Pacífico o Europa Central: se descarta", () => {
    expect(conHorario("Schedule: 9-5 PST.").descartes[0]).toMatch(/14–22 hora Argentina: fuera de 8–19/);
    expect(conHorario("Core hours 9:00 - 17:00 CET.").descartes[0]).toMatch(/5–13 hora Argentina/);
  });

  it("en verano de EE.UU. la jornada de Pacífico se corre una hora", () => {
    expect(conHorario("Schedule: 9-5 PST.", VERANO).descartes[0]).toMatch(/13–21 hora Argentina/);
  });

  it("N horas de solapamiento: alcanza con que entren en 8–19", () => {
    expect(conHorario("We need at least 4 hours of overlap with CET.").pasa).toBe(true);
    expect(conHorario("Requires 4 hours overlap with PST.").pasa).toBe(true);
    expect(conHorario("Requires 4 hours of overlap with IST.").descartes[0]).toMatch(/solo hay 0:30 h/);
  });

  it("trabajar en horario de una zona = jornada completa en esa zona", () => {
    expect(conHorario("You must be able to work PST business hours.").pasa).toBe(false);
    expect(conHorario("Must work during EST business hours.").pasa).toBe(true);
  });

  it("horario ocasional o con zonas alternativas: no descarta (caso Avam)", () => {
    const r = conHorario("Availability to match EST/MST hours if needed.");
    expect(r.pasa).toBe(true);
    expect(conHorario("Availability to match EST/MST hours.").pasa).toBe(true); // EST entra en 8–19
    expect(conHorario("Occasionally you will work 9-5 PST.").advertencias[0]).toMatch(/ocasional o preferido/);
  });

  it("solapamiento sin cantidad (caso OneClick Code): pasa con advertencia", () => {
    const r = conHorario("Substantial overlap with US Mountain Time business hours is required.");
    expect(r.pasa).toBe(true);
    expect(r.advertencias).toContain("confirmar horario: pide solapamiento sin decir cuántas horas");
  });

  it("sin exigencia de horario: pasa sin advertencias", () => {
    expect(conHorario("Async-first team.")).toEqual({ pasa: true, descartes: [], advertencias: [] });
  });
});
