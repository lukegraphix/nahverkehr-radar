import { describe, expect, it } from "vitest";
import { gpsPruefen } from "./gpsPruefung.ts";

const pkt = (i: number, dLat: number, dt = 2000, gen = 0) => ({ lat: 51.3 + i * dLat, lon: 12.37, genauigkeitM: gen || 5 + (i % 7), zeit: 1_000_000 + i * dt });
describe("GPS-Plausibilität (0041)", () => {
  it("echte Fahrt (Tram ~40 km/h, schwankende Genauigkeit) ist unauffällig", () => {
    expect(gpsPruefen(Array.from({ length: 60 }, (_, i) => pkt(i, 0.0002)), "tram")).toBeNull();
  });
  it("Sprung über Kilometer in Sekunden wird erkannt", () => {
    const l = Array.from({ length: 10 }, (_, i) => pkt(i, 0.0001));
    l.push({ lat: 51.4, lon: 12.37, genauigkeitM: 6, zeit: l.at(-1)!.zeit + 3000 });
    expect(gpsPruefen(l, null)).toMatch(/springt/);
  });
  it("Bus mit 250 km/h wird erkannt, ICE mit 250 km/h nicht", () => {
    const l = Array.from({ length: 10 }, (_, i) => pkt(i, 0.0014, 3000)); // ~155 m in 3 s ≈ 186 km/h … erhöht:
    const schnell = Array.from({ length: 10 }, (_, i) => pkt(i, 0.0019, 3000)); // ≈ 250 km/h
    expect(gpsPruefen(schnell, "bus")).toMatch(/schneller/);
    expect(gpsPruefen(schnell, "fernzug")).toBeNull();
    expect(gpsPruefen(l, "fernzug")).toBeNull();
  });
  it("immer gleiche Genauigkeit bei Bewegung wirkt künstlich", () => {
    expect(gpsPruefen(Array.from({ length: 30 }, (_, i) => pkt(i, 0.0002, 2000, 10)), "tram")).toMatch(/künstlich/);
  });
});
