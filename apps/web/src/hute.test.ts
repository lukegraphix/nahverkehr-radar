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
    expect(so.find((x) => x.handel)).toEqual({ id: "franzbroetchen", preis: 5, handel: true });
    expect(so.filter((x) => x.handel)).toHaveLength(1);
  });
  it("ohne Markthalle keine Handelsware", () => {
    expect(oeffentlichesSortiment({ ...s, gekauft: { "kiez.stand": { um: 1, preis: 1 } } }, heimat).some((x) => x.handel)).toBe(false);
  });
});
