import { describe, expect, it } from "vitest";
import { dekodieren, kodieren, meter, type LonLat } from "./geometrie.ts";
import { halteAufbereiten, unzuverlaessig, verlaufAnpassen } from "./steiglage.ts";
import { reiseAus } from "./reise.ts";
import type { MotisPlace } from "./motis.ts";

// Abstände wie im gemeldeten Fall (0052), Koordinaten auf einen neutralen Ort verschoben.
// Straße West–Ost; A: Steig 129 m daneben im Wohnblock, B: Steig 1 im Hof (41 m), Steig 2 an der Straße (36 m).
const A_MITTE: LonLat = [8.68869, 50.10988], A_STEIG: LonLat = [8.689752, 50.108933];
const B_MITTE: LonLat = [8.692252, 50.109627], B_STEIG1: LonLat = [8.692221, 50.109257], B_STEIG2: LonLat = [8.691748, 50.1097];
const C_STEIG: LonLat = [8.6972, 50.10925], C_MITTE: LonLat = [8.6971, 50.10928];   // 8 m daneben: zuverlässig
const Z_STEIG: LonLat = [8.6990, 50.1089], Z_MITTE: LonLat = [8.6980, 50.1092];      // Busbahnhof: 80 m – auch dort unzuverlässig
const N_STEIG: LonLat = [8.7010, 50.1090], N_MITTE: LonLat = [8.7012, 50.1091];      // 18 m: zuverlässig, Mitte wird angehängt
const ORTE: Record<string, [LonLat, LonLat]> = { A: [A_STEIG, A_MITTE], B1: [B_STEIG1, B_MITTE], B2: [B_STEIG2, B_MITTE], C: [C_STEIG, C_MITTE], Z: [Z_STEIG, Z_MITTE], N: [N_STEIG, N_MITTE] };
const ort = (id: string) => { const o = ORTE[id]; return o ? { lon: o[0][0], lat: o[0][1], mitteLon: o[1][0], mitteLat: o[1][1] } : null; };
const platz = (id: string, name = id): MotisPlace => ({ name, stopId: id, lon: ORTE[id]![0][0], lat: ORTE[id]![0][1] });
const strasse = (lon: number): LonLat => [lon, 50.10992 - (lon - 8.6885) * 0.0957];
// Linie wie vom Router: Start in der Stichstraße beim falschen Steig A, Straße, Schleife in den Hof zu B1, weiter
const verlauf: LonLat[] = [
  [8.689038, 50.109001], [8.68905, 50.1095], strasse(8.68906),
  strasse(8.6900), strasse(8.6910), strasse(8.6920),
  [8.69225, 50.10915], [8.6928, 50.10900], [8.6932, 50.10940], strasse(8.6933),
  strasse(8.6950), strasse(8.6970), strasse(8.6990),
];
const polyline = (p: LonLat[]) => ({ points: kodieren(p, 6), precision: 6, length: p.length });

describe("Steiglage (0052)", () => {
  it("Bus-/Tramsteig über 30 m von der Mitte unzuverlässig, auch am Busbahnhof", () => {
    expect(unzuverlaessig(A_STEIG, A_MITTE)).toBe(true);
    expect(unzuverlaessig(B_STEIG1, B_MITTE)).toBe(true);
    expect(unzuverlaessig(B_STEIG2, B_MITTE)).toBe(true);
    expect(unzuverlaessig(C_STEIG, C_MITTE)).toBe(false);
    expect(unzuverlaessig(Z_STEIG, Z_MITTE)).toBe(true);
    expect(unzuverlaessig(N_STEIG, N_MITTE)).toBe(false);
  });

  it("Busabschnitt: Halte an die Mitte, Stichstraße und Hofschleife weg, Fußweg endet an der Mitte", () => {
    const fuss = { mode: "WALK", from: { name: "Start", lat: 50.1093, lon: 8.6905 }, to: platz("A"), legGeometry: polyline([[8.6905, 50.1093], [8.6905, 50.10985], strasse(8.68906), [8.68905, 50.1095], [8.689038, 50.109001]]) };
    const bus = { mode: "BUS", from: platz("A"), to: platz("N"), intermediateStops: [platz("B1"), platz("C")], legGeometry: polyline(verlauf) };
    expect(halteAufbereiten([fuss, bus], ort)).toBe(2);
    expect([bus.from.lon, bus.from.lat]).toEqual(A_MITTE);
    expect([bus.intermediateStops[0]!.lon, bus.intermediateStops[0]!.lat]).toEqual(B_MITTE);
    // zuverlässige Steige bleiben, Mitte nur angehängt
    expect([bus.intermediateStops[1]!.lon, bus.intermediateStops[1]!.lat]).toEqual(C_STEIG);
    expect(bus.intermediateStops[1]!.mitte).toBeUndefined(); // nur 8 m
    expect(bus.to.mitte).toEqual({ lon: N_MITTE[0], lat: N_MITTE[1] });
    const neu = dekodieren(bus.legGeometry.points, 6);
    expect(neu[0]).toEqual(A_MITTE);
    const abStrasse = (p: LonLat) => Math.abs(p[1] - strasse(p[0])[1]) * 111_000;
    expect(Math.max(...neu.map(abStrasse))).toBeLessThan(15); // keine Stichstraße, keine Hofschleife
    expect(meter(neu.at(-1)!, strasse(8.6990))).toBeLessThan(1);
    const f = dekodieren(fuss.legGeometry.points, 6);
    // Fußweg über die Straßen bleibt erhalten: nur der Stich zum falschen Steig fällt weg, keine Luftlinie
    expect(f.length).toBeGreaterThanOrEqual(4);
    expect(f.at(-1)).toEqual(A_MITTE);
    expect([fuss.to.lon, fuss.to.lat]).toEqual(A_MITTE);
    expect(f.filter((p) => p[0] !== 8.6905).every((p) => abStrasse(p) < 15)).toBe(true);
  });

  it("Züge bleiben unberührt; gerade Strecke ohne Umweg bleibt gleich", () => {
    const zug = { mode: "REGIONAL_RAIL", from: platz("A"), to: platz("B1"), legGeometry: polyline(verlauf) };
    expect(halteAufbereiten([zug], ort)).toBe(0);
    expect([zug.from.lon, zug.from.lat]).toEqual(A_STEIG);
    expect(zug.from.mitte).toEqual({ lon: A_MITTE[0], lat: A_MITTE[1] });
    const gerade: LonLat[] = [strasse(8.690), strasse(8.692), strasse(8.694)];
    expect(verlaufAnpassen(gerade, B_STEIG1, B_MITTE, "mitte")).toEqual(gerade);
    expect(meter(gerade[0]!, gerade[2]!)).toBeGreaterThan(200);
  });

  it("Reise enthält die Mitte für den Steig-Punkt der Karte", () => {
    const zeit = "2026-12-07T13:03:00Z";
    const leg = { mode: "BUS", from: platz("N"), to: platz("C"), intermediateStops: [], startTime: zeit, endTime: zeit, scheduledStartTime: zeit, scheduledEndTime: zeit,
      realTime: false, duration: 600, legGeometry: polyline([N_STEIG, C_STEIG]), tripId: "t1", routeShortName: "1", headsign: "Ziel" };
    halteAufbereiten([leg], ort);
    const r = reiseAus({ startTime: zeit, endTime: zeit, duration: 600, transfers: 0, legs: [leg] } as unknown as Parameters<typeof reiseAus>[0], () => "3", new Date(zeit));
    const a = r.abschnitte[0]!;
    if (a.art !== "fahrt") throw new Error("Fahrt erwartet");
    expect(a.einstieg).toMatchObject({ lon: N_STEIG[0], lat: N_STEIG[1], mitte: { lon: N_MITTE[0], lat: N_MITTE[1] }, steig: "3" });
    expect(a.ausstieg.mitte).toBeUndefined();
  });
});
