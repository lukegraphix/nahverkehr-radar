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
