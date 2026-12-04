import { describe, expect, it } from "vitest";
import { anweisungen, erlaubt, motisModi, ortAus, reiseAus, sortieren, umstiegBewerten, type MotisItinerary, type MotisPlanLeg } from "./reise.ts";

const jetzt = new Date("2026-12-07T06:50:00Z");
const steig = (id: string) => ({ de_A1: "1", de_B2: "4" })[id] ?? null;
const pl = (name: string, stopId: string, lat = 51.2, lon = 11.9) => ({ name, stopId, parentId: stopId.replace(/\d$/, ""), lat, lon });

function fahrt(linie: string, von: string, nach: string, ab: string, an: string, extra: Partial<MotisPlanLeg> = {}): MotisPlanLeg {
  return {
    mode: "REGIONAL_RAIL", from: pl(von, `de_${von[0]}1`), to: pl(nach, `de_${nach[0]}2`),
    startTime: ab, endTime: an, scheduledStartTime: ab, scheduledEndTime: an, realTime: false,
    duration: (Date.parse(an) - Date.parse(ab)) / 1000, tripId: `t-${linie}-${ab}`, routeShortName: linie, headsign: nach,
    agencyName: "Testbahn", legGeometry: { points: "abc", precision: 6, length: 80 }, intermediateStops: [], ...extra,
  };
}
function fuss(ab: string, an: string, m = 300): MotisPlanLeg {
  return {
    mode: "WALK", from: pl("X", "de_X1"), to: pl("Y", "de_Y1"), startTime: ab, endTime: an, scheduledStartTime: ab, scheduledEndTime: an,
    realTime: false, duration: (Date.parse(an) - Date.parse(ab)) / 1000, distance: m, legGeometry: { points: "x", precision: 6, length: 10 },
  };
}
function kette(legs: MotisPlanLeg[]): MotisItinerary {
  const s = legs[0]!.startTime, e = legs.at(-1)!.endTime;
  return { startTime: s, endTime: e, duration: (Date.parse(e) - Date.parse(s)) / 1000, transfers: legs.filter((l) => l.mode !== "WALK").length - 1, legs };
}

describe("umstiegBewerten (Reserve 2 min)", () => {
  it.each([[-1, "nicht_erreichbar"], [0, "gefaehrdet"], [1, "gefaehrdet"], [2, "knapp"], [4, "knapp"], [5, "sicher"]] as const)("Puffer %i -> %s", (p, b) => {
    expect(umstiegBewerten(p, 2)).toBe(b);
  });
});

describe("reiseAus", () => {
  it("Fernfahrt mit Zubringer: Abschnitte, Steig, Umstieg mit Fußweg", () => {
    const r = reiseAus(kette([
      fuss("2026-12-07T06:55:00Z", "2026-12-07T07:00:00Z"),
      fahrt("S1", "Alpha", "Beta", "2026-12-07T07:00:00Z", "2026-12-07T07:10:00Z"),
      fuss("2026-12-07T07:10:00Z", "2026-12-07T07:13:00Z"),
      fahrt("ICE 28", "Beta", "Gamma", "2026-12-07T07:20:00Z", "2026-12-07T09:00:00Z"),
    ]), steig, jetzt);
    expect(r.abschnitte.map((a) => a.art)).toEqual(["fuss", "fahrt", "fuss", "fahrt"]);
    const ice = r.abschnitte[3]!;
    expect(ice.art === "fahrt" && ice.verkehrsmittel).toBe("fernzug");
    expect(r.abschnitte[1]!.art === "fahrt" && (r.abschnitte[1] as { einstieg: { steig: string | null } }).einstieg.steig).toBe("1");
    expect(r.umstiegsbewertung).toEqual([{ nachAbschnitt: 1, zeitMin: 10, fussMin: 3, pufferMin: 7, bewertung: "sicher" }]);
    expect([r.dauerMin, r.fussMin, r.bewertung]).toEqual([125, 8, "sicher"]);
  });

  it("verspäteter Zubringer macht Anschluss unerreichbar (Abnahmefall)", () => {
    const zubringer = fahrt("RE10", "Alpha", "Beta", "2026-12-07T07:00:00Z", "2026-12-07T07:10:00Z", { realTime: true, endTime: "2026-12-07T07:19:00Z" });
    const r = reiseAus(kette([zubringer, fuss("2026-12-07T07:19:00Z", "2026-12-07T07:22:00Z"), fahrt("IC 61", "Beta", "Gamma", "2026-12-07T07:20:00Z", "2026-12-07T08:00:00Z")]), steig, jetzt);
    expect(r.umstiegsbewertung[0]).toMatchObject({ zeitMin: 1, fussMin: 3, pufferMin: -2, bewertung: "nicht_erreichbar" });
    expect(r.bewertung).toBe("nicht_erreichbar");
  });

  it("knapper Umstieg und ausgefallene Fahrt", () => {
    const knapp = reiseAus(kette([fahrt("S1", "Alpha", "Beta", "2026-12-07T07:00:00Z", "2026-12-07T07:10:00Z"), fahrt("S2", "Beta", "Gamma", "2026-12-07T07:13:00Z", "2026-12-07T07:30:00Z")]), steig, jetzt);
    expect(knapp.bewertung).toBe("knapp");
    const aus = reiseAus(kette([fahrt("S1", "Alpha", "Beta", "2026-12-07T07:00:00Z", "2026-12-07T07:10:00Z", { cancelled: true })]), steig, jetzt);
    expect(aus.bewertung).toBe("nicht_erreichbar");
  });

  it("gleiche Fahrtenkette ergibt gleiche ID; Sortierung nach Ankunft, Umstiegen, Fußweg", () => {
    const a = reiseAus(kette([fahrt("S1", "Alpha", "Beta", "2026-12-07T07:00:00Z", "2026-12-07T07:30:00Z")]), steig, jetzt);
    const b = reiseAus(kette([fahrt("S1", "Alpha", "Beta", "2026-12-07T07:00:00Z", "2026-12-07T07:30:00Z")]), steig, jetzt);
    const c = reiseAus(kette([fahrt("RE1", "Alpha", "Beta", "2026-12-07T07:05:00Z", "2026-12-07T07:25:00Z")]), steig, jetzt);
    expect(a.id).toBe(b.id);
    expect(sortieren([a, b, c]).map((r) => r.abschnitte[0]!.art === "fahrt" && (r.abschnitte[0] as { linie: string }).linie)).toEqual(["RE1", "S1"]);
  });
});

describe("Filter und Orte", () => {
  it("motisModi und erlaubt", () => {
    expect(motisModi(["bus", "tram"]).sort()).toEqual(["BUS", "COACH", "TRAM"]);
    const r = reiseAus(kette([fahrt("ICE 1", "Alpha", "Beta", "2026-12-07T07:00:00Z", "2026-12-07T08:00:00Z")]), steig, jetzt);
    expect(erlaubt(r, ["regionalzug"])).toBe(false);
    expect(erlaubt(r, ["fernzug"])).toBe(true);
    expect(erlaubt(r, undefined)).toBe(true);
  });
  it("ortAus: Adresse mit Straße und Stadt", () => {
    const o = ortAus({ type: "ADDRESS", name: "50", street: "Karl-Liebknecht-Straße", houseNumber: "50", lat: 51.3, lon: 12.37, areas: [{ name: "Leipzig", adminLevel: 6, default: true }] });
    expect(o).toMatchObject({ typ: "adresse", name: "Karl-Liebknecht-Straße 50", zusatz: "Leipzig", haltId: null });
  });
});

describe("anweisungen", () => {
  it("fasst Geradeaus zusammen, schluckt Mini-Schritte, zeigt Ebenen, endet mit Ziel", () => {
    expect(anweisungen([
      { relativeDirection: "DEPART", distance: 20, streetName: "Goethestraße" },
      { relativeDirection: "CONTINUE", distance: 80, streetName: "Goethestraße" },
      { relativeDirection: "CONTINUE", distance: 2 },
      { relativeDirection: "LEFT", distance: 120, streetName: "Brühl" },
      { relativeDirection: "RIGHT", distance: 6, streetName: "" },
      { relativeDirection: "CONTINUE", distance: 40, streetName: "Nikolaistraße" },
      { relativeDirection: "CONTINUE", distance: 15, fromLevel: 0, toLevel: -1 },
    ], "Leipzig Hbf")).toEqual([
      { text: "Losgehen auf Goethestraße", distanzM: 102 },
      { text: "Links in Brühl", distanzM: 120 },
      { text: "Rechts in Nikolaistraße", distanzM: 46 },
      { text: "Ebene wechseln (runter, Treppe/Aufzug)", distanzM: 15 },
      { text: "Ziel: Leipzig Hbf", distanzM: 0 },
    ]);
  });
  it("Straßenwechsel beim Geradeausgehen bleibt als eigener Schritt", () => {
    expect(anweisungen([
      { relativeDirection: "DEPART", distance: 100, streetName: "Pfennigbrücke" },
      { relativeDirection: "CONTINUE", distance: 300, streetName: "Hauptstraße" },
    ], "Ziel").map((x) => x.text)).toEqual(["Losgehen auf Pfennigbrücke", "Weiter auf Hauptstraße", "Ziel: Ziel"]);
  });

  it("Platzhalter START/END werden ersetzt", async () => {
    const { platzhalterErsetzen } = await import("./reise.ts");
    expect(platzhalterErsetzen({ a: { name: "END" }, t: "Ziel: END" }, null, "Karl-Liebknecht-Straße 50")).toEqual({ a: { name: "Karl-Liebknecht-Straße 50" }, t: "Ziel: Karl-Liebknecht-Straße 50" });
  });
});
