/** Integrationstest Erinnerungen (API-Seite Wachen + Worker-Wecker) gegen die PostGIS-Testdatenbank. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import { migrieren } from "./db.ts";
import { aufraeumen, faelligeVersenden, liveVersenden, NEUTRALER_TEXT, prognosenAktualisieren, type PushSender } from "./wecker.ts";
import { pushEndpointErlaubt, Wachen } from "../../api/src/wachen.ts";

const URL = process.env.RADAR_TEST_DATABASE_URL;
const ABO = { endpoint: "https://web.push.apple.com/QGtest123", keys: { p256dh: "BPtestschluessel0123456789", auth: "authtest0123" } };
const T = (hhmm: string) => new Date(`2026-12-07T${hhmm}:00Z`);
const eingabe = (ueber: Partial<Parameters<Wachen["anlegen"]>[0]> = {}) => ({
  fahrtId: "f1", haltId: "de_S2", haltName: "Testhausen", linie: "S6",
  abfahrtGeplant: "2026-12-07T07:15:00Z", gehMin: 8, zugangMin: 2, reserveMin: 3, reiseEnde: "2026-12-07T08:00:00Z", abo: ABO, ...ueber,
});

describe("Push-Endpunkte", () => {
  it.each([
    ["https://web.push.apple.com/abc", true], ["https://fcm.googleapis.com/fcm/send/x", true],
    ["https://updates.push.services.mozilla.com/wpush/v2/x", true], ["http://web.push.apple.com/abc", false],
    ["https://evil.example/web.push.apple.com", false], ["https://127.0.0.1/x", false], ["kein-url", false],
  ])("%s -> %s", (u, ok) => expect(pushEndpointErlaubt(u)).toBe(ok));
});

describe.skipIf(!URL)("Erinnerungen (PostGIS)", () => {
  let db: pg.Pool;
  let wachen: Wachen;
  const gesendet: string[] = [];
  const sender: PushSender = async (_abo, nutzlast) => { gesendet.push(nutzlast); return { status: 201 }; };

  beforeAll(async () => {
    db = new pg.Pool({ connectionString: URL });
    await migrieren(db);
    wachen = new Wachen(db, 5);
  });
  beforeEach(async () => { await db.query("DELETE FROM wache"); gesendet.length = 0; });
  afterAll(async () => { await db?.end(); });

  it("legt an: Losgehzeit 08:02 MEZ (ABNAHME), sofort=false; fremder Dienst abgelehnt", async () => {
    const r = await wachen.anlegen(eingabe(), T("06:30"));
    if ("fehler" in r) throw new Error(r.fehler);
    expect(r.status).toMatchObject({ status: "geplant", alarmUm: "2026-12-07T07:02:00.000Z", sofort: false });
    expect(r.token.length).toBeGreaterThan(20);
    const f = await wachen.anlegen(eingabe({ abo: { ...ABO, endpoint: "https://evil.example/x" } }), T("06:30"));
    expect(f).toEqual({ fehler: "Push-Dienst wird nicht unterstützt" });
  });

  it("Losgehzeit schon erreicht -> sofort in der App", async () => {
    const r = await wachen.anlegen(eingabe(), T("07:05"));
    expect("status" in r && r.status.sofort).toBe(true);
  });

  it("versendet genau einmal, auch bei zwei gleichzeitigen Weckern; Text neutral", async () => {
    await wachen.anlegen(eingabe(), T("06:30"));
    const [a, b] = await Promise.all([faelligeVersenden(db, sender, T("07:02")), faelligeVersenden(db, sender, T("07:02"))]);
    expect(a.versendet + b.versendet).toBe(1);
    expect(gesendet).toHaveLength(1);
    expect(JSON.parse(gesendet[0]!)).toMatchObject(NEUTRALER_TEXT);
    expect(gesendet[0]).not.toMatch(/S6|Testhausen/);
    expect((await faelligeVersenden(db, sender, T("07:03"))).versendet).toBe(0);
  });

  it("nicht vor der Zeit, Widerruf verhindert Versand und löscht das Push-Ziel", async () => {
    const r = await wachen.anlegen(eingabe(), T("06:30"));
    if ("fehler" in r) throw new Error(r.fehler);
    expect((await faelligeVersenden(db, sender, T("07:01"))).versendet).toBe(0);
    expect(await wachen.abbrechen(r.status.id, "falsches-token")).toBe(false);
    expect(await wachen.abbrechen(r.status.id, r.token)).toBe(true);
    expect((await faelligeVersenden(db, sender, T("07:03"))).versendet).toBe(0);
    const z = (await db.query("SELECT status, abo_endpoint FROM wache")).rows[0];
    expect(z).toEqual({ status: "abgebrochen", abo_endpoint: null });
  });

  it("neue Gehzeit vom Gerät verschiebt den Alarm", async () => {
    const r = await wachen.anlegen(eingabe(), T("06:30"));
    if ("fehler" in r) throw new Error(r.fehler);
    expect((await wachen.gehzeitAendern(r.status.id, r.token, 12, T("06:40")))?.alarmUm).toBe("2026-12-07T06:58:00.000Z");
  });

  it("offizielle Prognose +5 verschiebt den Alarm nach hinten", async () => {
    await wachen.anlegen(eingabe(), T("06:30"));
    expect(await prognosenAktualisieren(db, async () => "2026-12-07T07:20:00Z", T("06:40"))).toBe(1);
    expect((await db.query("SELECT alarm_um FROM wache")).rows[0].alarm_um.toISOString()).toBe("2026-12-07T07:07:00.000Z");
  });

  it("abgelaufenes Abo (410) -> fehlgeschlagen, Ziel gelöscht; verpasste Abfahrt wird nicht gesendet", async () => {
    await wachen.anlegen(eingabe(), T("06:30"));
    const e = await faelligeVersenden(db, async () => ({ status: 410 }), T("07:02"));
    expect(e.fehlgeschlagen).toBe(1);
    expect((await db.query("SELECT status, fehler, abo_endpoint FROM wache")).rows[0]).toEqual({ status: "fehlgeschlagen", fehler: "Push-Abo abgelaufen", abo_endpoint: null });
    await db.query("DELETE FROM wache");
    await wachen.anlegen(eingabe(), T("06:30"));
    expect((await faelligeVersenden(db, sender, T("07:20"))).verpasst).toBe(1);
    expect(gesendet).toHaveLength(0);
  });

  it("löscht spätestens 24 h nach Reiseende", async () => {
    await wachen.anlegen(eingabe(), T("06:30"));
    expect(await aufraeumen(db, new Date("2026-12-08T07:59:00Z"))).toBe(0);
    expect(await aufraeumen(db, new Date("2026-12-08T08:01:00Z"))).toBe(1);
  });

  it("Live-Updates: nur mit Opt-in, ersetzen sich (gleiches tag), Abschalten und Widerruf, verspätete entfallen", async () => {
    const r = await wachen.anlegen(eingabe(), T("06:30"));
    if ("fehler" in r) throw new Error(r.fehler);
    expect((await liveVersenden(db, sender, T("07:20"))).versendet).toBe(0); // ohne Opt-in nichts
    const schritte = [
      { zeit: "2026-12-07T07:13:00Z", titel: "S6 kommt gleich", text: "ab 08:15 · Gl. 2" },
      { zeit: "2026-12-07T07:28:00Z", titel: "Gleich aussteigen", text: "Leipzig Hbf um 08:30" },
      { zeit: "2026-12-07T09:30:00Z", titel: "zu spät", text: "nach Reiseende + 30 min" },
    ];
    expect(await wachen.liveSetzen(r.status.id, r.token, schritte, T("06:40"))).toBe(2);
    expect((await liveVersenden(db, sender, T("07:13"))).versendet).toBe(1);
    expect((await liveVersenden(db, sender, T("07:13"))).versendet).toBe(0);
    const n = JSON.parse(gesendet.at(-1)!);
    expect(n).toMatchObject({ titel: "S6 kommt gleich", tag: `live-${r.status.id}` });
    // Worker lag still: Schritt 07:28 erst um 07:40 -> entfällt statt verspätet
    expect(await liveVersenden(db, sender, T("07:40"))).toEqual({ versendet: 0, entfallen: 1 });
    // Abschalten
    await wachen.liveSetzen(r.status.id, r.token, schritte.slice(0, 1).map((x) => ({ ...x, zeit: "2026-12-07T07:14:00Z" })), T("07:00"));
    expect(await wachen.liveSetzen(r.status.id, r.token, null, T("07:00"))).toBe(0);
    expect((await liveVersenden(db, sender, T("07:14"))).versendet).toBe(0);
    // Widerruf lässt geplante Live-Schritte entfallen
    await wachen.liveSetzen(r.status.id, r.token, [{ zeit: "2026-12-07T07:20:00Z", titel: "x", text: "y" }], T("07:00"));
    await wachen.abbrechen(r.status.id, r.token);
    expect((await db.query("SELECT count(*)::int AS n FROM wache_live WHERE status = 'geplant'")).rows[0].n).toBe(0);
    expect(await wachen.liveSetzen(r.status.id, "falsch", [], T("07:00"))).toBeNull();
  });

  it("höchstens 5 aktive Erinnerungen je Gerät", async () => {
    for (let i = 0; i < 5; i++) await wachen.anlegen(eingabe({ fahrtId: `f${i}` }), T("06:30"));
    expect(await wachen.anlegen(eingabe({ fahrtId: "f9" }), T("06:30"))).toEqual({ fehler: "Zu viele aktive Erinnerungen auf diesem Gerät" });
  });
});
