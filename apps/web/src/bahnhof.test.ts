import { describe, expect, it } from "vitest";
import type { BoardAntwort, Ereignis } from "@radar/contracts";
import { gleiseAus, himmelsrichtung, steigOrdnung } from "./BahnhofAnsicht.tsx";

const halt = { lat: 51.3455, lon: 12.382 };
const t0 = Date.parse("2026-12-14T08:00:00Z");
const e = (id: string, steig: string | null, minuten: number, extra: Partial<Ereignis> = {}): Ereignis => ({
  fahrtId: id, art: "abfahrt", halt: { id: "h", name: "Leipzig Hbf", steig, steigGeplant: steig }, linie: "S1", verkehrsmittel: "s_bahn", richtung: "Ziel",
  betreiber: "DB", zeit: { geplant: new Date(t0 + minuten * 60_000).toISOString(), erwartet: null, typ: "soll", quelle: "fahrplan", beobachtetUm: null, gueltigBis: null } as never,
  ausfall: false, haltEntfaellt: false, quellen: ["fahrplan"], ...extra,
});
const tafel = (ereignisse: Ereignis[]) => ({ halt: { ...halt, id: "h", name: "Leipzig Hbf" }, ereignisse } as unknown as BoardAntwort);

describe("Bahnhofsansicht", () => {
  it("Himmelsrichtung vom Bahnhof zum Ziel; zu nah = keine", () => {
    expect(himmelsrichtung(halt, { lat: 51.05, lon: 13.74 })?.name).toBe("Ost");      // Dresden (109°)
    expect(himmelsrichtung(halt, { lat: 51.29, lon: 12.44 })?.name).toBe("Südost");   // Meusdorf
    expect(himmelsrichtung(halt, { lat: 50.88, lon: 12.08 })?.pfeil).toBe("↓");       // Gera
    expect(himmelsrichtung(halt, { lat: 52.52, lon: 13.37 })?.name).toBe("Nordost");   // Berlin
    expect(himmelsrichtung(halt, { lat: 50.98, lon: 11.03 })?.name).toBe("Südwest");   // Erfurt
    expect(himmelsrichtung(halt, { lat: 51.3456, lon: 12.3821 })).toBeNull();
    expect(himmelsrichtung(halt, undefined)).toBeNull();
  });
  it("Gleise natürlich sortiert, Buchstaben-Steige nach Zahlen, ohne Angabe zuletzt", () => {
    expect(["10", "2", "B", "", "1", "A", "12a"].sort(steigOrdnung)).toEqual(["1", "2", "10", "12a", "A", "B", ""]);
  });
  it("je Gleis: steht jetzt (Abfahrt ≤ 2 min), danach höchstens 3 nächste; Ausfall steht nicht", () => {
    const g = gleiseAus(tafel([e("a", "1", 1), e("b", "1", 9), e("c", "2", 5), e("d", "1", 15), e("e", "1", 20), e("f", "1", 25), e("x", "3", 1, { ausfall: true }), e("weit", "4", 45)]), t0);
    expect(g.map((x) => x.steig)).toEqual(["1", "2", "3"]);
    expect(g[0]!.jetzt?.fahrtId).toBe("a");
    expect(g[0]!.naechste.map((x) => x.fahrtId)).toEqual(["b", "d", "e"]);
    expect(g[1]!.jetzt).toBeNull();
    expect(g[2]!.jetzt).toBeNull();
  });
});
