import { describe, expect, it } from "vitest";
import { abstandM, ANTENNE, fundWert, funkenJe20Halte, MAX_FUNDSTUFE, einkommenProTag, fundOrte, fundePruefen, kasse, KASSE, ostersonntag, saisonsAm, standProdukt } from "./wirtschaft.ts";
import { antennenStufe, fundStufe, imLaden, KIEZ, kiezSzene } from "./kiez.ts";
import { ereignis, LEER } from "./spiel.ts";

const T = 86_400_000;
const d = (s: string) => new Date(`${s}T12:00:00`);

describe("Saisons", () => {
  it("Ostersonntag (Gauß)", () => {
    expect(ostersonntag(2024).toDateString()).toBe(new Date(2024, 2, 31).toDateString());
    expect(ostersonntag(2026).toDateString()).toBe(new Date(2026, 3, 5).toDateString());
    expect(ostersonntag(2027).toDateString()).toBe(new Date(2027, 2, 28).toDateString());
  });
  it("Feste und Jahreszeiten", () => {
    expect(saisonsAm(d("2026-12-05"))).toEqual(["weihnachten", "winter"]);
    expect(saisonsAm(d("2026-10-20"))).toEqual(["halloween", "herbst"]);
    expect(saisonsAm(d("2027-03-20"))).toEqual(["ostern", "fruehling"]);
    expect(saisonsAm(d("2026-07-10"))).toEqual(["sommer"]);
  });
  it("Stand-Produkt: Ort vor Fest vor Jahreszeit", () => {
    expect(standProdukt({ saisons: ["weihnachten", "winter"], ortsMerkmale: [] }).id).toBe("lebkuchen");
    expect(standProdukt({ saisons: ["sommer"], ortsMerkmale: [] }).id).toBe("eis");
    expect(standProdukt({ saisons: ["sommer"], ortsMerkmale: ["kino"] }).id).toBe("popcorn");
  });
  it("Saison-Ware nur in der Saison im Laden, gekaufte Deko nur dann sichtbar", () => {
    const baum = KIEZ.find((w) => w.id === "kiez.weihnachtsbaum")!;
    expect(imLaden(baum, {}, ["weihnachten", "winter"])).toBe(true);
    expect(imLaden(baum, {}, ["sommer"])).toBe(false);
    const g = { "kiez.weihnachtsbaum": { um: 1, preis: 80 } };
    expect(kiezSzene(g, { saisons: ["weihnachten"], ortsMerkmale: [] })).toContain("kiez.weihnachtsbaum");
    expect(kiezSzene(g, { saisons: ["sommer"], ortsMerkmale: [] })).not.toContain("kiez.weihnachtsbaum");
  });
});

describe("Einkommen", () => {
  const k = { saisons: ["winter" as const], ortsMerkmale: [], abfahrtenProStunde: null };
  it("Summe der Effekte, gedeckelt", () => {
    expect(einkommenProTag([{ art: "einkommen", proTag: 3 }, { art: "einkommen", proTag: 5 }], k)).toBe(8);
    expect(einkommenProTag(Array(20).fill({ art: "einkommen", proTag: 8 }), k)).toBe(KASSE.deckelProTag);
    // viel Verkehr = mehr Kundschaft am Stand
    expect(einkommenProTag([{ art: "stand", proTag: 4, stufe: 1 }], { ...k, abfahrtenProStunde: 40 })).toBeGreaterThan(einkommenProTag([{ art: "stand", proTag: 4, stufe: 1 }], { ...k, abfahrtenProStunde: 2 }));
  });
  it("Kasse: höchstens 2 Tage, ruht 7 Tage nach der letzten Fahrt, Rest bleibt", () => {
    const j = 100 * T;
    expect(kasse(j - 10 * T, j - T, 8, j)).toMatchObject({ betrag: 16, voll: true, ruht: false });
    expect(kasse(j - T / 2, j - T, 8, j)).toMatchObject({ betrag: 4, voll: false });
    expect(kasse(j - 3 * T, j - 20 * T, 8, j)).toMatchObject({ betrag: 0, ruht: true });
    const r = kasse(j - 0.3 * T, j - T, 5, j); // 1,5 Funken → 1, Rest 0,5 bleibt
    expect(r.betrag).toBe(1);
    expect(r.neuSeit).toBeLessThan(j);
    expect(kasse(0, null, 8, j).betrag).toBe(0);
  });
  it("Einsammeln zählt nur einmal", () => {
    // fester Tag ohne Tagesaufgabe „Einsammeln“ (mit new Date() schlug der Test an solchen Tagen mit +5 Bonus fehl)
    const tag = new Date("2026-12-07T10:00:00");
    const a = ereignis(LEER, { art: "einkommen", betrag: 10, neuSeit: 50 }, tag, "g").stand;
    expect(a.funken).toBe(10);
    expect(ereignis(a, { art: "einkommen", betrag: 10, neuSeit: 50 }, tag, "g").gewinne).toEqual([]);
  });
});

describe("Funkenantenne", () => {
  const halte = Array.from({ length: 40 }, (_, i) => ({ key: `H${i}@51.3,12.${i}`, lat: 51.3 + i * 0.004, lon: 12.37 }));
  it("Fundorte sind je Tag fest und für alle gleich, Dichte ~35 %", () => {
    const a = fundOrte(halte, "2026-12-05");
    expect(fundOrte(halte, "2026-12-05")).toEqual(a);
    expect(fundOrte(halte, "2026-12-06")).not.toEqual(a);
    expect(a.length).toBeGreaterThan(4);
    expect(a.length).toBeLessThan(26);
    for (const o of a) expect(abstandM(o, halte.find((h) => o.key.startsWith(h.key))!)).toBeLessThanOrEqual(ANTENNE.maxAbstandM + 1);
  });
  it("höhere Stufe = größerer Radius = mehr Funde", () => {
    const orte = fundOrte(halte, "2026-12-05");
    const n = (stufe: number) => halte.reduce((acc, h) => acc + fundePruefen(orte, h, stufe, []).length, 0);
    expect(n(5)).toBeGreaterThanOrEqual(n(2));
    expect(n(2)).toBeGreaterThanOrEqual(n(0));
    expect(n(5)).toBeGreaterThan(n(0));
  });
  it("Stufe aus Gekauftem, Stufe 2 erst nach Stufe 1", () => {
    expect(antennenStufe({ "ausruestung.antenne.1": 1, "ausruestung.antenne.2": 1 })).toBe(2);
  });
  it("Fund-Stufe (0038): ohne Turm 0, Turm 1, Ausbau 2 = 3; Turm verdoppelt, Ausbau steigt sanft und stetig", () => {
    expect(fundStufe({})).toBe(0);
    expect(fundStufe({ "kiez.funkturm": 1 })).toBe(1);
    expect(fundStufe({ "kiez.funkturm": 1, "ausruestung.antenne.1": 1, "ausruestung.antenne.2": 1 })).toBe(3);
    const w = Array.from({ length: MAX_FUNDSTUFE + 1 }, (_, i) => funkenJe20Halte(i));
    expect(w[1]! / w[0]!).toBeGreaterThan(1.8);
    for (let i = 2; i < w.length; i++) { expect(w[i]!).toBeGreaterThan(w[i - 1]!); expect(w[i]! / w[i - 1]!).toBeLessThan(1.7); }
    // Wert je Fund: Mittel nahe am krummen Wert
    const n = 2000; let summe = 0; for (let i = 0; i < n; i++) summe += fundWert(3, `k${i}`);
    expect(summe / n).toBeGreaterThan(2.4); expect(summe / n).toBeLessThan(2.6);
  });
  it("Fund: einmal je Ort und Tag, höchstens 10 am Tag", () => {
    let s = LEER;
    let summe = 0;
    for (let i = 0; i < 14; i++) { const r = ereignis(s, { art: "fund", key: `k${i % 12}`, tag: "2026-12-05", plus: 2, max: 10 }, new Date(), "g"); s = r.stand; summe += r.gewinne.filter((g) => g.grund === "Funkenfund unterwegs").length; }
    expect(summe).toBe(10);
  });
});

import { einkommenDetails, sortiment, spezialitaet, region, WOHLFUEHL_MAX } from "./wirtschaft.ts";
import { postenVon } from "./kiez.ts";
describe("Sortiment, Wartende, Wohlfühlen", () => {
  const leipzig = { name: "Augustusplatz", lat: 51.339, lon: 12.381 };
  it("Spezialität je Haltestelle: regional, sonst fest je Name", () => {
    expect(region(leipzig)).toBe("leipzig");
    expect(spezialitaet(leipzig).id).toBe("lerche");
    const irgendwo = { name: "Dorfplatz", lat: 52.0, lon: 7.9 };
    expect(spezialitaet(irgendwo).id).toBe(spezialitaet(irgendwo).id);
  });
  it("Stand-Stufen erweitern das Sortiment", () => {
    const k = { saisons: ["weihnachten" as const, "winter" as const], ortsMerkmale: ["kino"], heimat: leipzig };
    expect(sortiment(1, k).map((p) => p.id)).toEqual(["lebkuchen"]);
    expect(sortiment(2, k).map((p) => p.id)).toEqual(["lebkuchen", "lerche"]);
    expect(sortiment(3, k).map((p) => p.id)).toEqual(["lebkuchen", "lerche", "popcorn"]);
  });
  it("Wartehäuschen verdient mit dem Verkehr, Deko gibt begrenzt Prozente", () => {
    const g = Object.fromEntries(["kiez.haeuschen", "kiez.bank", "kiez.baum", "kiez.blumen", "kiez.brunnen", "kiez.laterne", "kiez.fahrrad"].map((i) => [i, 1]));
    const k = { saisons: ["winter" as const], ortsMerkmale: [], abfahrtenProStunde: 30, heimat: leipzig };
    const e = einkommenDetails(postenVon(g, k.saisons), k);
    expect(e.teile.find((t) => t.art === "wartende")!.wert).toBeGreaterThan(2);
    expect(e.wohlfuehl).toBeGreaterThan(10);
    expect(e.wohlfuehl).toBeLessThanOrEqual(WOHLFUEHL_MAX);
    // Saison-Deko zählt nur in ihrer Saison
    expect(postenVon({ "kiez.weihnachtsbaum": 1 }, ["sommer"])).toHaveLength(0);
  });
  it("Funde unterscheiden sich je Begleitung", () => {
    const h = Array.from({ length: 30 }, (_, i) => ({ key: `H${i}`, lat: 51 + i * 0.01, lon: 12 }));
    expect(fundOrte(h, "2026-12-05", "r1|g")).not.toEqual(fundOrte(h, "2026-12-05", "r2|g"));
  });
});
