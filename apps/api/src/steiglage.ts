/**
 * Steiglage und Haltestellenmitte (0052).
 *
 * Das Radar zeigt Haltestellen an ihrer Mitte (übergeordneter Halt). Routen und Begleitung bekamen vom Router
 * nur den Steig. Im Feed liegen Bus-/Tramsteige teils weit neben der Straße (Testfall: 129 m, im Wohnblock);
 * der Router legt dann auch die Linie dorthin (Stichstraße, Schleife durch einen Hof). Ortskundige Prüfung:
 * Die Mitte stimmt, der Steig nicht.
 *
 * Regel für Bus und Tram: Ein Steig mehr als STEIG_MAX_M von seiner Mitte gilt als unzuverlässig – auch an
 * Busbahnhöfen (Testfall: alle 7 Steige 25–181 m verstreut, tatsächlich alle am Busbahnhof). Unzuverlässige
 * Steige werden durch die Mitte ersetzt (Haltepunkt und Ziel des Fußwegs). Verläufe bleiben unverändert (0056). Zuverlässige Steige behalten ihre Lage; weicht die Mitte ab, wird sie mitgeliefert,
 * damit die Karte das Haltestellenzeichen wie im Radar an die Mitte setzt.
 */
import { meter, type LonLat } from "./geometrie.ts";
import type { MotisPlace } from "./motis.ts";

export const STEIG_MAX_M = 30;
/** Unter dieser Entfernung gilt der Steig als „an der Mitte“ – kein eigener Punkt nötig. */
export const MITTE_EIGEN_M = 8;

export interface SteigOrt { lat: number; lon: number; mitteLat: number | null; mitteLon: number | null }
export type SteigOrtLookup = (stopId: string) => SteigOrt | null;

const STRASSE = new Set(["BUS", "COACH", "TRAM"]);

/** Steig unzuverlässig? (nur für Bus/Tram sinnvoll; Bahnhöfe sind weitläufig) */
export function unzuverlaessig(steig: LonLat, mitte: LonLat): boolean {
  return meter(steig, mitte) > STEIG_MAX_M;
}

interface Leg { mode: string; from: MotisPlace; to: MotisPlace; intermediateStops?: MotisPlace[]; legGeometry: { points: string; precision: number; length: number } }

/**
 * Bereitet die Halte der Abschnitte auf (an Ort und Stelle): unzuverlässige Bus-/Tramsteige -> Haltestellenmitte
 * (Zeichen und Ziel des Fußwegs wie im Radar); sonst Mitte anhängen, wo sie mehr als MITTE_EIGEN_M abweicht.
 * Linienverläufe bleiben IMMER so, wie der Router sie über Straßen/Schienen legt (0056: nachträgliches Zuschneiden
 * kürzte Kurven ab). Richtige Verläufe zu den Haltestellen entstehen durch die Korrektur beim Import (0054).
 * Liefert die Zahl der ersetzten Steige.
 */
export function halteAufbereiten(legs: Leg[], ort: SteigOrtLookup): number {
  const ersetzt = new Map<string, { alt: LonLat; neu: LonLat }>();
  for (const l of legs) {
    for (const p of [l.from, ...(l.intermediateStops ?? []), l.to]) {
      const o = p.stopId ? ort(p.stopId) : null;
      if (!o || o.mitteLat == null || o.mitteLon == null) continue;
      const alt: LonLat = [p.lon, p.lat], neu: LonLat = [o.mitteLon, o.mitteLat];
      if (STRASSE.has(l.mode) && unzuverlaessig(alt, neu)) {
        p.lon = neu[0]; p.lat = neu[1]; delete p.mitte;
        ersetzt.set(p.stopId!, { alt, neu });
      } else if (l.mode !== "WALK" && meter(alt, neu) > MITTE_EIGEN_M) {
        p.mitte = { lat: neu[1], lon: neu[0] };
      }
    }
  }
  for (const l of legs) {
    if (l.mode !== "WALK") continue;
    for (const p of [l.to, l.from]) {
      const e = p.stopId ? ersetzt.get(p.stopId) : undefined;
      if (!e || meter([p.lon, p.lat], e.alt) > 1) continue;
      p.lon = e.neu[0]; p.lat = e.neu[1];
    }
  }
  return ersetzt.size;
}
