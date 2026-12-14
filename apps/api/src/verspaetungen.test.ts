import { describe, expect, it } from "vitest";
import type { Ereignis, Zeitwert } from "@radar/contracts";
import { fahrtVerschieben, fahrzeugeVerschieben, Verspaetungen } from "./verspaetungen.ts";
import type { MotisMapTrip } from "./reise.ts";

const T0 = Date.parse("2026-12-14T10:00:00Z");
const iso = (min: number) => new Date(T0 + min * 60_000).toISOString();
const abschnitt = (id: string, ab: number, an: number): MotisMapTrip => ({
  trips: [{ tripId: id, displayName: "RE 15" }], mode: "REGIONAL_RAIL",
  from: { name: "Großkorbetha", lat: 51.26, lon: 12.02 }, to: { name: "Weißenfels", lat: 51.2, lon: 11.97 },
  departure: iso(ab), arrival: iso(an), realTime: false, polyline: "",
});
const zw = (min: number): Zeitwert => ({ geplant: iso(min), erwartet: null, typ: "soll", quelle: "fahrplan", beobachtetUm: null, gueltigBis: null });

describe("Verspätungen", () => {
  it("merkt DBF-Prognosen je Fahrt, ignoriert Fahrplanzeiten, verfällt nach 45 min", () => {
    const v = new Verspaetungen();
    const e = (fahrtId: string, quelle: "dbf" | "fahrplan", erwartet: string | null) =>
      ({ fahrtId, halt: { id: "h1" }, zeit: { geplant: iso(0), erwartet, typ: erwartet ? "prognose" : "soll", quelle, beobachtetUm: null, gueltigBis: null } }) as unknown as Ereignis;
    expect(v.ausEreignissen([e("re15", "dbf", iso(13)), e("s1", "fahrplan", null)], T0)).toBe(1);
    expect(v.fuer("re15", T0)?.min).toBe(13);
    expect(v.fuer("s1", T0)).toBeNull();
    expect(v.veraltet("re15", T0 + 60_000)).toBe(false);
    expect(v.veraltet("re15", T0 + 3 * 60_000)).toBe(true);
    expect(v.fuer("re15", T0 + 46 * 60_000)).toBeNull();
  });

  it("Fahrzeug mit +13 steht noch vor Weißenfels, statt nach Plan schon einzufahren", () => {
    const v = new Verspaetungen(); v.merken("re15", 13, "weissenfels", T0);
    // Plan: Großkorbetha 09:52 → Weißenfels 10:00; jetzt 10:05 – nach Plan wäre der Abschnitt vorbei
    const roh = [abschnitt("re15", -8, 0), abschnitt("re15", 1, 9), abschnitt("ohne", -8, 0)];
    const jetzt = T0 + 5 * 60_000;
    const r = fahrzeugeVerschieben(roh, v, jetzt, jetzt);
    const re = r.filter((x) => x.trips[0]!.tripId === "re15");
    expect(re[0]).toMatchObject({ departure: iso(5), arrival: iso(13), realTime: true }); // fährt gerade auf Weißenfels zu
    expect(re[1]).toMatchObject({ departure: iso(14), arrival: iso(22) });
    expect(r.some((x) => x.trips[0]!.tripId === "ohne")).toBe(false); // ohne Verspätung: Abschnitt vorbei, fällt weg
  });

  it("Fahrtverlauf: künftige Halte bekommen die Prognose, vorhandene Prognosen bleiben", () => {
    const v = new Verspaetungen(); v.merken("re15", 13, "x", T0);
    const f = { fahrtId: "re15", linie: "RE 15", verkehrsmittel: "regionalzug" as const, richtung: "Saalfeld", betreiber: "DB", ausfall: false,
      verlauf: { polyline: "", praezision: 5, herkunft: "geroutet" as const },
      halte: [
        { halt: { id: "a", name: "Leipzig", lat: 0, lon: 0, steig: null }, ankunft: null, abfahrt: zw(-60), haltEntfaellt: false },
        { halt: { id: "b", name: "Weißenfels", lat: 0, lon: 0, steig: null }, ankunft: zw(0), abfahrt: { ...zw(1), erwartet: iso(15), typ: "prognose" as const, quelle: "dbf" as const }, haltEntfaellt: false },
      ] };
    const r = fahrtVerschieben(f, v, T0);
    expect(r.halte[0]!.abfahrt!.erwartet).toBeNull(); // längst vorbei
    expect(r.halte[1]!.ankunft).toMatchObject({ erwartet: iso(13), typ: "prognose", quelle: "dbf" });
    expect(r.halte[1]!.abfahrt!.erwartet).toBe(iso(15));
  });
});
