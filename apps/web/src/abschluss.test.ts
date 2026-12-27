import { beforeEach, describe, expect, it, vi } from "vitest";
import { ABSCHLUSS, abschlussPruefen, abschlussZiel, abschnittZeiten, phase, type Messung, type Reise } from "@radar/contracts";

// Minimaler Browser-Ersatz: Speicher bleibt über einen „Neustart“ (neu geladene Module) erhalten
const speicher = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => speicher.get(k) ?? null, setItem: (k: string, v: string) => void speicher.set(k, v), removeItem: (k: string) => void speicher.delete(k) });
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
vi.stubGlobal("document", { visibilityState: "visible", documentElement: { removeAttribute() {}, setAttribute() {}, classList: { toggle() {} } }, querySelector: () => null, addEventListener() {} });

const laden = async () => {
  vi.resetModules();
  return { ab: await import("./abschluss.ts"), spiel: await import("./spiel.ts") };
};

// Leipzig: S-Bahn, Umstieg zu Fuß, Straßenbahn nach Grünau, kurzer Fußweg zum Endziel
const ZIEL_HALT = { lat: 51.3155, lon: 12.2830 };
const ENDZIEL = { lat: 51.3170, lon: 12.2830 }; // ~170 m weiter
const T0 = Date.parse("2026-12-18T10:00:00Z");
const iso = (min: number) => new Date(T0 + min * 60_000).toISOString();
const halt = (name: string, lat: number, lon: number, geplant: number, erwartet?: number) =>
  ({ name, lat, lon, haltId: name, zeit: { geplant: iso(geplant), erwartet: erwartet === undefined ? null : iso(erwartet) } });
const fahrt = (linie: string, ein: ReturnType<typeof halt>, aus: ReturnType<typeof halt>) =>
  ({ art: "fahrt", fahrtId: `f-${linie}`, linie, verkehrsmittel: "tram", betreiber: "LVB", einstieg: ein, ausstieg: aus, zwischenhalte: [], verlauf: { polyline: "", praezision: 6 } });
const fuss = (von: { lat: number; lon: number }, nach: { lat: number; lon: number }, start: number, ende: number) =>
  ({ art: "fuss", von: { name: "v", ...von }, nach: { name: "n", ...nach }, start: iso(start), ende: iso(ende), dauerMin: ende - start, distanzM: 100, verlauf: { polyline: "", praezision: 6 }, anweisungen: [] });

function reise(verspaetungMin = 0, letzteFahrtMin = 20): Reise {
  return {
    id: "r-pubi", ende: iso(40 + letzteFahrtMin), umstiegsbewertung: [],
    abschnitte: [
      fahrt("S1", halt("Hbf", 51.345, 12.381, 0), halt("Plagwitz", 51.330, 12.330, 12)),
      fuss({ lat: 51.330, lon: 12.330 }, { lat: 51.3302, lon: 12.3305 }, 12, 15),
      fahrt("1", halt("Plagwitz Tram", 51.3302, 12.3305, 16), halt("Breisgaustraße", ZIEL_HALT.lat, ZIEL_HALT.lon, 16 + letzteFahrtMin, 16 + letzteFahrtMin + verspaetungMin)),
      fuss(ZIEL_HALT, ENDZIEL, 16 + letzteFahrtMin, 19 + letzteFahrtMin),
    ],
  } as unknown as Reise;
}
const mess = (o: { lat: number; lon: number }, nachMin: number, genauigkeitM = 20, dLat = 0): Messung => ({ lat: o.lat + dLat, lon: o.lon, genauigkeitM, zeit: T0 + nachMin * 60_000 });

beforeEach(() => speicher.clear());

describe("Ankunft: Zeit, Verspätung, Zielnähe", () => {
  it("Mehrfachumstieg: Ziel sind Ausstieg der letzten Fahrt und Endziel; Phase nach Fahrplan", () => {
    const z = abschlussZiel(reise())!;
    expect(z.orte).toHaveLength(2);
    expect(z.ankunftFahrtMs).toBe(T0 + 36 * 60_000);
    expect(phase(abschnittZeiten(reise()), T0 + 14 * 60_000).phase).toBe("umstieg");
    expect(phase(abschnittZeiten(reise()), T0 + 40 * 60_000).phase).toBe("beendet");
  });

  it("Verspätung: letzter Fußweg rückt mit, Zielnähe vor der verspäteten Ankunft zählt noch nicht", () => {
    const r = reise(10);
    expect(phase(abschnittZeiten(r), T0 + 40 * 60_000).phase).toBe("fahrt");
    expect(phase(abschnittZeiten(r), T0 + 50 * 60_000).phase).toBe("beendet");
    const z = abschlussZiel(r)!;
    expect(abschlussPruefen(z, mess(ZIEL_HALT, 40), T0 + 40 * 60_000)).toBe("zu_frueh");
    expect(abschlussPruefen(z, mess(ZIEL_HALT, 44), T0 + 44 * 60_000)).toBe("angekommen");
  });

  it("kurze Anschlussfahrt (2 min): Ankunft am Ausstieg wird erkannt", () => {
    const z = abschlussZiel(reise(0, 2))!;
    expect(abschlussPruefen(z, mess(ZIEL_HALT, 18), T0 + 18 * 60_000)).toBe("angekommen");
  });

  it("GPS-Genauigkeit: ungenaue Messung zählt nicht, Ungenauigkeit erweitert den Radius begrenzt", () => {
    const z = abschlussZiel(reise())!;
    expect(abschlussPruefen(z, mess(ZIEL_HALT, 40, 500), T0 + 40 * 60_000)).toBe("ungenau");
    // ~380 m vom Ausstieg (und ~550 m vom Endziel), aber 100 m ungenau -> noch plausibel
    expect(abschlussPruefen(z, mess(ZIEL_HALT, 40, 100, -0.0034), T0 + 40 * 60_000)).toBe("angekommen");
    expect(abschlussPruefen(z, mess(ZIEL_HALT, 40, 10, -0.0034), T0 + 40 * 60_000)).toBe("nicht_am_ziel");
  });
});

describe("Reiseabschluss lokal (Funken, Neustart, Deduplizierung)", () => {
  it.each([5, 30, 120])("Wiederöffnen %i min nach Ankunft (Display gesperrt): einmal Abschlussfunken", async (n) => {
    const { ab, spiel } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    ab.abschnittBestaetigen("r-pubi", 0);
    const vorher = spiel.spielstand().funken;
    expect(ab.abschluesseNachpruefen(mess(ENDZIEL, 36 + n), T0 + (36 + n) * 60_000)).toEqual(["r-pubi"]);
    expect(spiel.spielstand().funken - vorher).toBeGreaterThanOrEqual(spiel.FUNKEN.abschluss);
    expect(ab.ungefeiert().map((x) => x.reiseId)).toEqual(["r-pubi"]);
  });

  it("GPS-Aussetzer: erst ungenaue, dann brauchbare Messung", async () => {
    const { ab } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    ab.abschnittBestaetigen("r-pubi", 2);
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 37, 900), T0 + 37 * 60_000)).toEqual([]);
    expect(ab.abschluesseNachpruefen(null, T0 + 38 * 60_000)).toEqual([]);
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 39), T0 + 39 * 60_000)).toEqual(["r-pubi"]);
  });

  it("kompletter Neustart: bestätigte Abschnitte bleiben, Abschluss danach möglich", async () => {
    let { ab } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    ab.abschnittBestaetigen("r-pubi", 0);
    ab.abschnittAusgestempelt("r-pubi", 0);
    ({ ab } = await laden());
    expect(ab.abschluss("r-pubi")).toMatchObject({ bestaetigt: [0], ausgestempelt: [0], status: "offen" });
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 60), T0 + 60 * 60_000)).toEqual(["r-pubi"]);
  });

  it("bekannte Zielstation: Abschlussfunken trotzdem, Neue-Station-Bonus nicht", async () => {
    const { ab, spiel } = await laden();
    spiel.spielEreignis({ art: "ausstieg", halt: { key: spiel.haltKey("Breisgaustraße", ZIEL_HALT.lat, ZIEL_HALT.lon), name: "Breisgaustraße" }, farbe: "#ea580c" });
    ab.abschlussMerken(reise(), "#ea580c");
    ab.abschnittBestaetigen("r-pubi", 0); ab.abschnittBestaetigen("r-pubi", 2);
    const vorher = spiel.spielstand().funken;
    ab.abschluesseNachpruefen(mess(ZIEL_HALT, 40), T0 + 40 * 60_000);
    expect(spiel.spielstand().verlauf.at(-1)?.grund).toBe("Angekommen: Breisgaustraße");
    expect(spiel.spielstand().funken - vorher).toBe(spiel.FUNKEN.abschluss);
  });

  it("Doppelbelohnung: erneutes Prüfen, erneutes Anlegen und Neustart belohnen nicht noch einmal", async () => {
    let { ab, spiel } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    ab.abschnittBestaetigen("r-pubi", 0);
    ab.abschluesseNachpruefen(mess(ZIEL_HALT, 40), T0 + 40 * 60_000);
    const nach = spiel.spielstand().funken;
    ab.abschlussMerken(reise(), "#ea580c");
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 41), T0 + 41 * 60_000)).toEqual([]);
    ({ ab, spiel } = await laden());
    expect(spiel.spielstand().funken).toBe(nach);
    // auch ein zweites Gerät mit gleichem Schlüssel (zusammengeführter Stand) bekommt nichts
    const e = { art: "abschluss" as const, schluessel: "abschluss|r-pubi", halt: { key: "x", name: "x" }, farbe: "#000" };
    expect(spiel.ereignis(spiel.spielstand(), e, new Date()).gewinne).toEqual([]);
    // bestätigte Ankunft wird auch außerhalb des Zielradius noch angezeigt
    expect(ab.ungefeiert()).toHaveLength(1);
    ab.gefeiertMerken("r-pubi");
    expect(ab.ungefeiert()).toHaveLength(0);
  });

  it("Fehlanreise oder fehlende Mitfahrt: keine Funken; nach 24 h verworfen", async () => {
    const { ab, spiel } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    const vorher = spiel.spielstand().funken;
    // nur Zeitablauf/Aufenthalt am Ziel ohne bestätigte Mitfahrt
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 40), T0 + 40 * 60_000)).toEqual([]);
    ab.abschnittBestaetigen("r-pubi", 0);
    // woanders ausgestiegen (~2 km)
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 40, 20, 0.018), T0 + 40 * 60_000)).toEqual([]);
    expect(spiel.spielstand().funken).toBe(vorher);
    ab.abschluesseNachpruefen(null, T0 + 36 * 60_000 + ABSCHLUSS.haltenMs + 1);
    expect(ab.abschluss("r-pubi")).toBeNull();
  });

  it("Daily/Weekly: Einstieg zählt einmal je Fahrt, Abschluss belohnt nur Funken, Wiederholung zählt nichts doppelt", async () => {
    const { ab, spiel } = await laden();
    const ein = { art: "einstieg" as const, schluessel: "r-pubi|0", halt: { key: "Hbf@0", name: "Hbf" }, linie: { linie: "S1", vm: "tram" as const, betreiber: "DB", farbe: "#0a0" }, umstieg: false };
    spiel.spielEreignis(ein);
    spiel.spielEreignis(ein); // doppelt (Neustart, zweites Gerät)
    const st = spiel.spielstand();
    expect(st.woche.zaehler.fahrten).toBe(1);
    expect(st.tag.zaehler.fahrten).toBe(1);
    ab.abschlussMerken(reise(), "#ea580c");
    ab.abschnittBestaetigen("r-pubi", 0); ab.abschnittBestaetigen("r-pubi", 2);
    ab.abschluesseNachpruefen(mess(ZIEL_HALT, 40), T0 + 40 * 60_000);
    ab.abschluesseNachpruefen(mess(ZIEL_HALT, 41), T0 + 41 * 60_000);
    const nach = spiel.spielstand();
    expect(nach.woche.zaehler.fahrten).toBe(1);
    expect(nach.tag.zaehler.fahrten).toBe(1);
    expect(nach.belohnt.filter((k) => k === "abschluss|r-pubi")).toHaveLength(1);
  });

  it("Update/Neustart mitten in der Fahrt: erkannter Einstieg bleibt gemerkt", async () => {
    let { ab } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    ab.einstiegMerken("r-pubi");
    ({ ab } = await laden());
    ab.abschlussMerken(reise(), "#ea580c"); // Begleitung wird nach dem Neuladen erneut angelegt
    expect(ab.abschluss("r-pubi")?.eingestiegen).toBe(true);
  });
});

describe("Gesperrtes Display während der Fahrt: Start-Ziel-Beleg (Live-Fall 21.12.: drei Busfahrten ohne Funken)", () => {
  const START = { lat: 51.345, lon: 12.381 };
  it("am Einstieg zur Abfahrt + am Ziel nach Ankunft: alle Abschnitte, Abschluss, Tageszähler und neue Linie", async () => {
    const { ab, spiel } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    const vorher = spiel.spielstand().funken;
    ab.startBelegPruefen("r-pubi", mess(START, -3)); // App 3 min vor Abfahrt am Halt offen, dann gesperrt
    expect(ab.offenUndBestaetigt().map((x) => x.reiseId)).toEqual(["r-pubi"]); // Wiederöffnen fragt einmal GPS ab
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 38), T0 + 38 * 60_000)).toEqual(["r-pubi"]);
    const s = spiel.spielstand();
    expect(s.funken - vorher).toBeGreaterThanOrEqual(2 * spiel.FUNKEN.fahrt + spiel.FUNKEN.abschluss);
    expect(s.woche.zaehler.neueLinie).toBeGreaterThanOrEqual(1);
    expect(s.tag.zaehler.fahrten).toBe(2);
    expect(ab.abschluss("r-pubi")).toMatchObject({ status: "angekommen", bestaetigt: [0, 2] });
    // erneutes Prüfen bucht nichts doppelt
    const f = s.funken;
    ab.abschluesseNachpruefen(mess(ZIEL_HALT, 45), T0 + 45 * 60_000);
    expect(spiel.spielstand().funken).toBe(f);
  });
  it("kein Beleg: nicht am Halt, zu früh am Halt oder Ankunft schneller als möglich", async () => {
    const { ab, spiel } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    const vorher = spiel.spielstand().funken;
    ab.startBelegPruefen("r-pubi", mess({ lat: 51.36, lon: 12.40 }, -3)); // 2 km entfernt
    ab.startBelegPruefen("r-pubi", mess(START, -40)); // viel zu früh
    expect(ab.abschluss("r-pubi")?.startBeleg).toBeUndefined();
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 38), T0 + 38 * 60_000)).toEqual([]);
    expect(spiel.spielstand().funken).toBe(vorher);
    // Beleg vorhanden, aber Ankunft am Ziel schon 5 min nach dem Beleg bei 36 min Fahrzeit -> nicht plausibel (auch zu früh)
    ab.startBelegPruefen("r-pubi", mess(START, 1));
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 6), T0 + 6 * 60_000)).toEqual([]);
    // mehr als 3 h nach Plan -> kein Beleg mehr über das Ziel
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 36 + 200), T0 + 236 * 60_000)).toEqual([]);
  });
  it("teilweise GPS-bestätigt: fehlende Abschnitte werden nachgetragen, bestätigte nicht doppelt", async () => {
    const { ab, spiel } = await laden();
    ab.abschlussMerken(reise(), "#ea580c");
    ab.abschnittBestaetigen("r-pubi", 0);
    spiel.spielEreignis({ art: "einstieg", schluessel: "r-pubi|0", halt: { key: "Hbf@51.345,12.381", name: "Hbf" }, linie: { linie: "S1", vm: "tram", betreiber: "LVB", farbe: "#ea580c" }, umstieg: false });
    const nachEinstieg = spiel.spielstand().funken;
    ab.startBelegPruefen("r-pubi", mess(START, -2));
    ab.abschluesseNachpruefen(mess(ZIEL_HALT, 38), T0 + 38 * 60_000);
    expect(spiel.spielstand().verlauf.filter((v) => v.grund.includes("Angekommen")).length).toBe(1);
    expect(spiel.spielstand().funken - nachEinstieg).toBeGreaterThanOrEqual(spiel.FUNKEN.fahrt + spiel.FUNKEN.abschluss);
    expect(ab.abschluss("r-pubi")?.bestaetigt.sort()).toEqual([0, 2]);
    expect(spiel.spielstand().tag.zaehler.fahrten).toBe(2);
  });
});

describe("Live-Fall 27.12.: Fehlalarm Standortsprung", () => {
  it("alte gespeicherte Sperre wird ignoriert; bestätigte S-Bahn + Ziel bucht auch den Bus mit gesperrtem Display", async () => {
    const { ab, spiel } = await laden();
    ab.abschlussMerken(reise(), "#9333ea");
    ab.abschnittBestaetigen("r-pubi", 0);
    const roh = JSON.parse(speicher.get("radar.abschluesse")!); roh["r-pubi"].verdacht = true; speicher.set("radar.abschluesse", JSON.stringify(roh));
    expect(ab.offenUndBestaetigt()).toHaveLength(1);
    expect(ab.abschluesseNachpruefen(mess(ZIEL_HALT, 45), T0 + 45 * 60_000)).toEqual(["r-pubi"]);
    expect(ab.abschluss("r-pubi")?.bestaetigt).toEqual([0, 2]);
    expect(spiel.spielstand().belohnt).toEqual(expect.arrayContaining(["r-pubi|2", "abschluss|r-pubi"]));
  });
  it("beantwortete Frage bleibt über Neustart und Reise-Aktualisierung gemerkt", async () => {
    let { ab } = await laden();
    ab.abschlussMerken(reise(), "#9333ea"); ab.gefragtMerken("r-pubi", 0, 123);
    ({ ab } = await laden()); ab.abschlussMerken(reise(5), "#9333ea");
    expect(ab.abschluss("r-pubi")?.gefragt).toEqual({ 0: 123 });
  });
});
