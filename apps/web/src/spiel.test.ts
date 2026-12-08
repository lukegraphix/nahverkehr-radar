import { describe, expect, it } from "vitest";
import { ereignis, FUNKEN, isoWoche, kaufen, kontostand, LEER, normalisieren, wochenziele, zusammenfuehren, type Ereignis } from "./spiel.ts";

const ein = (schluessel: string, halt = "A", linie = "3", umstieg = false): Ereignis => ({
  art: "einstieg", schluessel, halt: { key: `${halt}@0`, name: halt }, linie: { linie, vm: "tram", betreiber: "LVB", farbe: "#ea580c" }, umstieg,
});
const t = new Date("2026-12-07T10:00:00");

describe("Spielregeln (Funken)", () => {
  it("erste Fahrt: Fahrt + neue Station + neue Linie", () => {
    const r = ereignis(LEER, ein("r1|0"), t);
    expect(r.gewinne.slice(0, 3).map((g) => g.plus)).toEqual([FUNKEN.fahrt, FUNKEN.neueStation, FUNKEN.neueLinie]);
    // weitere Gewinne nur aus Wochenzielen, die diese erste Fahrt schon erfüllt
    expect(r.gewinne.slice(3).every((g) => /Wochenziel|Tagesaufgabe/.test(g.grund))).toBe(true);
    expect(r.stand.funken).toBe(r.gewinne.reduce((a, g) => a + g.plus, 0));
  });
  it("gleiche Fahrt zählt nur einmal, bekannte Station/Linie bringen nichts extra", () => {
    const a = ereignis(LEER, ein("r1|0"), t).stand;
    expect(ereignis(a, ein("r1|0"), t).gewinne).toEqual([]);
    expect(ereignis(a, ein("r2|0"), t).gewinne.map((g) => g.plus)).toEqual([FUNKEN.fahrt]);
  });
  it("„Alles gut?“: höchstens 5 je Fahrt", () => {
    let s = LEER;
    const plus: number[] = [];
    for (let i = 0; i < 7; i++) { const r = ereignis(s, { art: "checkin", fahrtId: "f1" }, t); s = r.stand; plus.push(r.gewinne.reduce((a, g) => a + g.plus, 0)); }
    expect(plus.filter((p) => p >= FUNKEN.checkin)).toHaveLength(5);
    expect(plus.slice(5)).toEqual([0, 0]);
  });
  it("Serie: zweiter Tag in Folge bringt Bonus, Lücke setzt zurück", () => {
    const tag1 = ereignis(LEER, ein("a"), new Date("2026-12-07T08:00:00")).stand;
    const tag2 = ereignis(tag1, ein("b"), new Date("2026-12-08T08:00:00"));
    expect(tag2.stand.serie.tage).toBe(2);
    expect(tag2.gewinne.some((g) => /Serie/.test(g.grund))).toBe(true);
    expect(ereignis(tag2.stand, ein("c"), new Date("2026-12-11T08:00:00")).stand.serie.tage).toBe(1);
  });
  it("Wochenziele: je Woche fest, 3 verschiedene Zähler; Erreichen bringt Bonus genau einmal", () => {
    const kw = isoWoche(t);
    expect(kw).toBe("2026-W50");
    const z = wochenziele(kw);
    expect(z).toHaveLength(3);
    expect(new Set(z.map((x) => x.zaehler)).size).toBe(3);
    expect(wochenziele(kw)).toEqual(z);
    let s = LEER; let boni = 0;
    for (let i = 0; i < 16; i++) {
      const r = ereignis(s, i % 2 ? { art: "checkin", fahrtId: `f${i}` } : ein(`r${i}`, `H${i}`, `L${i}`, i === 2), t);
      s = r.stand; boni += r.gewinne.filter((g) => /Wochenziel/.test(g.grund)).length;
    }
    expect(boni).toBe(3);
    expect(s.woche.erledigt).toHaveLength(3);
  });

  it("Laden: nur mit genug Funken, jedes Stück einmal, Kontostand sinkt", () => {
    const s = ereignis(LEER, ein("r1|0"), t, "g1").stand;
    const k = kontostand(s);
    expect("fehler" in kaufen(s, "kiez.depot", k + 1, t)).toBe(true);
    const r = kaufen(s, "kiez.bank", 20, t);
    if ("fehler" in r) throw new Error(r.fehler);
    expect(r.stand.funken).toBe(k - 20);
    expect(kaufen(r.stand, "kiez.bank", 20, t)).toEqual({ fehler: "Hast du schon" });
  });
  it("Zusammenführen: Funken zweier Geräte addiert, nichts doppelt, Käufe und Stempel vereinigt", () => {
    const a1 = ereignis(LEER, ein("r1|0", "A", "3"), t, "g1").stand;
    const b1 = ereignis(LEER, ein("r2|0", "B", "11"), t, "g2").stand;
    const a2 = (kaufen(a1, "kiez.bank", 20, t) as { stand: typeof a1 }).stand;
    const m = zusammenfuehren(a2, b1);
    expect(m.funken).toBe(kontostand(a1) + kontostand(b1) - 20);
    expect(Object.keys(m.halte).sort()).toEqual(["A@0", "B@0"]);
    expect(Object.keys(m.gekauft)).toEqual(["kiez.bank"]);
    // erneutes Zusammenführen ändert nichts (idempotent), Reihenfolge egal
    expect(zusammenfuehren(m, b1).funken).toBe(m.funken);
    expect(zusammenfuehren(b1, a2).funken).toBe(m.funken);
  });
  it("Alter G1-Stand wird übernommen", () => {
    const s = normalisieren({ funken: 33, halte: {}, linien: {} } as never, "g9");
    expect(s.verdient).toEqual({ g9: 33 });
    expect(s.funken).toBe(33);
  });
});

describe("Freunde belohnen (0061)", () => {
  const gem = (freund: string, fahrtId = "f1", partner = false): Ereignis => ({ art: "gemeinsam", fahrtId, freund, spitzname: freund, partner });
  it("gemeinsam gefahren: +10, je Freund einmal am Tag, höchstens 2 am Tag; Zählung je Freund geht weiter", () => {
    let s = LEER;
    const r1 = ereignis(s, gem("a"), t); s = r1.stand;
    expect(r1.gewinne).toEqual([{ plus: 10, grund: "🤝 Gemeinsam gefahren mit a" }]);
    expect(ereignis(s, gem("a", "f2"), t).gewinne).toEqual([]); // gleicher Freund, gleicher Tag
    s = ereignis(s, gem("b", "f2", true), t).stand;
    const r3 = ereignis(s, gem("c", "f3"), t); s = r3.stand;
    expect(r3.gewinne).toEqual([]); // drittes am Tag: keine Funken
    expect(s.sozial?.mit).toEqual({ a: 1, b: 1, c: 1 });
    expect(kontostand(s)).toBe(20);
    const morgen = new Date("2026-12-08T10:00:00");
    expect(ereignis(s, gem("a", "f4"), morgen).gewinne.map((g) => g.plus)).toEqual([10]);
  });
  it("Reisebuddys nach 10 gemeinsamen Fahrten mit demselben Freund", () => {
    let s = LEER;
    for (let i = 0; i < 10; i++) s = ereignis(s, gem("a", `f${i}`), new Date(Date.parse("2026-12-01T10:00:00") + i * 86_400_000)).stand;
    expect(s.statistik.buddy).toBe(10);
    expect(s.auszeichnungen.reisebuddys).toBeGreaterThan(0);
  });
  it("Freundes-Kiez: einmal je Freund +5", () => {
    const a = ereignis(LEER, { art: "freundkiez", freund: "x", spitzname: "Lea" }, t);
    expect(a.gewinne).toEqual([{ plus: 5, grund: "Erster Besuch im Kiez von Lea" }]);
    expect(ereignis(a.stand, { art: "freundkiez", freund: "x", spitzname: "Lea" }, t).gewinne).toEqual([]);
    expect(ereignis(a.stand, { art: "freundkiez", freund: "y", spitzname: "Mia" }, t).gewinne.map((g) => g.plus)).toEqual([5]);
  });
  it("Partner 30 Tage: Auszeichnung ohne Funken", () => {
    const a = ereignis(LEER, { art: "partnertage", tage: 29 }, t).stand;
    expect(a.auszeichnungen.partner30).toBeUndefined();
    const b = ereignis(a, { art: "partnertage", tage: 30 }, t);
    expect(b.stand.auszeichnungen.partner30).toBeGreaterThan(0);
    expect(kontostand(b.stand)).toBe(0);
    expect(ereignis(b.stand, { art: "partnertage", tage: 30 }, t).gewinne).toEqual([]);
  });
  it("Geschenk: eigener Schlüssel, zählt nach Zusammenführen zweier Geräte nur einmal", () => {
    const a = ereignis(LEER, { art: "geschenk", id: "g1", anzahl: 300, grund: "Danke" }, t, "geraetA").stand;
    expect(kontostand(a)).toBe(300);
    expect(ereignis(a, { art: "geschenk", id: "g1", anzahl: 300, grund: null }, t).gewinne).toEqual([]);
    const b = ereignis(LEER, { art: "geschenk", id: "g1", anzahl: 300, grund: null }, t, "geraetB").stand;
    expect(kontostand(zusammenfuehren(a, b))).toBe(300);
  });
  it("Zusammenführen: gemeinsame Fahrten vereinigt, Zähler je Freund als Maximum, neue Statistik bleibt", () => {
    const a = ereignis(LEER, gem("a", "f1"), t, "A").stand;
    const b = ereignis(ereignis(LEER, gem("a", "f1"), t, "B").stand, { art: "partnertage", tage: 3 }, t, "B").stand;
    const m = zusammenfuehren(a, b);
    expect(Object.keys(m.sozial!.gemeinsam)).toHaveLength(1);
    expect(m.sozial!.mit).toEqual({ a: 1 });
    expect(m.statistik.partnerTage).toBe(3);
    expect(m.statistik.buddy).toBe(1);
  });
});
