import { describe, expect, it } from "vitest";
import { auswerten, kollektion, plusTage, tagBerlin, tageVereinen, vergabePruefen, wochenende, type Kollektion, type KollektionStand, type Tagebuch } from "./kollektionen.ts";

const oster = kollektion("osterfahrt")!;
const frueh = kollektion("fruehschicht")!;
const nacht = kollektion("nachtzug")!;

/** Spielt die Etappen durch wie die App: fällige Etappe vergeben, dann neu auswerten. */
function durchspielen(k: Kollektion, buch: Tagebuch, heute: string): KollektionStand {
  const st: KollektionStand = { start: null, vergeben: [] };
  for (let i = 0; i < 3; i++) {
    const a = auswerten(k, buch, st, heute);
    if (!a.faellig) break;
    expect(vergabePruefen(k, a.faellig.etappe, a.start!, a.faellig.tag, a.faellig.etappe ? { start: a.start!, tag: st.vergeben[a.faellig.etappe - 1]! } : null, heute)).toBeNull();
    st.start = a.start; st.vergeben[a.faellig.etappe] = a.faellig.tag;
  }
  return st;
}
const fahrt = (id: string, extra: Partial<Tagebuch[string]> = {}) => ({ f: [id], h: [`H-${id}`], z: [`Z-${id}`], l: ["S1|DB|sbahn"], v: ["sbahn"], ...extra });

describe("Kalender", () => {
  it("Tage in Europe/Berlin, auch über Zeitumstellung und Jahreswechsel", () => {
    expect(tagBerlin(new Date("2027-03-27T23:30:00Z"))).toBe("2027-03-28"); // Sommerzeit-Nacht
    expect(tagBerlin(new Date("2027-10-30T22:30:00Z"))).toBe("2027-10-31");
    expect(tagBerlin(new Date("2027-12-31T23:30:00Z"))).toBe("2028-01-01");
    expect(plusTage("2027-03-27", 2)).toBe("2027-03-29");
    expect(plusTage("2027-12-31", 1)).toBe("2028-01-01");
    expect(plusTage("2027-02-28", 1)).toBe("2027-03-01");
  });
  it("Wochenende über den Samstag", () => {
    expect(wochenende("2027-04-03")).toBe("2027-04-03");
    expect(wochenende("2027-04-04")).toBe("2027-04-03");
    expect(wochenende("2027-04-05")).toBeNull();
  });
});

describe("Etappen", () => {
  it("100 Fahrten an zwei Tagen: höchstens Etappe 1, kein Sofortfinale", () => {
    const buch: Tagebuch = {
      "2027-03-02": { ...fahrt("a"), f: Array.from({ length: 50 }, (_, i) => `a${i}`), l: ["S1|DB|sbahn", "S2|DB|sbahn", "RE1|DB|regio"], v: ["sbahn", "regio"] },
      "2027-03-03": { ...fahrt("b"), f: Array.from({ length: 50 }, (_, i) => `b${i}`), t: 1, s: 1 },
    };
    const st = durchspielen(nacht, buch, "2027-03-05");
    expect(st.vergeben.filter(Boolean)).toHaveLength(1);
  });

  it("Drei Sonntage: Finale am dritten Sonntag (Osterfahrt)", () => {
    const buch: Tagebuch = {
      "2027-04-04": { p: ["A>B"], g: ["B>A"], d: ["A>B|09:10"], ...fahrt("s1") },
      "2027-04-11": { t: 1, p: ["B>A"], g: ["A>B"], ...fahrt("s2") },
      "2027-04-18": fahrt("s3"),
    };
    const st = durchspielen(oster, buch, "2027-04-18");
    expect(st).toEqual({ start: "2027-04-04", vergeben: ["2027-04-04", "2027-04-11", "2027-04-18"] });
  });

  it("Drei Planungstage ohne Standort: Abschluss über die Planungsalternative", () => {
    const plan = (s: string) => ({ p: [s], g: ["x"], d: [`${s}|08:00`] });
    const buch: Tagebuch = { "2027-01-04": plan("A>B"), "2027-01-11": { ...plan("A>B"), d: ["A>B|08:00", "A>B|08:30"] }, "2027-01-18": plan("C>D") };
    const st = durchspielen(frueh, buch, "2027-01-18");
    expect(st.vergeben).toEqual(["2027-01-04", "2027-01-11", "2027-01-18"]);
  });

  it("Mindestens 14 Tage und drei aktive Tage, nächste Etappe frühestens am Folgetag", () => {
    const buch: Tagebuch = {};
    for (let i = 0; i < 30; i++) buch[plusTage("2027-01-01", i)] = { p: ["A>B"], g: ["B>A"], d: [`A>B|0${i % 2}:00`], t: 1 };
    const st = durchspielen(frueh, buch, "2027-01-30");
    expect(st.vergeben).toEqual(["2027-01-01", "2027-01-08", "2027-01-15"]);
  });

  it("Verspätete Etappe 2 am Tag 20, Fortschritt ohne Verfall", () => {
    const buch: Tagebuch = { "2027-01-05": { p: ["A>B"], g: ["B>A"], d: ["A>B|1"] }, "2027-01-25": { t: 1, d: ["A>B|1", "A>B|2"] } };
    const st = durchspielen(frueh, buch, "2027-01-26");
    expect(st.vergeben).toEqual(["2027-01-05", "2027-01-25"]);
    const a = auswerten(frueh, buch, st, "2027-01-26");
    expect(a.offenAb).toBe("2027-01-26");
    expect(a.status).toBe("laeuft");
  });

  it("Saisonstart 25. April: spielbar bis einschließlich 8. Juni, danach Pause", () => {
    const buch: Tagebuch = { "2027-04-25": { p: ["A>B"], d: ["A>B|1"], g: ["B>A"] } };
    const a = auswerten(oster, buch, { start: null, vergeben: [] }, "2027-04-25");
    expect(a.letzterTag).toBe("2027-06-08");
    const st = { start: "2027-04-25", vergeben: ["2027-04-25"] };
    expect(auswerten(oster, buch, st, "2027-06-09").status).toBe("pausiert");
    expect(vergabePruefen(oster, 1, "2027-04-25", "2027-06-09", { start: "2027-04-25", tag: "2027-04-25" }, "2027-06-09")).toMatch(/Saisonfenster/);
    expect(vergabePruefen(oster, 1, "2027-04-25", "2027-06-08", { start: "2027-04-25", tag: "2027-04-25" }, "2027-06-09")).toBeNull();
  });

  it("Kein Osterstart ab 1. Mai, Dezemberstart darf bis Februar reichen", () => {
    expect(auswerten(oster, { "2027-05-01": { p: ["A>B"], d: ["A>B|1"] } }, { start: null, vergeben: [] }, "2027-05-02").status).toBe("vorbei");
    const winter = kollektion("winterdorf")!;
    expect(auswerten(winter, { "2027-12-31": { p: ["A>B"], d: ["A>B|1"] } }, { start: null, vergeben: [] }, "2027-12-31").letzterTag).toBe("2028-02-13");
  });

  it("Gleicher Bahnhof über zwei Gleise zählt einmal; doppelte Ereignisse bringen nichts", () => {
    const a: Tagebuch = { "2027-03-02": { h: ["Leipzig Hbf@51.3455,12.3821"], f: ["r1"] } };
    const b = tageVereinen(a, { "2027-03-02": { h: ["Leipzig Hbf@51.3455,12.3821"], f: ["r1"] } });
    expect(b["2027-03-02"]!.h).toHaveLength(1);
    expect(tageVereinen(tageVereinen(a, b), a)).toEqual(b);
  });

  it("Vor Veröffentlichung angekündigt; frühere Daten starten nichts", () => {
    expect(auswerten(frueh, {}, { start: null, vergeben: [] }, "2026-12-30").status).toBe("angekuendigt");
    expect(auswerten(frueh, { "2026-12-30": fahrt("x") }, { start: null, vergeben: [] }, "2027-01-02").status).toBe("bereit");
  });

  it("Server lehnt falsche Reihenfolge und zu frühe Etappen ab", () => {
    expect(vergabePruefen(frueh, 1, "2027-01-04", "2027-01-08", { start: "2027-01-04", tag: "2027-01-04" }, "2027-01-20")).toMatch(/nicht offen/);
    expect(vergabePruefen(frueh, 2, "2027-01-04", "2027-01-18", null, "2027-01-20")).toMatch(/fehlt/);
    expect(vergabePruefen(frueh, 1, "2027-01-04", "2027-01-11", { start: "2027-01-04", tag: "2027-01-11" }, "2027-01-20")).toMatch(/Folgetag|Tag nach/);
    expect(vergabePruefen(frueh, 0, "2027-01-04", "2027-01-21", null, "2027-01-20")).toMatch(/Zeitraum/);
  });
});
