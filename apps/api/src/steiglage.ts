/**
 * Haltestellenmitte zu jedem Steig (0052).
 *
 * Das Radar zeigt Haltestellen an ihrer Mitte (übergeordneter Halt), Routen und Begleitung bekamen vom Router
 * nur den Steig. Liegt der Steig laut Fahrplan weiter weg (Testfall: 129 m),
 * schien die Haltestelle zu springen. Jetzt bekommt jeder Halt zusätzlich seine Mitte: Die App zeichnet das
 * Haltestellenzeichen dort (wie im Radar) und den Steig als eigenen kleinen Punkt; der Fußweg führt zum Steig.
 * Die Steiglage selbst wird nicht verändert – ob sie stimmt, lässt sich aus dem Feed nicht sicher entscheiden
 * (bundesweit liegen 15 % der Bus-/Tramsteige über 40 m von der Mitte, viele davon zu Recht).
 */
import { meter } from "./geometrie.ts";
import type { MotisPlace } from "./motis.ts";

export interface SteigOrt { lat: number; lon: number; mitteLat: number | null; mitteLon: number | null }
export type SteigOrtLookup = (stopId: string) => SteigOrt | null;

/** Unter dieser Entfernung gilt der Steig als „an der Mitte“ – kein eigener Punkt nötig. */
export const MITTE_EIGEN_M = 8;

export function mitteVon(p: Pick<MotisPlace, "stopId" | "lat" | "lon">, ort: SteigOrtLookup): { lat: number; lon: number } | undefined {
  const o = p.stopId ? ort(p.stopId) : null;
  if (!o || o.mitteLat == null || o.mitteLon == null) return undefined;
  return meter([p.lon, p.lat], [o.mitteLon, o.mitteLat]) > MITTE_EIGEN_M ? { lat: o.mitteLat, lon: o.mitteLon } : undefined;
}

/** Hängt an alle Halte (Start, Zwischenhalte, Ziel) der Abschnitte die Mitte an, wo sie vom Steig abweicht. */
export function mitteErgaenzen(legs: { from: MotisPlace; to: MotisPlace; intermediateStops?: MotisPlace[] }[], ort: SteigOrtLookup): void {
  for (const l of legs) for (const p of [l.from, ...(l.intermediateStops ?? []), l.to]) {
    const m = mitteVon(p, ort);
    if (m) p.mitte = m;
  }
}
