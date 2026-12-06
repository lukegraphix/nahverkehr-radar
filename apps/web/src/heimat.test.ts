import { describe, expect, it } from "vitest";
import { aktiv, HEIMAT_LEER, heimatSetzen, naechsteAenderung, MONAT_MS } from "./heimat.ts";

const halt = (name: string, bis?: string) => ({ name, zusatz: null, lat: 51.3, lon: 12.4, ...(bis ? { bis } : {}) });
const t0 = new Date("2026-12-07T10:00:00");
const ok = (r: ReturnType<typeof heimatSetzen>) => { if (!r.ok) throw new Error(r.grund); return r.stand; };

describe("Heimathalte (2 fest + 1 temporär, 1 Änderung/Monat)", () => {
  it("erstes Belegen aller Plätze ist frei, Ändern danach einmal im Monat", () => {
    let s = ok(heimatSetzen(HEIMAT_LEER, "fest1", halt("A"), t0));
    s = ok(heimatSetzen(s, "fest2", halt("B"), t0));
    s = ok(heimatSetzen(s, "temp", halt("C", "2026-12-20"), t0));
    expect(naechsteAenderung(s, t0)).toBeNull();
    s = ok(heimatSetzen(s, "fest1", halt("A2"), t0));
    const zweite = heimatSetzen(s, "fest2", halt("B2"), new Date(t0.getTime() + 86_400_000));
    expect(zweite.ok).toBe(false);
    expect(heimatSetzen(s, "fest2", halt("B2"), new Date(t0.getTime() + 8 * 86_400_000)).ok).toBe(false); // nach einer Woche noch nicht (0041)
    expect(heimatSetzen(s, "fest2", halt("B2"), new Date(t0.getTime() + MONAT_MS)).ok).toBe(true);
  });
  it("Entfernen geht immer; neu Belegen zählt dann als Änderung", () => {
    let s = ok(heimatSetzen(HEIMAT_LEER, "fest1", halt("A"), t0));
    s = ok(heimatSetzen(s, "fest1", halt("A2"), t0));
    s = ok(heimatSetzen(s, "fest1", null, t0));
    expect(s.plaetze.fest1).toBeUndefined();
    expect(heimatSetzen(s, "fest1", halt("A3"), t0).ok).toBe(false);
  });
  it("temporär: braucht Enddatum, höchstens 60 Tage, läuft automatisch ab", () => {
    expect(heimatSetzen(HEIMAT_LEER, "temp", halt("U"), t0).ok).toBe(false);
    expect(heimatSetzen(HEIMAT_LEER, "temp", halt("U", "2027-03-01"), t0).ok).toBe(false);
    const s = ok(heimatSetzen(HEIMAT_LEER, "temp", halt("U", "2026-12-10"), t0));
    expect(aktiv(s, t0).temp?.name).toBe("U");
    expect(aktiv(s, new Date("2026-12-11T08:00:00")).temp).toBeUndefined();
  });
});

describe("Heimathalte in der Konto-Sicherung (0043)", () => {
  it("geht ohne lokale Messwerte ins Konto; neuerer Kontostand wird ohne Änderungszählung übernommen", async () => {
    const { heimatFuerKonto, heimatUebernehmen, heimatStand, heimatGeaendert } = await import("./heimat.ts");
    const lokal = { plaetze: { fest1: { ...halt("A"), seit: 5, verkehr: { abf: 4, um: 1 }, umgebung: { merkmale: [], um: 1 } } }, benutzt: ["fest1" as const], letzteAenderung: 5, geaendert: 5 };
    expect(heimatFuerKonto(lokal)).toEqual({ plaetze: { fest1: { name: "A", zusatz: null, lat: 51.3, lon: 12.4, seit: 5 } }, benutzt: ["fest1"], letzteAenderung: 5, geaendert: 5 });
    // außerhalb Deutschlands: bleibt auf dem Gerät, statt die ganze Sicherung scheitern zu lassen
    expect(heimatFuerKonto({ ...lokal, plaetze: { fest1: { ...lokal.plaetze.fest1, lat: 48.2, lon: 16.37 } } }).plaetze).toEqual({});
    // neues Gerät (leer) übernimmt; die Monatsregel-Daten kommen mit, es entsteht keine neue Änderung
    const konto = heimatFuerKonto(lokal);
    expect(heimatUebernehmen(konto)).toBe(true);
    expect(heimatStand().plaetze.fest1?.name).toBe("A");
    expect(heimatStand().letzteAenderung).toBe(5);
    expect(heimatGeaendert()).toBe(5);
    // älterer oder gleich alter Stand ändert nichts
    expect(heimatUebernehmen({ ...konto, plaetze: {}, geaendert: 5 })).toBe(false);
    expect(heimatStand().plaetze.fest1?.name).toBe("A");
    // Entfernen auf einem anderen Gerät (neuer) kommt an
    expect(heimatUebernehmen({ ...konto, plaetze: {}, geaendert: 9 })).toBe(true);
    expect(heimatStand().plaetze.fest1).toBeUndefined();
  });
});
