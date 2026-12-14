import { describe, expect, it } from "vitest";
import { fundPunkte, kiezFortschritt, kiezGekauft, MAX_FUNDPUNKTE, teilSchluessel, VOLL_TEILE } from "./kieze.ts";
import { ANTENNE, fundRadius, funkenJeFund, funkenJe20Halte, MAX_FUNDSTUFE } from "./wirtschaft.ts";
import { girlandeY } from "./Laden.tsx";

const turm = (k: "k1" | "k2" | "u1" | "u2" | "u3", ausbau: number) => {
  const g: Record<string, { um: number; preis: number }> = { [teilSchluessel(k, "kiez.funkturm")]: { um: 1, preis: 80 } };
  for (let i = 1; i <= ausbau; i++) g[teilSchluessel(k, `ausruestung.antenne.${i}`)] = { um: 1, preis: 1 };
  return g;
};

describe("Funkturm je Kiez", () => {
  it("jeder Kiez hat eigene Schlüssel – Kiez 1 wie bisher ohne Präfix", () => {
    expect(teilSchluessel("k1", "kiez.funkturm")).toBe("kiez.funkturm");
    expect(teilSchluessel("k2", "kiez.funkturm")).toBe("k2:kiez.funkturm");
    expect(teilSchluessel("u1", "ausruestung.antenne.3")).toBe("u1:ausruestung.antenne.3");
    // Alter, gemeinsamer Ausbau gehört jetzt Kiez 1 – nicht mehr allen Kiezen
    const alt = { "kiez.funkturm": 1, "ausruestung.antenne.5": 1 };
    expect(kiezGekauft(alt, "k1")["ausruestung.antenne.5"]).toBe(1);
    expect(kiezGekauft(alt, "k2")["kiez.funkturm"]).toBeUndefined();
    expect(kiezGekauft(alt, "k2")["ausruestung.antenne.5"]).toBeUndefined();
  });
  it("Fundstärke: erster Turm stark, weitere schwächer, zusammen genau das alte Maximum", () => {
    expect(fundPunkte({})).toBe(0);
    expect(fundPunkte(turm("k1", 0))).toBe(1);
    expect(fundPunkte(turm("k1", 5))).toBe(3.5);
    expect(fundPunkte({ ...turm("k1", 5), ...turm("k2", 5) })).toBe(4.9);
    const alle = { ...turm("k1", 5), ...turm("k2", 5), ...turm("u1", 5), ...turm("u2", 5), ...turm("u3", 5) };
    expect(fundPunkte(alle)).toBe(MAX_FUNDPUNKTE);
    expect(MAX_FUNDPUNKTE).toBe(MAX_FUNDSTUFE);
    expect(fundRadius(MAX_FUNDPUNKTE)).toBe(ANTENNE.radius.at(-1));
    expect(funkenJeFund(MAX_FUNDPUNKTE)).toBe(ANTENNE.funkenJeStufe.at(-1));
    // Ein Urlaubskiez bringt wenig (nicht „zu heftig“)
    const ohneU = fundPunkte({ ...turm("k1", 5), ...turm("k2", 5) }), mitU = fundPunkte({ ...turm("k1", 5), ...turm("k2", 5), ...turm("u1", 5) });
    expect(funkenJe20Halte(mitU) / funkenJe20Halte(ohneU)).toBeLessThan(1.1);
  });
  it("Zwischenwerte steigen stetig", () => {
    let r = 0, f = 0;
    for (let p = 0; p <= 6; p += 0.05) { expect(fundRadius(p)).toBeGreaterThanOrEqual(r); expect(funkenJeFund(p)).toBeGreaterThanOrEqual(f); r = fundRadius(p); f = funkenJeFund(p); }
    expect(fundRadius(3.5)).toBe(325);
  });
  it("Kiez 2 ist erst voll mit eigenem Turm", () => {
    expect(VOLL_TEILE).toContain("kiez.funkturm");
    const k2 = Object.fromEntries(VOLL_TEILE.filter((id) => id !== "kiez.funkturm").map((id) => [teilSchluessel("k2", id), 1]));
    const f = kiezFortschritt({ ...k2, "kiez.funkturm": 1 }, "k2");
    expect(f.gebaut).toBe(f.alle - 1);
  });
});

describe("Weihnachtsgirlande", () => {
  it("Fäden beginnen auf der Kurve (Endpunkte und Scheitel)", () => {
    expect(girlandeY(0)).toBeCloseTo(8);
    expect(girlandeY(90)).toBeCloseTo(10);
    expect(girlandeY(45)).toBeCloseTo(17.5);
    expect(girlandeY(135)).toBeCloseTo(2);
    expect(girlandeY(360)).toBeCloseTo(8);
  });
});
