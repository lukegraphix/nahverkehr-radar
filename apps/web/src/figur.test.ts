import { describe, expect, it } from "vitest";
import { bereinigen, farbe, figurSvg, STANDARD } from "./figur.ts";

describe("Figur-Aussehen", () => {
  it("fremde Werte (z. B. aus dem Konto) gelangen nicht ins SVG", () => {
    const a = bereinigen({ frisur: "<script>", haut: 99, eigene: { haar: "#12ab34", oberteil: "red\"/><script>", foo: "#000000" }, brille: "ja" });
    expect(a.frisur).toBe(STANDARD.frisur);
    expect(a.haut).toBe(STANDARD.haut);
    expect(a.brille).toBe(STANDARD.brille);
    expect(a.eigene).toEqual({ haar: "#12ab34" });
    expect(figurSvg(a)).not.toContain("<script");
  });
  it("eigene Farbe überschreibt die Palette", () => {
    expect(farbe(bereinigen({ eigene: { unten: "#ff00aa" } }), "unten")).toBe("#ff00aa");
    expect(figurSvg(bereinigen({ unten: "hose", eigene: { unten: "#ff00aa" } }))).toContain("#ff00aa");
  });
});
