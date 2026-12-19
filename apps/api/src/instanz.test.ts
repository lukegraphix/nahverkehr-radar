import { describe, expect, it } from "vitest";
import { instanzAusUmgebung, QUELLCODE_STANDARD } from "./instanz.ts";

describe("Instanz-Angaben (Impressum, Datenschutz, Quellcode)", () => {
  it("leer: keine Rechtslinks, Quellcode des Projekts", () => {
    expect(instanzAusUmgebung({})).toEqual({ impressum: null, datenschutz: null, quellcode: QUELLCODE_STANDARD, spenden: null, kollektionen: true, kofiTiers: false });
  });
  it("übernimmt https-Adressen", () => {
    expect(instanzAusUmgebung({ IMPRESSUM_URL: "https://example.org/impressum", DATENSCHUTZ_URL: "https://example.org/datenschutz#radar", QUELLCODE_URL: "https://git.example.org/radar", SPENDEN_URL: "https://spenden.example.org/radar" }))
      .toEqual({ impressum: "https://example.org/impressum", datenschutz: "https://example.org/datenschutz#radar", quellcode: "https://git.example.org/radar", spenden: "https://spenden.example.org/radar", kollektionen: true, kofiTiers: false });
  });
  it("lehnt http und Unsinn ab", () => {
    expect(() => instanzAusUmgebung({ IMPRESSUM_URL: "http://example.org/i" })).toThrow(/IMPRESSUM_URL/);
    expect(() => instanzAusUmgebung({ DATENSCHUTZ_URL: "javascript:alert(1)" })).toThrow(/DATENSCHUTZ_URL/);
    expect(() => instanzAusUmgebung({ SPENDEN_URL: "http://spenden.example.org" })).toThrow(/SPENDEN_URL/);
    expect(() => instanzAusUmgebung({ QUELLCODE_URL: "kein link" })).toThrow(/QUELLCODE_URL/);
  });
  it("Schalter: Kollektionen Standard an, Ko-fi-Stufen Standard aus, ungültig = Standard", () => {
    for (const [k, t] of [["true", "true"], ["false", "false"], ["false", "true"], ["true", "false"], ["", ""], ["vielleicht", "kaputt"], ["0", "1"], ["aus", "an"]] as const) {
      const i = instanzAusUmgebung({ KOLLEKTIONEN_AKTIV: k, KOFI_TIERS_AKTIV: t });
      expect(i.kollektionen).toBe(k === "" || k === "vielleicht" ? true : ["true", "1", "an"].includes(k));
      expect(i.kofiTiers).toBe(["true", "1", "an"].includes(t));
    }
  });
});
