import { beforeEach, describe, expect, it } from "vitest";
import { favoritEntfernen, favoriten, favoritenFuerKonto, favoritenUebernehmen, favoritSetzen, istFavorit } from "./favoriten.ts";

const speicher = new Map<string, string>();
beforeEach(() => {
  speicher.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => speicher.get(k) ?? null, setItem: (k: string, v: string) => { speicher.set(k, v); }, removeItem: (k: string) => { speicher.delete(k); },
  };
});
const wsf = { schluessel: "Weißenfels@51.2000,11.9700", name: "Weißenfels", lat: 51.2, lon: 11.97 };
const lhbf = { schluessel: "Leipzig Hbf@51.3450,12.3820", name: "Leipzig Hbf", lat: 51.345, lon: 12.382 };

describe("Haltestellenfavoriten", () => {
  it("speichert getrennt, neueste oben, genau ein Eintrag je Halt", () => {
    expect(favoritSetzen(wsf, 1000)).toEqual({ ok: true, neu: true });
    favoritSetzen(lhbf, 2000);
    expect(favoritSetzen(lhbf, 3000)).toEqual({ ok: true, neu: false }); // zweites Gleis desselben Bahnhofs: gleicher Schlüssel
    expect(favoriten().map((f) => f.name)).toEqual(["Leipzig Hbf", "Weißenfels"]);
  });
  it("entfernt nur einen Eintrag; erneutes Setzen zählt nicht als neu", () => {
    favoritSetzen(wsf, 1000); favoritSetzen(lhbf, 2000);
    favoritEntfernen(wsf.schluessel, 3000);
    expect(istFavorit(wsf.schluessel)).toBe(false);
    expect(istFavorit(lhbf.schluessel)).toBe(true);
    expect(favoritSetzen(wsf, 4000).neu).toBe(false);
  });
  it("Löschmarke verhindert Wiederauftauchen nach Offline-Abgleich", () => {
    favoritSetzen(wsf, 1000);
    const alt = favoritenFuerKonto(); // Stand eines anderen Geräts
    favoritEntfernen(wsf.schluessel, 2000);
    expect(favoritenUebernehmen(alt)).toBe(false);
    expect(istFavorit(wsf.schluessel)).toBe(false);
    expect(favoritenFuerKonto(3000).eintraege[0]).toMatchObject({ weg: true });
  });
  it("neuere Änderung aus dem Konto gewinnt, ungültige Einträge fallen weg", () => {
    favoritSetzen(wsf, 1000);
    expect(favoritenUebernehmen({ eintraege: [{ ...lhbf, um: 5000 }, { ...wsf, um: 6000, weg: true }, { schluessel: "", name: "x", lat: 1, lon: 1, um: 1 }], geaendert: 6000 })).toBe(true);
    expect(favoriten().map((f) => f.name)).toEqual(["Leipzig Hbf"]);
  });
});
