import { afterEach, describe, expect, it, vi } from "vitest";
import type { Ereignis } from "@radar/contracts";
import { abgleichen, DbfClient, dbfHinweise, dbfStationsName, dbfLinie, ersatzverkehrHinweise, eigeneLinie, hhmmZuDatum, type DbfAbfahrt } from "./dbf.ts";

function ereignis(linie: string, geplantUtc: string, vm: Ereignis["verkehrsmittel"] = "regionalzug"): Ereignis {
  return {
    fahrtId: `${linie}-${geplantUtc}`, art: "abfahrt", halt: { id: "de_S2", name: "Testhausen Bahnhof", steig: null, steigGeplant: null },
    linie, verkehrsmittel: vm, richtung: "Beispielstadt Hbf", betreiber: "Testbahn",
    zeit: { geplant: geplantUtc, erwartet: null, typ: "soll", quelle: "fahrplan", beobachtetUm: null, gueltigBis: null },
    ausfall: false, haltEntfaellt: false, quellen: ["fahrplan"],
  };
}
function dbf(train: string, hhmm: string, p: Partial<DbfAbfahrt> = {}): DbfAbfahrt {
  return {
    train, destination: "Beispielstadt Hbf", scheduledDeparture: hhmm, scheduledArrival: null, delayDeparture: 0, delayArrival: null,
    platform: "2", scheduledPlatform: "1", isCancelled: 0, ...p,
  };
}
const abruf = new Date("2026-12-07T06:58:00Z");

describe("Liniennamen", () => {
  it.each([
    ["RE RE10", { gattung: "RE", linie: "RE10" }],
    ["S S1", { gattung: "S", linie: "S1" }],
    ["ICE 1611", { gattung: "ICE", linie: null }],
    ["Bus RE10", { gattung: "Bus", linie: "RE10" }],
    ["ABR RB25", { gattung: "RB", linie: "RB25" }], // Betreiberkürzel statt Gattung
    ["EB RB76", { gattung: "RB", linie: "RB76" }],
  ])("DBF %s", (train, erwartet) => expect(dbfLinie(dbf(train, "08:00"))).toEqual(erwartet));
  it.each([
    ["RE10", { gattung: "RE", linie: "RE10" }],
    ["S 6", { gattung: "S", linie: "S6" }],
    ["ICE 28", { gattung: "ICE", linie: null }],
  ])("eigen %s", (l, erwartet) => expect(eigeneLinie(l)).toEqual(erwartet));
});

describe("hhmmZuDatum", () => {
  it("Winterzeit, nächstgelegener Tag", () => {
    expect(hhmmZuDatum("08:00", new Date("2026-12-07T06:58:00Z")).toISOString()).toBe("2026-12-07T07:00:00.000Z");
  });
  it("kurz vor Mitternacht: 00:12 gehört zum Folgetag", () => {
    expect(hhmmZuDatum("00:12", new Date("2026-12-07T22:55:00Z")).toISOString()).toBe("2026-12-07T23:12:00.000Z");
  });
  it("Sommerzeit nach der Umstellung", () => {
    expect(hhmmZuDatum("08:00", new Date("2027-03-28T05:30:00Z")).toISOString()).toBe("2027-03-28T06:00:00.000Z");
  });
});

describe("abgleichen", () => {
  it("eindeutige Zuordnung: Prognose, Gleis, Quelle dbf", () => {
    const r = abgleichen([ereignis("RE10", "2026-12-07T07:00:00Z")], [dbf("RE RE10", "08:00", { delayDeparture: 5 })], abruf);
    const e = r.ereignisse[0]!;
    expect(r.zugeordnet).toBe(1);
    expect(e.zeit).toMatchObject({ erwartet: "2026-12-07T07:05:00.000Z", typ: "prognose", quelle: "dbf", beobachtetUm: abruf.toISOString() });
    expect(e.halt.steig).toBe("2");
    expect(e.halt.steigGeplant).toBe("1");
    expect(e.quellen).toEqual(["fahrplan", "dbf"]);
  });

  it("Betreiberkürzel im DBF-Namen (ABR RE16) wird zugeordnet", () => {
    const r = abgleichen([ereignis("RE16", "2026-12-07T07:00:00Z")], [dbf("ABR RE16", "08:00", { delayDeparture: 7 })], abruf);
    expect(r.zugeordnet).toBe(1);
    expect(r.ereignisse[0]!.zeit.erwartet).toBe("2026-12-07T07:07:00.000Z");
  });

  it("Fernverkehr über Gattung + Zeit (DBF kennt Zugnummer, Fahrplan nur Linie)", () => {
    const r = abgleichen([ereignis("ICE 28", "2026-12-07T07:00:00Z", "fernzug")], [dbf("ICE 1611", "08:00", { isCancelled: 1 })], abruf);
    expect(r.ereignisse[0]!.ausfall).toBe(true);
  });

  it("mehrdeutig (zwei gleiche Linien zur gleichen Minute) bleibt unverändert", () => {
    const eig = [ereignis("RE10", "2026-12-07T07:00:00Z"), { ...ereignis("RE10", "2026-12-07T07:00:00Z"), fahrtId: "x" }];
    const r = abgleichen(eig, [dbf("RE RE10", "08:00", { delayDeparture: 5 })], abruf);
    expect(r.zugeordnet).toBe(0);
    expect(r.mehrdeutig).toBe(2);
    expect(r.ereignisse.every((e) => e.zeit.typ === "soll")).toBe(true);
  });

  it("Ersatzbus und fehlende Echtzeit werden nicht übernommen", () => {
    const r = abgleichen(
      [ereignis("RE10", "2026-12-07T07:00:00Z"), ereignis("S6", "2026-12-07T07:10:00Z", "s_bahn")],
      [dbf("Bus RE10", "08:00", { delayDeparture: 9 }), dbf("S S6", "08:10", { missingRealtime: true, delayDeparture: null })],
      abruf,
    );
    expect(r.ereignisse[0]!.zeit.typ).toBe("soll");
    expect(r.ereignisse[1]!.zeit.typ).toBe("soll");     // keine Prognose
    expect(r.ereignisse[1]!.quellen).toContain("dbf");  // Gleis darf trotzdem übernommen werden
  });

  it("Busse und Trams werden nie mit DBF abgeglichen", () => {
    const r = abgleichen([ereignis("RE10", "2026-12-07T07:00:00Z", "bus")], [dbf("RE RE10", "08:00", { delayDeparture: 5 })], abruf);
    expect(r.zugeordnet).toBe(0);
  });
});

describe("Abgleich mit 1 min Abweichung und Stationsnamen", () => {
  it("±1 min wird nur bei eindeutigen Kandidaten übernommen", () => {
    const r = abgleichen([ereignis("S5", "2026-12-07T08:14:00Z", "s_bahn")], [dbf("S S5", "09:13", { delayDeparture: 2 })], abruf);
    expect(r.zugeordnet).toBe(1);
    expect(r.ereignisse[0]!.zeit.erwartet).toBe("2026-12-07T08:16:00.000Z");
    // zwei DBF-Kandidaten (09:13 und 09:15) -> keine Zuordnung
    const z = abgleichen([ereignis("S5", "2026-12-07T08:14:00Z", "s_bahn")], [dbf("S S5", "09:13"), dbf("S S5", "09:15")], abruf);
    expect(z.zugeordnet).toBe(0);
    // 2 min Abstand -> keine Zuordnung
    expect(abgleichen([ereignis("S5", "2026-12-07T08:14:00Z", "s_bahn")], [dbf("S S5", "09:12")], abruf).zugeordnet).toBe(0);
    // exakter Treffer hat Vorrang und wird nicht doppelt vergeben
    const ex = abgleichen([ereignis("S5", "2026-12-07T08:14:00Z", "s_bahn"), ereignis("S5", "2026-12-07T08:15:00Z", "s_bahn")], [dbf("S S5", "09:14")], abruf);
    expect(ex.zugeordnet).toBe(1);
    expect(ex.ereignisse[1]!.quellen).toEqual(["fahrplan"]);
  });
  it.each([
    ["Leipzig Central Station (FlixTrain)", "Leipzig Hbf"],
    ["S+U Berlin Hauptbahnhof", "Berlin Hbf"],
    ["S Spandau Bhf", "Spandau"],
    ["Halle (Saale) Hbf", "Halle (Saale) Hbf"],
    ["Weißenfels", "Weißenfels"],
  ])("%s -> %s", (a, b) => { expect(dbfStationsName(a)).toBe(b); });
});

describe("offizielle Hinweise (DBF/IRIS)", () => {
  it("Gründe und Qualitätsmeldungen ohne Dubletten, neueste zuerst, Zeit in UTC (MEZ)", () => {
    const h = dbfHinweise(dbf("S S1", "08:00", { messages: {
      delay: [{ text: "Verspätetes Personal aus vorheriger Fahrt", timestamp: "2026-12-05T08:16:00" }, { text: "Verspätetes Personal aus vorheriger Fahrt", timestamp: "2026-12-05T08:16:00" }],
      qos: [{ text: "Ersatzzug mit eingeschränktem Platzangebot", timestamp: "2026-12-05T07:10:00" }, { text: " ", timestamp: null }],
    } }));
    expect(h).toEqual([
      { text: "Verspätetes Personal aus vorheriger Fahrt", art: "grund", quelle: "dbf", um: "2026-12-05T07:16:00.000Z" },
      { text: "Ersatzzug mit eingeschränktem Platzangebot", art: "qualitaet", quelle: "dbf", um: "2026-12-05T06:10:00.000Z" },
    ]);
  });
  it("abgleichen übernimmt Hinweise nur bei sicherer Zuordnung", () => {
    const m = { delay: [{ text: "Bauarbeiten", timestamp: "2026-12-07T06:41:00" }] };
    const ok = abgleichen([ereignis("RE10", "2026-12-07T07:00:00Z")], [dbf("RE RE10", "08:00", { messages: m })], abruf);
    expect(ok.ereignisse[0]!.hinweise?.[0]).toMatchObject({ text: "Bauarbeiten", art: "grund" });
    const zweideutig = abgleichen([ereignis("RE10", "2026-12-07T07:00:00Z")], [dbf("RE RE10", "08:00", { messages: m }), dbf("RE RE10", "08:00", { messages: m })], abruf);
    expect(zweideutig.ereignisse[0]!.hinweise).toBeUndefined();
  });
  it("Ersatzverkehr: Bus mit Zuglinie wird Bahnhofshinweis, normale Busse nicht", () => {
    const h = ersatzverkehrHinweise([
      dbf("Bus RE10", "08:00", { destination: "Cottbus Hbf", messages: { delay: [{ text: "Bauarbeiten" }] } }),
      dbf("Bus RE10", "09:00", { destination: "Cottbus Hbf" }),
      dbf("Bus 89", "08:05"),
      dbf("RE RE13", "08:10"),
    ]);
    expect(h).toEqual([{ text: "RE10: Ersatzverkehr mit Bus (Richtung Cottbus Hbf) – Bauarbeiten", art: "ersatzverkehr", quelle: "dbf", um: null }]);
  });
});

describe("DbfClient", () => {
  afterEach(() => vi.unstubAllGlobals());
  const ok = () => new Response(JSON.stringify({ departures: [dbf("RE RE10", "08:00")] }), { headers: { "content-type": "application/json" } });

  it("nicht konfiguriert: keine Anfrage, expliziter Status", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const c = new DbfClient(null);
    expect((await c.abfahrten("X")).abfahrten).toBeNull();
    expect(f).not.toHaveBeenCalled();
    expect(c.status().zustand).toBe("nicht_konfiguriert");
  });

  it("bündelt gleichzeitige Anfragen und cacht 60 s je Station", async () => {
    const f = vi.fn(async () => ok()); vi.stubGlobal("fetch", f);
    const c = new DbfClient("https://dbf.example.invalid");
    await Promise.all([c.abfahrten("A"), c.abfahrten("A"), c.abfahrten("A")]);
    await c.abfahrten("A");
    expect(f).toHaveBeenCalledTimes(1);
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe("https://dbf.example.invalid/A?version=3&limit=60");
  });

  it("Fehler-JSON (HAFAS-Fall) -> ausgefallen, kein Wiederholungssturm", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ api_version: "2.04", error: "malformed JSON string" }), { status: 500, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", f);
    const c = new DbfClient("https://dbf.example.invalid");
    expect((await c.abfahrten("B")).abfahrten).toBeNull();
    await c.abfahrten("B");
    expect(f).toHaveBeenCalledTimes(1);
    expect(c.status().zustand).toBe("ok"); // ein Fehlschlag kann an der Station liegen
    await c.abfahrten("B2");
    expect(c.status().zustand).toBe("ausgefallen");
  });

  it("mehrdeutiger Stationsname ist kein Ausfall", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ api_version: "2.04", error: "Ambiguous station name" }), { status: 300, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", f);
    const c = new DbfClient("https://dbf.example.invalid");
    expect((await c.abfahrten("Mehrdeutig")).abfahrten).toBeNull();
    await c.abfahrten("Mehrdeutig");
    expect(f).toHaveBeenCalledTimes(1);
    expect(c.status().zustand).toBe("ok");
  });

  it("Budget je Minute und Retry-After", async () => {
    const f = vi.fn(async () => new Response("", { status: 429, headers: { "retry-after": "300" } }));
    vi.stubGlobal("fetch", f);
    const c = new DbfClient("https://dbf.example.invalid", { mindestAbstandSek: 60, budgetProMinute: 2, timeoutMs: 1000 });
    await c.abfahrten("C1");
    await c.abfahrten("C2"); // gesperrt durch Retry-After
    expect(f).toHaveBeenCalledTimes(1);
  });
});
