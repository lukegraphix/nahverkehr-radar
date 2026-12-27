import { describe, expect, it } from "vitest";
import { alarmAnpassen, einstiegPruefen, planzeitBei, kursPruefen, liveSchritte, losgehzeit, phase, projektion, type LonLat, type Messung, unterwegsPruefen } from "./begleitung.ts";
import type { Reise } from "./index.ts";

describe("Losgehzeit", () => {
  it("08:15 Abfahrt, 8 min Gehweg, 2 min Zugang, 3 min Reserve -> 08:02", () => {
    // 08:15 MEZ = 07:15 UTC
    expect(losgehzeit({ abfahrt: "2026-12-07T07:15:00Z", gehMin: 8, zugangMin: 2, reserveMin: 3 }).toISOString()).toBe("2026-12-07T07:02:00.000Z");
  });
  it("PLAN-Beispiel 14:32, 8 min, 3 min Reserve -> 14:21", () => {
    expect(losgehzeit({ abfahrt: "2026-12-07T13:32:00Z", gehMin: 8, zugangMin: 0, reserveMin: 3 }).toISOString()).toBe("2026-12-07T13:21:00.000Z");
  });
  it("späteres unbestätigtes +5 lässt den früheren Alarm stehen, offizielle Prognose verschiebt", () => {
    const alt = new Date("2026-12-07T07:02:00Z");
    const spaeter = losgehzeit({ abfahrt: "2026-12-07T07:20:00Z", gehMin: 8, zugangMin: 2, reserveMin: 3 });
    expect(alarmAnpassen(alt, spaeter, false).toISOString()).toBe("2026-12-07T07:02:00.000Z");
    expect(alarmAnpassen(alt, spaeter, true).toISOString()).toBe("2026-12-07T07:07:00.000Z");
    expect(alarmAnpassen(alt, new Date("2026-12-07T06:58:00Z"), false).toISOString()).toBe("2026-12-07T06:58:00.000Z");
  });
});

// Weg: 1 km nach Osten entlang lat 51.2
const WEG: LonLat[] = [[11.97, 51.2], [11.9843, 51.2]];
const t0 = Date.parse("2026-12-07T07:00:00Z");
const m = (dx: number, dy: number, s: number, acc = 10): Messung => ({ lon: 11.97 + dx / 69_800, lat: 51.2 + dy / 110_540, genauigkeitM: acc, zeit: t0 + s * 1000 });

describe("projektion", () => {
  it("Abstand und Fortschritt", () => {
    const p = projektion(WEG, [11.97 + 500 / 69_800, 51.2 + 30 / 110_540]);
    expect(p.abstandM).toBeCloseTo(30, 0);
    expect(p.fortschrittM).toBeGreaterThan(480);
    expect(p.fortschrittM).toBeLessThan(520);
  });
});

describe("kursPruefen", () => {
  it("sammelt, bis drei verwertbare Messungen über 60 s vorliegen", () => {
    expect(kursPruefen(WEG, [m(0, 0, 0), m(50, 0, 20), m(100, 0, 40)]).kurs).toBe("sammelt");
  });
  it("auf Kurs beim Gehen entlang des Wegs", () => {
    expect(kursPruefen(WEG, [m(0, 0, 0), m(60, 5, 30), m(120, -5, 60), m(180, 0, 90)]).kurs).toBe("auf_kurs");
  });
  it("Stillstand an der Ampel ist keine Abweichung", () => {
    expect(kursPruefen(WEG, [m(200, 0, 0), m(201, 2, 30), m(199, -1, 60), m(200, 1, 90)]).kurs).toBe("auf_kurs");
  });
  it("ein Ausreißer genügt nicht, anhaltende Entfernung schon", () => {
    expect(kursPruefen(WEG, [m(0, 0, 0), m(60, 0, 30), m(120, 0, 60), m(150, 160, 70)]).kurs).toBe("auf_kurs");
    expect(kursPruefen(WEG, [m(0, 0, 0), m(60, 150, 30), m(120, 200, 60), m(150, 260, 90)]).kurs).toBe("abweichung");
  });
  it("rückläufiger Fortschritt = falsche Richtung", () => {
    const r = kursPruefen(WEG, [m(400, 0, 0), m(350, 0, 30), m(300, 0, 60), m(250, 0, 90), m(200, 0, 120)]);
    expect(r.kurs).toBe("abweichung");
    expect(r.grund).toMatch(/rückläufig/);
  });
  it("ungenaue Position -> unsicher, nie fingierte Abweichung", () => {
    expect(kursPruefen(WEG, [m(0, 0, 0), m(60, 0, 30), m(120, 0, 60), m(150, 400, 90, 300)]).kurs).toBe("unsicher");
  });
  it("Korridor wächst mit Messungenauigkeit (2×), mindestens 100 m", () => {
    expect(kursPruefen(WEG, [m(0, 0, 0, 45), m(60, 80, 30, 45), m(120, 85, 60, 45), m(150, 85, 90, 45)]).kurs).toBe("auf_kurs");
  });
  it("Hysterese: aus Abweichung erst deutlich im Korridor zurück", () => {
    const r = kursPruefen(WEG, [m(0, 0, 0), m(60, 0, 30), m(120, 0, 60), m(150, 90, 90)], "abweichung");
    expect(r.kurs).toBe("abweichung");
  });
});

describe("phase", () => {
  const ab = [
    { art: "fuss" as const, start: t0, ende: t0 + 5 * 60_000 },
    { art: "fahrt" as const, start: t0 + 5 * 60_000, ende: t0 + 15 * 60_000 },
    { art: "fuss" as const, start: t0 + 15 * 60_000, ende: t0 + 18 * 60_000 },
    { art: "fahrt" as const, start: t0 + 20 * 60_000, ende: t0 + 40 * 60_000 },
  ];
  it.each([
    [1, false, "fussweg"], [1, true, "warten"], [7, false, "fahrt"], [17, false, "umstieg"], [30, false, "fahrt"], [41, false, "beendet"],
  ] as const)("nach %i min (am Halt %s) -> %s", (min, amHalt, p) => {
    expect(phase(ab, t0 + min * 60_000, amHalt).phase).toBe(p);
  });
});

describe("liveSchritte", () => {
  const zw = (g: string) => ({ geplant: g, erwartet: null, typ: "soll" as const, quelle: "fahrplan" as const, beobachtetUm: null, gueltigBis: null });
  const halt = (name: string, zeit: string, steig: string | null = null) => ({ haltId: "x", name, lat: 51, lon: 12, steig, zeit: zw(zeit) });
  const fahrt = (linie: string, vm: "s_bahn" | "tram", von: ReturnType<typeof halt>, nach: ReturnType<typeof halt>) => ({
    art: "fahrt" as const, fahrtId: linie, linie, verkehrsmittel: vm, richtung: nach.name, betreiber: "", einstieg: von, ausstieg: nach,
    zwischenhalte: [], ausfall: false, verlauf: { polyline: "", praezision: 6, herkunft: "geroutet" as const } });
  const reise: Reise = {
    id: "r", start: "2026-12-07T07:00:00Z", ende: "2026-12-07T07:40:00Z", dauerMin: 40, umstiege: 1, fussMin: 5, bewertung: "sicher", umstiegsbewertung: [],
    abschnitte: [
      fahrt("S1", "s_bahn", halt("Leipzig MDR", "2026-12-07T07:05:00Z", "2"), halt("Leipzig Hbf", "2026-12-07T07:15:00Z")),
      fahrt("15", "tram", halt("Leipzig Hbf", "2026-12-07T07:21:00Z", "B"), halt("Meusdorf", "2026-12-07T07:40:00Z")),
    ],
  };
  it("Reihenfolge, Texte mit Gleis/Steig und Puffer", () => {
    const s = liveSchritte(reise, new Date("2026-12-07T06:55:00Z"));
    expect(s.map((x) => x.art)).toEqual(["losgehen", "einsteigen", "aussteigen", "umstieg", "aussteigen", "ankunft"]);
    expect(s[0]!.text).toBe("Zu Leipzig MDR: S1 ab 08:05 · Gl. 2");
    expect(s[1]).toMatchObject({ zeit: "2026-12-07T07:03:00.000Z", titel: "S1 kommt gleich" });
    expect(s[2]!.titel).toBe("Gleich umsteigen");
    expect(s[3]!.text).toBe("Ab Leipzig Hbf um 08:21 · Steig B · 6 min Zeit");
    expect(s[4]!.titel).toBe("Gleich aussteigen");
  });
});

describe("einstiegPruefen", () => {
  // Strecke 2 km nach Osten, Halt am Anfang, Abfahrt 07:10
  const STRECKE: LonLat[] = [[12.0, 51.2], [12.0287, 51.2]];
  const HALT: LonLat = [12.0, 51.2];
  const ab = Date.parse("2026-12-07T07:10:00Z");
  const fix = (meterOst: number, sek: number, acc = 10): Messung => ({ lon: 12.0 + meterOst / 69_800, lat: 51.2, genauigkeitM: acc, zeit: ab + sek * 1000 });
  it("pünktlich erkannt: am Halt bis Abfahrt, dann mit ~10 m/s entlang der Strecke", () => {
    const r = einstiegPruefen(STRECKE, HALT, ab, [fix(0, -60), fix(5, -10), fix(10, 20), fix(220, 40), fix(450, 60)], ab + 60_000);
    expect(r.status).toBe("erkannt");
    expect(r.abweichungMin).toBe(1); // losgefahren ~07:10:30
  });
  it("+4 min verspätet erkannt", () => {
    const r = einstiegPruefen(STRECKE, HALT, ab, [fix(0, 0), fix(3, 200), fix(0, 240), fix(260, 265), fix(520, 290)], ab + 300_000);
    expect(r).toMatchObject({ status: "erkannt", abweichungMin: 4, quelle: "abfahrt" });
  });
  it("Lücke > 2 min (Bildschirm gesperrt): nicht die Entsperrzeit, sondern Schätzung aus Position gegen Fahrplan", () => {
    // Plan: Halt 07:10 (0 m), Ende 07:16 (2000 m) -> 333 m/min. Letzte Messung am Halt 07:09:30, nächste erst 07:18:00 bei 1000 m.
    // Plan bei 1000 m = 07:13 -> 5 min verspätet (die Entsperrzeit hätte 8 min ergeben)
    const plan = [{ fortschrittM: 0, zeit: ab }, { fortschrittM: 2000, zeit: ab + 6 * 60_000 }];
    const r = einstiegPruefen(STRECKE, HALT, ab, [fix(0, -30), fix(1000, 480), fix(1150, 500)], ab + 500_000, plan);
    expect(r).toMatchObject({ status: "erkannt", abweichungMin: 5, quelle: "position" });
  });
  it("Lücke > 2 min ohne Fahrplan: erkannt, aber keine Minutenangabe", () => {
    const r = einstiegPruefen(STRECKE, HALT, ab, [fix(0, -30), fix(1000, 480), fix(1150, 500)], ab + 500_000);
    expect(r).toMatchObject({ status: "erkannt", abweichungMin: null });
  });
  it("planzeitBei interpoliert zwischen Halten", () => {
    expect(planzeitBei([{ fortschrittM: 0, zeit: 0 }, { fortschrittM: 1000, zeit: 60_000 }, { fortschrittM: 3000, zeit: 180_000 }], 2000)).toBe(120_000);
    expect(planzeitBei([{ fortschrittM: 0, zeit: 0 }, { fortschrittM: 1000, zeit: 60_000 }], 1500)).toBeNull();
  });
  it("zu Fuß weg vom Halt (2 m/s) ist kein Einstieg", () => {
    expect(einstiegPruefen(STRECKE, HALT, ab, [fix(0, 0), fix(120, 60), fix(240, 120)], ab + 120_000).status).not.toBe("erkannt");
  });
  it("3 min nach Abfahrt noch am Halt -> nachfragen", () => {
    expect(einstiegPruefen(STRECKE, HALT, ab, [fix(0, 100), fix(4, 150), fix(2, 200)], ab + 200_000).status).toBe("noch_am_halt");
  });
  it("kein brauchbares GPS -> unsicher statt fingiert", () => {
    expect(einstiegPruefen(STRECKE, HALT, ab, [fix(0, 0, 300), fix(500, 60, 300)], ab + 240_000).status).toBe("unsicher");
  });
  it("vor dem Prüffenster: warten", () => {
    expect(einstiegPruefen(STRECKE, HALT, ab, [], ab - 600_000).status).toBe("warten");
  });
});

describe("unterwegsPruefen (Web-App, wenige Messungen nach dem Öffnen)", () => {
  const linie: LonLat[] = [[12.0, 51.2], [12.1, 51.2], [12.2, 51.2]]; // ~14 km nach Osten
  const m = (lon: number, s: number, genauigkeitM = 65, lat = 51.2) => ({ lon, lat, genauigkeitM, zeit: 1_000_000 + s * 1000 });
  it("Einstieg belegt: eine Messung auf der Strecke genügt, am Einstiegshalt oder abseits nicht", () => {
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.08, 0)], true)).toBe(true);
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.001, 0)], true)).toBe(false);
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.08, 0, 65, 51.22)], true)).toBe(false);
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.08, 0, 1500)], true)).toBe(false);
  });
  it("ohne Beleg: nur Fahrtempo in Fahrtrichtung, nicht Stillstand oder Gegenrichtung", () => {
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.08, 0)], false)).toBe(false);
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.08, 0), m(12.08, 60)], false)).toBe(false);
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.08, 0), m(12.083, 10)], false)).toBe(true);
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.083, 0), m(12.08, 10)], false)).toBe(false);
  });
  it("iPhone: erst grobe Funkzelle, dann echte Position kilometerweit entfernt – kein Problem", () => {
    expect(unterwegsPruefen(linie, linie[0]!, [m(12.0, 0, 3000), m(12.1, 4)], true)).toBe(true);
  });
});
