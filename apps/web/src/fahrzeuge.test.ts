import { describe, expect, it } from "vitest";
import type { FahrzeugAbschnitt } from "@radar/contracts";
import { aktuellePositionen, ostwaerts, position, vorbereiten } from "./fahrzeuge.ts";
import { dekodiere } from "./polyline.ts";

// "_p~iF~ps|U_ulLnnqC_mqNvxq`@" = (38.5,-120.2), (40.7,-120.95), (43.252,-126.453) – Referenzbeispiel des Formats
describe("dekodiere", () => {
  it("Referenzbeispiel, Präzision 5, [lon, lat]", () => {
    expect(dekodiere("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 5)).toEqual([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
  });
});

const abschnitt: FahrzeugAbschnitt = {
  fahrtId: "f1", linie: "S6", verkehrsmittel: "s_bahn",
  von: { name: "A", lat: 51.0, lon: 12.0 }, nach: { name: "B", lat: 51.0, lon: 12.2 },
  abfahrt: "2026-12-07T07:00:00Z", ankunft: "2026-12-07T07:10:00Z", typ: "soll", polyline: "", praezision: 5,
};

describe("Fahrplanposition", () => {
  const v = vorbereiten(abschnitt);
  it("ohne Verlauf gerade Linie, Mitte nach halber Zeit", () => {
    const p = position(v, Date.parse("2026-12-07T07:05:00Z"))!;
    expect(p[0]).toBeCloseTo(12.1, 6);
    expect(p[1]).toBeCloseTo(51.0, 6);
  });
  it("vor Abfahrt und nach Ankunft nicht auf dem Abschnitt", () => {
    expect(position(v, Date.parse("2026-12-07T06:59:59Z"))).toBeNull();
    expect(position(v, Date.parse("2026-12-07T07:10:01Z"))).toBeNull();
  });
  it("je Fahrt nur eine Position", () => {
    const zweiter = vorbereiten({ ...abschnitt, abfahrt: "2026-12-07T07:10:00Z", ankunft: "2026-12-07T07:20:00Z" });
    expect(aktuellePositionen([v, zweiter], Date.parse("2026-12-07T07:10:00Z"))).toHaveLength(1);
  });
});

describe("ostwaerts (Blickrichtung des Fahrzeugbilds)", () => {
  const abschnitt = (von: [number, number], nach: [number, number]) => vorbereiten({
    fahrtId: "f", linie: "1", verkehrsmittel: "tram", von: { name: "A", lat: von[1], lon: von[0] }, nach: { name: "B", lat: nach[1], lon: nach[0] },
    abfahrt: "2026-12-05T10:00:00Z", ankunft: "2026-12-05T10:05:00Z", polyline: "", praezision: 6,
  } as never);
  const t = Date.parse("2026-12-05T10:02:00Z");
  it("Osten -> true, Westen -> false, Nord/Süd -> null", () => {
    expect(ostwaerts(abschnitt([12.30, 51.30], [12.36, 51.31]), t)).toBe(true);
    expect(ostwaerts(abschnitt([12.36, 51.31], [12.30, 51.30]), t)).toBe(false);
    expect(ostwaerts(abschnitt([12.30, 51.30], [12.301, 51.36]), t)).toBeNull();
  });
});
