import { describe, expect, it } from "vitest";
import { fahrtrichtung, fuehren, kurs, type FuehrungEingabe } from "./kameraFuehrung.ts";

// Strecke nach Osten (Leipzig, ~2,8 km), Sicht 1000 × 1600 m
const O: [number, number] = [12.30, 51.34];
const ost = (m: number): [number, number] => [O[0] + m / (111_320 * Math.cos((O[1] * Math.PI) / 180)), O[1]];
const LINIE = [ost(0), ost(1400), ost(2800)];
const basis = (ich: [number, number], kamera: FuehrungEingabe["kamera"], extra: Partial<FuehrungEingabe> = {}): FuehrungEingabe =>
  ({ ich, linie: LINIE, halte: [], jetzt: 0, kamera, sicht: { breiteM: 1000, hoeheM: 1600 }, drehen: true, ...extra });

describe("Kinokamera", () => {
  it("Kurs und Fahrtrichtung aus dem Verlauf", () => {
    expect(Math.round(kurs(O, ost(100)))).toBe(90);
    expect(Math.round(fahrtrichtung(LINIE, ost(300), 500)!)).toBe(90);
  });

  it("Start: dreht in Fahrtrichtung, Figur unten mit Vorhalt; danach steht die Kamera lange still", () => {
    const b = fuehren(basis(ost(300), { center: ost(300), bearing: 0 }))!;
    expect(b.grund).toBe("fahrt");
    expect(Math.round(b.bearing)).toBe(90);
    expect(Math.round((b.center[0] - O[0]) * 111_320 * Math.cos((O[1] * Math.PI) / 180))).toBe(300 + 448); // 0,28 × 1600 m voraus
    // Fahrzeug fährt weiter: bis knapp über die Bildmitte kein neuer Befehl
    let stillBis = 300;
    for (let m = 300; m <= 1500; m += 20) { if (fuehren(basis(ost(m), { center: b.center, bearing: b.bearing }))) break; stillBis = m; }
    expect(stillBis).toBeGreaterThanOrEqual(1020); // ~ 0,46 der Höhe ohne Kamerafahrt
    const n = fuehren(basis(ost(stillBis + 20), { center: b.center, bearing: b.bearing }))!;
    expect(n.grund).toBe("fahrt");
  });

  it("Halt: kurz vor Ankunft auf den Halt, dort stehen bleiben bis zur Abfahrt", () => {
    const halt = { pos: ost(1000), an: 30_000, ab: 90_000 };
    const k = { center: ost(400), bearing: 90 };
    const b = fuehren(basis(ost(800), k, { halte: [halt], jetzt: 0 }))!;
    expect(b).toMatchObject({ grund: "halt", center: halt.pos });
    // angekommen, Kamera auf dem Halt: stehen bleiben
    expect(fuehren(basis(ost(1000), { center: halt.pos, bearing: 90 }, { halte: [halt], jetzt: 60_000 }))).toBeNull();
    // nach der Abfahrt geht es mit der Fahrtlogik weiter (Figur voraus unten)
    const weiter = fuehren(basis(ost(1700), { center: halt.pos, bearing: 90 }, { halte: [halt], jetzt: 150_000 }))!;
    expect(weiter.grund).toBe("fahrt");
  });

  it("Ohne Drehung (Nordknopf): Karte bleibt eingenordet", () => {
    // eingenordet: Fahrt nach Osten führt erst nach, wenn die Figur seitlich (0,38 × Breite) ausbricht
    expect(fuehren(basis(ost(300), { center: ost(0), bearing: 0 }, { drehen: false }))).toBeNull();
    const b = fuehren(basis(ost(500), { center: ost(0), bearing: 0 }, { drehen: false }))!;
    expect(b.bearing).toBe(0);
  });

  it("Ohne Verlauf: keine Drehung, Figur in die Mitte, nur wenn sie den Rand erreicht", () => {
    expect(fuehren(basis(ost(100), { center: ost(0), bearing: 0 }, { linie: [] }))).toBeNull();
    const b = fuehren(basis(ost(600), { center: ost(0), bearing: 0 }, { linie: [] }))!;
    expect(b).toMatchObject({ bearing: 0, center: ost(600) });
  });
});
