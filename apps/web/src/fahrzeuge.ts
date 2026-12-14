/**
 * Fahrplanposition von Fahrzeugen: lineare Interpolation entlang des Abschnittsverlaufs nach der Zeit.
 * Ergebnis ist eine Schätzung aus Plan bzw. Prognose, kein gemessener Standort.
 */
import type { FahrzeugAbschnitt } from "@radar/contracts";
import { dekodiere } from "./polyline.ts";

export interface VorbereiteterAbschnitt {
  a: FahrzeugAbschnitt;
  punkte: [number, number][];
  kumuliert: number[];
  ab: number;
  an: number;
}

function dist(p: [number, number], q: [number, number]): number {
  const dx = (q[0] - p[0]) * Math.cos(((p[1] + q[1]) / 2) * (Math.PI / 180));
  const dy = q[1] - p[1];
  return Math.hypot(dx, dy);
}

export function vorbereiten(a: FahrzeugAbschnitt): VorbereiteterAbschnitt {
  let punkte = dekodiere(a.polyline, a.praezision);
  if (punkte.length < 2) punkte = [[a.von.lon, a.von.lat], [a.nach.lon, a.nach.lat]];
  const kumuliert = [0];
  for (let i = 1; i < punkte.length; i++) kumuliert.push(kumuliert[i - 1]! + dist(punkte[i - 1]!, punkte[i]!));
  return { a, punkte, kumuliert, ab: Date.parse(a.abfahrt), an: Date.parse(a.ankunft) };
}

/** Position zum Zeitpunkt t oder null, wenn das Fahrzeug nicht auf diesem Abschnitt unterwegs ist. */
export function position(v: VorbereiteterAbschnitt, t: number): [number, number] | null {
  if (t < v.ab || t > v.an) return null;
  const anteil = v.an > v.ab ? (t - v.ab) / (v.an - v.ab) : 1;
  const ziel = anteil * v.kumuliert.at(-1)!;
  let i = 1;
  while (i < v.kumuliert.length - 1 && v.kumuliert[i]! < ziel) i++;
  const d0 = v.kumuliert[i - 1]!, d1 = v.kumuliert[i]!;
  const f = d1 > d0 ? (ziel - d0) / (d1 - d0) : 0;
  const p = v.punkte[i - 1]!, q = v.punkte[i]!;
  return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
}

/**
 * Blickrichtung für das Seitenbild: true = nach Osten (Bild nach rechts), false = nach Westen,
 * null = überwiegend Nord/Süd oder Stillstand (dann behält die Karte die letzte Richtung, kein Flackern).
 * Gemessen über ±45 s, damit kleine Kurven das Bild nicht umdrehen.
 */
export function ostwaerts(v: VorbereiteterAbschnitt, t: number): boolean | null {
  const a = position(v, Math.max(v.ab, t - 45_000));
  const b = position(v, Math.min(v.an, t + 45_000));
  if (!a || !b) return null;
  const dx = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180);
  const dy = b[1] - a[1];
  if (Math.hypot(dx, dy) < 2e-5 || Math.abs(dx) < 0.3 * Math.abs(dy)) return null;
  return dx > 0;
}

/** Je Fahrt nur der aktuell befahrene Abschnitt. */
export function aktuellePositionen(liste: VorbereiteterAbschnitt[], t: number) {
  const proFahrt = new Map<string, { v: VorbereiteterAbschnitt; pos: [number, number]; ost: boolean | null }>();
  for (const v of liste) {
    if (proFahrt.has(v.a.fahrtId)) continue;
    const pos = position(v, t);
    if (pos) proFahrt.set(v.a.fahrtId, { v, pos, ost: ostwaerts(v, t) });
  }
  return [...proFahrt.values()];
}

/** Wie lange ein Fahrzeug vor der Abfahrt am Start bzw. nach der Ankunft am Ziel steht (Fahrplan kennt nur die Fahrt). */
export const STEHT_VOR_START_MS = 180_000;
export const STEHT_NACH_ZIEL_MS = 60_000;
export interface FahrzeugJetzt { v: VorbereiteterAbschnitt; pos: [number, number]; ost: boolean | null; steht: boolean }

/**
 * Position je Fahrt mit Halten (Fahrzeuge V2): Zwischen Ankunft und Weiterfahrt steht das Fahrzeug am Halt, vor der
 * ersten Abfahrt bis zu 3 min am Start, nach der letzten Ankunft 1 min am Ziel. Rein aus den geladenen Fahrplanabschnitten,
 * ohne weiteren Abruf. `wach` = nächster Zeitpunkt, an dem sich ohne fahrende Fahrzeuge etwas ändert.
 */
export function positionenMitHalt(liste: VorbereiteterAbschnitt[], t: number): { fahrzeuge: FahrzeugJetzt[]; wach: number } {
  const proFahrt = new Map<string, VorbereiteterAbschnitt[]>();
  for (const v of liste) { const l = proFahrt.get(v.a.fahrtId); if (l) l.push(v); else proFahrt.set(v.a.fahrtId, [v]); }
  const fahrzeuge: FahrzeugJetzt[] = [];
  let wach = Infinity;
  const merk = (x: number) => { if (x > t && x < wach) wach = x; };
  for (const teile of proFahrt.values()) {
    teile.sort((x, y) => x.ab - y.ab);
    const faehrt = teile.find((v) => t >= v.ab && t <= v.an);
    if (faehrt) { fahrzeuge.push({ v: faehrt, pos: position(faehrt, t)!, ost: ostwaerts(faehrt, t), steht: false }); continue; }
    const vorher = teile.filter((v) => v.an < t).at(-1);
    const naechster = teile.find((v) => v.ab > t);
    if (naechster) merk(naechster.ab);
    if (naechster && (vorher || naechster.ab - t <= STEHT_VOR_START_MS)) {
      fahrzeuge.push({ v: naechster, pos: naechster.punkte[0]!, ost: ostwaerts(naechster, naechster.ab), steht: true }); // schaut in Abfahrtsrichtung
    } else if (naechster) {
      merk(naechster.ab - STEHT_VOR_START_MS);
    } else if (vorher && t - vorher.an <= STEHT_NACH_ZIEL_MS) {
      fahrzeuge.push({ v: vorher, pos: vorher.punkte.at(-1)!, ost: null, steht: true });
      merk(vorher.an + STEHT_NACH_ZIEL_MS + 1);
    }
  }
  return { fahrzeuge, wach };
}

/**
 * Neue Abschnitte übernehmen und zuletzt bekannte Ankünfte behalten: Der Server liefert nur, was jetzt bzw. gleich
 * fährt. Ohne die vorige Ankunft wüsste die Karte bei einem länger stehenden Zug nicht, dass er schon am Gleis ist.
 * Behalten werden Abschnitte, die in den letzten 20 min geendet haben und nicht erneut geliefert wurden.
 */
export const ANKUNFT_MERKEN_MS = 20 * 60_000;
export function abschnitteFortschreiben(alt: VorbereiteterAbschnitt[], neu: VorbereiteterAbschnitt[], t: number): VorbereiteterAbschnitt[] {
  const da = new Set(neu.map((v) => `${v.a.fahrtId}|${v.ab}`));
  const behalten = alt.filter((v) => v.an <= t && v.an >= t - ANKUNFT_MERKEN_MS && !da.has(`${v.a.fahrtId}|${v.ab}`));
  return behalten.length ? [...neu, ...behalten] : neu;
}
