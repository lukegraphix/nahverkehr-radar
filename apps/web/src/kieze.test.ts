import { describe, expect, it } from "vitest";
import { aktiverKiez, kiezGekauft, kiezListe, kiezPlatziert, kiezSicht, kiezVoll, naechsterKiez, stadtFrei, teilSchluessel, VOLL_TEILE } from "./kieze.ts";
import { ereignis, kaufen, LEER, normalisieren, zusammenfuehren, type Spielstand } from "./spiel.ts";
import type { HeimatStand } from "./heimat.ts";

const halt = (name: string, lat: number, lon: number, bis?: string) => ({ name, zusatz: null, lat, lon, seit: 1, ...(bis ? { bis } : {}) });
const H: HeimatStand = { plaetze: { fest1: halt("Weißenfels, Markt", 51.2, 11.97), fest2: halt("Leipzig Hbf", 51.345, 12.382), temp: halt("Dresden Hbf", 51.04, 13.73, "2099-01-01") }, benutzt: ["fest1", "fest2", "temp"], letzteAenderung: null };
const voll = (s: Spielstand, k: "k1" | "k2" | "u1") => { const g = { ...s.gekauft }; for (const id of VOLL_TEILE) g[teilSchluessel(k, id)] = { um: 1, preis: 0 }; return { ...s, gekauft: g }; };

describe("Getrennte Kieze (0060)", () => {
  it("bisheriger Spielstand ist unverändert Kiez 1; Funkturm und Ausrüstung gelten überall", () => {
    const s = { ...structuredClone(LEER), gekauft: { "kiez.cafe": { um: 1, preis: 200 }, "kiez.funkturm": { um: 1, preis: 80 }, "ausruestung.antenne.1": { um: 2, preis: 150 }, "k2:kiez.kiosk": { um: 3, preis: 120 } }, platziert: { eck: "kiez.cafe", "k2:eck": "kiez.friseur" } };
    expect(Object.keys(kiezGekauft(s.gekauft, "k1")).sort()).toEqual(["ausruestung.antenne.1", "kiez.cafe", "kiez.funkturm"]);
    expect(Object.keys(kiezGekauft(s.gekauft, "k2")).sort()).toEqual(["ausruestung.antenne.1", "kiez.funkturm", "kiez.kiosk"]);
    expect(kiezPlatziert(s.platziert, "k1")).toEqual({ eck: "kiez.cafe" });
    expect(kiezPlatziert(s.platziert, "k2")).toEqual({ eck: "kiez.friseur" });
    expect(teilSchluessel("k1", "kiez.cafe")).toBe("kiez.cafe");
    expect(teilSchluessel("u2", "kiez.cafe")).toBe("u2:kiez.cafe");
    expect(teilSchluessel("u2", "kiez.funkturm")).toBe("kiez.funkturm");
    expect(teilSchluessel("u2", "ausruestung.antenne.2")).toBe("ausruestung.antenne.2");
  });

  it("Kauf im zweiten Kiez kostet Funken wie bisher, Kontostand bleibt eine Summe", () => {
    const s = normalisieren({ ...structuredClone(LEER), verdient: { g: 500 } }, "g");
    const r = kaufen(s, teilSchluessel("k2", "kiez.cafe"), 200, new Date());
    if ("fehler" in r) throw new Error(r.fehler);
    expect(r.stand.funken).toBe(300);
    expect(kiezGekauft(r.stand.gekauft, "k1")["kiez.cafe"]).toBeUndefined();
    expect(kiezGekauft(r.stand.gekauft, "k2")["kiez.cafe"]).toBeDefined();
  });

  it("„voll“ = alle dauerhaften Teile unter Bauen (keine Saison-/Oster-Teile, nicht das Schild)", () => {
    expect(VOLL_TEILE).toContain("kiez.cafe");
    expect(VOLL_TEILE).toContain("kiez.stand.3");
    expect(VOLL_TEILE).not.toContain("kiez.schild");
    expect(VOLL_TEILE).not.toContain("kiez.hase");
    expect(VOLL_TEILE).not.toContain("kiez.weihnachtsbaum");
    const s = structuredClone(LEER);
    expect(kiezVoll(s.gekauft, "k1")).toBe(false);
    expect(kiezVoll(voll(s, "k1").gekauft, "k1")).toBe(true);
    expect(kiezVoll(voll(s, "k1").gekauft, "k2")).toBe(false);
  });

  it("Reihenfolge: erst voll, dann zweiter Kiez an Heimat 2, dann bis zu drei Urlaubskieze nacheinander", () => {
    let s: Spielstand = structuredClone(LEER);
    expect(naechsterKiez(s, H)).toMatchObject({ art: "noch-nicht-voll", fuer: "k2" });
    s = voll(s, "k1");
    expect(naechsterKiez(s, H)).toMatchObject({ art: "gruenden", id: "k2", platz: "fest2" });
    expect(naechsterKiez(s, { ...H, plaetze: { fest1: H.plaetze.fest1 } })).toMatchObject({ art: "halt-fehlt", id: "k2" });
    s = { ...s, kieze: { k1: { stadt: "Weißenfels", angelegt: 1 }, k2: { stadt: "Leipzig", angelegt: 2 } } };
    expect(naechsterKiez(s, H)).toMatchObject({ art: "noch-nicht-voll", fuer: "u1" });
    s = voll(s, "k2");
    expect(naechsterKiez(s, H)).toMatchObject({ art: "gruenden", id: "u1", platz: "temp" });
    s = { ...s, kieze: { ...s.kieze, u1: { stadt: "Dresden", angelegt: 3, halt: { name: "Dresden Hbf", lat: 51.04, lon: 13.73 } } } };
    expect(naechsterKiez(s, H)).toMatchObject({ art: "noch-nicht-voll", fuer: "u2" });
  });

  it("nicht in einer Stadt, in der schon ein Kiez liegt (Groß-/Kleinschreibung egal)", () => {
    const s = { kieze: { k2: { stadt: "Leipzig", angelegt: 1 } } };
    expect(stadtFrei("Leipzig", s, "Weißenfels")).toBe(false);
    expect(stadtFrei("weißenfels", s, "Weißenfels")).toBe(false);
    expect(stadtFrei("Dresden", s, "Weißenfels")).toBe(true);
  });

  it("Urlaubskiez bleibt, wenn der Urlaubshalt abläuft; Namen nach Stadt", () => {
    const abgelaufen: HeimatStand = { ...H, plaetze: { ...H.plaetze, temp: halt("Rostock Hbf", 54.08, 12.13, "2020-01-01") } };
    const s = { kieze: { k1: { stadt: "Weißenfels", angelegt: 1 }, u1: { stadt: "Dresden", angelegt: 3, halt: { name: "Dresden Hbf", lat: 51.04, lon: 13.73 } } } };
    const l = kiezListe(s, abgelaufen);
    expect(l.map((e) => [e.id, e.name, e.urlaub])).toEqual([["k1", "Weißenfels", false], ["u1", "Dresden", true]]);
    expect(aktiverKiez({ ...s, kiezAktiv: "u1" }, abgelaufen)?.halt.name).toBe("Dresden Hbf");
    expect(aktiverKiez({ ...s, kiezAktiv: "k2" }, abgelaufen)?.id).toBe("k1"); // k2 nicht gegründet -> erster
  });

  it("Einnahmen je Kiez mit eigener Kasse; Zusammenführen behält Kieze und Kassen", () => {
    const tag = new Date("2026-12-07T10:00:00");
    let s = normalisieren({ ...structuredClone(LEER), kieze: { k2: { stadt: "Leipzig", angelegt: 5 } }, kassen: { k2: 100 } }, "g");
    s = ereignis(s, { art: "einkommen", betrag: 7, neuSeit: 200, kiez: "k2" }, tag, "g").stand;
    expect(s.kassen?.k2).toBe(200);
    expect(s.kasse.seit).toBe(0);
    expect(kiezSicht(s, "k2").kasseSeit).toBe(200);
    expect(ereignis(s, { art: "einkommen", betrag: 7, neuSeit: 150, kiez: "k2" }, tag, "g").gewinne).toEqual([]);
    const b = normalisieren({ ...structuredClone(LEER), kieze: { k2: { stadt: "Leipzig", angelegt: 3 }, u1: { stadt: "Dresden", angelegt: 9, halt: { name: "D", lat: 51, lon: 13 } } }, kassen: { k2: 50, u1: 9 } }, "h");
    const m = zusammenfuehren(s, b);
    expect(m.kieze?.k2?.angelegt).toBe(3);
    expect(m.kieze?.u1?.stadt).toBe("Dresden");
    expect(m.kassen).toEqual({ k2: 200, u1: 9 });
  });
});
