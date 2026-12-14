import { describe, expect, it } from "vitest";
import { fahrzeugeMitHalt } from "./fahrzeughalt.ts";
import type { MotisMapTrip } from "./reise.ts";

const t0 = Date.parse("2026-12-14T08:00:00Z");
const ab = (trip: string, abMin: number, anMin: number) => ({ trips: [{ tripId: trip }], mode: "RAIL", from: {}, to: {}, departure: new Date(t0 + abMin * 60_000).toISOString(), arrival: new Date(t0 + anMin * 60_000).toISOString(), realTime: false, polyline: "" }) as unknown as MotisMapTrip;

describe("stehende Fahrzeuge", () => {
  it("kurzes Fenster wie bisher; für Fahrten ohne Abschnitt darin nur der nächste Abschnitt", () => {
    const r = fahrzeugeMitHalt([
      ab("faehrt", -2, 2), ab("faehrt", 2, 6), ab("faehrt", 6, 9),   // läuft: erste zwei (bis +3 min begonnen), nicht der dritte
      ab("steht", 7, 12), ab("steht", 12, 15),                        // steht am Gleis bis +7 min: nur der nächste Abschnitt
      ab("spaeter", 9, 14),
    ], t0 + 3 * 60_000);
    expect(r.map((x) => `${x.trips[0]!.tripId}@${(Date.parse(x.departure) - t0) / 60_000}`)).toEqual(["faehrt@-2", "faehrt@2", "steht@7", "spaeter@9"]);
  });
});
