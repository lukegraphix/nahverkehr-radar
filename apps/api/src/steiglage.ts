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
 * Steige werden durch die Mitte ersetzt (Haltepunkt und Ziel des Fußwegs), der Umweg im Verlauf wird
 * herausgeschnitten. Zuverlässige Steige behalten ihre Lage; weicht die Mitte ab, wird sie mitgeliefert,
 * damit die Karte das Haltestellenzeichen wie im Radar an die Mitte setzt.
 */
import { dekodieren, kodieren, meter, type LonLat } from "./geometrie.ts";
import type { MotisPlace } from "./motis.ts";

export const STEIG_MAX_M = 30;
/** Unter dieser Entfernung gilt der Steig als „an der Mitte“ – kein eigener Punkt nötig. */
export const MITTE_EIGEN_M = 8;
/** Anschluss höchstens 2,5 × so weit von der Mitte; Suche höchstens FENSTER_M entlang des Verlaufs. */
const ANSCHLUSS_M = 60;
const FENSTER_M = 600;

export interface SteigOrt { lat: number; lon: number; mitteLat: number | null; mitteLon: number | null }
export type SteigOrtLookup = (stopId: string) => SteigOrt | null;

const STRASSE = new Set(["BUS", "COACH", "TRAM"]);

/** Steig unzuverlässig? (nur für Bus/Tram sinnvoll; Bahnhöfe sind weitläufig) */
export function unzuverlaessig(steig: LonLat, mitte: LonLat): boolean {
  return meter(steig, mitte) > STEIG_MAX_M;
}

function index(pts: LonLat[], p: LonLat): number {
  let best = 0, d = Infinity;
  pts.forEach((x, i) => { const m = meter(x, p); if (m < d) { d = m; best = i; } });
  return best;
}

/**
 * Zwischenhalt: bester Anschlusspunkt ab Index k in Richtung schritt – dort, wo der Umweg über den falschen Steig am meisten
 * Strecke spart (Weg entlang des Verlaufs minus Luftlinie zur Mitte). Danach läuft der Verlauf auf der Straße
 * weiter und die Ersparnis bleibt gleich – der früheste Punkt mit (fast) maximaler Ersparnis ist die Rückkehr.
 */
function anschluss(pts: LonLat[], k: number, schritt: 1 | -1, c: LonLat, weg0 = 0): { i: number; gewinn: number } {
  let best = k, max = weg0 - meter(pts[k]!, c), weg = weg0;
  for (let i = k + schritt; i >= 0 && i < pts.length; i += schritt) {
    weg += meter(pts[i - schritt]!, pts[i]!);
    if (weg > FENSTER_M) break;
    const d = meter(pts[i]!, c);
    if (d > ANSCHLUSS_M * 2.5) continue;
    const g = weg - d;
    if (g > max + 2) { max = g; best = i; }
  }
  return { i: best, gewinn: max };
}

function naechster(pts: LonLat[], k: number, schritt: 1 | -1, c: LonLat, max = ANSCHLUSS_M): number {
  let best = -1, d = max, weg = 0;
  for (let i = k; i >= 0 && i < pts.length; i += schritt) {
    if (i !== k) weg += meter(pts[i - schritt]!, pts[i]!);
    if (weg > FENSTER_M) break;
    const m = meter(pts[i]!, c);
    if (m < d) { d = m; best = i; }
  }
  return best;
}

/** Verlauf um einen ersetzten Halt anpassen: alt = Steig laut Feed, neu = Mitte. */
export function verlaufAnpassen(pts: LonLat[], alt: LonLat, neu: LonLat, rolle: "start" | "ende" | "mitte"): LonLat[] {
  if (pts.length < 2) return pts;
  // Anfang/Ende: am Punkt des Verlaufs, der der Mitte am nächsten kommt (höchstens ANSCHLUSS_M) – so bleibt ein
  // Fußweg über die Straßen erhalten und nur der Stich zum falschen Steig fällt weg
  // Kommt der Verlauf der Mitte nicht nahe (Steig 180 m entfernt), wenigstens am nächsten Punkt bis 250 m anschließen –
  // die gerade Ergänzung bleibt so kurz wie möglich. Richtig wird es mit der Korrektur beim Import (0054).
  if (rolle === "start") { const j = naechster(pts, 0, 1, neu) < 0 ? naechster(pts, 0, 1, neu, 250) : naechster(pts, 0, 1, neu); return j < 0 ? [neu, ...pts] : [neu, ...pts.slice(j)]; }
  if (rolle === "ende") { const e = pts.length - 1, n = naechster(pts, e, -1, neu), i = n < 0 ? naechster(pts, e, -1, neu, 250) : n; return i < 0 ? [...pts, neu] : [...pts.slice(0, i + 1), neu]; }
  const k = index(pts, alt);
  const vor = anschluss(pts, k, -1, neu, meter(pts[k]!, alt)), nach = anschluss(pts, k, 1, neu, meter(pts[k]!, alt));
  if (vor.i >= k || nach.i <= k || vor.gewinn + nach.gewinn < 15) return pts;
  return [...pts.slice(0, vor.i + 1), neu, ...pts.slice(nach.i)];
}

interface Leg { mode: string; from: MotisPlace; to: MotisPlace; intermediateStops?: MotisPlace[]; legGeometry: { points: string; precision: number; length: number } }

/**
 * Bereitet die Halte der Abschnitte auf (an Ort und Stelle): unzuverlässige Bus-/Tramsteige → Mitte, Verlauf
 * ohne Umweg, Fußwege dorthin mit angepasst; sonst Mitte anhängen, wo sie mehr als MITTE_EIGEN_M abweicht.
 * Liefert die Zahl der ersetzten Steige.
 */
export function halteAufbereiten(legs: Leg[], ort: SteigOrtLookup): number {
  const ersetzt = new Map<string, { alt: LonLat; neu: LonLat }>();
  const geom = (l: Leg, f: (pts: LonLat[]) => LonLat[]) => {
    if (!l.legGeometry?.points) return;
    const pts = f(dekodieren(l.legGeometry.points, l.legGeometry.precision));
    l.legGeometry = { ...l.legGeometry, points: kodieren(pts, l.legGeometry.precision), length: pts.length };
  };
  for (const l of legs) {
    const halte: [MotisPlace, "start" | "mitte" | "ende"][] = [[l.from, "start"], ...(l.intermediateStops ?? []).map((p) => [p, "mitte"] as [MotisPlace, "mitte"]), [l.to, "ende"]];
    for (const [p, rolle] of halte) {
      const o = p.stopId ? ort(p.stopId) : null;
      if (!o || o.mitteLat == null || o.mitteLon == null) continue;
      const alt: LonLat = [p.lon, p.lat], neu: LonLat = [o.mitteLon, o.mitteLat];
      if (STRASSE.has(l.mode) && unzuverlaessig(alt, neu)) {
        geom(l, (pts) => verlaufAnpassen(pts, alt, neu, rolle));
        p.lon = neu[0]; p.lat = neu[1]; delete p.mitte;
        ersetzt.set(p.stopId!, { alt, neu });
      } else if (l.mode !== "WALK" && meter(alt, neu) > MITTE_EIGEN_M) {
        p.mitte = { lat: neu[1], lon: neu[0] };
      }
    }
  }
  for (const l of legs) {
    if (l.mode !== "WALK") continue;
    for (const [p, rolle] of [[l.to, "ende"], [l.from, "start"]] as const) {
      const e = p.stopId ? ersetzt.get(p.stopId) : undefined;
      if (!e || meter([p.lon, p.lat], e.alt) > 1) continue;
      geom(l, (pts) => verlaufAnpassen(pts, e.alt, e.neu, rolle));
      p.lon = e.neu[0]; p.lat = e.neu[1];
    }
    // Umstieg an derselben Haltestelle: beide Steige auf die Mitte gelegt -> kein Weg mehr zu zeichnen
    if (meter([l.from.lon, l.from.lat], [l.to.lon, l.to.lat]) < MITTE_EIGEN_M) geom(l, () => [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]]);
  }
  return ersetzt.size;
}
