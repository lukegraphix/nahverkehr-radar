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
