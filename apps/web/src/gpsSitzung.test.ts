import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gpsSitzungStarten } from "./gpsSitzung.ts";

/** Steuerbare Geolocation: zählt Beobachtungen und Einzelmessungen, liefert Werte auf Befehl. */
function falscheGeo() {
  const z = { watchStart: 0, watchEnde: 0, einzel: 0 };
  let watchOk: PositionCallback | null = null, watchFehler: PositionErrorCallback | null = null;
  let einzelOk: PositionCallback | null = null, einzelFehler: PositionErrorCallback | null = null;
  const geo = {
    watchPosition: (ok: PositionCallback, f?: PositionErrorCallback | null) => { z.watchStart++; watchOk = ok; watchFehler = f ?? null; return 7; },
    clearWatch: () => { z.watchEnde++; },
    getCurrentPosition: (ok: PositionCallback, f?: PositionErrorCallback | null) => { z.einzel++; einzelOk = ok; einzelFehler = f ?? null; },
  } as unknown as Geolocation;
  const pos = (genau: number, zeit = Date.now()) => ({ coords: { latitude: 51.3, longitude: 12.4, accuracy: genau }, timestamp: zeit }) as GeolocationPosition;
  const fehler = (code: number) => ({ code, PERMISSION_DENIED: 1 }) as GeolocationPositionError;
  return { geo, z, beob: (p: GeolocationPosition) => watchOk!(p), beobFehler: (c: number) => watchFehler!(fehler(c)), einzel: (p: GeolocationPosition) => einzelOk?.(p), einzelFehler: (c: number) => einzelFehler?.(fehler(c)), pos };
}

describe("GPS-Sitzung der Begleitung (0062)", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-12T10:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); });
  const starten = (g: ReturnType<typeof falscheGeo>) => {
    const erhalten: string[] = [], fehler: number[] = [];
    const stop = gpsSitzungStarten({ geo: g.geo, maxGenauigkeitM: 50, onPosition: (_p, q) => erhalten.push(q), onFehler: (e) => fehler.push(e.code) });
    return { stop, erhalten, fehler };
  };

  it("sofort brauchbares GPS: genau eine Beobachtung, keine Einzelmessung", () => {
    const g = falscheGeo(); const s = starten(g);
    g.beob(g.pos(12)); vi.advanceTimersByTime(10_000);
    expect(g.z).toEqual({ watchStart: 1, watchEnde: 0, einzel: 0 });
    expect(s.erhalten).toEqual(["beobachtung"]);
  });
  it("verspätetes GPS: Rückfall nach 3 s, genau eine Einzelmessung", () => {
    const g = falscheGeo(); const s = starten(g);
    vi.advanceTimersByTime(2999); expect(g.z.einzel).toBe(0);
    vi.advanceTimersByTime(1); expect(g.z.einzel).toBe(1);
    g.einzel(g.pos(10)); vi.advanceTimersByTime(30_000);
    expect(g.z.einzel).toBe(1); expect(s.erhalten).toEqual(["rueckfall"]);
  });
  it("zunächst ungenaues oder altes GPS schaltet den Rückfall nicht ab", () => {
    const g = falscheGeo(); starten(g);
    g.beob(g.pos(400)); g.beob(g.pos(10, Date.now() - 60_000)); vi.advanceTimersByTime(3000);
    expect(g.z.einzel).toBe(1);
  });
  it("verweigerte Freigabe: Fehler gemeldet, kein Rückfall", () => {
    const g = falscheGeo(); const s = starten(g);
    g.beobFehler(1); vi.advanceTimersByTime(10_000);
    expect(s.fehler).toEqual([1]); expect(g.z.einzel).toBe(0);
  });
  it("Pause/Fahrtende, während der Rückfall aussteht: Timer weg, Beobachtung beendet, späte Werte ignoriert", () => {
    const g = falscheGeo(); const s = starten(g);
    vi.advanceTimersByTime(1000); s.stop();
    vi.advanceTimersByTime(10_000);
    expect(g.z).toEqual({ watchStart: 1, watchEnde: 1, einzel: 0 });
    g.beob(g.pos(10)); expect(s.erhalten).toEqual([]);
  });
  it("Pause nach gestartetem Rückfall: dessen spätes Ergebnis wird verworfen; doppeltes Stoppen ist harmlos", () => {
    const g = falscheGeo(); const s = starten(g);
    vi.advanceTimersByTime(3000); s.stop(); s.stop();
    g.einzel(g.pos(10)); g.einzelFehler(1);
    expect(s.erhalten).toEqual([]); expect(s.fehler).toEqual([]); expect(g.z.watchEnde).toBe(1);
  });
  it("Handy kurz vor dem Einstieg entsperrt: mehrfaches Aus-/Einblenden hält höchstens eine Beobachtung offen", () => {
    const g = falscheGeo();
    for (let i = 0; i < 5; i++) { const s = starten(g); vi.advanceTimersByTime(500); s.stop(); }
    const s = starten(g); g.beob(g.pos(8)); vi.advanceTimersByTime(5000);
    expect(g.z.watchStart - g.z.watchEnde).toBe(1); expect(g.z.einzel).toBe(0); expect(s.erhalten).toEqual(["beobachtung"]);
  });
});
