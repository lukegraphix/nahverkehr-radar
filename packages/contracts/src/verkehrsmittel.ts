import type { Verkehrsmittel } from "./index.ts";

/**
 * Gattungen des Fernverkehrs. Der Feed (gtfs.de) führt alle Züge als route_type 2,
 * MOTIS meldet sie als REGIONAL_RAIL. Fernverkehr ist nur am Liniennamen erkennbar (0004).
 */
export const FERN_GATTUNGEN = ["ICE", "IC", "EC", "ECE", "EN", "NJ", "RJ", "RJX", "TGV", "FLX", "ES", "EST", "IR"] as const;

const FERN_RE = new RegExp(`^(${FERN_GATTUNGEN.join("|")})(\\s|\\d|$)`);
const S_BAHN_RE = /^S\s?\d|^S$/;

const BAHN_MODI = new Set([
  "RAIL", "REGIONAL_RAIL", "REGIONAL_FAST_RAIL", "HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "METRO", "SUBURBAN",
]);

/** Ordnet Router-Modus + Linienname einem Verkehrsmittel des Vertrags zu. */
export function verkehrsmittelAus(modus: string, linie: string): Verkehrsmittel {
  const name = linie.trim();
  if (BAHN_MODI.has(modus)) {
    if (modus === "HIGHSPEED_RAIL" || modus === "LONG_DISTANCE" || modus === "NIGHT_RAIL") return "fernzug";
    if (FERN_RE.test(name)) return "fernzug";
    if (modus === "SUBURBAN" || S_BAHN_RE.test(name)) return "s_bahn";
    if (modus === "METRO") return "u_bahn";
    return "regionalzug";
  }
  switch (modus) {
    case "SUBWAY": return "u_bahn";
    case "TRAM": return "tram";
    case "BUS": case "COACH": case "ODM": return "bus";
    case "FERRY": return "faehre";
    case "AERIAL_LIFT": case "FUNICULAR": return "seilbahn";
    default: return "sonstiges";
  }
}
