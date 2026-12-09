/** Nombre visible de cada fuente. Varias exigen que se las mencione junto a cada oferta, con link (HU-04 CA1). */
const FUENTES: Record<string, { nombre: string; dominio: string }> = {
  himalayas: { nombre: "Himalayas", dominio: "himalayas.app" },
  linkedin: { nombre: "LinkedIn", dominio: "linkedin.com" },
  getonbrd: { nombre: "Get on Board", dominio: "getonbrd.com" },
  remotive: { nombre: "Remotive", dominio: "remotive.com" },
  weworkremotely: { nombre: "We Work Remotely", dominio: "weworkremotely.com" },
  remoteok: { nombre: "Remote OK", dominio: "remoteok.com" },
  workingnomads: { nombre: "Working Nomads", dominio: "workingnomads.com" },
};

export const nombreFuente = (source: string) => FUENTES[source]?.nombre ?? source;

/** Clave de la fuente a la que apunta un link ("linkedin"), o undefined si no es de ninguna. */
export function fuenteDeLaUrl(url: string): string | undefined {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  return Object.entries(FUENTES).find(([, f]) => host === f.dominio || host.endsWith("." + f.dominio))?.[0];
}

/** Nombre de la fuente a la que apunta un link (para los "también en"). */
export function fuenteDelLink(url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "otra fuente";
  }
  return Object.values(FUENTES).find((f) => host === f.dominio || host.endsWith("." + f.dominio))?.nombre ?? "otra fuente";
}
