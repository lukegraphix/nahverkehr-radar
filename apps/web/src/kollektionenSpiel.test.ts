import { beforeEach, describe, expect, it } from "vitest";
import { kollektion } from "@radar/contracts";

const speicher = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => speicher.get(k) ?? null, setItem: (k: string, v: string) => { speicher.set(k, v); }, removeItem: (k: string) => { speicher.delete(k); },
};
const { kette, kollektionenFuerKonto, kollektionenUebernehmen, merken, pseudonym, haltZaehlKey } = await import("./kollektionenSpiel.ts");
beforeEach(() => speicher.clear());

describe("Kollektionen in der App", () => {
  it("Gast spielt lokal; erfüllte Etappen liegen mit ihrem Tag zur Vergabe bereit", () => {
    const tag = (t: string) => new Date(`${t}T10:00:00Z`);
    for (const t of ["2027-01-04", "2027-01-11", "2027-01-18"]) { merken({ p: ["A>B"], g: ["B>A"] }, tag(t)); merken({ d: ["A>B|1", "A>B|2"], t: 1 }, tag(t)); }
    const v = kette(kollektion("fruehschicht")!, kollektionenFuerKonto().buch, [], "2027-01-20");
    expect(v.offen.map((o) => o.tag)).toEqual(["2027-01-04", "2027-01-11", "2027-01-18"]);
    expect(v.a.status).toBe("fertig");
  });
  it("Server-Stand zählt als vergeben, nur Fehlendes ist offen", () => {
    merken({ p: ["A>B"], g: ["B>A"], d: ["A>B|1"] }, new Date("2027-01-04T10:00:00Z"));
    const v = kette(kollektion("fruehschicht")!, kollektionenFuerKonto().buch, [{ kollektion: "fruehschicht", etappe: 0, start: "2027-01-04", tag: "2027-01-04" }], "2027-01-05");
    expect(v.offen).toEqual([]);
    expect(v.vergeben[0]).toBe("2027-01-04");
  });
  it("Zwei Geräte mit demselben Ereignis: eine Zählung, Salz des Kontos gewinnt", () => {
    merken({ f: ["r1"] }, new Date("2027-03-02T10:00:00Z"));
    const vorher = kollektionenFuerKonto();
    kollektionenUebernehmen({ buch: { "2027-03-02": { f: ["r1"] } }, salz: "konto", geaendert: 1 });
    const nach = kollektionenFuerKonto();
    expect(nach.buch["2027-03-02"]!.f).toEqual(["r1"]);
    expect(nach.salz).toBe("konto");
    expect(vorher.buch).toEqual(nach.buch);
  });
  it("Pseudonyme stabil, Gleise eines Bahnhofs zusammen", () => {
    expect(pseudonym("s", "x")).toBe(pseudonym("s", "x"));
    expect(pseudonym("s", "x")).not.toBe(pseudonym("t", "x"));
    expect(haltZaehlKey("Leipzig Hbf", 51.3455, 12.3821)).toBe(haltZaehlKey("Leipzig Hbf", 51.3449, 12.3804));
  });
});
