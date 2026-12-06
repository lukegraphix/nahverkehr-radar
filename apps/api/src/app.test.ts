import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import type { BoardAntwort, FahrtDetail, Halt, NearbyAntwort, StatusAntwort } from "@radar/contracts";
import { buildApp, zelle } from "./app.ts";
import { DbfClient } from "./dbf.ts";
import type { AktiverStand, HalteIndex } from "./halte.ts";
import { RouterFehler, type Motis, type MotisStopTime } from "./motis.ts";
import { FAHRT, stopTime } from "./testdaten.ts";

const STAND: AktiverStand = { name: "test-stand", prefix: "de_", gueltigBis: "2026-12-28", feedQuelle: "synthetisch", feedLizenz: "CC0" };
const HALT: Halt = { id: "de_S2", schluessel: "Testhausen Bahnhof@51.2050,11.9800", name: "Testhausen Bahnhof", lat: 51.205, lon: 11.98, verkehrsmittel: ["regionalzug", "bus"], luftlinieM: 120 };

function app(opts: { stand?: AktiverStand | null; motis?: Partial<Motis>; jetzt?: string; log?: string[] } = {}) {
  const aufrufe: { umkreis: unknown[][] } = { umkreis: [] };
  const halte = {
    aktiverStand: async () => (opts.stand === undefined ? STAND : opts.stand),
    imUmkreis: async (...a: unknown[]) => { aufrufe.umkreis.push(a); return [HALT]; },
    perId: async (_s: AktiverStand, id: string) => (id === "de_S2" ? HALT : null),
    ausSchluessel: async (_s: AktiverStand, k: string) => (k === HALT.schluessel ? HALT : null),
    steigeLaden: async () => {},
    steigeVon: async () => new Map([["de_S2", [{ id: "de_S2g1", bezeichnung: "1", lat: 51.2051, lon: 11.9801 }]]]),
    steig: () => "1",
  } as unknown as HalteIndex;
  const motis = {
    istGesund: async () => true,
    abfahrten: async (): Promise<MotisStopTime[]> => [
      stopTime({ zeit: "2026-12-07T07:20:00Z", linie: "S6" }),
      stopTime({ zeit: "2026-12-07T07:05:00Z", linie: "250", modus: "BUS" }),
      stopTime({ zeit: "2026-12-07T08:30:00Z", linie: "RE10" }), // außerhalb 30-min-Fenster
    ],
    fahrt: async (id: string) => (id === FAHRT.tripId ? FAHRT : null),
    plan: async () => ({ itineraries: [], direct: [{ startTime: "2026-12-07T07:00:00Z", endTime: "2026-12-07T07:12:00Z", duration: 720, transfers: 0, legs: [{ mode: "WALK", distance: 900 }] }] }),
    orte: async () => [{ type: "STOP", id: "de_S2", name: "Testhausen Bahnhof", lat: 51.2, lon: 11.98, modes: ["BUS"] }],
    fahrzeuge: async () => [],
    gehzeiten: async (_v: unknown, z: unknown[]) => z.map((_, i) => (i === 0 ? 425 : null)),
    gehweg: async () => ({ sek: 610, meter: 780, polyline: "_p~iF~ps|U_ulLnnqC", praezision: 5 }),
    ...opts.motis,
  } as unknown as Motis;
  const a = buildApp({ halte, motis, dbf: new DbfClient(null), logger: Boolean(opts.log), ...(opts.log ? { logStream: new Writable({ write(c, _e, cb) { opts.log!.push(String(c)); cb(); } }) } : {}), jetzt: () => new Date(opts.jetzt ?? "2026-12-07T07:00:00Z") });
  return { a, aufrufe };
}

describe("zelle", () => {
  it("rundet auf ca. 100 m", () => expect(zelle(51.339712, 12.374733)).toEqual({ lat: 51.34, lon: 12.375 }));
});

describe("GET /api/nearby", () => {
  it("liefert Halte und chronologische Ereignisse im Zeitfenster, Position nur gerundet", async () => {
    const { a, aufrufe } = app();
    const r = await a.inject({ url: "/api/nearby?lat=51.205123&lon=11.980456" });
    expect(r.statusCode).toBe(200);
    const b = r.json<NearbyAntwort>();
    expect(b.zelle).toEqual({ lat: 51.205, lon: 11.98, radiusM: 1000 });
    expect(aufrufe.umkreis[0]!.slice(1, 3)).toEqual([51.205, 11.98]); // Index sieht nur die Zelle
    expect(b.ereignisse.map((e) => e.linie)).toEqual(["250", "S6"]);
    expect(b.ereignisse.map((e) => e.verkehrsmittel)).toEqual(["bus", "s_bahn"]);
    expect(b.quellen.map((q) => [q.id, q.zustand])).toEqual([["fahrplan", "ok"], ["router", "ok"], ["echtzeit", "deaktiviert"], ["dbf", "nicht_konfiguriert"]]);
  });

  it("filtert nach Verkehrsmittel", async () => {
    const r = await app().a.inject({ url: "/api/nearby?lat=51.2&lon=11.98&vm=bus" });
    expect(r.json<NearbyAntwort>().ereignisse.map((e) => e.linie)).toEqual(["250"]);
  });

  it.each([
    ["lat=40&lon=11", "außerhalb Deutschlands"],
    ["lat=51.2&lon=11.9&radius=50000", "zu großer Radius"],
    ["lat=51.2&lon=11.9&vm=rakete", "unbekanntes Verkehrsmittel"],
    ["lon=11.9", "fehlende Breite"],
  ])("400 bei %s (%s)", async (q) => {
    const r = await app().a.inject({ url: `/api/nearby?${q}` });
    expect(r.statusCode).toBe(400);
    expect(r.json().code).toBe("ungueltige_anfrage");
  });

  it("Routerausfall: Halte bleiben sichtbar, expliziter Status statt Fehler", async () => {
    const { a } = app({ motis: { abfahrten: async () => { throw new RouterFehler("weg"); }, istGesund: async () => false } });
    const r = await a.inject({ url: "/api/nearby?lat=51.2&lon=11.98" });
    expect(r.statusCode).toBe(200);
    const b = r.json<NearbyAntwort>();
    expect(b.halte).toHaveLength(1);
    expect(b.ereignisse).toEqual([]);
    expect(b.quellen.find((q) => q.id === "router")?.zustand).toBe("ausgefallen");
  });

  it("ohne geladenen Fahrplan 503 mit Status", async () => {
    const r = await app({ stand: null }).a.inject({ url: "/api/nearby?lat=51.2&lon=11.98" });
    expect(r.statusCode).toBe(503);
    expect(r.json().quellen[0]).toMatchObject({ id: "fahrplan", zustand: "ausgefallen" });
  });

  it("Fahrplan läuft bald ab -> eingeschränkt", async () => {
    const r = await app({ jetzt: "2026-12-27T10:00:00Z" }).a.inject({ url: "/api/nearby?lat=51.2&lon=11.98&zeit=2026-12-07T07:00:00Z" });
    expect(r.json<NearbyAntwort>().quellen[0]).toMatchObject({ zustand: "eingeschraenkt", gueltigBis: "2026-12-28" });
  });
});

describe("GET /api/board", () => {
  it("per ID und per stabilem Schlüssel", async () => {
    const { a } = app();
    expect((await a.inject({ url: "/api/board?halt=de_S2" })).json<BoardAntwort>().halt.name).toBe("Testhausen Bahnhof");
    const r = await a.inject({ url: `/api/board?schluessel=${encodeURIComponent(HALT.schluessel)}` });
    expect(r.json<BoardAntwort>().ereignisse.length).toBe(2); // 60-min-Fenster 07:00–08:00, RE10 um 08:30 fällt heraus
  });
  it("404 für unbekannten Halt", async () => {
    expect((await app().a.inject({ url: "/api/board?halt=de_XYZ" })).statusCode).toBe(404);
  });
});

describe("GET /api/trips/:id", () => {
  it("Fahrtverlauf mit Halten und Verlauf", async () => {
    const r = await app().a.inject({ url: `/api/trips/${encodeURIComponent(FAHRT.tripId!)}` });
    expect(r.statusCode).toBe(200);
    const f = r.json<FahrtDetail>();
    expect(f.halte).toHaveLength(3);
    expect(f.verlauf.praezision).toBe(5);
  });
  it("404 und 503", async () => {
    expect((await app().a.inject({ url: "/api/trips/gibtsnicht" })).statusCode).toBe(404);
    const { a } = app({ motis: { fahrt: async () => { throw new RouterFehler("weg"); } } });
    expect((await a.inject({ url: "/api/trips/x" })).statusCode).toBe(503);
  });
});

describe("GET /api/status", () => {
  it("bereit mit Stand und Router", async () => {
    const s = (await app().a.inject({ url: "/api/status" })).json<StatusAntwort>();
    expect([s.bereit, s.datenstand]).toEqual([true, "test-stand"]);
  });
  it("nicht bereit ohne Router", async () => {
    const s = (await app({ motis: { istGesund: async () => false } }).a.inject({ url: "/api/status" })).json<StatusAntwort>();
    expect(s.bereit).toBe(false);
  });
});

describe("Datenschutz", () => {
  it("Logs enthalten Route und Status, aber keine Koordinaten oder Haltewahl", async () => {
    const log: string[] = [];
    const { a } = app({ log });
    await a.inject({ url: "/api/nearby?lat=51.205123&lon=11.980456" });
    await a.inject({ url: `/api/board?schluessel=${encodeURIComponent(HALT.schluessel)}` });
    const text = log.join("");
    expect(text).toContain("/api/nearby");
    expect(text).not.toMatch(/51\.20|11\.98|Testhausen|lat=|schluessel=/);
  });
});

describe("Paket 3: Orte, Reisen, Fahrzeuge", () => {
  it("nearby liefert Steige der Station", async () => {
    const b = (await app().a.inject({ url: "/api/nearby?lat=51.2&lon=11.98" })).json<NearbyAntwort>();
    expect(b.halte[0]!.steige).toEqual([{ id: "de_S2g1", bezeichnung: "1", lat: 51.2051, lon: 11.9801 }]);
  });
  it("orte: Validierung und Ergebnis", async () => {
    const { a } = app();
    expect((await a.inject({ url: "/api/orte?q=a" })).statusCode).toBe(400);
    const r = await a.inject({ url: "/api/orte?q=Testhausen&lat=51.2&lon=11.98" });
    expect(r.json().orte[0]).toMatchObject({ typ: "halt", haltId: "de_S2", verkehrsmittel: ["bus"] });
  });
  it("reisen: Start/Ziel nur im Body, Validierung, Fußweg", async () => {
    const { a } = app();
    expect((await a.inject({ method: "GET", url: "/api/reisen/suche" })).statusCode).toBe(404);
    const bad = await a.inject({ method: "POST", url: "/api/reisen/suche", payload: { von: { lat: 10, lon: 10 }, nach: { haltId: "de_S2" } } });
    expect(bad.statusCode).toBe(400);
    const fremd = await a.inject({ method: "POST", url: "/api/reisen/suche", payload: { von: { haltId: "xx_1" }, nach: { haltId: "de_S2" } } });
    expect(fremd.statusCode).toBe(400);
    const ok = await a.inject({ method: "POST", url: "/api/reisen/suche", payload: { von: { lat: 51.2, lon: 11.97 }, nach: { haltId: "de_S2" } } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().fussweg).toEqual({ dauerMin: 12, distanzM: 900 });
  });
  it("gehweg (0040): echter Fußweg mit Verlauf und Gehzeiten zu Alternativen, Grenzen", async () => {
    const { a } = app();
    const r = await a.inject({ method: "POST", url: "/api/gehweg", payload: { von: { lat: 51.2, lon: 11.97 }, nach: { lat: 51.205, lon: 11.98 }, vergleich: [{ lat: 51.21, lon: 11.99 }, { lat: 51.22, lon: 11.99 }] } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ weg: { gehMin: 11, distanzM: 780, praezision: 5 }, vergleich: [8, null] });
    expect(r.headers["cache-control"]).toBe("no-store");
    expect((await a.inject({ method: "POST", url: "/api/gehweg", payload: { von: { lat: 51.2, lon: 11.97 }, nach: { lat: 51.4, lon: 11.97 } } })).statusCode).toBe(400); // > 3,5 km
    expect((await a.inject({ method: "POST", url: "/api/gehweg", payload: { von: { lat: 51.2, lon: 11.97 }, nach: { lat: 51.2, lon: 11.97 }, vergleich: Array.from({ length: 9 }, () => ({ lat: 51.2, lon: 11.97 })) } })).statusCode).toBe(400);
    const { a: b } = app({ motis: { gehweg: async () => { throw new RouterFehler("weg"); } } });
    expect((await b.inject({ method: "POST", url: "/api/gehweg", payload: { von: { lat: 51.2, lon: 11.97 }, nach: { lat: 51.205, lon: 11.98 } } })).statusCode).toBe(503);
  });
  it("fahrzeuge: zu große Fläche abgelehnt, sonst Fahrplanposition", async () => {
    const { a } = app();
    expect((await a.inject({ url: "/api/fahrzeuge?bbox=50,10,52,13&zoom=12" })).statusCode).toBe(400);
    const r = await a.inject({ url: "/api/fahrzeuge?bbox=51.19,11.95,51.21,11.99&zoom=14" });
    expect(r.json()).toMatchObject({ art: "fahrplanposition", abschnitte: [] });
  });
});

describe("Paket 4: Fußwege und Erinnerungen", () => {
  it("fusswege: genaue Position nur im Body, Minuten aufgerundet, unerreichbar = null", async () => {
    const { a } = app();
    const r = await a.inject({ method: "POST", url: "/api/fusswege", payload: { von: { lat: 51.2, lon: 11.97 }, halte: ["de_S2"] } });
    expect(r.json().wege).toEqual([{ haltId: "de_S2", gehMin: 8 }]);
    expect((await a.inject({ method: "POST", url: "/api/fusswege", payload: { von: { lat: 1, lon: 1 }, halte: ["de_S2"] } })).statusCode).toBe(400);
  });
  it("ohne VAPID-Schlüssel: Push inaktiv, Anlegen 503", async () => {
    const { a } = app();
    expect((await a.inject({ url: "/api/push/schluessel" })).json()).toMatchObject({ aktiv: false, schluessel: null });
    expect((await a.inject({ method: "POST", url: "/api/wachen", payload: {} })).statusCode).toBe(503);
  });
  it("Lesen/Ändern/Löschen nur mit Token und gültiger ID", async () => {
    const { a } = app();
    expect((await a.inject({ url: "/api/wachen/123" })).statusCode).toBe(404);
    expect((await a.inject({ method: "DELETE", url: "/api/wachen/2b1c6a8e-0f4e-4a43-9a5b-7f4f3e1d9c21" })).statusCode).toBe(404);
  });
});

import { z as zz } from "zod";
import { pruefText } from "./app.ts";
describe("pruefText (deutsche Meldungen statt zod-Englisch)", () => {
  const Q = zz.object({ lat: zz.number().max(55.5), lon: zz.number().max(15.5), radius: zz.number().max(2000) });
  it("Koordinaten außerhalb -> Hinweis auf Deutschland", () => {
    expect(pruefText(Q.safeParse({ lat: 52, lon: 18.9, radius: 500 }).error!)).toMatch(/außerhalb Deutschlands/);
  });
  it("andere Felder -> deutscher Feldname", () => {
    expect(pruefText(Q.safeParse({ lat: 52, lon: 12, radius: 9000 }).error!)).toBe("Ungültige Angabe: Umkreis.");
  });
});
