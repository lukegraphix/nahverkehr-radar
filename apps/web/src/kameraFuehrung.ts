/**
 * Kinokamera für „Fahrzeug folgen“ und „Meiner Figur folgen“ (Begleitung).
 *
 * Statt bei jeder Position nachzuführen, steht die Kamera die meiste Zeit still und bewegt sich in kurzen, weichen Schwüngen:
 * - Fahren: Die Karte dreht sich in Fahrtrichtung (aus dem Linienverlauf voraus). Das Fahrzeug/die Figur steht unten im Bild
 *   (22 % über dem Rand) mit viel Platz voraus. Nachgeführt wird erst, wenn es über die Bildmitte hinaus ist, seitlich ausbricht
 *   oder die Richtung um mehr als 40° abweicht – dann ein Schwung (1,6 s), schneller als das Fahrzeug.
 * - Halte: Kurz vor der Ankunft (≤ 45 s oder schon nah) gleitet die Kamera auf den Halt und bleibt dort, solange gehalten wird.
 * - Ohne Drehung (Nordknopf): dieselbe Logik mit eingenordeter Karte.
 * Reine Rechnung (testbar); die Karte führt nur die zurückgegebenen Befehle aus.
 */
import { projektion, type LonLat } from "@radar/contracts";

export interface FuehrungsHalt { pos: LonLat; an: number | null; ab: number | null }
export interface FuehrungEingabe {
  ich: LonLat;
  /** Verlauf des aktuellen Abschnitts (Fahrt oder Fußweg); leer = keine Richtung bekannt. */
  linie: LonLat[];
  halte: FuehrungsHalt[];
  jetzt: number;
  kamera: { center: LonLat; bearing: number };
  /** Freier Kartenbereich in Metern bei der aktuellen Zoomstufe. */
  sicht: { breiteM: number; hoeheM: number };
  drehen: boolean;
}
export interface Befehl { center: LonLat; bearing: number; dauerMs: number; grund: "fahrt" | "halt" }

const UNTEN = 0.28;      // Abstand der Figur unter der Bildmitte (Anteil der Höhe) → 22 % über dem unteren Rand
const NACHFUEHREN = 0.18; // Figur über der Bildmitte (Anteil der Höhe) → nachführen
const SEITE = 0.38;
const WINKEL = 40;
const SCHWUNG_MS = 1600;
const ANFLUG_S = 45;

const lokal = (o: LonLat) => {
  const kx = 111_320 * Math.cos((o[1] * Math.PI) / 180), ky = 110_540;
  return {
    hin: (p: LonLat): [number, number] => [(p[0] - o[0]) * kx, (p[1] - o[1]) * ky],
    zurueck: ([x, y]: [number, number]): LonLat => [o[0] + x / kx, o[1] + y / ky],
  };
};
/** Kompasswinkel (Grad, im Uhrzeigersinn ab Nord) von a nach b. */
export function kurs(a: LonLat, b: LonLat): number {
  const [x, y] = lokal(a).hin(b);
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}
const winkelAbstand = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Punkt auf der Linie bei Fortschritt `m` (Meter ab Anfang). */
export function punktBei(linie: LonLat[], m: number): LonLat {
  let rest = m;
  for (let i = 1; i < linie.length; i++) {
    const a = linie[i - 1]!, b = linie[i]!, [dx, dy] = lokal(a).hin(b), d = Math.hypot(dx, dy);
    if (rest <= d) return d ? [a[0] + ((b[0] - a[0]) * rest) / d, a[1] + ((b[1] - a[1]) * rest) / d] : a;
    rest -= d;
  }
  return linie.at(-1) ?? [0, 0];
}

/** Fahrtrichtung aus dem Verlauf: vom Standort zu einem Punkt ein Stück voraus (glättet Kurven). */
export function fahrtrichtung(linie: LonLat[], ich: LonLat, vorausM: number): number | null {
  if (linie.length < 2) return null;
  const { fortschrittM } = projektion(linie, ich);
  const a = punktBei(linie, fortschrittM), b = punktBei(linie, fortschrittM + vorausM);
  const [x, y] = lokal(a).hin(b);
  return Math.hypot(x, y) < 5 ? null : kurs(a, b);
}

/** Lage der Figur im (gedrehten) Bild relativ zur Bildmitte: x nach rechts, y nach oben (Meter). */
function imBild(e: FuehrungEingabe): [number, number] {
  const [x, y] = lokal(e.kamera.center).hin(e.ich);
  const r = (-e.kamera.bearing * Math.PI) / 180; // Weltkoordinaten in Bildkoordinaten drehen
  return [x * Math.cos(r) + y * Math.sin(r), -x * Math.sin(r) + y * Math.cos(r)];
}

export function fuehren(e: FuehrungEingabe): Befehl | null {
  const h = e.sicht.hoeheM, w = e.sicht.breiteM;
  const bearingJetzt = e.drehen ? e.kamera.bearing : 0;
  // 1) Halte: wartend am Halt oder kurz vor der Ankunft → Kamera auf den Halt, dort stehen bleiben
  for (const s of e.halte) {
    const d = Math.hypot(...lokal(e.ich).hin(s.pos));
    const ankunft = s.an ?? s.ab;
    const wartet = d < 60 && (s.ab === null || s.ab > e.jetzt) && (ankunft === null || ankunft <= e.jetzt + 30_000);
    const naht = ankunft !== null && ankunft > e.jetzt && ankunft - e.jetzt <= ANFLUG_S * 1000 && d < h * 0.6;
    if (!wartet && !naht) continue;
    const mitte = Math.hypot(...lokal(e.kamera.center).hin(s.pos));
    if (mitte < h * 0.08 && winkelAbstand(e.kamera.bearing, bearingJetzt) < 1) return null; // schon da: stehen bleiben
    return { center: s.pos, bearing: bearingJetzt, dauerMs: SCHWUNG_MS, grund: "halt" };
  }
  // 2) Fahren: Figur unten, Fahrtrichtung oben; erst nachführen, wenn nötig
  const richtung = fahrtrichtung(e.linie, e.ich, h * 0.35);
  const ziel = e.drehen && richtung !== null ? richtung : bearingJetzt;
  const [bx, by] = imBild(e);
  const noetig = by > h * NACHFUEHREN || by < -h * 0.5 || Math.abs(bx) > w * SEITE || winkelAbstand(e.kamera.bearing, ziel) > WINKEL;
  if (!noetig) return null;
  // Vorhalt in Fahrtrichtung (ohne bekannte Richtung: Figur in die Mitte)
  const vorRichtung = richtung ?? null;
  const vor = vorRichtung === null ? [0, 0] as [number, number]
    : [Math.sin((vorRichtung * Math.PI) / 180) * h * UNTEN, Math.cos((vorRichtung * Math.PI) / 180) * h * UNTEN] as [number, number];
  const [ix, iy] = lokal(e.ich).hin(e.ich);
  return { center: lokal(e.ich).zurueck([ix + vor[0], iy + vor[1]]), bearing: ziel, dauerMs: SCHWUNG_MS, grund: "fahrt" };
}

/** Meter je Pixel (MapLibre, 512-px-Kacheln). */
export const meterJePixel = (lat: number, zoom: number) => (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
