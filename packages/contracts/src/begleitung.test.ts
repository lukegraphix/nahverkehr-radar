import { describe, expect, it } from "vitest";
import { alarmAnpassen, kursPruefen, losgehzeit, phase, projektion, type LonLat, type Messung } from "./begleitung.ts";

describe("Losgehzeit (ABNAHME.md)", () => {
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
