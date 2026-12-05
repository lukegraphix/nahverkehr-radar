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
