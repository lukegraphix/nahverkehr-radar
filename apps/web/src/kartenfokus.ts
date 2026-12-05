/**
 * „Auf der Karte zeigen“ aus jeder Ansicht: Haltestelle im Fahrtverlauf, Ein-/Ausstieg, Fußweg, nächster Halt.
 * Die Ansichten rufen nur kartenZeigen()/kartenBereich() auf; App leitet es an die Karte weiter.
 */
import { useSyncExternalStore } from "react";

export type Fokus =
  | { art: "punkt"; lat: number; lon: number; name: string; n: number }
  | { art: "bereich"; punkte: [number, number][]; name: string; n: number };

let fokus: Fokus | null = null;
let zaehler = 0;
const hoerer = new Set<() => void>();
const melden = () => hoerer.forEach((h) => h());

export function kartenZeigen(lat: number, lon: number, name: string) {
  fokus = { art: "punkt", lat, lon, name, n: ++zaehler }; melden();
}
/** Mehrere Punkte [lon, lat] einpassen, z. B. einen Fußweg. */
export function kartenBereich(punkte: [number, number][], name: string) {
  if (!punkte.length) return;
  fokus = { art: "bereich", punkte, name, n: ++zaehler }; melden();
}
export function useKartenFokus(): Fokus | null {
  return useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, () => fokus, () => fokus);
}
