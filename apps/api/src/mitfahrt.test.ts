import { describe, expect, it } from "vitest";
import { dekodieren, kodieren } from "./geometrie.ts";
import { besterAusstieg, einstiegFinden, fahrtLeg, halteDerFahrt, verlaufZuschneiden } from "./mitfahrt.ts";
import type { MotisLeg } from "./motis.ts";
import type { MotisItinerary } from "./reise.ts";

const h = (n: string, lon: number, t: string) => ({ name: n, stopId: `de_${n}1`, parentId: `de_${n}`, lat: 51.2, lon, scheduledArrival: t, scheduledDeparture: t, arrival: t, departure: t });
const LEG: MotisLeg = {
  mode: "REGIONAL_RAIL", tripId: "t1", routeShortName: "S1", headsign: "E", agencyName: "Test", realTime: false,
  from: h("A", 12.0, "2026-12-07T07:00:00Z"),
  intermediateStops: [h("B", 12.1, "2026-12-07T07:05:00Z"), h("C", 12.2, "2026-12-07T07:10:00Z"), h("D", 12.3, "2026-12-07T07:15:00Z")],
  to: h("E", 12.4, "2026-12-07T07:20:00Z"),
  legGeometry: { points: kodieren([12.0, 12.05, 12.1, 12.15, 12.2, 12.25, 12.3, 12.35, 12.4].map((x) => [x, 51.2] as [number, number]), 6), precision: 6, length: 9 },
};

describe("Diese Fahrt nehmen", () => {
  it("Einstieg: gewählter Halt (Eltern- oder Kind-ID), sonst nächster noch nicht abgefahrener", () => {
    const halte = halteDerFahrt(LEG);
    expect(einstiegFinden(halte, "de_B", new Date("2026-12-07T06:00:00Z"))).toBe(1);
    expect(einstiegFinden(halte, "de_C1", new Date("2026-12-07T06:00:00Z"))).toBe(2);
    expect(einstiegFinden(halte, undefined, new Date("2026-12-07T07:07:00Z"))).toBe(2);
    expect(einstiegFinden(halte, "de_E", new Date("2026-12-07T06:00:00Z"))).toBe(0); // Endhalt ist kein Einstieg -> nächster
    expect(einstiegFinden(halte, undefined, new Date("2026-12-07T08:00:00Z"))).toBe(-1);
  });

  it("Fahrtabschnitt B→D: Zeiten, Zwischenhalt, zugeschnittener Verlauf", () => {
    const l = fahrtLeg(LEG, 1, 3);
    expect([l.from.name, l.to.name, l.startTime, l.endTime]).toEqual(["B", "D", "2026-12-07T07:05:00Z", "2026-12-07T07:15:00Z"]);
    expect(l.intermediateStops!.map((x) => x.name)).toEqual(["C"]);
    const pts = dekodieren(l.legGeometry.points, 6);
    expect(pts[0]![0]).toBeCloseTo(12.1, 5);
    expect(pts.at(-1)![0]).toBeCloseTo(12.3, 5);
    expect(dekodieren(verlaufZuschneiden(LEG.legGeometry.points, 6, [12.0, 51.2], [12.4, 51.2]), 6)).toHaveLength(9);
  });

  it("bester Ausstieg = früheste Ankunft am Ziel", async () => {
    const walk = (von: string, ab: Date, min: number): MotisItinerary => {
      const e = new Date(ab.getTime() + min * 60_000).toISOString();
      return { startTime: ab.toISOString(), endTime: e, duration: min * 60, transfers: 0, legs: [{ mode: "WALK", from: { name: von, lat: 0, lon: 0 }, to: { name: "Ziel", lat: 0, lon: 0 }, startTime: ab.toISOString(), endTime: e, scheduledStartTime: ab.toISOString(), scheduledEndTime: e, realTime: false, duration: min * 60, legGeometry: { points: "", precision: 6, length: 0 } }] };
    };
    // Ziel liegt bei C: von C 2 min, von D 8 min, von B 20 min zu Fuß
    const dauer: Record<string, number> = { de_B1: 20, de_C1: 2, de_D1: 8, de_E1: 15 };
    const r = await besterAusstieg(LEG, 0, async (von, ab) => [walk(von, ab, dauer[von]!)]);
    expect(r!.legs[0]!.to.name).toBe("C");
    expect(r!.endTime).toBe("2026-12-07T07:12:00.000Z");
  });
});
