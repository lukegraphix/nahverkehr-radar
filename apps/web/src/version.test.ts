import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Reise } from "@radar/contracts";

// Update-Sicherheit: während einer Begleitung weder automatisch noch per Knopf neu laden
const speicher = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => speicher.get(k) ?? null, setItem: (k: string, v: string) => void speicher.set(k, v), removeItem: (k: string) => void speicher.delete(k) });
vi.stubGlobal("sessionStorage", { getItem: () => null, setItem() {}, removeItem() {} });
const reload = vi.fn();
vi.stubGlobal("location", { reload });
const { begleitungEnde, begleitungLaeuft, neuLaden } = await import("./version.ts");

const T0 = Date.parse("2026-12-18T15:00:00Z");
const iso = (min: number) => new Date(T0 + min * 60_000).toISOString();
const h = (m: number, e?: number) => ({ name: "H", lat: 51.3, lon: 12.3, zeit: { geplant: iso(m), erwartet: e === undefined ? null : iso(e) } });
// Umstiegsreise mit 45 min Verspätung auf der letzten Fahrt
const reise = {
  id: "r1", ende: iso(40),
  abschnitte: [
    { art: "fahrt", einstieg: h(0), ausstieg: h(15) },
    { art: "fuss", start: iso(15), ende: iso(20) },
    { art: "fahrt", einstieg: h(22, 67), ausstieg: h(37, 82) },
    { art: "fuss", start: iso(37), ende: iso(40) },
  ],
} as unknown as Reise;

describe("Update während einer Begleitung", () => {
  beforeEach(() => { speicher.clear(); reload.mockClear(); });

  it("Ende berücksichtigt Verspätung (Wiederherstellung nach Neustart)", () => {
    expect(begleitungEnde(reise)).toBe(T0 + 85 * 60_000);
  });

  it("mitten in Fahrt und Umstieg sowie bei Verspätung gilt die Begleitung als laufend", () => {
    speicher.set("radar.begleitung", JSON.stringify(reise));
    expect(begleitungLaeuft(T0 + 10 * 60_000)).toBe(true); // Fahrt
    expect(begleitungLaeuft(T0 + 18 * 60_000)).toBe(true); // Umstieg
    expect(begleitungLaeuft(T0 + 100 * 60_000)).toBe(true); // nach Planende, aber verspätet
    expect(begleitungLaeuft(T0 + 116 * 60_000)).toBe(false); // > 30 min nach tatsächlichem Ende
  });

  it("manueller Knopf lädt während der Begleitung nicht neu, danach schon", () => {
    speicher.set("radar.begleitung", JSON.stringify(reise));
    vi.setSystemTime(T0 + 30 * 60_000);
    neuLaden({ tab: "route" });
    expect(reload).not.toHaveBeenCalled();
    speicher.set("radar.begleitung", "null"); // Begleitung beendet (Ankunft verbucht)
    neuLaden({ tab: "route" });
    expect(reload).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("ohne oder mit unlesbarer Begleitung blockiert nichts", () => {
    expect(begleitungLaeuft()).toBe(false);
    speicher.set("radar.begleitung", "{kaputt");
    expect(begleitungLaeuft()).toBe(false);
  });
});
