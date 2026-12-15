/**
 * Fahrzeugpositionen vom Router in festen Kacheln und schmalen Zeitfenstern holen.
 *
 * Der Router (MOTIS map/trips) lehnt eine Anfrage mit „too many trips“ ab, sobald zu viele Fahrten im Ausschnitt und
 * Zeitfenster liegen – fest eingebaut, nicht einstellbar. Ein großer Ausschnitt in Berlin oder ein langer Rückblick
 * für stark verspätete Züge reichte dafür aus. Deshalb:
 * - Der Router liefert auch Abschnitte, die vor dem Fenster begonnen haben. Für pünktliche Fahrten genügt das
 *   Fenster [jetzt − 1 min, jetzt + 10 min].
 * - Verspätete Fahrten (Verspätung d) brauchen ihre Planlage von vor d Minuten. Dafür gibt es eigene Fenster nur
 *   für die bekannten Verspätungen, in Stücken von höchstens 15 min; daraus bleiben nur verspätete Fahrten übrig.
 * - Festes Kachelraster: alle Nutzer im selben Gebiet teilen sich je Kachel und Minute einen Abruf. Die Last am
 *   Router wächst mit der Fläche, nicht mit der Zahl der Nutzer.
 * - Lehnt der Router trotzdem ab, wird die Kachel geviertelt (bis zu zweimal). Fällt nur ein Teil aus, kommt der Rest.
 * - Höchstens wenige Router-Abrufe gleichzeitig.
 */
import { RouterFehler } from "./motis.ts";
import type { MotisMapTrip } from "./reise.ts";

export const KACHEL_LAT = 0.2, KACHEL_LON = 0.3;
const MIN = 60_000;
export const VORAUS_MIN = 10;
const STUECK_MIN = 15;
const MAX_VERSPAETUNG_MIN = 180;
const MAX_TEILUNG = 2;

type Punkt = [number, number]; // [lat, lon]
export interface Fenster { von: number; bis: number; nurVerspaetete: boolean }

/** Kacheln des festen Rasters, die den Ausschnitt abdecken. */
export function kacheln(min: Punkt, max: Punkt): { min: Punkt; max: Punkt; key: string }[] {
  const aus: { min: Punkt; max: Punkt; key: string }[] = [];
  const r = (x: number) => Math.round(x * 1000) / 1000;
  for (let i = Math.floor(min[0] / KACHEL_LAT); i * KACHEL_LAT < max[0]; i++) {
    for (let j = Math.floor(min[1] / KACHEL_LON); j * KACHEL_LON < max[1]; j++) {
      aus.push({ min: [r(i * KACHEL_LAT), r(j * KACHEL_LON)], max: [r((i + 1) * KACHEL_LAT), r((j + 1) * KACHEL_LON)], key: `${i}:${j}` });
    }
  }
  return aus;
}

/**
 * Planzeit-Fenster, deren Abschnitte nach dem Verschieben um bekannte Verspätungen jetzt auf der Karte liegen.
 * Erstes Fenster: alle Fahrten. Weitere: nur für Verspätungen ≥ 2 min, ohne den schon abgedeckten Teil, in Stücken.
 */
export function zeitfenster(t0: number, verspaetungenMin: number[]): Fenster[] {
  const basis: Fenster = { von: t0 - MIN, bis: t0 + VORAUS_MIN * MIN, nurVerspaetete: false };
  const iv = [...new Set(verspaetungenMin.map((d) => Math.min(Math.round(d), MAX_VERSPAETUNG_MIN)))]
    .filter((d) => d >= 2)
    .sort((a, b) => b - a)
    .map((d) => [t0 - (d + 1) * MIN, Math.min(t0 - d * MIN + VORAUS_MIN * MIN, basis.von)] as [number, number])
    .filter(([a, b]) => b > a);
  // Zusammenfassen (nach Beginn sortiert), dann in Stücke teilen
  iv.sort((a, b) => a[0] - b[0]);
  const zus: [number, number][] = [];
  for (const [a, b] of iv) {
    const l = zus.at(-1);
    if (l && a <= l[1]) l[1] = Math.max(l[1], b); else zus.push([a, b]);
  }
  const aus = [basis];
  for (const [a, b] of zus) for (let v = a; v < b; v += STUECK_MIN * MIN) aus.push({ von: v, bis: Math.min(b, v + STUECK_MIN * MIN), nurVerspaetete: true });
  return aus;
}

/** Einfache Warteschlange: höchstens `n` Router-Abrufe gleichzeitig. */
export class Drossel {
  private laufend = 0;
  private warten: (() => void)[] = [];
  constructor(private readonly n: number) {}
  async run<T>(f: () => Promise<T>): Promise<T> {
    if (this.laufend >= this.n) await new Promise<void>((ok) => this.warten.push(ok));
    this.laufend++;
    try { return await f(); } finally { this.laufend--; this.warten.shift()?.(); }
  }
}

export type MapAbruf = (min: Punkt, max: Punkt, von: Date, bis: Date) => Promise<MotisMapTrip[]>;

/** Ein Ausschnitt und Fenster; bei „too many trips“ (422) geviertelt. */
export async function holenGeteilt(abruf: MapAbruf, min: Punkt, max: Punkt, f: Fenster, tiefe = 0): Promise<MotisMapTrip[]> {
  try {
    return await abruf(min, max, new Date(f.von), new Date(f.bis));
  } catch (e) {
    if (!(e instanceof RouterFehler) || e.status !== 422 || tiefe >= MAX_TEILUNG) throw e;
    const ml = (min[0] + max[0]) / 2, mo = (min[1] + max[1]) / 2;
    const teile: [Punkt, Punkt][] = [[min, [ml, mo]], [[min[0], mo], [ml, max[1]]], [[ml, min[1]], [max[0], mo]], [[ml, mo], max]];
    return (await Promise.all(teile.map(([a, b]) => holenGeteilt(abruf, a, b, f, tiefe + 1)))).flat();
  }
}

const schluessel = (t: MotisMapTrip) => `${t.trips[0]?.tripId ?? ""}|${t.departure}|${t.from?.stopId ?? t.from?.name ?? ""}`;

/** Abschnitte mehrerer Abrufe ohne Doppelte (lange Abschnitte liegen in mehreren Kacheln). */
export function ohneDoppelte(listen: MotisMapTrip[][]): MotisMapTrip[] {
  const da = new Set<string>(), aus: MotisMapTrip[] = [];
  for (const l of listen) for (const t of l) { const k = schluessel(t); if (!da.has(k)) { da.add(k); aus.push(t); } }
  return aus;
}

/** Liegt der Abschnitt (Rechteck aus Start und Ziel) im Ausschnitt? Kacheln sind größer als der angefragte Ausschnitt. */
export function imAusschnitt(t: MotisMapTrip, min: Punkt, max: Punkt): boolean {
  const s = Math.min(t.from.lat, t.to.lat), n = Math.max(t.from.lat, t.to.lat);
  const w = Math.min(t.from.lon, t.to.lon), o = Math.max(t.from.lon, t.to.lon);
  return n >= min[0] && s <= max[0] && o >= min[1] && w <= max[1];
}

/**
 * Geteilter Speicher je Kachel, Fenster und Minute (auch laufende Abrufe). Liefert die Abschnitte aller Kacheln;
 * `teilweise`, wenn einzelne Kacheln ausfielen. Fallen alle Grundfenster aus, wird der Fehler weitergegeben.
 */
export class FahrzeugKacheln {
  private speicher = new Map<string, { um: number; p: Promise<MotisMapTrip[]> }>();
  constructor(private readonly abruf: MapAbruf, private readonly drossel = new Drossel(4)) {}

  async holen(min: Punkt, max: Punkt, t0: number, verspaetungenMin: number[], verspaetet: (tripId: string) => boolean, stand: string): Promise<{ plan: MotisMapTrip[]; teilweise: boolean }> {
    const fenster = zeitfenster(t0, verspaetungenMin);
    const jetzt = Date.now();
    for (const [k, v] of this.speicher) if (jetzt - v.um > 2 * MIN) this.speicher.delete(k);
    const auftraege = kacheln(min, max).flatMap((k) => fenster.map((f) => ({ k, f })));
    const erg = await Promise.allSettled(auftraege.map(({ k, f }) => {
      const key = `${stand}|${k.key}|${f.von}|${f.bis}`;
      let e = this.speicher.get(key);
      if (!e) {
        e = { um: jetzt, p: this.drossel.run(() => holenGeteilt(this.abruf, k.min, k.max, f)) };
        e.p.catch(() => this.speicher.delete(key)); // Fehler nicht speichern – der nächste Abruf versucht es neu
        this.speicher.set(key, e);
      }
      return e.p.then((l) => (f.nurVerspaetete ? l.filter((t) => verspaetet(t.trips[0]?.tripId ?? "")) : l));
    }));
    const basisOk = erg.some((r, i) => r.status === "fulfilled" && !auftraege[i]!.f.nurVerspaetete);
    if (!basisOk) {
      const f = erg.find((r): r is PromiseRejectedResult => r.status === "rejected");
      throw f?.reason ?? new RouterFehler("Fahrzeuge nicht verfügbar");
    }
    return {
      plan: ohneDoppelte(erg.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))).filter((t) => imAusschnitt(t, min, max)),
      teilweise: erg.some((r) => r.status === "rejected"),
    };
  }
}
