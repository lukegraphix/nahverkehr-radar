import { describe, expect, it } from "vitest";
import { bereinigen, figurSvg } from "./figur.ts";
import { kiezSzene, ORTSCHAFTEN, ortFrei } from "./kiez.ts";

const kontext = { saisons: [], ortsMerkmale: [], heimat: null };

describe("Ko-fi-Grafiken (0068)", () => {
  it("Weichenjacke: Rumpf in allen Ansichten, Ärmel vorne und hinten aus der Vorlage", () => {
    const a = bereinigen({ kleidung: "oberteil.weichenjacke" });
    expect(a.kleidung).toBe("oberteil.weichenjacke");
    for (const ansicht of ["vorne", "seite", "hinten"] as const) expect(figurSvg(a, 46, ansicht, 0)).toContain("f-jacke");
    const vorne = figurSvg(a, 46, "vorne", 0);
    expect(vorne.match(/M15 30\.3 Q17\.4 29\.6/g)?.length).toBe(2); // linker und gespiegelter rechter Ärmel
    // Hand nach dem Ärmel in derselben Armgruppe (Hände zuletzt)
    const armL = /<g class="f-arm f-arm-l[^>]*>([\s\S]*?)<\/g>\s*<g class="f-arm f-arm-r/.exec(vorne)![1]!;
    expect(armL.indexOf("M15 30.3")).toBeLessThan(armL.indexOf("f-handflaeche"));
    expect(bereinigen({ kleidung: "oberteil.unbekannt" }).kleidung).toBeNull();
    expect(figurSvg(bereinigen({}), 46, "vorne", 0)).not.toContain("f-jacke");
  });
  it("Linienumhang: hintere Bahn vor dem Körper, Vorderbahn nach den Armen und vor dem Kopf; Arme in Ruhe verdeckt", () => {
    const svg = figurSvg(bereinigen({ umhang: "umhang.linienumhang" }), 46, "vorne", 0);
    expect(svg).toContain("f-cape-zu");
    const hinten = svg.indexOf("cape-back"), arme = svg.indexOf("f-arm-r"), vorne = svg.indexOf("cape-front"), kopf = svg.indexOf('class="f-kopf"');
    expect(hinten).toBeLessThan(arme);
    expect(arme).toBeLessThan(vorne);
    expect(vorne).toBeLessThan(kopf);
    // andere Umhänge behalten ihre Armregeln
    expect(figurSvg(bereinigen({ umhang: "umhang.rot" }), 46, "vorne", 0)).not.toContain("f-cape-zu");
    expect(figurSvg(bereinigen({ umhang: "umhang.linienumhang" }), 46, "seite", 0)).not.toContain("f-cape-zu");
  });
  it("Kanallichter: eigene Tag- und Nachtkulisse ohne alten Boden, IDs je Szene eindeutig, nur mit Extra frei", () => {
    const tag = kiezSzene({}, kontext, false, { ort: "kanallichter", schicht: "hinten" });
    const nacht = kiezSzene({}, kontext, true, { ort: "kanallichter", schicht: "hinten" });
    expect(tag).toContain("kl-tram");
    expect(tag).toMatch(/id="kt-sky-\d+"/);
    expect(nacht).toMatch(/id="kn-sky-\d+"/);
    expect(tag).not.toContain("kz-himmel");
    expect(tag).not.toContain("<svg xmlns"); // keine verschachtelte Vorlage
    const zweite = kiezSzene({}, kontext, false, { ort: "kanallichter", schicht: "hinten" });
    expect(/id="(kt-sky-\d+)"/.exec(zweite)![1]).not.toBe(/id="(kt-sky-\d+)"/.exec(tag)![1]);
    // Vordere Schicht bekommt keinen zweiten Hintergrund und keine zweite Bahn
    expect(kiezSzene({}, kontext, false, { ort: "kanallichter", schicht: "vorne" })).not.toContain("kl-tram");
    const o = ORTSCHAFTEN.find((x) => x.id === "kanallichter")!;
    expect(ortFrei(o, {}, () => false, false)).toBe(false);
    expect(ortFrei(o, {}, (id) => id === "kulisse.kanallichter", false)).toBe(true);
    expect(ortFrei(o, {}, () => false, true)).toBe(true);
    expect(ortFrei(ORTSCHAFTEN[0]!, {}, () => false, false)).toBe(true);
  });
});
