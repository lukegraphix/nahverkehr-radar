/**
 * „Diese Fahrt nehmen“: Reise mit einer fest gewählten Fahrt (aus Abfahrtsliste, Fahrtverlauf oder Fahrzeug auf der Karte).
 * Ziel ist entweder ein Ausstiegshalt dieser Fahrt oder ein beliebiger Ort; dann wird der beste Ausstieg gesucht.
 */
import { dekodieren, kodieren, meter, type LonLat } from "./geometrie.ts";
import type { MotisLeg, MotisPlace } from "./motis.ts";
import type { MotisItinerary, MotisPlanLeg } from "./reise.ts";

const hid = (p: MotisPlace) => p.parentId ?? p.stopId ?? "";
const ab = (p: MotisPlace) => p.departure ?? p.scheduledDeparture ?? p.arrival ?? p.scheduledArrival ?? "";
const an = (p: MotisPlace) => p.arrival ?? p.scheduledArrival ?? p.departure ?? p.scheduledDeparture ?? "";

export function halteDerFahrt(leg: MotisLeg): MotisPlace[] {
  return [leg.from, ...(leg.intermediateStops ?? []), leg.to];
}

/** Einstiegsindex: gewählter Halt (Eltern- oder Kind-ID) oder der nächste noch nicht abgefahrene Halt. */
export function einstiegFinden(halte: MotisPlace[], haltId: string | undefined, jetzt: Date): number {
  if (haltId) {
    const i = halte.findIndex((h, k) => k < halte.length - 1 && (hid(h) === haltId || h.stopId === haltId));
    if (i >= 0) return i;
  }
  const i = halte.findIndex((h, k) => k < halte.length - 1 && Date.parse(ab(h)) >= jetzt.getTime() - 60_000);
  return i >= 0 ? i : -1;
}

/** Schneidet den Fahrtverlauf auf den Abschnitt zwischen zwei Halten zu (nächste Punkte, monoton). */
export function verlaufZuschneiden(polyline: string, praezision: number, von: LonLat, bis: LonLat): string {
  const p = dekodieren(polyline, praezision);
  if (p.length < 2) return polyline;
  let a = 0, ad = Infinity;
  p.forEach((q, i) => { const d = meter(q, von); if (d < ad) { ad = d; a = i; } });
  let b = a, bd = Infinity;
  for (let i = a; i < p.length; i++) { const d = meter(p[i]!, bis); if (d < bd) { bd = d; b = i; } }
  return kodieren(p.slice(a, Math.max(b, a + 1) + 1), praezision);
}

/** Baut den Fahrtabschnitt Einstieg i bis Ausstieg j als Plan-Leg. */
export function fahrtLeg(leg: MotisLeg, i: number, j: number): MotisPlanLeg {
  const h = halteDerFahrt(leg);
  const von = h[i]!, bis = h[j]!;
  const start = ab(von), ende = an(bis);
  return {
    mode: leg.mode, from: von, to: bis,
    startTime: start, endTime: ende,
    scheduledStartTime: von.scheduledDeparture ?? start, scheduledEndTime: bis.scheduledArrival ?? ende,
    realTime: leg.realTime, duration: (Date.parse(ende) - Date.parse(start)) / 1000,
    intermediateStops: h.slice(i + 1, j),
    legGeometry: { ...leg.legGeometry, points: verlaufZuschneiden(leg.legGeometry.points, leg.legGeometry.precision, [von.lon, von.lat], [bis.lon, bis.lat]) },
    tripId: leg.tripId, routeShortName: leg.routeShortName, displayName: leg.displayName, headsign: leg.headsign, agencyName: leg.agencyName, cancelled: leg.cancelled,
  };
}

export function itinerary(legs: MotisPlanLeg[]): MotisItinerary {
  const s = legs[0]!.startTime, e = legs.at(-1)!.endTime;
  return { startTime: s, endTime: e, duration: (Date.parse(e) - Date.parse(s)) / 1000, transfers: legs.filter((l) => l.tripId).length - 1, legs };
}

export type Weiterplanung = (vonHaltId: string, ab: Date) => Promise<MotisItinerary[]>;

/**
 * Bester Ausstieg für ein beliebiges Ziel: von den nächsten bis zu maxKandidaten Halten aus weiterplanen,
 * früheste Ankunft gewinnt (bei Gleichstand weniger Umstiege, dann weniger Fußweg).
 */
export async function besterAusstieg(leg: MotisLeg, i: number, weiter: Weiterplanung, maxKandidaten = 15, parallel = 4): Promise<MotisItinerary | null> {
  const h = halteDerFahrt(leg);
  const kandidaten = h.map((_, j) => j).filter((j) => j > i).slice(0, maxKandidaten);
  const ergebnisse: MotisItinerary[] = [];
  for (let k = 0; k < kandidaten.length; k += parallel) {
    const teil = await Promise.all(kandidaten.slice(k, k + parallel).map(async (j) => {
      const fahrt = fahrtLeg(leg, i, j);
      const rest = await weiter(h[j]!.stopId ?? hid(h[j]!), new Date(an(h[j]!))).catch(() => []);
      return rest.map((r) => itinerary([fahrt, ...r.legs]));
    }));
    teil.flat().forEach((x) => ergebnisse.push(x));
  }
  const fuss = (x: MotisItinerary) => x.legs.reduce((s, l) => s + (l.tripId ? 0 : l.duration), 0);
  ergebnisse.sort((a, b) => a.endTime.localeCompare(b.endTime) || a.transfers - b.transfers || fuss(a) - fuss(b));
  return ergebnisse[0] ?? null;
}
