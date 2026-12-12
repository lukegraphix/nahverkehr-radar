import { describe, expect, it } from "vitest";
import { bereinigen, fahrzeugSvg } from "./figur.ts";
import { szeneAusTeilen } from "./kiez.ts";

describe("Partnerreisen (0068)", () => {
  it("Wagen zu zweit: breiter, zwei Köpfe, eigene IDs je Kopf, Herz nur für Partner; allein unverändert", () => {
    const ich = bereinigen({}), du = bereinigen({ frisur: "locken" });
    const allein = fahrzeugSvg(ich, 46, 0);
    expect(allein).not.toContain("zu-zweit");
    const zwei = fahrzeugSvg(ich, 46, 0, { aussehen: du, partner: true });
    expect(zwei).toContain("zu-zweit");
    expect(zwei).toMatch(/width="69"/); // 72/48 × 46
    expect(zwei).toMatch(/margin-left:-12px/); // Mitte bleibt auf dem GPS-Punkt
    expect(zwei.match(/class="f-kopf"/g)?.length).toBe(2);
    expect(zwei).toContain("f-zu-zweit-herz");
    expect(fahrzeugSvg(ich, 46, 0, { aussehen: du, partner: false })).not.toContain("f-zu-zweit-herz");
    const ids = [...zwei.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("Kiez eines Freundes aus veröffentlichten Teilen: Ortschaft und Teile", () => {
    const s = szeneAusTeilen(["kiez.stand", "kiez.ort.berge"], false, []);
    expect(s).toContain('data-id="kiez.stand"');
    expect(szeneAusTeilen(["kiez.ort.kanallichter"], true, [])).toContain("kl-tram");
  });
});
