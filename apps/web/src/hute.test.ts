import { describe, expect, it } from "vitest";
import { HUETE, MEILENSTEINE } from "./hute.ts";
import { ereignis, LEER, spielEreignis, spielstand, type Ereignis } from "./spiel.ts";
import { bereinigen, figurSvg } from "./figur.ts";
import { planPosition } from "./testmodus.ts";
import type { Reise } from "@radar/contracts";

const ein = (k: string, halt: string, std = 10): [Ereignis, Date] => [{ art: "einstieg", schluessel: k, halt: { key: halt, name: halt }, linie: { linie: k, vm: "tram", betreiber: "X", farbe: "#000" }, umstieg: false }, new Date(2026, 11, 7, std)];

describe("Hüte (Punkt 7)", () => {
  it("Auszeichnungs-Hüte sind nie kaufbar, jeder hat einen bekannten Meilenstein", () => {
    const ids = new Set(MEILENSTEINE.map((m) => m.id));
    for (const h of HUETE) {
      if (h.meilenstein) { expect(h.preis).toBeNull(); expect(ids.has(h.meilenstein)).toBe(true); }
      else if (h.kofi) expect(h.preis).toBeNull(); // Ko-fi-Dankeschön (0066): nie im Laden
      else expect(h.preis).toBeGreaterThan(0);
    }
    expect(HUETE.filter((h) => h.preis === null).length).toBeGreaterThanOrEqual(6);
  });
  it("Hut wird gezeichnet, unbekannter Hut verworfen, Spitzname geprüft", () => {
    expect(figurSvg(bereinigen({ hut: "hut.zylinder" }))).toContain('class="f-hut"');
    expect(bereinigen({ hut: "hut.gibtsnicht" }).hut).toBeNull();
    expect(bereinigen({ spitzname: "Tram-Fan 11" }).spitzname).toBe("Tram-Fan 11");
    expect(bereinigen({ spitzname: "<b>x</b>" }).spitzname).toBe("");
  });
  it("Meilensteine: Frühaufsteher und 50 Fahrten vergeben Auszeichnungen genau einmal", () => {
    let s = ereignis(LEER, ...ein("a", "H0", 5)).stand;
    expect(s.auszeichnungen.frueh).toBeDefined();
    for (let i = 1; i < 50; i++) s = ereignis(s, ...ein(`f${i}`, `H${i}`)).stand;
    expect(s.statistik.fahrten).toBe(50);
    expect(s.auszeichnungen.fahrten50).toBeDefined();
    const r = ereignis(s, ...ein("z", "Hz"));
    expect(r.gewinne.some((g) => /Vielfahrer/.test(g.grund))).toBe(false);
  });
});

describe("Admin-Testmodus", () => {
  it("Test-Funken nur mit Admin-Testmodus", () => {
    const vorher = spielstand().funken;
    expect(spielEreignis({ art: "test", plus: 1000 })).toBe(0);
    expect(spielstand().funken).toBe(vorher);
  });
  it("Simulation folgt dem Plan: warten, fahren, ankommen", () => {
    const t0 = Date.parse("2026-12-07T10:00:00Z");
    const iso = (m: number) => new Date(t0 + m * 60_000).toISOString();
    const z = (m: number) => ({ geplant: iso(m), erwartet: null, typ: "soll", quelle: "router", gemeldetUm: null });
    // Polyline-Kodierung vermeiden: leere Verläufe → Start/Ziel-Punkte
    const r = { id: "r", abschnitte: [
      { art: "fahrt", einstieg: { name: "A", lat: 51, lon: 12, zeit: z(5) }, ausstieg: { name: "B", lat: 51.1, lon: 12, zeit: z(15) }, zwischenhalte: [], verlauf: { polyline: "", praezision: 5 } },
    ] } as unknown as Reise;
    expect(planPosition(r, t0)).toMatchObject({ lat: 51 });
    expect(planPosition(r, t0 + 60 * 60_000)).toMatchObject({ lat: 51.1 });
  });
});

import { handelErlaubt, oeffentlichesSortiment } from "./kiezBesuch.ts";
import { LEER as LEER2 } from "./spiel.ts";
describe("Handelsware (0026)", () => {
  const heimat = { name: "Augustusplatz", zusatz: null, lat: 51.339, lon: 12.381, seit: 1 };
  const s = { ...LEER2, gekauft: { "kiez.stand": { um: 1, preis: 1 }, "kiez.stand.2": { um: 1, preis: 1 }, "kiez.stand.3": { um: 1, preis: 1 } },
    rucksack: { franzbroetchen: { anzahl: 2, um: Date.now(), herkunft: { haltName: "Hamburg Hbf", lat: 53.55, lon: 10.0 } }, lebkuchen: { anzahl: 1, um: Date.now(), herkunft: { haltName: "Nah", lat: 51.35, lon: 12.39 } } },
    handel: ["franzbroetchen", "lebkuchen"] };
  it("nur Ware aus ≥ 50 km darf in die Markthalle, mit Aufschlag", () => {
    expect(handelErlaubt(s, heimat)).toEqual(["franzbroetchen"]);
    const so = oeffentlichesSortiment(s, heimat);
    expect(so.find((x) => x.handel)).toEqual({ id: "franzbroetchen", preis: 5, handel: true, bestand: 2 });
    expect(so.filter((x) => x.handel)).toHaveLength(1);
  });
  it("ohne Markthalle keine Handelsware", () => {
    expect(oeffentlichesSortiment({ ...s, gekauft: { "kiez.stand": { um: 1, preis: 1 } } }, heimat).some((x) => x.handel)).toBe(false);
  });
});

import { tagesziele, TAGESBONUS } from "./spiel.ts";
import { UMHAENGE, BEGLEITER } from "./hute.ts";
describe("Warenwirtschaft, Dailys, Ausstattung (0027)", () => {
  const hb = { haltName: "Hamburg Hbf", lat: 53.55, lon: 10.0 };
  it("Andenken: einmal, verderben nie, ins Sammelbuch (+10); Essen in den Rucksack, Kiste = 5 Stück", () => {
    let s = ereignis(LEER2, { art: "kiezkauf", kaufId: "k1", produkt: "schal", preis: 6, herkunft: hb }, new Date(), "g").stand;
    expect(s.andenken.schal).toBeDefined();
    expect(s.rucksack.schal).toBeUndefined();
    expect(s.sammelbuch.schal).toBeDefined();
    s = ereignis(s, { art: "kiezkauf", kaufId: "k2", produkt: "franzbroetchen", preis: 12, menge: 5, herkunft: hb }, new Date(), "g").stand;
    expect(s.rucksack.franzbroetchen!.anzahl).toBe(5);
    const { tagKey } = { tagKey: (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` };
    const einkaufenHeute = tagesziele(tagKey(new Date())).some((t) => t.id === "t-besuch") ? 8 : 0;
    expect(s.funken).toBe(10 + 10 - 6 - 12 + einkaufenHeute); // 2× Sammelbuch, Ausgaben, ggf. Tagesaufgabe „einkaufen“
  });
  it("Genießen: höchstens 2 Stärkungen gleichzeitig, verbraucht 1 Stück", () => {
    let s = ereignis(LEER2, { art: "kiezkauf", kaufId: "k", produkt: "eis", preis: 3, menge: 5, herkunft: hb }, new Date(), "g").stand;
    for (let i = 0; i < 3; i++) s = ereignis(s, { art: "geniessen", produkt: "eis" }, new Date(), "g").stand;
    expect(s.rucksack.eis!.anzahl).toBe(3);
    expect(s.staerkungen.filter((b) => b > Date.now())).toHaveLength(2);
  });
  it("Getränke verderben nach 3 Tagen, Süßes erst nach 21", async () => {
    const { frischerRucksack } = await import("./spiel.ts");
    const alt = Date.now() - 5 * 86_400_000;
    const r = frischerRucksack({ tee: { anzahl: 1, um: alt, herkunft: hb }, lebkuchen: { anzahl: 1, um: alt, herkunft: hb } });
    expect(Object.keys(r)).toEqual(["lebkuchen"]);
  });
  it("Tagesaufgaben: 3 je Tag, verschiedene Zähler, Bonus bei allen", () => {
    const z = tagesziele("2026-12-05");
    expect(z).toHaveLength(3);
    expect(new Set(z.map((x) => x.zaehler)).size).toBe(3);
    expect(TAGESBONUS).toBeGreaterThan(0);
  });
  it("Umhänge/Begleiter: Auszeichnungsstücke nie kaufbar", () => {
    for (const h of [...UMHAENGE, ...BEGLEITER]) expect(h.meilenstein || h.kofi ? h.preis === null : (h.preis ?? 0) > 0).toBe(true);
    expect(figurSvg(bereinigen({ umhang: "umhang.rot", begleiter: "begleiter.hund" }))).toContain("f-begleiter");
  });
});

import { SPEZIAL_FRISUREN } from "./figur.ts";
import { friseurFrisur, PRODUKTE as P2, sortiment as sorti2 } from "./wirtschaft.ts";
import { KIEZ, platzWahl, postenVon, sichtbar } from "./kiez.ts";
describe("Friseur und Platzwahl (0029)", () => {
  it("Frisur je Region, sonst Pony-Fransen; nie im Stand-Sortiment", () => {
    expect(friseurFrisur({ lat: 52.52, lon: 13.4 }).id).toBe("frisur-irokese");
    expect(friseurFrisur({ lat: 51.34, lon: 12.37 }).id).toBe("frisur-messewelle");
    expect(friseurFrisur({ lat: 52.0, lon: 7.9 }).id).toBe("frisur-fransen");
    expect(sorti2(3, { saisons: ["winter"], ortsMerkmale: [], heimat: null }).some((p) => p.art === "frisur")).toBe(false);
    for (const p of P2.filter((x) => x.art === "frisur")) expect(p.id in SPEZIAL_FRISUREN).toBe(true);
  });
  it("Friseur-Frisur mit Spitzenfarbe als Verlauf; fremde Werte verworfen", () => {
    const a = bereinigen({ frisur: "frisur-irokese", spitzen: "#ff00aa", haarfarbe: 0 });
    expect(a.frisur).toBe("frisur-irokese");
    const svg = figurSvg(a, 46, "vorne", 0);
    expect(svg).toContain("linearGradient");
    expect(svg).toContain("#ff00aa");
    expect(bereinigen({ frisur: "frisur-gibtsnicht", spitzen: "rot" })).toMatchObject({ spitzen: null });
  });
  it("Eckhaus: Café oder Friseur – nur das aufgestellte steht und verdient", () => {
    const g = { "kiez.cafe": 1, "kiez.friseur": 1 };
    expect(platzWahl("eck", g)).toBe("kiez.cafe");
    expect(platzWahl("eck", g, { eck: "kiez.friseur" })).toBe("kiez.friseur");
    const friseur = KIEZ.find((w) => w.id === "kiez.friseur")!, cafe = KIEZ.find((w) => w.id === "kiez.cafe")!;
    expect(sichtbar(friseur, g, { eck: "kiez.friseur" })).toBe(true);
    expect(sichtbar(cafe, g, { eck: "kiez.friseur" })).toBe(false);
    expect(postenVon(g, ["winter"], { eck: "kiez.friseur" }).map((p) => p.ware)).toEqual(["kiez.friseur"]);
  });
  it("Frisur gekauft im fremden Kiez: dauerhaft, nicht im Rucksack", () => {
    const s = ereignis(LEER2, { art: "kiezkauf", kaufId: "f", produkt: "frisur-irokese", preis: 10, herkunft: { haltName: "Berlin Hbf", lat: 52.52, lon: 13.37 } }, new Date(), "g").stand;
    expect(s.andenken["frisur-irokese"]).toBeDefined();
    expect(s.rucksack["frisur-irokese"]).toBeUndefined();
  });
  it("Fahrzeugfenster: Figur im Fahrzeug ohne Begleiter", async () => {
    const { fahrzeugSvg } = await import("./figur.ts");
    const svg = fahrzeugSvg(bereinigen({ begleiter: "begleiter.dackel" }), 46, 0);
    expect(svg).toContain("f-fahrzeug-svg");
    expect(svg).not.toContain("f-dackel");
  });
});

import { regionenAusHalten } from "./hute.ts";
import { kiezSzene } from "./kiez.ts";
import { naechsterStart } from "./testmodus.ts";
describe("Ortschaften, Ebenen, Simulation, Hüte (0030)", () => {
  it("Küsten und Alpen aus Stationsstempeln", () => {
    const r = regionenAusHalten(["Warnemünde@54.177,12.087", "Norddeich Mole@53.633,7.159", "Garmisch@47.492,11.096", "Leipzig@51.345,12.382"]);
    expect([...r].sort()).toEqual(["berge", "nordsee", "ostsee"]);
  });
  it("Szene in Ebenen: Stand vorne, Café hinten; Ortschaft im Hintergrund", () => {
    const g = { "kiez.stand": 1, "kiez.cafe": 1 };
    const k = { saisons: ["winter" as const], ortsMerkmale: [], heimat: null };
    const hinten = kiezSzene(g, k, false, { schicht: "hinten", ort: "berge" });
    const vorne = kiezSzene(g, k, false, { schicht: "vorne" });
    expect(hinten).toContain("kiez.cafe"); expect(hinten).not.toContain('data-id="kiez.stand"');
    expect(vorne).toContain('data-id="kiez.stand"'); expect(vorne).not.toContain("kz-himmel");
    expect(hinten).toContain("#f8fafc"); // Schneegipfel
  });
  it("Simulation: Umstieg ohne Fußweg wird gelaufen, nächster Start bekannt", () => {
    const t0 = Date.parse("2026-12-07T10:00:00Z");
    const z = (m: number) => ({ geplant: new Date(t0 + m * 60_000).toISOString(), erwartet: null });
    const r = { id: "r", start: z(0).geplant, abschnitte: [
      { art: "fahrt", einstieg: { lat: 51, lon: 12, zeit: z(0) }, ausstieg: { lat: 51.1, lon: 12, zeit: z(10) }, zwischenhalte: [], verlauf: { polyline: "", praezision: 5 } },
      { art: "fahrt", einstieg: { lat: 51.1, lon: 12.01, zeit: z(16) }, ausstieg: { lat: 51.2, lon: 12.01, zeit: z(26) }, zwischenhalte: [], verlauf: { polyline: "", praezision: 5 } },
    ] } as unknown as import("@radar/contracts").Reise;
    const mitte = planPosition(r, t0 + 11 * 60_000);
    expect(mitte.lon).toBeGreaterThan(12); expect(mitte.lon).toBeLessThan(12.01); // unterwegs zum anderen Steig
    expect(planPosition(r, t0 + 15 * 60_000).lon).toBeCloseTo(12.01, 5);
    expect(naechsterStart(r, t0 + 11 * 60_000)).toBe(t0 + 16 * 60_000);
  });
  it("Hut in der Rückansicht gespiegelt, Abzeichen nur vorne", () => {
    const vorne = figurSvg(bereinigen({ hut: "hut.schaffner" }), 46, "vorne", 0);
    const hinten = figurSvg(bereinigen({ hut: "hut.schaffner" }), 46, "hinten", 0);
    expect(vorne).toContain('class="hv"');
    expect(hinten).toContain("f-hut-ruecken");
    expect(figurSvg(bereinigen({ hut: "hut.schaffner" }), 46, "seite", 0)).toContain("f-hut-seite");
  });
});

import { testKiezeErzeugen, TEST_ORTE, istTestKiez } from "./kiezBesuch.ts";
describe("Test-Kieze und Stand-Stufen (0031)", () => {
  it("Test-Kieze: nur lokale Kennung, regionale Spezialität und Andenken im Sortiment", () => {
    const k = testKiezeErzeugen(TEST_ORTE);
    expect(k).toHaveLength(TEST_ORTE.length);
    for (const x of k) expect(istTestKiez(x.id)).toBe(true);
    const hamburg = k.find((x) => x.haltName === "Hamburg Hbf")!;
    expect(hamburg.sortiment.map((e) => e.id)).toContain("franzbroetchen");
    expect(hamburg.sortiment.some((e) => P2.find((p) => p.id === e.id)?.art === "andenken")).toBe(true);
  });
  it("Stand sieht je Stufe anders aus", () => {
    const k = { saisons: ["winter" as const], ortsMerkmale: [], heimat: null };
    expect(kiezSzene({ "kiez.stand": 1 }, k, false, { schicht: "vorne" })).not.toContain("THEKE");
    expect(kiezSzene({ "kiez.stand": 1, "kiez.stand.2": 1 }, k, false, { schicht: "vorne" })).toContain("THEKE");
    expect(kiezSzene({ "kiez.stand": 1, "kiez.stand.2": 1, "kiez.stand.3": 1 }, k, false, { schicht: "vorne", symbole: ["🍪", "🥧", "🍿", "🥐"] })).toContain("🥐");
  });
});

import { bahnhofsKiez, bahnhofsKiezeFuer, istBahnhof, istNpcKiez, npcBesucherHeute } from "./kiezBesuch.ts";
describe("Bahnhofs-Kieze und NPCs (0032)", () => {
  it("gleicher Bahnhof = gleicher Kiez, mit Spezialität, Frisur und Andenken", () => {
    const a = bahnhofsKiez({ name: "Hamburg Hbf", lat: 53.553, lon: 10.007 });
    const b = bahnhofsKiez({ name: "Hamburg Hbf", lat: 53.553, lon: 10.007 });
    expect(a.id).toBe(b.id); expect(a.spitzname).toBe(b.spitzname); expect(a.figur).toEqual(b.figur);
    expect(istNpcKiez(a.id)).toBe(true);
    const ids = a.sortiment.map((e) => e.id);
    expect(ids).toContain("franzbroetchen"); expect(ids).toContain("frisur-hafenlocke");
    expect(a.sortiment.some((e) => P2.find((p) => p.id === e.id)?.art === "andenken")).toBe(true);
  });
  it("nur Bahnhöfe (Zug-Ein-/Ausstieg oder Name), höchstens 4, keine Doppelten", () => {
    expect(istBahnhof("Leipzig Hbf")).toBe(true); expect(istBahnhof("Augustusplatz")).toBe(false);
    const k = bahnhofsKiezeFuer([
      { name: "Augustusplatz", lat: 51.34, lon: 12.38, zug: false }, { name: "Leipzig Hbf", lat: 51.345, lon: 12.382, zug: false },
      { name: "Leipzig Hbf", lat: 51.345, lon: 12.382, zug: true }, { name: "Markkleeberg", lat: 51.27, lon: 12.37, zug: true },
    ]);
    expect(k.map((x) => x.haltName)).toEqual(["Leipzig Hbf", "Markkleeberg"]);
  });
  it("NPC-Besucher wechseln täglich, sind am selben Tag gleich", () => {
    expect(npcBesucherHeute("A", "2026-12-06", 2)).toEqual(npcBesucherHeute("A", "2026-12-06", 2));
    expect(npcBesucherHeute("A", "2026-12-06", 2)).not.toEqual(npcBesucherHeute("A", "2026-12-07", 2));
  });
});

import { imLaden as imLaden2 } from "./kiez.ts";
describe("Abhängigkeiten und Szenen-Details (0034)", () => {
  const schaedel = KIEZ.find((w) => w.id === "kiez.schaedel")!;
  it("Schädel nur mit Wartehäuschen kaufbar und sichtbar", () => {
    expect(imLaden2(schaedel, {}, ["halloween", "herbst"])).toBe(false);
    expect(imLaden2(schaedel, { "kiez.haeuschen": 1 }, ["halloween", "herbst"])).toBe(true);
    expect(sichtbar(schaedel, { "kiez.schaedel": 1 }, {}, ["halloween"])).toBe(false);
    expect(sichtbar(schaedel, { "kiez.schaedel": 1, "kiez.haeuschen": 1 }, {}, ["halloween"])).toBe(true);
  });
  it("Saison-Deko nur in ihrer Saison (Halloween nicht an Weihnachten)", () => {
    const k = KIEZ.find((w) => w.id === "kiez.kuerbis")!;
    expect(sichtbar(k, { "kiez.kuerbis": 1 }, {}, ["weihnachten", "winter"])).toBe(false);
    expect(sichtbar(k, { "kiez.kuerbis": 1 }, {}, ["halloween", "herbst"])).toBe(true);
  });
  it("Windrad dreht per SMIL gegen den Uhrzeigersinn, Möwen fliegen, Wellen laufen", () => {
    const k = { saisons: ["winter" as const], ortsMerkmale: [], heimat: null };
    expect(kiezSzene({}, k, false, { ort: "land" })).toContain('to="-360"');
    const ostsee = kiezSzene({}, k, false, { ort: "ostsee" });
    expect(ostsee).toContain('attributeName="d"'); // Wellen heben und senken sich
    expect(ostsee).toMatch(/type="rotate" values="0;30;/); // Möwenflügel schlagen
    expect(kiezSzene({}, k, false, { ort: "stadt" })).toContain("stroke-dashoffset"); // Böen zeichnen sich
  });
});

import { saisonSimulieren, saisonsAm as saisonsAm2 } from "./wirtschaft.ts";
describe("Saison simulieren (0035)", () => {
  it("Simulation überschreibt die echten Saisons, null stellt zurück", () => {
    saisonSimulieren(["halloween", "herbst"]);
    expect(saisonsAm2(new Date(2026, 11, 6))).toEqual(["halloween", "herbst"]);
    saisonSimulieren(null);
    expect(saisonsAm2(new Date(2026, 11, 6))).toEqual(["weihnachten", "winter"]);
  });
});
