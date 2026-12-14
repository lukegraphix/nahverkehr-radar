import { describe, expect, it } from "vitest";
import { GESCHENK_PREISE } from "@radar/contracts";
import { angebot, figurKaufbar, saisonReiter, type LadenLage } from "./ladenAngebot.ts";
import { AUSSTATTUNG } from "./hute.ts";
import { ALLE_WAREN, ausblendbar, KIEZ, kiezSzene, postenVon, WARE_NACH_ID } from "./kiez.ts";
import { kiezSicht } from "./kieze.ts";
import { LEER, zusammenfuehren, type Spielstand } from "./spiel.ts";
import { saisonsAm } from "./wirtschaft.ts";
import { rucksackKacheln } from "./Rucksack.tsx";

const neuling: LadenLage = { figurHat: () => false, kiezBesitz: {}, saisons: saisonsAm(new Date("2026-06-15T12:00:00")) };
const dezember = saisonsAm(new Date("2026-12-13T12:00:00"));

describe("Laden für Neulinge", () => {
  it("zeigt nur Kaufbares – keine Auszeichnungen, kein Ko-fi", () => {
    const fig = angebot("figur", neuling);
    expect(fig.length).toBeGreaterThan(5);
    for (const a of fig) expect(a.art === "figur" && figurKaufbar(a.stueck) && !a.stueck.saison).toBe(true);
    expect(fig.map((a) => a.id)).not.toContain("hut.linienmuetze");
  });
  it("Kiez: erst Grundteile, keine Ausbaustufen ohne Stand, keine Saisonware, kein Funkturm", () => {
    const ids = angebot("kiez", neuling).map((a) => a.id);
    expect(ids).toContain("kiez.bank");
    expect(ids).toContain("kiez.stand");
    expect(ids).not.toContain("kiez.stand.2");
    expect(ids).not.toContain("kiez.funkturm");
    expect(ids.some((id) => WARE_NACH_ID.get(id)!.angebot || WARE_NACH_ID.get(id)!.nurInSaison)).toBe(false);
  });
  it("Funkturm-Reiter: erst nur der Turm, danach der nächste Ausbau", () => {
    expect(angebot("funkturm", neuling).map((a) => a.id)).toEqual(["kiez.funkturm"]);
    expect(angebot("funkturm", { ...neuling, kiezBesitz: { "kiez.funkturm": 1 } }).map((a) => a.id)).toEqual(["ausruestung.antenne.1"]);
  });
  it("Weihnachten hat einen eigenen Reiter mit Kiez-Deko und Figur-Stücken", () => {
    expect(saisonReiter(dezember)).toBe("weihnachten");
    const ids = angebot("saison", { ...neuling, saisons: dezember }).map((a) => a.id);
    expect(ids).toContain("kiez.weihnachtsbaum");
    expect(ids).toContain("hut.weihnachtsmuetze");
    expect(saisonReiter(neuling.saisons)).toBeNull();
  });
  it("Gekauftes verschwindet – „Du hast schon alles“", () => {
    const alle = Object.fromEntries(ALLE_WAREN.map((w) => [w.id, 1]));
    const voll: LadenLage = { figurHat: () => true, kiezBesitz: alle, saisons: dezember };
    for (const abt of ["figur", "kiez", "funkturm", "saison"] as const) expect(angebot(abt, voll)).toEqual([]);
    expect(angebot("kiez", { ...voll, alles: true }).length).toBeGreaterThan(0); // zum Verschenken
  });
  it("Preisliste des Servers passt zum Katalog (verschenkbar = kaufbar)", () => {
    const m: Record<string, number> = {};
    for (const l of Object.values(AUSSTATTUNG)) for (const h of l) if (figurKaufbar(h)) m[h.id] = h.preis!;
    for (const w of ALLE_WAREN) if (w.preis) m[w.id] = w.preis;
    expect(GESCHENK_PREISE).toEqual(m);
  });
});

describe("Kiez: Ausblenden", () => {
  const stand = (extra: Partial<Spielstand> = {}): Spielstand => ({ ...structuredClone(LEER), gekauft: { "kiez.bank": { um: 1, preis: 20 }, "kiez.cafe": { um: 1, preis: 200 }, "k2:kiez.ball": { um: 1, preis: 35 } }, ...extra });
  it("nur Kleines ist ausblendbar, Gebäude und Funkturm nicht", () => {
    const w = (id: string) => WARE_NACH_ID.get(id)!;
    expect(ausblendbar(w("kiez.bank"))).toBe(true);
    expect(ausblendbar(w("kiez.ball"))).toBe(true);
    expect(ausblendbar(w("kiez.hase"))).toBe(true);
    expect(ausblendbar(w("kiez.weihnachtsbaum"))).toBe(true);
    for (const id of ["kiez.cafe", "kiez.stand", "kiez.funkturm", "kiez.haeuschen", "kiez.depot", "kiez.brunnen"]) expect(ausblendbar(w(id))).toBe(false);
  });
  it("Ausgeblendetes gehört weiter dir, steht aber nicht und wirkt nicht – je Kiez", () => {
    const s = stand({ ausgeblendet: { "kiez.bank": { um: 5, aus: true } } });
    const k1 = kiezSicht(s, "k1");
    expect(k1.besitz["kiez.bank"]).toBeTruthy();
    expect(k1.gekauft["kiez.bank"]).toBeUndefined();
    expect(postenVon(k1.gekauft, [], {}).some((p) => p.ware === "kiez.bank")).toBe(false);
    expect(kiezSicht(s, "k2").gekauft["kiez.ball"]).toBeTruthy();
  });
  it("zwei Geräte: der zuletzt gesetzte Zustand gewinnt", () => {
    const a = stand({ ausgeblendet: { "kiez.bank": { um: 5, aus: true } }, geaendert: 5 });
    const b = stand({ ausgeblendet: { "kiez.bank": { um: 9, aus: false } }, geaendert: 1 });
    expect(zusammenfuehren(a, b).ausgeblendet!["kiez.bank"]!.aus).toBe(false);
    expect(zusammenfuehren(b, a).ausgeblendet!["kiez.bank"]!.aus).toBe(false);
  });
  it("Schild „Offen“/„Zu“ hängt nur, wenn ein Stand steht", () => {
    const k = { saisons: [], ortsMerkmale: [], heimat: null };
    expect(kiezSzene({ "kiez.stand": 1 }, k, false, { schicht: "vorne", offen: true })).toContain("OFFEN");
    expect(kiezSzene({ "kiez.stand": 1 }, k, false, { schicht: "vorne", offen: false })).toContain(">ZU<");
    expect(kiezSzene({}, k, false, { schicht: "vorne", offen: true })).not.toContain("OFFEN");
  });
});

describe("Neuling: leerer Spielstand", () => {
  it("leerer Rucksack, leerer Kiez, kein Teil zum Ausblenden", () => {
    expect(rucksackKacheln(LEER)).toEqual([]);
    const v = kiezSicht(LEER, "k1");
    expect(KIEZ.filter((w) => v.besitz[w.id] && w.preis)).toEqual([]);
  });
});
