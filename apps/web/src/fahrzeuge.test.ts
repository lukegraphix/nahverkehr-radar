import { describe, expect, it } from "vitest";
import type { FahrzeugAbschnitt } from "@radar/contracts";
import { aktuellePositionen, ostwaerts, position, positionenMitHalt, vorbereiten } from "./fahrzeuge.ts";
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

describe("Fahrzeuge V2: Halten am Halt", () => {
  const abschnitt = (fahrtId: string, ab: string, an: string, von: [number, number], nach: [number, number]) => vorbereiten({
    fahrtId, linie: "S1", verkehrsmittel: "s_bahn", typ: "soll", praezision: 5, polyline: "",
    von: { name: "A", lat: von[1], lon: von[0] }, nach: { name: "B", lat: nach[1], lon: nach[0] }, abfahrt: ab, ankunft: an,
  } as never);
  const A: [number, number] = [12.0, 51.0], B: [number, number] = [12.1, 51.0], C: [number, number] = [12.2, 51.0];
  const teile = [abschnitt("f", "2026-12-14T08:00:00Z", "2026-12-14T08:05:00Z", A, B), abschnitt("f", "2026-12-14T08:07:00Z", "2026-12-14T08:12:00Z", B, C)];
  const bei = (iso: string) => positionenMitHalt(teile, Date.parse(iso));
  it("fährt im Abschnitt, steht zwischen Ankunft und Weiterfahrt am Halt", () => {
    expect(bei("2026-12-14T08:02:30Z").fahrzeuge[0]!.steht).toBe(false);
    const halt = bei("2026-12-14T08:06:00Z");
    expect(halt.fahrzeuge).toHaveLength(1);
    expect(halt.fahrzeuge[0]!.steht).toBe(true);
    expect(halt.fahrzeuge[0]!.pos).toEqual(B);
    expect(halt.wach).toBe(Date.parse("2026-12-14T08:07:00Z")); // ohne Takt bis zur Weiterfahrt
  });
  it("steht vor der ersten Abfahrt höchstens 3 min am Start, nach dem Ziel 1 min", () => {
    expect(bei("2026-12-14T07:56:00Z").fahrzeuge).toHaveLength(0);
    expect(bei("2026-12-14T07:56:00Z").wach).toBe(Date.parse("2026-12-14T07:57:00Z"));
    expect(bei("2026-12-14T07:58:00Z").fahrzeuge[0]!.pos).toEqual(A);
    expect(bei("2026-12-14T08:12:30Z").fahrzeuge[0]!.pos).toEqual(C);
    expect(bei("2026-12-14T08:13:30Z").fahrzeuge).toHaveLength(0);
  });
});

describe("Fahrzeuge V2: Zielpunkt für die flüssige Bewegung", () => {
  it("gerade Strecke: höchstens 3 s bzw. ~40 px voraus; an einem Knick genau bis zum Knick", async () => {
    const { naechsterZiel } = await import("./fahrzeugEbene.ts");
    const gerade = vorbereiten({ fahrtId: "g", linie: "S1", verkehrsmittel: "s_bahn", typ: "soll", praezision: 5, polyline: "",
      von: { name: "A", lat: 51, lon: 12 }, nach: { name: "B", lat: 51, lon: 12.1 }, abfahrt: "2026-12-14T08:00:00Z", ankunft: "2026-12-14T08:10:00Z" } as never);
    const t = Date.parse("2026-12-14T08:01:00Z");
    expect(naechsterZiel(gerade, t, 1) - t).toBe(3000);            // weit herausgezoomt: Zeitgrenze
    expect(naechsterZiel(gerade, t, 1_000_000) - t).toBeLessThan(1000); // stark hineingezoomt: 40-px-Grenze
    expect(naechsterZiel(gerade, t, 1_000_000) - t).toBeGreaterThanOrEqual(300);
    const knick = vorbereiten({ ...gerade.a, polyline: "" } as never);
    knick.punkte = [[12, 51], [12.05, 51], [12.05, 51.05]];
    knick.kumuliert = [0, 0.05 * Math.cos(51 * Math.PI / 180), 0.05 * Math.cos(51 * Math.PI / 180) + 0.05];
    const tk = knick.ab + (knick.an - knick.ab) * 0.25;
    const zuKnick = knick.ab + (knick.kumuliert[1]! / knick.kumuliert[2]!) * (knick.an - knick.ab);
    expect(naechsterZiel(knick, zuKnick - 2000, 1)).toBeCloseTo(zuKnick, -1);
    expect(naechsterZiel(knick, tk, 1)).toBeLessThanOrEqual(tk + 3000);
  });
});

describe("stehende Fahrzeuge bleiben über Abrufe sichtbar", () => {
  it("Ankunft aus dem vorigen Abruf + Weiterfahrt aus dem neuen = steht durchgehend am Gleis", async () => {
    const { abschnitteFortschreiben } = await import("./fahrzeuge.ts");
    const mk = (ab: string, an: string, von: [number, number], nach: [number, number]) => vorbereiten({ fahrtId: "ice", linie: "ICE 1553", verkehrsmittel: "fernzug", typ: "soll", praezision: 5, polyline: "",
      von: { name: "A", lat: von[1], lon: von[0] }, nach: { name: "Hbf", lat: nach[1], lon: nach[0] }, abfahrt: ab, ankunft: an } as never);
    const ankunft = mk("2026-12-14T07:50:00Z", "2026-12-14T08:00:00Z", [12.2, 51.3], [12.38, 51.345]);
    const weiter = mk("2026-12-14T08:07:00Z", "2026-12-14T08:20:00Z", [12.38, 51.345], [12.6, 51.4]);
    const t = Date.parse("2026-12-14T08:02:30Z");
    // neuer Abruf liefert nur die Weiterfahrt (Server: nächster Abschnitt einer stehenden Fahrt)
    const liste = abschnitteFortschreiben([ankunft], [weiter], t);
    const f = positionenMitHalt(liste, t).fahrzeuge;
    expect(f).toHaveLength(1);
    expect(f[0]!.steht).toBe(true);
    expect(f[0]!.pos).toEqual([12.38, 51.345]);
    // ohne gemerkte Ankunft wäre der Zug 4,5 min vor Abfahrt unsichtbar gewesen
    expect(positionenMitHalt([weiter], t).fahrzeuge).toHaveLength(0);
    // alte Ankünfte (> 20 min) fallen weg
    expect(abschnitteFortschreiben([ankunft], [], Date.parse("2026-12-14T08:25:00Z"))).toHaveLength(0);
  });
});
