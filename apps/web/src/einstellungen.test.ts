import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimaler Browser-Ersatz: Speicher, Farbschema, Dokument
const speicher = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => speicher.get(k) ?? null, setItem: (k: string, v: string) => void speicher.set(k, v), removeItem: (k: string) => void speicher.delete(k) });
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
vi.stubGlobal("document", { documentElement: { removeAttribute() {}, setAttribute() {}, classList: { toggle() {} } }, querySelector: () => null });
const { einstellungen, einstellungenFuerKonto, einstellungenUebernehmen, einstellungenUm, setzen } = await import("./einstellungen.ts");

describe("Einstellungen mit dem Konto (Mein Radar)", () => {
  beforeEach(() => speicher.clear());

  it("neues Gerät ohne eigene Änderung übernimmt den Kontostand", () => {
    expect(einstellungen().fahrzeugKamera).toBe("linie");
    expect(einstellungenUebernehmen({ werte: { fahrzeugKamera: "kein_zoom", thema: "dunkel" }, geaendert: 1000 })).toBe(true);
    expect(einstellungen().fahrzeugKamera).toBe("kein_zoom");
    expect(einstellungen().thema).toBe("dunkel");
    expect(einstellungenUm()).toBe(1000);
  });

  it("neuere Änderung auf dem Gerät gewinnt, ältere aus dem Konto wird ignoriert", () => {
    setzen({ fahrzeugKamera: "folgen" }, 2000);
    expect(einstellungenUebernehmen({ werte: { fahrzeugKamera: "kein_zoom" }, geaendert: 1500 })).toBe(false);
    expect(einstellungen().fahrzeugKamera).toBe("folgen");
    expect(einstellungenFuerKonto()).toMatchObject({ werte: { fahrzeugKamera: "folgen" }, geaendert: 2000 });
  });

  it("„Mein Radar sichern“ und falsche Typen gehen nicht mit, „Meine Fahrten sichern“ schon", () => {
    setzen({ spielSync: true }, 3000);
    expect(einstellungenUm()).toBe(0);
    expect("spielSync" in einstellungenFuerKonto().werte).toBe(false);
    expect(einstellungenUebernehmen({ werte: { fahrtenSync: true }, geaendert: 5 })).toBe(true);
    expect(einstellungen().fahrtenSync).toBe(true);
    einstellungenUebernehmen({ werte: { fahrzeuge: "ja", reserveMin: 7, spielSync: false }, geaendert: 10 });
    expect(einstellungen().fahrzeuge).toBe(true);
    expect(einstellungen().reserveMin).toBe(7);
    expect(einstellungen().spielSync).toBe(true);
  });

  it("Ausschalten beim Abmelden ist kein neuer Stand: beim nächsten Anmelden gewinnt das Konto", () => {
    setzen({ fahrzeugKamera: "folgen" }, 4000);
    setzen({ fahrtenSync: false, spielSync: false }, null);
    expect(einstellungenUm()).toBe(4000);
  });
});
