import { describe, expect, it } from "vitest";
import { bereinigen, farbe, figurSvg, STANDARD } from "./figur.ts";
import { vertraeglich } from "./figur.ts";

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

describe("Verträglichkeit Editor ↔ Inventar", () => {
  it("Hut ersetzt Mütze/Cap, Mütze ersetzt Hut, Kopftuch bleibt kombinierbar", () => {
    expect(vertraeglich({ ...STANDARD, kopf: "muetze" }, { hut: "hut.zylinder" })).toMatchObject({ kopf: "keins", hut: "hut.zylinder" });
    expect(vertraeglich({ ...STANDARD, hut: "hut.zylinder" }, { kopf: "cap" })).toMatchObject({ kopf: "cap", hut: null });
    expect(vertraeglich({ ...STANDARD, kopf: "kopftuch" }, { hut: "hut.zylinder" })).toMatchObject({ kopf: "kopftuch", hut: "hut.zylinder" });
  });
  it("Schnitt ersetzt Kleid (Latzhose auch Rock), Kleid ersetzt Schnitt", () => {
    expect(vertraeglich({ ...STANDARD, unten: "kleid" }, { kleidung: "oberteil.regenparka" })).toMatchObject({ unten: "hose", kleidung: "oberteil.regenparka" });
    expect(vertraeglich({ ...STANDARD, unten: "rock" }, { kleidung: "oberteil.regenparka" })).toMatchObject({ unten: "rock" });
    expect(vertraeglich({ ...STANDARD, unten: "rock" }, { kleidung: "oberteil.latzhose" })).toMatchObject({ unten: "hose" });
    expect(vertraeglich({ ...STANDARD, kleidung: "oberteil.regenparka" }, { unten: "kleid" })).toMatchObject({ unten: "kleid", kleidung: null });
  });
});
