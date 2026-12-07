import { describe, expect, it } from "vitest";
import { mitteErgaenzen, mitteVon } from "./steiglage.ts";
import { reiseAus } from "./reise.ts";
import type { MotisPlace } from "./motis.ts";

// Abstände wie im gemeldeten Fall (0052), Koordinaten verschoben auf einen neutralen Ort
const ort = (id: string) => ({
  KMS1: { lat: 50.108933, lon: 8.689752, mitteLat: 50.10988, mitteLon: 8.68869 },   // 129 m neben der Mitte
  BH2: { lat: 50.109627, lon: 8.692248, mitteLat: 50.109627, mitteLon: 8.692252 },  // praktisch an der Mitte
  OHNE: { lat: 51.2, lon: 12, mitteLat: null, mitteLon: null },
} as Record<string, { lat: number; lon: number; mitteLat: number | null; mitteLon: number | null }>)[id] ?? null;
const platz = (id: string): MotisPlace => ({ name: id, stopId: id, lat: ort(id)?.lat ?? 51, lon: ort(id)?.lon ?? 12 });

describe("Haltestellenmitte zu Steigen (0052)", () => {
  it("nur wenn der Steig mehr als 8 m von der Mitte liegt", () => {
    expect(mitteVon(platz("KMS1"), ort)).toEqual({ lat: 50.10988, lon: 8.68869 });
    expect(mitteVon(platz("BH2"), ort)).toBeUndefined();
    expect(mitteVon(platz("OHNE"), ort)).toBeUndefined();
    expect(mitteVon(platz("unbekannt"), ort)).toBeUndefined();
  });

  it("Reise: Steig bleibt Ziel des Fußwegs, Mitte kommt dazu", () => {
    const zeit = "2026-12-07T13:03:00Z";
    const it = {
      startTime: zeit, endTime: zeit, duration: 600, transfers: 0,
      legs: [{ mode: "BUS", from: platz("KMS1"), to: platz("BH2"), intermediateStops: [platz("KMS1")], startTime: zeit, endTime: zeit, scheduledStartTime: zeit, scheduledEndTime: zeit,
        realTime: false, duration: 600, legGeometry: { points: "", precision: 6, length: 0 }, tripId: "t1", routeShortName: "800", headsign: "Ziel" }],
    };
    mitteErgaenzen(it.legs, ort);
    const r = reiseAus(it as Parameters<typeof reiseAus>[0], () => "1", new Date(zeit));
    const a = r.abschnitte[0]!;
    if (a.art !== "fahrt") throw new Error("Fahrt erwartet");
    expect(a.einstieg).toMatchObject({ lat: 50.108933, lon: 8.689752, mitte: { lat: 50.10988, lon: 8.68869 }, steig: "1" });
    expect(a.ausstieg.mitte).toBeUndefined();
    expect(a.zwischenhalte[0]!.mitte).toEqual({ lat: 50.10988, lon: 8.68869 });
  });
});
