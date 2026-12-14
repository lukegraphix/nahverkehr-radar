/**
 * Stehende Fahrzeuge: Der Router liefert Abschnitte von Halt zu Halt, die ein Zeitfenster berühren. Ein Zug, der
 * länger am Gleis steht, hat im kurzen Fenster (3 min) keinen Abschnitt. Deshalb wird 10 min voraus gefragt und
 * zurückgegeben:
 * - alle Abschnitte, die bis zum Ende des kurzen Fensters beginnen (wie bisher),
 * - und für Fahrten ohne solchen Abschnitt nur ihren nächsten Abschnitt (stehend am Gleis bzw. kurz vor dem Start).
 * So bleibt die Antwort klein; die App kennt aus früheren Abrufen die Ankunft und zeigt das Fahrzeug durchgehend stehend.
 */
import type { MotisMapTrip } from "./reise.ts";

export function fahrzeugeMitHalt(roh: MotisMapTrip[], kurzBis: number): MotisMapTrip[] {
  const id = (t: MotisMapTrip) => t.trips[0]?.tripId ?? "";
  const jetzt = roh.filter((t) => Date.parse(t.departure) <= kurzBis);
  const mitAbschnitt = new Set(jetzt.map(id));
  const naechster = new Map<string, MotisMapTrip>();
  for (const t of roh) {
    const f = id(t);
    if (!f || mitAbschnitt.has(f) || Date.parse(t.departure) <= kurzBis) continue;
    const alt = naechster.get(f);
    if (!alt || Date.parse(t.departure) < Date.parse(alt.departure)) naechster.set(f, t);
  }
  return [...jetzt, ...naechster.values()];
}
