import { describe, expect, it } from "vitest";
import { checkinFaellig } from "./checkin.ts";
const min = 60_000, o = { abMs: 0, anMs: 21 * min, zuletzt: null, neuGeoeffnet: true, mitfahrt: true };
describe("Alles gut?", () => {
  it("fragt beim Öffnen während der Fahrt sofort, nicht vor der Abfahrt, kurz vor Ankunft oder ohne Mitfahrt", () => {
    expect(checkinFaellig({ ...o, jetzt: 5 * min })).toBe(true);
    expect(checkinFaellig({ ...o, jetzt: 0 })).toBe(false);
    expect(checkinFaellig({ ...o, jetzt: 20.5 * min })).toBe(false);
    expect(checkinFaellig({ ...o, jetzt: 5 * min, mitfahrt: false })).toBe(false);
  });
  it("nach einer Antwort erst beim Öffnen nach 5 min bzw. bei offener App nach 8 min wieder", () => {
    expect(checkinFaellig({ ...o, jetzt: 8 * min, zuletzt: 5 * min })).toBe(false);
    expect(checkinFaellig({ ...o, jetzt: 10 * min, zuletzt: 5 * min })).toBe(true);
    expect(checkinFaellig({ ...o, jetzt: 10 * min, zuletzt: 5 * min, neuGeoeffnet: false })).toBe(false);
    expect(checkinFaellig({ ...o, jetzt: 13 * min, zuletzt: 5 * min, neuGeoeffnet: false })).toBe(true);
  });
});
