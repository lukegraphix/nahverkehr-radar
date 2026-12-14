import { describe, expect, it } from "vitest";
import { ereignisAus, fahrtAus, jeRichtungBegrenzen, nurEigeneStation, stationsKern, zusammenfuehren } from "./abbildung.ts";
import { FAHRT, stopTime } from "./testdaten.ts";

const jetzt = new Date("2026-12-07T06:55:00Z");
const steig = (id: string) => (id === "de_S2g1" ? "1" : null);

describe("ereignisAus", () => {
  it("Sollzeit ohne Echtzeit: erwartet null, Typ soll, Quelle fahrplan, Steig aus Index", () => {
    const e = ereignisAus(stopTime({ zeit: "2026-12-07T07:01:00Z", linie: "RE10" }), "abfahrt", steig, jetzt)!;
    expect(e.zeit).toEqual({ geplant: "2026-12-07T07:01:00Z", erwartet: null, typ: "soll", quelle: "fahrplan", beobachtetUm: null, gueltigBis: null });
    expect(e.verkehrsmittel).toBe("regionalzug");
    expect(e.halt).toEqual({ id: "de_S2", name: "Testhausen Bahnhof", steig: "1", steigGeplant: "1" });
    expect(e.quellen).toEqual(["fahrplan"]);
  });

  it("erkennt Fernverkehr trotz REGIONAL_RAIL", () => {
    expect(ereignisAus(stopTime({ zeit: "2026-12-07T07:01:00Z", linie: "ICE 28" }), "abfahrt", steig, jetzt)!.verkehrsmittel).toBe("fernzug");
  });

  it("Gesamtausfall vs. entfallender Halt", () => {
    const aus = ereignisAus(stopTime({ zeit: "2026-12-07T07:01:00Z", linie: "S6", tripCancelled: true, cancelled: true }), "abfahrt", steig, jetzt)!;
    expect([aus.ausfall, aus.haltEntfaellt]).toEqual([true, false]);
    const st = stopTime({ zeit: "2026-12-07T07:01:00Z", linie: "S6" });
    st.place.cancelled = true;
    const halt = ereignisAus(st, "abfahrt", steig, jetzt)!;
    expect([halt.ausfall, halt.haltEntfaellt]).toEqual([false, true]);
  });

  it("ohne geplante Abfahrt (Endhalt) kein Abfahrtsereignis", () => {
    const st = stopTime({ zeit: "2026-12-07T07:01:00Z", linie: "S6" });
    delete st.place.scheduledDeparture;
    expect(ereignisAus(st, "abfahrt", steig, jetzt)).toBeNull();
  });

  it("Echtzeitwert wird als Prognose gekennzeichnet", () => {
    const st = stopTime({ zeit: "2026-12-07T07:01:00Z", linie: "S6", realTime: true });
    st.place.departure = "2026-12-07T07:04:00Z";
    const e = ereignisAus(st, "abfahrt", steig, jetzt)!;
    expect(e.zeit.typ).toBe("prognose");
    expect(e.zeit.erwartet).toBe("2026-12-07T07:04:00Z");
    expect(e.quellen).toEqual(["fahrplan", "echtzeit"]);
  });
});

describe("zusammenfuehren", () => {
  it("sortiert über Mitternacht chronologisch und entfernt Doppelungen", () => {
    const a = ereignisAus(stopTime({ zeit: "2026-12-07T23:12:00Z", linie: "N1" }), "abfahrt", steig, jetzt)!; // 00:12 Ortszeit Folgetag
    const b = ereignisAus(stopTime({ zeit: "2026-12-07T22:59:00Z", linie: "N1" }), "abfahrt", steig, jetzt)!; // 23:59 Ortszeit
    const erg = zusammenfuehren([a, b, { ...b }]);
    expect(erg.map((e) => e.zeit.geplant)).toEqual(["2026-12-07T22:59:00Z", "2026-12-07T23:12:00Z"]);
  });
});

describe("fahrtAus", () => {
  it("Halte in Reihenfolge, Start ohne Ankunft, Ende ohne Abfahrt, entfallender Zwischenhalt", () => {
    const f = fahrtAus(FAHRT, steig, jetzt);
    expect(f.halte.map((h) => h.halt.name)).toEqual(["Testhausen Bahnhof", "Mitteldorf", "Beispielstadt Hbf"]);
    expect(f.halte[0]!.ankunft).toBeNull();
    expect(f.halte[2]!.abfahrt).toBeNull();
    expect(f.halte[1]!.haltEntfaellt).toBe(true);
    expect(f.ausfall).toBe(false);
    expect(f.verkehrsmittel).toBe("fernzug");
    expect(f.verlauf.herkunft).toBe("geroutet");
  });

  it("wenige Geometriepunkte -> schematischer Verlauf", () => {
    const f = fahrtAus({ ...FAHRT, legGeometry: { ...FAHRT.legGeometry, length: 3 } }, steig, jetzt);
    expect(f.verlauf.herkunft).toBe("schematisch");
  });
});

describe("jeRichtungBegrenzen", () => {
  it("behält je Halt/Linie/Richtung die nächsten n, andere Linien bleiben", () => {
    const takt = ["07:00", "07:05", "07:10", "07:15", "07:20"].map((t) => ereignisAus(stopTime({ zeit: `2026-12-07T${t}:00Z`, linie: "M2" }), "abfahrt", steig, jetzt)!);
    const selten = ereignisAus(stopTime({ zeit: "2026-12-07T07:25:00Z", linie: "RE10" }), "abfahrt", steig, jetzt)!;
    const erg = jeRichtungBegrenzen(zusammenfuehren([...takt, selten]), 3);
    expect(erg.map((e) => `${e.linie} ${e.zeit.geplant.slice(11, 16)}`)).toEqual(["M2 07:00", "M2 07:05", "M2 07:10", "RE10 07:25"]);
  });
});

describe("nurEigeneStation", () => {
  const e = (id: string) => ({ halt: { id } });
  const alle = ["de_de:14713:13000~H", "de_de:14713:8010205", "de_de:14713:8098205", "de_de:14713:10811~H", "de_de:14713:10811_G", "de_de:14713:8010205_G"].map(e);
  it("Bahnhofstafel zeigt nur die eigene Station samt Steigen und Ersatzhalt", () => {
    expect(nurEigeneStation("de_de:14713:13000~H", alle).map((x) => x.halt.id)).toEqual(["de_de:14713:13000~H"]);
    expect(nurEigeneStation("de_de:14713:8010205", alle).map((x) => x.halt.id)).toEqual(["de_de:14713:8010205", "de_de:14713:8010205_G"]);
    expect(nurEigeneStation("de_de:14713:8098205", alle).map((x) => x.halt.id)).toEqual(["de_de:14713:8098205"]);
    expect(stationsKern("de_de:14713:10811::05_G")).toBe("de_de:14713:10811");
  });
  it("ohne Treffer bleibt die Liste vollständig", () => {
    expect(nurEigeneStation("de_000001045001", alle)).toHaveLength(alle.length);
  });
});
