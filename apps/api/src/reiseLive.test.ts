/**
 * Szenario aus dem Alltag: Weißenfels → Halle (Saale) Hbf mit dem RB, dort 10 min Umstieg in den ICE nach
 * München. Der RB wird am Bahnsteig minütlich später und wieder früher, kommt mit +7 in Halle an (3 min Umstieg),
 * der ICE hat dann selbst +10. Unterwegs kommt in Nürnberg eine Signalstörung dazu. Variante: der ICE fällt aus und
 * ein Ersatz-ICE steht auf der Tafel.
 */
import { describe, expect, it } from "vitest";
import type { Abschnitt, Ereignis, Reise } from "@radar/contracts";
import { reiseAktualisieren, type TafelLage } from "./reiseLive.ts";
import { Verspaetungen } from "./verspaetungen.ts";
import type { DbfAbfahrt } from "./dbf.ts";

const U = (hhmm: string) => `2026-12-14T${hhmm}:00.000Z`; // UTC; Berlin = UTC+1
const B = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `2026-12-14T${String(h! + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`; }; // DBF (Berlin)
const T = (hhmm: string) => Date.parse(U(hhmm));
const zw = (hhmm: string) => ({ geplant: U(hhmm), erwartet: null, typ: "soll" as const, quelle: "fahrplan" as const, beobachtetUm: null, gueltigBis: null });
const halt = (id: string, name: string, hhmm: string) => ({ haltId: id, name, lat: 51, lon: 12, steig: "1", zeit: zw(hhmm) });

const RB: Abschnitt = { art: "fahrt", fahrtId: "rb", linie: "RB25", verkehrsmittel: "regionalzug", richtung: "Halle (Saale) Hbf", betreiber: "Abellio",
  einstieg: halt("de_wsf", "Weißenfels", "09:00"), ausstieg: halt("de_hal", "Halle (Saale) Hbf", "09:40"),
  zwischenhalte: [{ name: "Merseburg Hbf", lat: 0, lon: 0, zeit: U("09:25"), haltId: "de_mer", abfahrt: U("09:26") }], ausfall: false, verlauf: { polyline: "", praezision: 5, herkunft: "geroutet" } };
const ICE: Abschnitt = { art: "fahrt", fahrtId: "ice", linie: "ICE 1601", verkehrsmittel: "fernzug", richtung: "München Hbf", betreiber: "DB Fernverkehr",
  einstieg: halt("de_hal", "Halle (Saale) Hbf", "09:50"), ausstieg: halt("de_muc", "München Hbf", "13:00"),
  zwischenhalte: [{ name: "Erfurt Hbf", lat: 0, lon: 0, zeit: U("10:25"), haltId: "de_erf", abfahrt: U("10:27") },
    { name: "Nürnberg Hbf", lat: 0, lon: 0, zeit: U("11:40"), haltId: "de_nue", abfahrt: U("11:43") }], ausfall: false, verlauf: { polyline: "", praezision: 5, herkunft: "geroutet" } };
const REISE: Reise = { id: "r", start: U("09:00"), ende: U("13:00"), dauerMin: 240, umstiege: 1, fussMin: 0, abschnitte: [RB, ICE],
  umstiegsbewertung: [{ nachAbschnitt: 0, zeitMin: 10, fussMin: 0, pufferMin: 10, bewertung: "sicher" }], bewertung: "sicher" };

/** Welt: aktuelle Verspätung/Ausfall/Hinweis je Zug und Bahnhof; die Tafel-Quelle gleicht ab wie die API und füttert den Speicher. */
function welt() {
  const lage = new Map<string, { min: number; ausfall?: boolean; hinweis?: string }>();
  const extra: DbfAbfahrt[] = [];
  const v = new Verspaetungen();
  const plan: Record<string, { fahrtId: string; linie: string; geplant: string; vm: Ereignis["verkehrsmittel"] }[]> = {
    de_wsf: [{ fahrtId: "rb", linie: "RB25", geplant: "09:00", vm: "regionalzug" }],
    de_mer: [{ fahrtId: "rb", linie: "RB25", geplant: "09:26", vm: "regionalzug" }],
    de_hal: [{ fahrtId: "ice", linie: "ICE 1601", geplant: "09:50", vm: "fernzug" }],
    de_erf: [{ fahrtId: "ice", linie: "ICE 1601", geplant: "10:27", vm: "fernzug" }],
    de_nue: [{ fahrtId: "ice", linie: "ICE 1601", geplant: "11:43", vm: "fernzug" }],
  };
  const abrufe: string[] = [];
  const uhr = { t: 0 };
  const tafel = async (haltId: string): Promise<TafelLage | null> => {
    abrufe.push(haltId);
    const ereignisse: Ereignis[] = (plan[haltId] ?? []).map((p) => {
      const l = lage.get(`${p.fahrtId}@${haltId}`) ?? lage.get(p.fahrtId);
      return { fahrtId: p.fahrtId, art: "abfahrt", halt: { id: haltId, name: haltId, steig: "4", steigGeplant: "4" }, linie: p.linie, verkehrsmittel: p.vm, richtung: "", betreiber: "",
        zeit: l ? { geplant: U(p.geplant), erwartet: new Date(T(p.geplant) + l.min * 60_000).toISOString(), typ: "prognose", quelle: "dbf", beobachtetUm: null, gueltigBis: null } : zw(p.geplant),
        ausfall: Boolean(l?.ausfall), haltEntfaellt: false, quellen: ["fahrplan", "dbf"], ...(l?.hinweis ? { hinweise: [{ text: l.hinweis, art: "grund" as const, quelle: "dbf" as const, um: null }] } : {}) };
    });
    v.ausEreignissen(ereignisse, uhr.t);
    const roh: DbfAbfahrt[] = [...(plan[haltId] ?? []).map((p) => ({ train: p.linie, destination: "München Hbf", scheduledDeparture: B(p.geplant), scheduledArrival: null,
      delayDeparture: lage.get(p.fahrtId)?.min ?? 0, delayArrival: null, platform: "4", scheduledPlatform: "4", isCancelled: lage.get(p.fahrtId)?.ausfall ? 1 : 0,
      route: [{ name: "Erfurt Hbf" }, { name: "Nürnberg Hbf" }, { name: "München Hbf" }] })), ...(haltId === "de_hal" ? extra : [])];
    return { ereignisse, roh };
  };
  return { lage, extra, v, tafel, abrufe, uhr };
}
const umstieg = (r: Reise) => r.umstiegsbewertung[0]!;
const fahrt = (r: Reise, i: number) => r.abschnitte[i] as Extract<Abschnitt, { art: "fahrt" }>;
const hm = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 3_600_000).toISOString().slice(11, 16) : null); // Berliner Uhrzeit

describe("Begleitung live: Weißenfels → Halle → München", () => {
  it("RB schwankt am Bahnsteig, kommt mit +7 an, ICE +10 rettet den Umstieg, Signalstörung in Nürnberg verschiebt München", async () => {
    const w = welt();
    let r = REISE;
    // 09:40 Uhr (Berlin) am Bahnsteig in Weißenfels: RB +10, +11, +12, dann wieder +9
    for (const [uhr, min] of [["08:40", 10], ["08:41", 11], ["08:42", 12], ["08:50", 9]] as const) {
      w.lage.set("rb", { min });
      r = await (w.uhr.t = T(uhr), reiseAktualisieren(r, (id) => w.tafel(id), w.v, T(uhr)));
      expect(Math.round((Date.parse(fahrt(r, 0).einstieg.zeit.erwartet!) - T("09:00")) / 60_000)).toBe(min);
    }
    expect(hm(fahrt(r, 0).einstieg.zeit.erwartet)).toBe("10:09");
    expect(hm(fahrt(r, 0).ausstieg.zeit.erwartet)).toBe("10:49"); // Halle nach letzter Beobachtung (+9)
    expect(umstieg(r)).toMatchObject({ zeitMin: 1, bewertung: "gefaehrdet" }); // ICE noch pünktlich: nur 1 min

    // 10:15 Uhr unterwegs: Merseburg meldet +7 → Ankunft Halle 10:47, Umstieg 3 min → knapp
    w.lage.set("rb", { min: 7 });
    r = await (w.uhr.t = T("09:15"), reiseAktualisieren(r, (id) => w.tafel(id), w.v, T("09:15")));
    expect(w.abrufe.at(-2)).toBe("de_mer"); // unterwegs: Tafel des nächsten Halts vor dem Zug
    expect(hm(fahrt(r, 0).ausstieg.zeit.erwartet)).toBe("10:47");
    expect(umstieg(r)).toMatchObject({ zeitMin: 3, pufferMin: 3, bewertung: "knapp" });

    // 10:30 Uhr: Halle zeigt den ICE mit +10 → 13 min Umstieg, sicher
    w.lage.set("ice", { min: 10 });
    r = await (w.uhr.t = T("09:30"), reiseAktualisieren(r, (id) => w.tafel(id), w.v, T("09:30")));
    expect(hm(fahrt(r, 1).einstieg.zeit.erwartet)).toBe("11:00");
    expect(umstieg(r)).toMatchObject({ zeitMin: 13, bewertung: "sicher" });
    expect(r.bewertung).toBe("sicher");
    expect(hm(r.ende)).toBe("14:10");

    // 12:20 Uhr im ICE (Erfurt vorbei): Nürnberg meldet +25 wegen Signalstörung → München 14:25
    w.lage.set("ice", { min: 25, hinweis: "Signalstörung" });
    r = await (w.uhr.t = T("11:20"), reiseAktualisieren(r, (id) => w.tafel(id), w.v, T("11:20")));
    expect(w.abrufe.at(-1)).toBe("de_nue");
    expect(fahrt(r, 1).hinweise?.[0]?.text).toBe("Signalstörung");
    expect(hm(fahrt(r, 1).ausstieg.zeit.erwartet)).toBe("14:25");
    expect(hm(r.ende)).toBe("14:25");
    expect(r.liveStand).toBe(new Date(T("11:20")).toISOString());
  });

  it("ICE fällt aus: Reise nicht erreichbar, Ersatz-ICE aus der Tafel in Halle wird angeboten", async () => {
    const w = welt();
    w.lage.set("ice", { min: 0, ausfall: true, hinweis: "Zug fällt aus" });
    w.extra.push({ train: "ICE 1691", destination: "München Hbf", scheduledDeparture: B("10:05"), scheduledArrival: null, delayDeparture: 3, delayArrival: null,
      platform: "8", scheduledPlatform: "7", isCancelled: 0, route: [{ name: "Erfurt Hbf" }, { name: "München Hbf" }] },
    { train: "ICE 1700", destination: "Berlin Hbf", scheduledDeparture: B("10:00"), scheduledArrival: null, delayDeparture: 0, delayArrival: null,
      platform: "6", scheduledPlatform: "6", isCancelled: 0, route: [{ name: "Berlin Hbf" }] });
    const r = await (w.uhr.t = T("09:30"), reiseAktualisieren(REISE, (id) => w.tafel(id), w.v, T("09:30")));
    expect(fahrt(r, 1).ausfall).toBe(true);
    expect(r.bewertung).toBe("nicht_erreichbar");
    expect(fahrt(r, 1).ersatz).toEqual([{ linie: "ICE 1691", geplant: "2026-12-14T10:05:00.000Z", abfahrt: "2026-12-14T10:08:00.000Z", steig: "8", ziel: "München Hbf" }]);
    expect(fahrt(r, 1).hinweise?.[0]?.text).toBe("Zug fällt aus");
  });

  it("Bus/Tram und vergangene Abschnitte bleiben unverändert, ohne Tafel-Abruf", async () => {
    const w = welt();
    const bus = { ...RB, fahrtId: "bus", verkehrsmittel: "bus" as const, linie: "89" };
    const r = await reiseAktualisieren({ ...REISE, abschnitte: [bus, ICE] }, (id) => w.tafel(id), w.v, T("12:30"));
    expect(r.abschnitte[0]).toBe(bus);
    expect(w.abrufe.every((x) => x !== "de_wsf")).toBe(true);
  });
});
