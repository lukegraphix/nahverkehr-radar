import { describe, expect, it } from "vitest";
import { boegenEntfernen, dekodieren, kodieren, meter, stichwegeEntfernen, verlaufBereinigen, type LonLat } from "./geometrie.ts";

describe("Polyline", () => {
  it("Referenzbeispiel und Rundreise", () => {
    const pts = dekodieren("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 5);
    expect(pts).toEqual([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
    expect(kodieren(pts, 5)).toBe("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
    expect(dekodieren(kodieren([[11.98, 51.2], [11.99, 51.199]], 6), 6)).toEqual([[11.98, 51.2], [11.99, 51.199]]);
  });
});

// Hauptstraße nach Osten, bei x=11.985 ein 100-m-Stichweg nach Norden (hinein, wenden, zurück) – wie Bus 800 Karl-Marx-Siedlung
const O = (lon: number, lat = 51.2): LonLat => [lon, lat];
const strasse = [O(11.98), O(11.982), O(11.984), O(11.985)];
const stich: LonLat[] = [[11.985, 51.2003], [11.985, 51.2006], [11.985, 51.2009], [11.98501, 51.20062], [11.98501, 51.20031]];
const weiter = [O(11.98502), O(11.987), O(11.99)];

describe("stichwegeEntfernen", () => {
  it("entfernt kurzen Hin-und-zurück-Stichweg, Rest bleibt", () => {
    const { punkte, entfernt } = stichwegeEntfernen([...strasse, ...stich, ...weiter]);
    expect(entfernt).toBe(1);
    expect(punkte.every(([, lat]) => lat < 51.2002)).toBe(true);
    expect(punkte[0]).toEqual(O(11.98));
    expect(punkte.at(-1)).toEqual(O(11.99));
  });

  it("lässt lange Stichwege (> 300 m) und echte Schleifen stehen", () => {
    const lang: LonLat[] = [[11.985, 51.201], [11.985, 51.203], [11.985, 51.2045], [11.98501, 51.2031], [11.98501, 51.2011]];
    expect(stichwegeEntfernen([...strasse, ...lang, ...weiter]).entfernt).toBe(0);
    // Wendeschleife: Rückweg auf anderer Straße (> 20 m daneben)
    const schleife: LonLat[] = [[11.985, 51.2005], [11.9855, 51.2008], [11.986, 51.2005]];
    expect(stichwegeEntfernen([...strasse, ...schleife, ...weiter]).entfernt).toBe(0);
  });

  it("Züge werden nie verändert", () => {
    const pl = kodieren([...strasse, ...stich, ...weiter], 6);
    expect(verlaufBereinigen(pl, 6, false)).toEqual({ polyline: pl, entfernt: 0 });
    expect(verlaufBereinigen(pl, 6, true).entfernt).toBe(1);
  });

  it("meter: 0,001° Breite ≈ 110 m", () => {
    expect(meter([12, 51], [12, 51.001])).toBeCloseTo(110.5, 0);
  });
});

describe("boegenEntfernen", () => {
  // Bogen wie Bus 65 Grünau-Nord: von der Straße ~100 m nach Norden, auf Parallelstraße (> 20 m daneben) zurück
  const bogen: LonLat[] = [[11.985, 51.2003], [11.985, 51.2009], [11.9854, 51.2009], [11.9854, 51.2003]];
  const vor = [O(11.98), O(11.982), O(11.985)], nach = [O(11.9854), O(11.988), O(11.99)];
  it("Bogen ohne Halt wird entfernt", () => {
    const r = boegenEntfernen([...vor, ...bogen, ...nach], [[11.98, 51.2], [11.99, 51.2]]);
    expect(r.entfernt).toBe(1);
    expect(r.punkte.every(([, lat]) => lat < 51.2002)).toBe(true);
  });
  it("Bogen mit Halt (Wendeschleife) bleibt", () => {
    const r = boegenEntfernen([...vor, ...bogen, ...nach], [[11.9852, 51.2009]]);
    expect(r.entfernt).toBe(0);
  });
  it("gerade Strecke bleibt unverändert", () => {
    expect(boegenEntfernen([...vor, ...nach], []).entfernt).toBe(0);
  });
});
