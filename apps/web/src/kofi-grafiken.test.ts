import { describe, expect, it } from "vitest";
import { bereinigen, figurSvg } from "./figur.ts";
import { kiezSzene, ORTSCHAFTEN, ortFrei } from "./kiez.ts";

const kontext = { saisons: [], ortsMerkmale: [], heimat: null };

describe("Ko-fi-Grafiken", () => {
  it("Weichenjacke (V4-Schnitt): Rumpf in allen Ansichten, Ärmel vorne und hinten aus der Vorlage, Farben je Schnitt", () => {
    const a = bereinigen({ kleidung: "oberteil.weichenjacke" });
    expect(a.kleidung).toBe("oberteil.weichenjacke");
    for (const ansicht of ["vorne", "seite", "hinten"] as const) expect(figurSvg(a, 46, ansicht, 0)).toContain("f-jacke");
    const vorne = figurSvg(a, 46, "vorne", 0);
    expect(vorne.match(/class="f-aermel"/g)?.length).toBe(2); // linker und rechter Ärmel
    // Hand nach dem Ärmel in derselben Armgruppe (Hände zuletzt)
    const armL = vorne.slice(vorne.indexOf('<g class="f-arm f-arm-l'));
    expect(armL.indexOf("f-aermel")).toBeLessThan(armL.indexOf("f-handflaeche"));
    expect(vorne).toContain("--stoff:#253f60");
    expect(figurSvg(bereinigen({ kleidung: "oberteil.weichenjacke", schnittFarben: { "oberteil.weichenjacke": { stoff: "#112233", besatz: "#abcdef" } } }), 46, "vorne", 0)).toContain("--stoff:#112233;--besatz:#abcdef");
    expect(bereinigen({ schnittFarben: { "oberteil.weichenjacke": { stoff: "rot\"/><script>", besatz: "#abcdef" } } }).schnittFarben?.["oberteil.weichenjacke"]?.stoff).toBe("#253f60");
    expect(bereinigen({ kleidung: "oberteil.unbekannt" }).kleidung).toBeNull();
    expect(figurSvg(bereinigen({}), 46, "vorne", 0)).not.toContain("f-jacke");
  });
  it("Umhänge V5: genau eine geschlossene Fläche in .f-koerper nach dem Schal und vor dem Kopf, alle Blickrichtungen, Arme/Hände/Ärmel verdeckt", () => {
    for (const umhang of ["umhang.linienumhang", "umhang.rot", "umhang.regenbogen", "umhang.sterne", "umhang.obsidian", "umhang.vampir", "umhang.gold"])
      for (const ansicht of ["vorne", "seite", "hinten"] as const)
        for (const kleidung of [null, "oberteil.weichenjacke"]) {
          const svg = figurSvg(bereinigen({ umhang, kleidung, schal: true, schalMuster: "fan" }), 46, ansicht, 3);
          const pos = svg.indexOf('class="f-cape-geschlossen');
          expect(svg.match(/class="f-cape-geschlossen/g)?.length).toBe(1);
          expect(svg.indexOf('class="f-koerper"')).toBeLessThan(pos);
          expect(svg.indexOf('class="f-schal"')).toBeLessThan(pos);
          expect(pos).toBeLessThan(svg.indexOf('class="f-kopf"'));
          expect(svg).not.toContain('class="f-arm ');
          expect(svg).not.toContain("f-handflaeche");
          expect(svg).not.toContain("f-aermel");
          expect(svg).not.toContain("f-umhang-profil"); // alte geteilte Zeichnung (V4)
          if (kleidung) expect(svg).toContain("f-jacke"); // Jacke bleibt unter dem Stoff ausgerüstet
          // Rucksack: im Profil sichtbar, hinten auf dem Stoff
          if (ansicht === "hinten") expect(svg.indexOf('class="f-rucksack"')).toBeGreaterThan(pos);
          if (ansicht === "seite") expect(svg).toContain('class="f-rucksack"');
        }
    // Linienumhang: orangefarbener Linienverlauf mit vier Stationen
    const linie = figurSvg(bereinigen({ umhang: "umhang.linienumhang" }), 46, "vorne", 0);
    expect(linie).toContain('stroke="#ff9b37"');
    expect(linie.match(/fill="#ffe9b0"/g)?.length).toBe(4);
  });
  it("Herzballon: unter dem Stoff am ursprünglichen Griffpunkt, abgelegt wieder in der Hand", () => {
    const zu = figurSvg(bereinigen({ umhang: "umhang.linienumhang", begleiter: "begleiter.herzballon" }), 46, "vorne", 0);
    const griff = zu.indexOf("f-ballongriff");
    expect(griff).toBeGreaterThan(-1);
    expect(griff).toBeLessThan(zu.indexOf("f-cape-geschlossen"));
    expect(zu).toContain('class="f-ballongriff" transform="translate(38 44.5)"');
    const offen = figurSvg(bereinigen({ begleiter: "begleiter.herzballon" }), 46, "vorne", 0);
    expect(offen).toMatch(/class="f-arm f-arm-r f-arm-mit-ballon"[\s\S]*f-ballongriff" transform="translate\(38 44.5\)"/);
  });
  it("Ablegen: Arme, Schal und Jacke erscheinen wieder", () => {
    const svg = figurSvg(bereinigen({ kleidung: "oberteil.weichenjacke", schal: true }), 46, "vorne", 0);
    expect(svg).toContain('class="f-arm ');
    expect(svg).toContain("f-aermel");
    expect(svg).toContain("f-schal");
    expect(svg).not.toContain("f-cape-geschlossen");
  });
  it("Kanallichter: eigene Tag- und Nachtkulisse ohne alten Boden, Text je Fassung fest (kein Neuaufbau beim Neuzeichnen), nur mit Extra frei", () => {
    const tag = kiezSzene({}, kontext, false, { ort: "kanallichter", schicht: "hinten" });
    const nacht = kiezSzene({}, kontext, true, { ort: "kanallichter", schicht: "hinten" });
    expect(tag).toContain("kl-tram");
    expect(tag).toContain('id="kt-sky"');
    expect(nacht).toContain('id="kn-sky"');
    expect(tag).not.toContain("kz-himmel");
    expect(tag).not.toContain("<svg xmlns"); // keine verschachtelte Vorlage
    const zweite = kiezSzene({}, kontext, false, { ort: "kanallichter", schicht: "hinten" });
    expect(zweite).toBe(tag); // gleicher Text → React setzt die Szene nicht neu ein, die Tram läuft ruhig weiter
    expect(tag).not.toContain("animation-delay");
    // Vordere Schicht bekommt keinen zweiten Hintergrund und keine zweite Bahn
    expect(kiezSzene({}, kontext, false, { ort: "kanallichter", schicht: "vorne" })).not.toContain("kl-tram");
    const o = ORTSCHAFTEN.find((x) => x.id === "kanallichter")!;
    expect(ortFrei(o, {}, () => false, false)).toBe(false);
    expect(ortFrei(o, {}, (id) => id === "kulisse.kanallichter", false)).toBe(true);
    expect(ortFrei(o, {}, () => false, true)).toBe(false); // Ko-fi-Kulisse auch im Testmodus nur abgeholt
    expect(ortFrei(ORTSCHAFTEN[0]!, {}, () => false, false)).toBe(true);
  });
});
