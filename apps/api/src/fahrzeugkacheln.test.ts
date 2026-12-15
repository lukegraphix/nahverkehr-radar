import { describe, expect, it } from "vitest";
import { Drossel, FahrzeugKacheln, holenGeteilt, kacheln, ohneDoppelte, zeitfenster } from "./fahrzeugkacheln.ts";
import { RouterFehler } from "./motis.ts";
import type { MotisMapTrip } from "./reise.ts";

const MIN = 60_000, T0 = Date.parse("2026-12-15T10:00:00Z");
const abschnitt = (id: string, dep = "2026-12-15T10:00:00Z", lat = 51.34, lon = 12.38): MotisMapTrip => ({
  trips: [{ tripId: id }], mode: "REGIONAL_RAIL", departure: dep, arrival: dep, realTime: false, polyline: "",
  from: { name: "A", stopId: `${id}-a`, lat, lon }, to: { name: "B", lat: lat + 0.01, lon: lon + 0.01 },
});

describe("kacheln", () => {
  it("deckt den Ausschnitt mit dem festen Raster ab", () => {
    expect(kacheln([51.3, 12.3], [51.4, 12.45]).map((k) => k.key)).toEqual(["256:41"]);
    expect(kacheln([51.3, 12.25], [51.45, 12.65])).toHaveLength(6); // 2 Zeilen × 3 Spalten
  });
});

describe("zeitfenster", () => {
  it("ohne Verspätungen nur das schmale Grundfenster", () => {
    expect(zeitfenster(T0, [])).toEqual([{ von: T0 - MIN, bis: T0 + 10 * MIN, nurVerspaetete: false }]);
    expect(zeitfenster(T0, [0, 1, -3])).toHaveLength(1);
  });
  it("Verspätungen bekommen eigene Fenster in Stücken, ohne Überschneidung mit dem Grundfenster", () => {
    const f = zeitfenster(T0, [5, 6, 90, 400]);
    expect(f[0]!.nurVerspaetete).toBe(false);
    const rest = f.slice(1);
    expect(rest.every((x) => x.nurVerspaetete && x.bis - x.von <= 15 * MIN && x.bis <= T0 - MIN)).toBe(true);
    // +5/+6 → Planlage ab 7 min zurück; +90 → um 91 min zurück; über 180 gedeckelt
    expect(rest.some((x) => x.von === T0 - 7 * MIN)).toBe(true);
    expect(rest.some((x) => x.von === T0 - 91 * MIN)).toBe(true);
    expect(rest.some((x) => x.von === T0 - 181 * MIN)).toBe(true);
    expect(rest.some((x) => x.von < T0 - 181 * MIN)).toBe(false);
  });
});

describe("holenGeteilt", () => {
  it("viertelt bei „too many trips“ und gibt andere Fehler weiter", async () => {
    let n = 0;
    const abruf = async (min: [number, number], max: [number, number]) => {
      n++;
      if (max[0] - min[0] > 0.15) throw new RouterFehler("Router antwortet 422", 422);
      return [abschnitt(`t${n}`)];
    };
    const l = await holenGeteilt(abruf, [51.2, 12.3], [51.4, 12.6], { von: 0, bis: 1, nurVerspaetete: false });
    expect(l).toHaveLength(4);
    await expect(holenGeteilt(async () => { throw new RouterFehler("weg", 500); }, [0, 0], [1, 1], { von: 0, bis: 1, nurVerspaetete: false })).rejects.toThrow("weg");
  });
});

describe("ohneDoppelte", () => {
  it("entfernt Abschnitte, die in mehreren Kacheln liegen", () => {
    expect(ohneDoppelte([[abschnitt("a"), abschnitt("b")], [abschnitt("a")]])).toHaveLength(2);
  });
});

describe("FahrzeugKacheln", () => {
  it("teilt Abrufe je Kachel und Minute, liefert nur den Ausschnitt und aus Verspätungsfenstern nur verspätete Fahrten", async () => {
    const aufrufe: string[] = [];
    const k = new FahrzeugKacheln(async (_min, _max, von) => {
      aufrufe.push(von.toISOString());
      return von.getTime() === T0 - MIN ? [abschnitt("puenktlich"), abschnitt("weit", undefined, 51.39, 12.59)] : [abschnitt("spaet"), abschnitt("andere")];
    });
    const r = await k.holen([51.3, 12.3], [51.36, 12.4], T0, [20], (id) => id === "spaet", "s");
    expect(r.plan.map((t) => t.trips[0]!.tripId).sort()).toEqual(["puenktlich", "spaet"]);
    expect(r.teilweise).toBe(false);
    const n = aufrufe.length;
    await k.holen([51.31, 12.31], [51.35, 12.39], T0, [20], (id) => id === "spaet", "s");
    expect(aufrufe).toHaveLength(n); // gleiche Kachel, gleiche Minute: kein neuer Abruf
  });
  it("Teilausfall liefert den Rest, ohne Grundfenster gibt es den Fehler", async () => {
    const k = new FahrzeugKacheln(async (_min, _max, von) => {
      if (von.getTime() !== T0 - MIN) throw new RouterFehler("weg", 500);
      return [abschnitt("a")];
    });
    const r = await k.holen([51.3, 12.3], [51.36, 12.4], T0, [30], () => true, "s");
    expect(r).toMatchObject({ teilweise: true });
    expect(r.plan).toHaveLength(1);
    const kaputt = new FahrzeugKacheln(async () => { throw new RouterFehler("weg", 500); });
    await expect(kaputt.holen([51.3, 12.3], [51.36, 12.4], T0, [], () => true, "s")).rejects.toBeInstanceOf(RouterFehler);
  });
});

describe("Drossel", () => {
  it("lässt höchstens n gleichzeitig laufen", async () => {
    const d = new Drossel(2);
    let jetzt = 0, max = 0;
    await Promise.all(Array.from({ length: 6 }, () => d.run(async () => { jetzt++; max = Math.max(max, jetzt); await new Promise((r) => setTimeout(r, 5)); jetzt--; })));
    expect(max).toBe(2);
  });
});
