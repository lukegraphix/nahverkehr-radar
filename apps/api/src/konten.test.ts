/** Integrationstest (Konten, Einladung, Zugang, Meldungen, Moderation) gegen die PostGIS-Testdatenbank. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.ts";
import { DbfClient } from "./dbf.ts";
import { Begrenzer, Konten } from "./konten.ts";
import { kontoRoutenRegistrieren } from "./konto-routen.ts";
import { Meldungen } from "./meldungen.ts";
import { KontoFahrten } from "./kontofahrten.ts";
import { KontoSpiel } from "./kontospiel.ts";
import { KiezBesuche } from "./kiezbesuch.ts";
import { Umgebung } from "./umgebung.ts";
import { Freunde } from "./freunde.ts";
import { Geschenke } from "./geschenke.ts";
import { Extras } from "./extras.ts";
import { KontoOutfits } from "./kontooutfits.ts";
import { HeimatOrte } from "./heimatorte.ts";
import { ZugangsAnfragen } from "./zugang.ts";
import { Fehlerberichte } from "./fehlerberichte.ts";
import { Betrieb, type Messwerte } from "./betrieb.ts";
import type { HalteIndex } from "./halte.ts";
import type { Motis } from "./motis.ts";
import { migrieren } from "../../worker/src/db.ts";
import { EINLADUNG_TEXT, einladungenVersenden, type PushSender } from "../../worker/src/wecker.ts";

const URL = process.env.RADAR_TEST_DATABASE_URL;
const ORIGIN = "https://radar.example";

describe.skipIf(!URL)("Konten und Meldungen (PostGIS)", () => {
  let db: pg.Pool;
  const post: { an: string; text: string; betreff?: string; html?: string }[] = [];
  const apps: FastifyInstance[] = [];
  async function app(zugang: "invite" | "offen", betrieb?: Betrieb, kofiTiers = true) {
    const halte = { aktiverStand: async () => ({ name: "t", prefix: "de_", gueltigBis: "2099-01-01", feedQuelle: "", feedLizenz: "" }), imUmkreis: async () => [], steigeVon: async () => new Map(), steigeLaden: async () => {}, steig: () => null } as unknown as HalteIndex;
    const motis = { istGesund: async () => true, abfahrten: async () => [] } as unknown as Motis;
    const a = buildApp({ halte, motis, dbf: new DbfClient(null), logger: false });
    betrieb?.registrieren(a);
    await kontoRoutenRegistrieren(a, { konten: new Konten(db), meldungen: new Meldungen(db), kontoFahrten: new KontoFahrten(db), kontoSpiel: new KontoSpiel(db), kiezBesuche: new KiezBesuche(db), umgebung: new Umgebung(db), freunde: new Freunde(db), geschenke: new Geschenke(db), kontoOutfits: new KontoOutfits(db), extras: new Extras(db), kofiToken: "kofi-test-token", kofiTiers, heimatOrte: new HeimatOrte(db), zugangsAnfragen: new ZugangsAnfragen(db), fehlerberichte: new Fehlerberichte(db), mail: async (an, betreff, text, html) => { post.push({ an, text, betreff, html }); }, zugang, betrieb, appOrigin: ORIGIN, jetzt: () => new Date() });
    apps.push(a);
    return a;
  }
  const tokenAus = (text: string) => /anmelden=([A-Za-z0-9_-]+)/.exec(text)![1]!;
  async function anmelden(a: FastifyInstance, email: string, einladung?: string) {
    post.length = 0;
    await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email, ...(einladung ? { einladung } : {}) } });
    await new Promise((r) => setTimeout(r, 20));
    const r = await a.inject({ method: "POST", url: "/api/auth/einloesen", headers: { origin: ORIGIN }, payload: { token: tokenAus(post.at(-1)!.text) } });
    const c = r.cookies.find((x) => x.name === "radar_sitzung")!;
    return { cookie: `radar_sitzung=${c.value}`, c };
  }

  beforeAll(async () => { db = new pg.Pool({ connectionString: URL }); await migrieren(db); });
  beforeEach(async () => { await db.query("TRUNCATE betrieb_einstellung, nutzung_tag, leistung_messung, leistung_alarm, konto, konto_fahrt, zugang_anfrage, fehlerbericht, sperre, freund_code, konto_heimat, konto_heimat_aenderung, fahrt_geteilt, gemeinsam_fahrt, funken_geschenk, kofi_eingang, extra_freischaltung, konto_outfit, meldung_antwort, einladung, login_token, sitzung, meldung, meldung_stimme, moderation CASCADE"); post.length = 0; });
  afterAll(async () => { for (const a of apps) await a.close(); await db?.end(); });

  it("unbekannte Adresse ohne Einladung: gleiche Antwort, keine Mail", async () => {
    const a = await app("invite");
    const r = await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "fremd@example.org" } });
    expect(r.statusCode).toBe(202);
    expect(r.json().hinweis).toMatch(/Wenn die Adresse berechtigt ist/);
    await new Promise((x) => setTimeout(x, 20));
    expect(post).toHaveLength(0);
  });

  it("ADMIN_EMAIL: Verwaltungskonto ohne Einladung, bestehendes Konto wird Admin, Daten bleiben", async () => {
    const a = await app("invite");
    const k = new Konten(db);
    expect(await k.adminSicherstellen(" Chefin@Example.org ")).toBe("chefin@example.org");
    const { cookie } = await anmelden(a, "chefin@example.org");
    expect((await a.inject({ url: "/api/auth/ich", headers: { cookie } })).json()).toMatchObject({ angemeldet: true, konto: { rolle: "admin" } });
    const id = (await db.query("SELECT id FROM konto WHERE email = 'chefin@example.org'")).rows[0].id;
    await k.adminSicherstellen("chefin@example.org");   // zweiter Start: gleiches Konto, keine Dublette
    expect((await db.query("SELECT id FROM konto WHERE email = 'chefin@example.org'")).rows).toEqual([{ id }]);
    await expect(k.adminSicherstellen("keine-adresse")).rejects.toThrow(/ADMIN_EMAIL/);
  });

  it("Einladung -> Link -> Einlösen: Konto mit Rolle, Cookie sicher, Link nur einmal", async () => {
    const a = await app("invite");
    const code = await new Konten(db).einladungErstellen({ email: "chefin@example.org", rolle: "admin" });
    const { cookie, c } = await anmelden(a, "Chefin@Example.org", code);
    expect(c).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
    expect(post).toHaveLength(1);
    const ich = await a.inject({ url: "/api/auth/ich", headers: { cookie } });
    expect(ich.json()).toMatchObject({ angemeldet: true, konto: { email: "chefin@example.org", rolle: "admin" } });
    // gleicher Link ein zweites Mal
    const tok = tokenAus(post[0]!.text);
    expect((await a.inject({ method: "POST", url: "/api/auth/einloesen", headers: { origin: ORIGIN }, payload: { token: tok } })).statusCode).toBe(400);
    // an andere Adresse gebundene Einladung gilt nicht
    const code2 = await new Konten(db).einladungErstellen({ email: "nur@example.org" });
    post.length = 0;
    await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "andere@example.org", einladung: code2 } });
    await new Promise((x) => setTimeout(x, 20));
    expect(post).toHaveLength(0);
  });

  it("6-stelliger Code: richtig meldet an, nur neuester Code gilt, 5 Fehlversuche verbrauchen ihn", async () => {
    let a = await app("invite");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ email: "ios@example.org" });
    const codeAus = (t: string) => /^\s+(\d{6})$/m.exec(t)![1]!;
    const anfordern = async () => { post.length = 0; await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "ios@example.org", einladung: code } }); await new Promise((x) => setTimeout(x, 20)); return codeAus(post[0]!.text); };
    const senden = (c: string) => a.inject({ method: "POST", url: "/api/auth/code", headers: { origin: ORIGIN }, payload: { email: "IOS@example.org", code: c } });
    const alt = await anfordern();
    const neu = await anfordern();
    expect(post[0]!.text).toMatch(/anmelden=/);
    if (alt !== neu) expect((await senden(alt)).statusCode).toBe(400); // alter Code verfallen
    // falscher Code 4x, dann richtiger klappt noch
    const falsch = neu === "000000" ? "111111" : "000000";
    for (let i = 0; i < 3; i++) expect((await senden(falsch)).statusCode).toBe(400);
    const ok = await senden(neu);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ angemeldet: true, konto: { email: "ios@example.org", rolle: "nutzer" } });
    expect(ok.cookies.find((c) => c.name === "radar_sitzung")).toBeTruthy();
    expect((await senden(neu)).statusCode).toBe(400); // nur einmal
    // 5 Fehlversuche -> Code verbraucht, auch der richtige gilt nicht mehr (frische Instanz: Begrenzer zurückgesetzt)
    a = await app("invite");
    const dritter = await anfordern();
    const f2 = dritter === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await senden(f2);
    expect((await senden(dritter)).statusCode).toBe(400);
  });

  it("Sicherheitsprüfung 2026-12-09: parallele Fehlversuche höchstens 5, Adress-Grenze in der DB, Begrenzer-Überlauf hebt keine Sperre auf, HSTS", async () => {
    const a = await app("invite");
    const k = new Konten(db);
    const e = await k.einladungErstellen({ maxNutzungen: 3 });
    post.length = 0;
    await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "par@example.org", einladung: e } });
    await new Promise((x) => setTimeout(x, 20));
    const richtig = /^\s+(\d{6})$/m.exec(post[0]!.text)![1]!;
    const falsch = richtig === "000000" ? "111111" : "000000";
    // 20 gleichzeitige Fehlversuche von 20 IPs: höchstens 5 werden geprüft, danach ist der Code verbraucht
    await Promise.all(Array.from({ length: 20 }, (_, i) => a.inject({ method: "POST", url: "/api/auth/code", remoteAddress: `203.0.113.${i + 1}`, headers: { origin: ORIGIN }, payload: { email: "par@example.org", code: falsch } })));
    const z = (await db.query("SELECT versuche, verbraucht_um IS NOT NULL AS weg FROM login_token WHERE email = 'par@example.org'")).rows[0];
    expect(z).toEqual({ versuche: 5, weg: true });
    expect((await a.inject({ method: "POST", url: "/api/auth/code", remoteAddress: "203.0.113.200", headers: { origin: ORIGIN }, payload: { email: "par@example.org", code: richtig } })).statusCode).not.toBe(200); // verbraucht bzw. Adresse begrenzt
    // Adress-Grenze gilt auch für eine frische Instanz (Begrenzer im Speicher leer): 3 Codes je 15 min
    for (let i = 0; i < 2; i++) await (await app("invite")).inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "par@example.org", einladung: e } });
    post.length = 0;
    await (await app("invite")).inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "par@example.org", einladung: e } });
    await new Promise((x) => setTimeout(x, 20));
    expect(post).toHaveLength(0);
    expect((await db.query("SELECT count(*)::int n FROM login_token WHERE email = 'par@example.org'")).rows[0].n).toBe(3);
    // Begrenzer: eine Flut neuer Schlüssel hebt eine bestehende Sperre nicht auf
    const b = new Begrenzer(10, 15 * 60_000);
    for (let i = 0; i < 10; i++) b.erlaubt("ip:x");
    for (let i = 0; i < 10_050; i++) b.erlaubt(`flut${i}`);
    expect(b.erlaubt("ip:x")).toBe(false);
    // HSTS nur bei HTTPS (hinter dem Proxy per X-Forwarded-Proto)
    expect((await a.inject({ url: "/api/status", headers: { "x-forwarded-proto": "https" } })).headers["strict-transport-security"]).toBe("max-age=15552000");
    expect((await a.inject({ url: "/api/status" })).headers["strict-transport-security"]).toBeUndefined();
  });

  it("Spitzname: eindeutig, drei Änderungen frei, danach eine je 30 Tage, Profil ändert ihn nicht", async () => {
    const a = await app("invite");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 3 });
    const u1 = await anmelden(a, "nick1@example.org", code);
    const u2 = await anmelden(a, "nick2@example.org", code);
    const put = (c: string, spitzname: string) => a.inject({ method: "PUT", url: "/api/spitzname", headers: { cookie: c, origin: ORIGIN }, payload: { spitzname } });
    expect((await put(u1.cookie, "Tram Fan")).statusCode).toBe(200);
    expect((await put(u2.cookie, "tram fan")).statusCode).toBe(409); // gleich ohne Groß/klein
    expect((await a.inject({ url: "/api/spitzname/frei?name=TRAM%20FAN", headers: { cookie: u2.cookie } })).json()).toMatchObject({ frei: false });
    expect((await a.inject({ url: "/api/spitzname/frei?name=Bus%20Fan", headers: { cookie: u2.cookie } })).json()).toMatchObject({ frei: true });
    // Profil-Abgleich ändert den Namen nicht mehr
    await a.inject({ method: "PUT", url: "/api/freunde/profil", headers: { cookie: u1.cookie, origin: ORIGIN }, payload: { spitzname: "Anders", figur: null } });
    expect((await a.inject({ url: "/api/spitzname", headers: { cookie: u1.cookie } })).json()).toMatchObject({ spitzname: "Tram Fan", aenderungen: 0, freiOhneWarten: 3 });
    for (const n of ["Neu Eins", "Neu Zwei", "Neu Drei"]) expect((await put(u1.cookie, n)).statusCode).toBe(200);
    const vierte = await put(u1.cookie, "Neu Vier");
    expect(vierte.statusCode).toBe(429);
    expect((await a.inject({ url: "/api/spitzname", headers: { cookie: u1.cookie } })).json()).toMatchObject({ spitzname: "Neu Drei", aenderungen: 3, freiOhneWarten: 0 });
    // Schreibweise ändern zählt nicht
    expect((await put(u1.cookie, "neu drei")).statusCode).toBe(200);
    // nach 30 Tagen wieder möglich
    await db.query("UPDATE konto_profil SET spitzname_seit = now() - interval '31 days' WHERE spitzname = 'neu drei'");
    expect((await put(u1.cookie, "Neu Vier")).statusCode).toBe(200);
  });

  it("Kollektionen: Etappe einmalig und transaktional, Reihenfolge und Zeitregeln, Teilbestand nur ergänzen", async () => {
    const a = await app("invite");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 2 });
    const su = await anmelden(a, "sammler@example.org", code);
    // E-Mail-Benachrichtigung: Standard aus, eigene Einstellung schaltbar
    expect((await a.inject({ url: "/api/konto/benachrichtigungen", headers: { cookie: su.cookie } })).json()).toMatchObject({ mailKollektion: false });
    expect((await a.inject({ method: "PUT", url: "/api/konto/benachrichtigungen", headers: { cookie: su.cookie, origin: ORIGIN }, payload: { mailKollektion: true } })).json()).toEqual({ mailKollektion: true });
    expect((await a.inject({ url: "/api/konto/benachrichtigungen", headers: { cookie: su.cookie } })).json()).toMatchObject({ mailKollektion: true });
    const kid = (await db.query<{ id: string }>("SELECT id FROM konto WHERE email = 'sammler@example.org'")).rows[0]!.id;
    const ex = new Extras(db);
    await ex.vergeben(kid, ["hut.linienmuetze"], "kofi"); // Teilbestand aus Ko-fi
    const jan = (t: string) => new Date(`${t}T12:00:00Z`);
    // vor Veröffentlichung und vor Etappe 1: abgelehnt
    expect(await ex.etappeVergeben(kid, "fruehschicht", 0, "2026-12-30", "2026-12-30", jan("2026-12-30"))).toHaveProperty("fehler");
    expect(await ex.etappeVergeben(kid, "fruehschicht", 1, "2027-01-04", "2027-01-11", jan("2027-01-11"))).toHaveProperty("fehler");
    // zwei Geräte gleichzeitig: genau eine Buchung
    const rs = await Promise.all([0, 1].map(() => ex.etappeVergeben(kid, "fruehschicht", 0, "2027-01-04", "2027-01-04", jan("2027-01-04"))));
    expect(rs.map((r) => ("ergebnis" in r ? r.ergebnis : r.fehler)).sort()).toEqual(["neu", "schon"]);
    expect(rs.map((r) => ("neu" in r ? r.neu : -1)).sort()).toEqual([0, 0]); // Mütze war schon da
    // Etappe 2 zu früh (vor D+7) und am selben Tag wie Etappe 1 abgelehnt, dann gültig
    expect(await ex.etappeVergeben(kid, "fruehschicht", 1, "2027-01-04", "2027-01-10", jan("2027-01-12"))).toHaveProperty("fehler");
    expect(await ex.etappeVergeben(kid, "fruehschicht", 1, "2027-01-04", "2027-01-11", jan("2027-01-12"))).toMatchObject({ ergebnis: "neu", neu: 2 });
    const liste = await ex.liste(kid, "sammler@example.org", false);
    expect(liste.sort()).toEqual(["frisur-kupferstraehne", "hut.linienmuetze", "oberteil.weichenjacke"]);
    expect((await ex.etappen(kid)).map((e) => e.etappe)).toEqual([0, 1]);
    // Saisonfenster: Osterstart 25.04., Vergabe nach dem 08.06. abgelehnt
    await ex.etappeVergeben(kid, "osterfahrt", 0, "2027-04-25", "2027-04-25", jan("2027-04-25"));
    expect(await ex.etappeVergeben(kid, "osterfahrt", 1, "2027-04-25", "2027-06-09", jan("2027-06-10"))).toMatchObject({ fehler: expect.stringMatching(/Saisonfenster/) });
  });

  it("Extras: Ko-fi-Stufen aus – Webhook speichert nichts, keine Zuordnung, Bestand bleibt, Einzelteile per Verwaltung", async () => {
    const a = await app("invite", undefined, false);
    const k = new Konten(db);
    const kofi = (daten: Record<string, unknown>) => a.inject({ method: "POST", url: "/api/kofi/webhook", headers: { "content-type": "application/x-www-form-urlencoded" }, payload: new URLSearchParams({ data: JSON.stringify({ verification_token: "kofi-test-token", type: "Subscription", ...daten }) }).toString() });
    expect((await a.inject({ method: "POST", url: "/api/kofi/webhook", headers: { "content-type": "application/x-www-form-urlencoded" }, payload: "data=" + encodeURIComponent(JSON.stringify({ verification_token: "falsch" })) })).statusCode).toBe(401);
    const code = await k.einladungErstellen({ maxNutzungen: 3 });
    const u = await anmelden(a, "aus-fan@example.org", code);
    const vorher = (await db.query("SELECT count(*)::int n FROM kofi_eingang")).rows[0].n;
    expect((await kofi({ message_id: "aus-1", email: "aus-fan@example.org", tier_name: "Kiezatelier" })).statusCode).toBe(200);
    expect((await db.query("SELECT count(*)::int n FROM kofi_eingang")).rows[0].n).toBe(vorher);
    const liste = async (c: string) => (await a.inject({ url: "/api/extras", headers: { cookie: c } })).json().gegenstaende as string[];
    expect(await liste(u.cookie)).toEqual([]);
    // Wartender Eingang aus der Zeit mit Stufen: wird bei ausgeschalteten Stufen nicht zugeordnet
    await db.query("INSERT INTO kofi_eingang (nachricht_id, email, stufe) VALUES ('aus-alt', 'aus-fan@example.org', 'fruehschicht')");
    expect(await liste(u.cookie)).toEqual([]);
    await db.query("DELETE FROM kofi_eingang WHERE nachricht_id = 'aus-alt'");
    // Vorhandener Bestand bleibt nutzbar
    const kid = (await db.query<{ id: string }>("SELECT id FROM konto WHERE email = 'aus-fan@example.org'")).rows[0]!.id;
    await new Extras(db).vergeben(kid, ["begleiter.fiete"], "kofi");
    expect(await liste(u.cookie)).toEqual(["begleiter.fiete"]);
    // Verwaltung: ganze Stufe gesperrt, einzelne Teile erlaubt; Simulation gesperrt
    await k.adminSicherstellen("chef-aus@example.org");
    const chef = await anmelden(a, "chef-aus@example.org");
    expect((await a.inject({ method: "POST", url: "/api/admin/extras", headers: { cookie: chef.cookie, origin: ORIGIN }, payload: { email: "aus-fan@example.org", stufe: "kiezatelier" } })).statusCode).toBe(409);
    expect((await a.inject({ method: "POST", url: "/api/admin/extras", headers: { cookie: chef.cookie, origin: ORIGIN }, payload: { email: "aus-fan@example.org", gegenstaende: ["hut.linienmuetze", "begleiter.fiete"] } })).json()).toMatchObject({ neu: 1 });
    expect((await a.inject({ method: "POST", url: "/api/admin/kofi/simulieren", headers: { cookie: chef.cookie, origin: ORIGIN }, payload: { email: "aus-fan@example.org", stufe: "fruehschicht" } })).statusCode).toBe(409);
  });

  it("Extras: Ko-fi-Webhook mit Token, Stufen einmalig, späte Zuordnung, Upgrade ohne Dopplung, Vergabe durch die Verwaltung", async () => {
    const a = await app("invite");
    const k = new Konten(db);
    const kofi = (daten: Record<string, unknown>) => a.inject({ method: "POST", url: "/api/kofi/webhook", headers: { "content-type": "application/x-www-form-urlencoded" }, payload: new URLSearchParams({ data: JSON.stringify({ verification_token: "kofi-test-token", type: "Subscription", ...daten }) }).toString() });
    expect((await a.inject({ method: "POST", url: "/api/kofi/webhook", headers: { "content-type": "application/x-www-form-urlencoded" }, payload: "data=" + encodeURIComponent(JSON.stringify({ verification_token: "falsch" })) })).statusCode).toBe(401);
    // Konto gibt es schon: sofort freigeschaltet (Stufenname mit Umlaut/Großschreibung)
    const code = await k.einladungErstellen({ maxNutzungen: 3 });
    const u = await anmelden(a, "fan@example.org", code);
    expect((await kofi({ message_id: "m1", email: "FAN@example.org", tier_name: "FRÜHSCHICHT" })).statusCode).toBe(200);
    const liste = async (c: string) => (await a.inject({ url: "/api/extras", headers: { cookie: c } })).json().gegenstaende as string[];
    expect((await liste(u.cookie)).sort()).toEqual(["hut.linienmuetze", "oberteil.weichenjacke"]);
    // dieselbe Nachricht erneut und erneuter Beitritt: nichts doppelt; Upgrade: nur fehlende Teile
    await kofi({ message_id: "m1", email: "fan@example.org", tier_name: "Frühschicht" });
    await kofi({ message_id: "m2", email: "fan@example.org", tier_name: "Liniencrew" });
    expect((await liste(u.cookie)).length).toBe(4);
    // Spende ohne Stufe: keine Teile
    await kofi({ message_id: "m3", email: "fan@example.org", type: "Donation", tier_name: null });
    expect((await liste(u.cookie)).length).toBe(4);
    // Noch kein Konto: wartet, beim ersten Abruf nach der Anmeldung zugeordnet
    await kofi({ message_id: "m4", email: "spaeter@example.org", tier_name: "KIEZATELIER" });
    expect((await db.query("SELECT count(*)::int n FROM kofi_eingang")).rows[0].n).toBe(1);
    const s2 = await anmelden(a, "spaeter@example.org", code);
    expect((await liste(s2.cookie)).length).toBe(6);
    expect((await db.query("SELECT count(*)::int n FROM kofi_eingang")).rows[0].n).toBe(0);
    // Vergabe durch die Verwaltung (per E-Mail), nur Admin
    expect((await a.inject({ method: "POST", url: "/api/admin/extras", headers: { cookie: u.cookie, origin: ORIGIN }, payload: { email: "fan@example.org", stufe: "kiezatelier" } })).statusCode).toBe(403);
    await k.adminSicherstellen("chef2@example.org");
    const chef = await anmelden(a, "chef2@example.org");
    const r = await a.inject({ method: "POST", url: "/api/admin/extras", headers: { cookie: chef.cookie, origin: ORIGIN }, payload: { email: "fan@example.org", gegenstaende: ["kulisse.kanallichter"] } });
    expect(r.json()).toMatchObject({ neu: 1 });
    expect((await liste(u.cookie))).toContain("kulisse.kanallichter");
    expect((await a.inject({ method: "POST", url: "/api/admin/extras", headers: { cookie: chef.cookie, origin: ORIGIN }, payload: { email: "niemand@example.org", stufe: "fruehschicht" } })).statusCode).toBe(404);
    // Mitgliedschaft simulieren – nur Admin, derselbe Server-Weg wie Ko-fi (Zuordnung, späte Zuordnung, keine Dopplung)
    const sim = (c: string, payload: Record<string, string>) => a.inject({ method: "POST", url: "/api/admin/kofi/simulieren", headers: { cookie: c, origin: ORIGIN }, payload });
    expect((await sim(u.cookie, { email: "fan@example.org", stufe: "liniencrew" })).statusCode).toBe(403);
    expect((await sim(chef.cookie, { email: "kein-text", stufe: "liniencrew" })).statusCode).toBe(400);
    const s3 = await anmelden(a, "sim@example.org", code);
    expect((await sim(chef.cookie, { email: "SIM@example.org", stufe: "fruehschicht" })).json()).toMatchObject({ ergebnis: "zugeordnet" });
    expect((await sim(chef.cookie, { email: "sim@example.org", stufe: "liniencrew" })).json()).toMatchObject({ ergebnis: "zugeordnet" });
    expect((await liste(s3.cookie)).sort()).toEqual(["begleiter.fiete", "hut.linienmuetze", "oberteil.weichenjacke", "umhang.linienumhang"]);
    expect((await sim(chef.cookie, { email: "neu-sim@example.org", stufe: "kiezatelier" })).json()).toMatchObject({ ergebnis: "wartet" });
    expect((await db.query("SELECT count(*)::int n FROM extra_freischaltung WHERE quelle = 'kofi' AND konto_id = $1", [(await db.query("SELECT id FROM konto WHERE email = 'sim@example.org'")).rows[0].id])).rows[0].n).toBe(4);
    // Admin entfernt nur die eigenen Stücke (zum erneuten Testen); andere Konten und Nicht-Admins: nein
    const weg = (c: string) => a.inject({ method: "DELETE", url: "/api/admin/extras/ich", headers: { cookie: c, origin: ORIGIN } });
    expect((await weg(u.cookie)).statusCode).toBe(403);
    await a.inject({ method: "POST", url: "/api/admin/extras", headers: { cookie: chef.cookie, origin: ORIGIN }, payload: { email: "chef2@example.org", stufe: "liniencrew" } });
    expect((await liste(chef.cookie)).length).toBe(4);
    expect((await weg(chef.cookie)).json()).toMatchObject({ entfernt: 4 });
    expect(await liste(chef.cookie)).toEqual([]);
    expect((await liste(u.cookie)).length).toBeGreaterThan(0);
    expect((await sim(chef.cookie, { email: "chef2@example.org", stufe: "fruehschicht" })).json()).toMatchObject({ ergebnis: "zugeordnet" });
    expect((await liste(chef.cookie)).length).toBe(2);
  });

  it("Outfits: nur eigene, höchstens 10, Überschreiben mit gleicher Kennung, fremde Konten getrennt", async () => {
    const a = await app("invite");
    const code = await new Konten(db).einladungErstellen({ maxNutzungen: 2 });
    const u = await anmelden(a, "of1@example.org", code), v = await anmelden(a, "of2@example.org", code);
    const look = { haut: 1, frisur: "kurz", haarfarbe: 2, kopf: "keins", kopffarbe: 0, oberteil: 1, unten: "hose", untenfarbe: 0, schal: false, schalfarbe: 0, brille: false, bart: "keiner", ohrringe: false, anstecker: "keiner" };
    const post = (c: string, id: string, name: string) => a.inject({ method: "POST", url: "/api/konto/outfits", headers: { cookie: c, origin: ORIGIN }, payload: { id, name, aussehen: look } });
    const ids = Array.from({ length: 11 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    for (let i = 0; i < 10; i++) expect((await post(u.cookie, ids[i]!, `O${i}`)).statusCode).toBeLessThan(300);
    expect((await post(u.cookie, ids[10]!, "zu viel")).statusCode).toBe(409);
    // Überschreiben eines vorhandenen Platzes geht auch bei voller Liste
    expect((await post(u.cookie, ids[3]!, "Neu")).json()).toMatchObject({ id: ids[3], name: "Neu" });
    const liste = (await a.inject({ url: "/api/konto/outfits", headers: { cookie: u.cookie } })).json();
    expect(liste.limit).toBe(10); expect(liste.outfits).toHaveLength(10);
    expect(liste.outfits.find((o: { id: string }) => o.id === ids[3]).name).toBe("Neu");
    expect((await a.inject({ url: "/api/konto/outfits", headers: { cookie: v.cookie } })).json().outfits).toEqual([]);
    // Fremde Kennung überschreibt nichts im anderen Konto
    expect((await post(v.cookie, ids[3]!, "Fremd")).statusCode).toBeLessThan(300);
    expect((await a.inject({ url: "/api/konto/outfits", headers: { cookie: u.cookie } })).json().outfits.find((o: { id: string }) => o.id === ids[3]).name).toBe("Neu");
  });

  it("Meine Fahrten im Konto: nur eigene, neuere gewinnt, Grabstein, Ausschalten löscht alles, Kontolöschung", async () => {
    const a = await app("offen");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 2 });
    const p1 = await anmelden(a, "f1@example.org", code);
    const p2 = await anmelden(a, "f2@example.org", code);
    const ende = new Date(Date.now() + 3_600_000).toISOString();
    const put = (c: string, id: string, geaendert: number, name = "A") => a.inject({ method: "PUT", url: `/api/konto/fahrten/${encodeURIComponent(id)}`, headers: { cookie: c, origin: ORIGIN }, payload: { daten: { id, name }, ende, geaendert } });
    const liste = async (c: string) => (await a.inject({ url: "/api/konto/fahrten", headers: { cookie: c } })).json().fahrten;
    expect((await a.inject({ url: "/api/konto/fahrten" })).statusCode).toBe(401);
    expect((await put(p1.cookie, "r|1", 100)).json()).toEqual({ ok: true, uebernommen: true });
    expect((await put(p1.cookie, "r|1", 50, "alt")).json().uebernommen).toBe(false); // älter -> ignoriert
    await put(p1.cookie, "r|1", 200, "neu");
    expect(await liste(p1.cookie)).toMatchObject([{ id: "r|1", daten: { name: "neu" }, geaendert: 200, geloescht: false }]);
    expect(await liste(p2.cookie)).toEqual([]); // fremdes Konto sieht nichts
    // Grabstein: ältere Änderung holt ihn nicht zurück
    await a.inject({ method: "DELETE", url: `/api/konto/fahrten/r%7C1?ende=${encodeURIComponent(ende)}&geaendert=300`, headers: { cookie: p1.cookie, origin: ORIGIN } });
    await put(p1.cookie, "r|1", 250);
    expect(await liste(p1.cookie)).toMatchObject([{ id: "r|1", daten: null, geloescht: true }]);
    // Ein zweites Gerät ändert die alte Fahrt später (neuere Zeit) -> bleibt trotzdem gelöscht
    const putA = (id: string, geaendert: number, angelegt: number) => a.inject({ method: "PUT", url: `/api/konto/fahrten/${encodeURIComponent(id)}`, headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { daten: { id, angelegt }, ende, geaendert } });
    expect((await putA("r|1", 350, 100)).json().uebernommen).toBe(false);
    expect(await liste(p1.cookie)).toMatchObject([{ id: "r|1", geloescht: true }]);
    // Nach dem Löschen neu angelegt -> darf zurück
    expect((await putA("r|1", 360, 355)).json().uebernommen).toBe(true);
    expect(await liste(p1.cookie)).toMatchObject([{ id: "r|1", geloescht: false }]);
    await a.inject({ method: "DELETE", url: `/api/konto/fahrten/r%7C1?ende=${encodeURIComponent(ende)}&geaendert=370`, headers: { cookie: p1.cookie, origin: ORIGIN } });
    await put(p1.cookie, "r|2", 400);
    expect((await a.inject({ method: "DELETE", url: "/api/konto/fahrten", headers: { cookie: p1.cookie, origin: ORIGIN } })).json()).toEqual({ entfernt: 2 });
    await put(p2.cookie, "x", 1);
    await a.inject({ method: "DELETE", url: "/api/konto", headers: { cookie: p2.cookie, origin: ORIGIN } });
    expect((await db.query("SELECT count(*)::int n FROM konto_fahrt")).rows[0].n).toBe(0);
  });

  it("Mein Radar im Konto: nur eigener Stand, Prüfung, Ausschalten löscht, Kontolöschung", async () => {
    const a = await app("offen");
    const code = await new Konten(db).einladungErstellen({ maxNutzungen: 2 });
    const p1 = await anmelden(a, "s1@example.org", code);
    const p2 = await anmelden(a, "s2@example.org", code);
    const daten = { spiel: { funken: 40, verdient: { g1: 40 } }, figur: { aussehen: { frisur: "lang" }, um: 5 } };
    expect((await a.inject({ url: "/api/konto/spiel" })).statusCode).toBe(401);
    expect((await a.inject({ url: "/api/konto/spiel", headers: { cookie: p1.cookie } })).json()).toEqual({ daten: null, geaendert: 0 });
    expect((await a.inject({ method: "PUT", url: "/api/konto/spiel", headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { daten, geaendert: 10 } })).json()).toEqual({ ok: true });
    expect((await a.inject({ method: "PUT", url: "/api/konto/spiel", headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { daten: { spiel: {}, heimat: {} }, geaendert: 11 } })).statusCode).toBe(400);
    expect((await a.inject({ url: "/api/konto/spiel", headers: { cookie: p1.cookie } })).json()).toEqual({ daten, geaendert: 10 });
    // Einstellungen gehen mit; unbekannte Werte fallen weg, ungültige werden abgelehnt
    const mitEinst = { ...daten, einstellungen: { werte: { fahrzeugKamera: "kein_zoom", fahrtenSync: true, neuerSchalter: true }, geaendert: 12 } };
    expect((await a.inject({ method: "PUT", url: "/api/konto/spiel", headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { daten: mitEinst, geaendert: 12 } })).json()).toEqual({ ok: true });
    expect((await a.inject({ url: "/api/konto/spiel", headers: { cookie: p1.cookie } })).json().daten.einstellungen).toEqual({ werte: { fahrzeugKamera: "kein_zoom", fahrtenSync: true }, geaendert: 12 });
    expect((await a.inject({ method: "PUT", url: "/api/konto/spiel", headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { daten: { ...daten, einstellungen: { werte: { fahrzeugKamera: "wild" }, geaendert: 13 } }, geaendert: 13 } })).statusCode).toBe(400);
    await a.inject({ method: "PUT", url: "/api/konto/spiel", headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { daten, geaendert: 10 } });
    expect((await a.inject({ url: "/api/konto/spiel", headers: { cookie: p2.cookie } })).json().daten).toBeNull();
    expect((await a.inject({ method: "DELETE", url: "/api/konto/spiel", headers: { cookie: p1.cookie, origin: ORIGIN } })).json()).toEqual({ entfernt: true });
    await a.inject({ method: "PUT", url: "/api/konto/spiel", headers: { cookie: p2.cookie, origin: ORIGIN }, payload: { daten, geaendert: 10 } });
    await a.inject({ method: "DELETE", url: "/api/konto", headers: { cookie: p2.cookie, origin: ORIGIN } });
    expect((await db.query("SELECT count(*)::int n FROM konto_spiel s JOIN konto k ON k.id = s.konto_id WHERE k.email LIKE 's_@example.org'")).rows[0].n).toBe(0);
  });

  it("Kiez-Besuche: öffnen, finden, kaufen mit Grenzen, Einnahmen abholen, keine Konto-Daten nach außen", async () => {
    const a = await app("offen");
    const code = await new Konten(db).einladungErstellen({ maxNutzungen: 4 });
    const v = await anmelden(a, "kv@example.org", code);
    const k1 = await anmelden(a, "kk1@example.org", code);
    const h = (c: string) => ({ cookie: c, origin: ORIGIN });
    const kiez = { haltName: "Augustusplatz", lat: 51.3392, lon: 12.3809, spitzname: "Tram-Fan 11", figur: { frisur: "lang" }, teile: ["kiez.schild", "kiez.stand"],
      sortiment: [{ id: "lebkuchen", preis: 3 }, { id: "franzbroetchen", preis: 5, handel: true }] };
    expect((await a.inject({ method: "PUT", url: "/api/kiez", headers: h(v.cookie), payload: { ...kiez, spitzname: "x" } })).statusCode).toBe(400);
    expect((await a.inject({ method: "PUT", url: "/api/kiez", headers: h(v.cookie), payload: { ...kiez, spitzname: "ruf 0151 2345678" } })).statusCode).toBe(400);
    expect((await a.inject({ method: "PUT", url: "/api/kiez", headers: h(v.cookie), payload: { ...kiez, sortiment: [{ id: "gold", preis: 99 }] } })).statusCode).toBe(400);
    expect((await a.inject({ method: "PUT", url: "/api/kiez", headers: h(v.cookie), payload: kiez })).statusCode).toBe(200);
    const fund = (await a.inject({ method: "POST", url: "/api/kiez/am-halt", headers: h(k1.cookie), payload: { halte: [{ lat: 51.3399, lon: 12.3815 }] } })).json().kieze;
    expect(fund).toHaveLength(1);
    expect(JSON.stringify(fund)).not.toMatch(/example\.org|konto_id/);
    expect((await a.inject({ method: "POST", url: "/api/kiez/am-halt", headers: h(v.cookie), payload: { halte: [{ lat: 51.3399, lon: 12.3815 }] } })).json().kieze).toHaveLength(0); // eigener nicht
    expect((await a.inject({ method: "POST", url: "/api/kiez/am-halt", headers: h(k1.cookie), payload: { halte: [{ lat: 51.37, lon: 12.38 }] } })).json().kieze).toHaveLength(0); // weit weg
    const kauf = (c: string, produkt: string) => a.inject({ method: "POST", url: "/api/kiez/kauf", headers: h(c), payload: { kiez: fund[0].id, produkt } });
    expect((await kauf(v.cookie, "lebkuchen")).statusCode).toBe(409); // eigener Kiez
    expect((await kauf(k1.cookie, "gold")).statusCode).toBe(409);
    expect((await kauf(k1.cookie, "lebkuchen")).json()).toMatchObject({ ok: true, preis: 3, haltName: "Augustusplatz" });
    expect((await kauf(k1.cookie, "franzbroetchen")).json()).toMatchObject({ ok: true, preis: 5, handel: true });
    expect((await kauf(k1.cookie, "lebkuchen")).statusCode).toBe(409); // höchstens 2 je Kiez und Tag
    expect((await a.inject({ url: "/api/kiez/ich", headers: { cookie: v.cookie } })).json().einnahmen).toEqual({ summe: 8, anzahl: 2 });
    expect((await a.inject({ method: "POST", url: "/api/kiez/abholen", headers: h(v.cookie), payload: {} })).json()).toEqual({ summe: 8, anzahl: 2, verkauft: { franzbroetchen: 1 } });
    expect((await a.inject({ method: "POST", url: "/api/kiez/abholen", headers: h(v.cookie), payload: {} })).json().summe).toBe(0); // nur einmal
    // Bestand: Gerät meldet 1 Franzbrötchen, 1 ist schon verkauft (nicht abgeholt → hier schon abgeholt) – Kiste nur bei genug Bestand
    await a.inject({ method: "PUT", url: "/api/kiez", headers: h(v.cookie), payload: { ...kiez, sortiment: [{ id: "lebkuchen", preis: 3 }, { id: "franzbroetchen", preis: 5, handel: true, bestand: 2 }] } });
    const k2 = await anmelden(a, "kk2@example.org", code);
    const kauf2 = (produkt: string, menge?: number) => a.inject({ method: "POST", url: "/api/kiez/kauf", headers: h(k2.cookie), payload: { kiez: fund[0].id, produkt, ...(menge ? { menge } : {}) } });
    expect((await kauf2("franzbroetchen", 5)).statusCode).toBe(409); // nur 2 da
    expect((await kauf2("lebkuchen", 5)).json()).toMatchObject({ ok: true, preis: 12, menge: 5 }); // Kiste = 4 × Preis
    expect((await kauf2("franzbroetchen")).json()).toMatchObject({ ok: true, preis: 5 });
    const nachher = (await a.inject({ method: "POST", url: "/api/kiez/am-halt", headers: h(k1.cookie), payload: { halte: [{ lat: 51.3399, lon: 12.3815 }] } })).json().kieze[0];
    expect(nachher.sortiment.find((x: { id: string }) => x.id === "franzbroetchen").bestand).toBe(1);
    expect((await a.inject({ method: "POST", url: "/api/kiez/abholen", headers: h(v.cookie), payload: {} })).json()).toEqual({ summe: 17, anzahl: 2, verkauft: { franzbroetchen: 1 } });
    // Melden und Moderation
    expect((await a.inject({ method: "POST", url: `/api/kiez/${fund[0].id}/melden`, headers: h(k1.cookie), payload: {} })).json()).toEqual({ ok: true });
    expect((await a.inject({ url: "/api/moderation/kieze", headers: { cookie: k1.cookie } })).statusCode).toBe(403);
    await db.query("UPDATE konto SET rolle = 'moderator' WHERE email = 'kk2@example.org'");
    const mod = (await a.inject({ url: "/api/moderation/kieze", headers: { cookie: k2.cookie } })).json().kieze;
    expect(mod.find((x: { id: string }) => x.id === fund[0].id)).toMatchObject({ spitzname: "Tram-Fan 11", meldungen: 1, gesperrt: false });
    expect((await a.inject({ method: "POST", url: `/api/moderation/kieze/${fund[0].id}`, headers: h(k2.cookie), payload: { aktion: "sperren" } })).json()).toEqual({ ok: true });
    expect((await a.inject({ method: "POST", url: "/api/kiez/am-halt", headers: h(k1.cookie), payload: { halte: [{ lat: 51.3399, lon: 12.3815 }] } })).json().kieze).toHaveLength(0);
    expect((await a.inject({ url: "/api/kiez/ich", headers: { cookie: v.cookie } })).json().kiez.gesperrt).toBe(true);
    expect((await a.inject({ method: "DELETE", url: "/api/kiez", headers: h(v.cookie) })).json()).toEqual({ geschlossen: true });
    expect((await a.inject({ method: "POST", url: "/api/kiez/am-halt", headers: h(k1.cookie), payload: { halte: [{ lat: 51.3399, lon: 12.3815 }] } })).json().kieze).toHaveLength(0);
    expect((await a.inject({ method: "POST", url: "/api/kiez/am-halt", payload: { halte: [{ lat: 51.3399, lon: 12.3815 }] } })).statusCode).toBe(401);
  });

  it("Missbrauch und Betreiberantwort: Personendaten abgelehnt, Flut begrenzt, Widerspruch -> umstritten, Antwort nur Betreiber", async () => {
    const a = await app("offen");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 4 });
    const bc = await k.einladungErstellen({ rolle: "betreiber", betreiberName: "Testbahn GmbH" });
    const p1 = await anmelden(a, "m1@example.org", code);
    const p2 = await anmelden(a, "m2@example.org", code);
    const p3 = await anmelden(a, "m3@example.org", code);
    const be = await anmelden(a, "presse@testbahn.example", bc);
    expect((await a.inject({ url: "/api/auth/ich", headers: { cookie: be.cookie } })).json().konto).toMatchObject({ rolle: "betreiber", betreiberName: "Testbahn GmbH" });
    const basis = { fahrtId: "f9", haltId: "de_S9", haltName: "Testplatz", linie: "15", kategorie: "ausfall_anzeige" };
    const melde = (c: string, id: string, extra = {}) => a.inject({ method: "POST", url: "/api/meldungen", headers: { cookie: c, origin: ORIGIN }, payload: { ...basis, idempotenz: id, ...extra } });
    // Personendaten im Grund
    const r = await melde(p1.cookie, "m1-pers-01", { grund: "Fahrer Tel. 0341 1234567" });
    expect(r.statusCode).toBe(400); expect(r.json().fehler).toMatch(/Telefon/);
    // Flut: höchstens 10 Meldungen je Konto und Stunde
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await melde(p1.cookie, `m1-flut-${String(i).padStart(2, "0")}`, { haltId: `de_X${i}` })).statusCode);
    expect(codes.filter((c) => c === 429)).toHaveLength(2);
    // Widerspruch: zwei Gegenstimmen -> umstritten
    const id = (await db.query("SELECT m.id FROM meldung m JOIN konto k ON k.id = m.konto_id WHERE k.email = 'm1@example.org' AND halt_id = 'de_X0'")).rows[0].id;
    for (const c of [p2.cookie, p3.cookie]) await a.inject({ method: "POST", url: `/api/meldungen/${id}/stimme`, headers: { cookie: c, origin: ORIGIN }, payload: { wert: -1 } });
    let g = (await a.inject({ url: "/api/meldungen?haltId=de_X0" })).json().gruppen;
    expect(g[0].bewertung).toBe("umstritten");
    // Antwort: Nutzer 403, Betreiber 201 mit Absendername
    expect((await a.inject({ method: "POST", url: `/api/meldungen/${id}/antwort`, headers: { cookie: p2.cookie, origin: ORIGIN }, payload: { text: "Stimmt nicht" } })).statusCode).toBe(403);
    expect((await a.inject({ method: "POST", url: `/api/meldungen/${id}/antwort`, headers: { cookie: be.cookie, origin: ORIGIN }, payload: { text: "Fahrt verkehrt planmäßig, Anzeige gestört." } })).statusCode).toBe(201);
    g = (await a.inject({ url: "/api/meldungen?haltId=de_X0" })).json().gruppen;
    expect(g[0].antworten).toEqual([{ absender: "Testbahn GmbH", text: "Fahrt verkehrt planmäßig, Anzeige gestört.", um: expect.any(String) }]);
    // Betreiber darf nicht moderieren und nicht einladen
    expect((await a.inject({ method: "POST", url: `/api/moderation/meldungen/${id}`, headers: { cookie: be.cookie, origin: ORIGIN }, payload: { aktion: "ausblenden" } })).statusCode).toBe(403);
    expect((await a.inject({ method: "POST", url: "/api/einladungen", headers: { cookie: be.cookie, origin: ORIGIN }, payload: {} })).statusCode).toBe(403);
  });

  it("Einladungsmodus sperrt Daten-APIs ohne Sitzung; mit Sitzung erlaubt; fremder Origin 403", async () => {
    const a = await app("invite");
    expect((await a.inject({ url: "/api/nearby?lat=51.2&lon=12" })).statusCode).toBe(401);
    expect((await a.inject({ url: "/api/status" })).statusCode).toBe(200);
    const code = await new Konten(db).einladungErstellen({});
    const { cookie } = await anmelden(a, "a@example.org", code);
    expect((await a.inject({ url: "/api/nearby?lat=51.2&lon=12", headers: { cookie } })).statusCode).toBe(200);
    expect((await a.inject({ method: "POST", url: "/api/auth/abmelden", headers: { cookie, origin: "https://boese.example" } })).statusCode).toBe(403);
  });

  it("Link-Anfragen je Adresse begrenzt (3 / 15 min)", async () => {
    const a = await app("offen");
    const code = await new Konten(db).einladungErstellen({ maxNutzungen: 10 });
    for (let i = 0; i < 5; i++) await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "viel@example.org", einladung: code } });
    await new Promise((x) => setTimeout(x, 30));
    expect(post).toHaveLength(3);
  });

  it("Meldungen: Wiederholung zählt einmal, zwei Personen = mehrfach gemeldet, Stimmen, Moderation, Kontolöschung", async () => {
    const a = await app("offen");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 5 });
    const mod = await k.einladungErstellen({ rolle: "moderator" });
    const p1 = await anmelden(a, "p1@example.org", code);
    const p2 = await anmelden(a, "p2@example.org", code);
    const m = await anmelden(a, "mod@example.org", mod);
    const basis = { fahrtId: "f1", haltId: "de_S2", haltName: "Testhausen", linie: "S1", kategorie: "wartezeit", minuten: 8 };
    const melde = (c: string, id: string, extra = {}) => a.inject({ method: "POST", url: "/api/meldungen", headers: { cookie: c, origin: ORIGIN }, payload: { ...basis, idempotenz: id, ...extra } });
    expect((await a.inject({ method: "POST", url: "/api/meldungen", headers: { origin: ORIGIN }, payload: { ...basis, idempotenz: "x1234567" } })).statusCode).toBe(401);
    expect((await melde(p1.cookie, "p1-aaaaaa")).statusCode).toBe(201);
    expect((await melde(p1.cookie, "p1-aaaaaa")).statusCode).toBe(200); // idempotent
    expect((await melde(p1.cookie, "p1-bbbbbb", { minuten: 10 })).statusCode).toBe(200); // Wiederholung -> aktualisiert
    let g = (await a.inject({ url: "/api/meldungen?fahrtId=f1", headers: { cookie: p2.cookie } })).json().gruppen;
    expect(g[0]).toMatchObject({ kategorie: "wartezeit", personen: 1, minutenMedian: 10, bewertung: "unbestaetigt", eigene: false });
    expect(JSON.stringify(g)).not.toMatch(/p1@example|konto/);
    await melde(p2.cookie, "p2-aaaaaa", { minuten: 6 });
    g = (await a.inject({ url: "/api/meldungen?fahrtId=f1" })).json().gruppen;
    expect(g[0]).toMatchObject({ personen: 2, minutenMedian: 8, bewertung: "mehrfach_gemeldet" });
    // Kurzübersicht für Listen: ohne Autor, mit Bewertung
    const ue = (await a.inject({ method: "POST", url: "/api/meldungen/uebersicht", headers: { origin: ORIGIN }, payload: { fahrtIds: ["f1", "f2"] } })).json().fahrten;
    expect(ue).toEqual({ f1: { kategorie: "wartezeit", text: expect.any(String), personen: 2, minutenMedian: 8, bewertung: "mehrfach_gemeldet", weitere: 0 } });
    // Stimmen: eigene verboten, fremde einmal (Änderung überschreibt)
    const ids: string[] = g[0].meldungIds;
    const eigene = (await db.query("SELECT m.id FROM meldung m JOIN konto k ON k.id = m.konto_id WHERE k.email = 'p1@example.org'")).rows[0].id;
    expect((await a.inject({ method: "POST", url: `/api/meldungen/${eigene}/stimme`, headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { wert: 1 } })).statusCode).toBe(400);
    const fremd = ids.find((i) => i !== eigene)!;
    await a.inject({ method: "POST", url: `/api/meldungen/${fremd}/stimme`, headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { wert: 1 } });
    await a.inject({ method: "POST", url: `/api/meldungen/${fremd}/stimme`, headers: { cookie: p1.cookie, origin: ORIGIN }, payload: { wert: -1 } });
    expect((await db.query("SELECT count(*)::int n FROM meldung_stimme")).rows[0].n).toBe(1);
    // Moderation: Nutzer 403, Moderator blendet aus
    expect((await a.inject({ url: "/api/moderation/meldungen", headers: { cookie: p1.cookie } })).statusCode).toBe(403);
    const liste = (await a.inject({ url: "/api/moderation/meldungen", headers: { cookie: m.cookie } })).json().meldungen;
    expect(liste).toHaveLength(2);
    expect(JSON.stringify(liste)).not.toMatch(/@example/);
    await a.inject({ method: "POST", url: `/api/moderation/meldungen/${eigene}`, headers: { cookie: m.cookie, origin: ORIGIN }, payload: { aktion: "ausblenden", grund: "Test" } });
    g = (await a.inject({ url: "/api/meldungen?fahrtId=f1" })).json().gruppen;
    expect(g[0].personen).toBe(1);
    // Kontolöschung entfernt Meldungen und Sitzungen
    expect((await a.inject({ method: "DELETE", url: "/api/konto", headers: { cookie: p2.cookie, origin: ORIGIN } })).json()).toEqual({ geloescht: true });
    expect((await db.query("SELECT count(*)::int n FROM meldung m JOIN konto k ON k.id = m.konto_id WHERE k.email = 'p2@example.org'")).rows[0].n).toBe(0);
    expect((await a.inject({ url: "/api/auth/ich", headers: { cookie: p2.cookie } })).json().angemeldet).toBe(false);
  });

  it("Freunde: Code, Partner, Standort nur beidseitig, gemeinsam fahren, Kommentare nur für Freunde, Wortfilter", async () => {
    const a = await app("offen");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 3 });
    const p1 = await anmelden(a, "fr1@example.org", code), p2 = await anmelden(a, "fr2@example.org", code), p3 = await anmelden(a, "fr3@example.org", code);
    const req = (c: string, method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: unknown) => a.inject({ method, url, headers: { cookie: c, origin: ORIGIN }, ...(payload !== undefined ? { payload: payload as object } : {}) });
    // ohne Profil kein Code; Wortfilter beim Spitznamen
    expect((await req(p1.cookie, "POST", "/api/freunde/code")).statusCode).toBe(409);
    expect((await req(p1.cookie, "PUT", "/api/freunde/profil", { spitzname: "Arschloch", figur: null })).statusCode).toBe(400);
    for (const [c, n] of [[p1.cookie, "Lea"], [p2.cookie, "Mia"], [p3.cookie, "Tom"]] as const) expect((await req(c, "PUT", "/api/freunde/profil", { spitzname: n, figur: { haut: 1 } })).statusCode).toBe(200);
    const c1 = (await req(p1.cookie, "POST", "/api/freunde/code")).json().code as string;
    expect(c1).toMatch(/^[A-Z2-9]{8}$/);
    expect((await req(p1.cookie, "POST", "/api/freunde/einloesen", { code: c1 })).json().fehler).toMatch(/eigener Code/);
    const c1b = (await req(p1.cookie, "POST", "/api/freunde/code")).json().code as string;
    expect((await req(p2.cookie, "POST", "/api/freunde/einloesen", { code: c1b.toLowerCase() })).json()).toMatchObject({ ok: true, spitzname: "Lea" });
    expect((await req(p3.cookie, "POST", "/api/freunde/einloesen", { code: c1b })).statusCode).toBe(400); // verbraucht
    const l2 = (await req(p2.cookie, "GET", "/api/freunde")).json();
    expect(l2.freunde).toHaveLength(1);
    const lea = l2.freunde[0].id as string;
    const mia = (await req(p1.cookie, "GET", "/api/freunde")).json().freunde[0].id as string;
    expect(JSON.stringify(l2)).not.toMatch(/example\.org/); // nie E-Mail
    // Fremder (p3) kann nichts mit Lea anfangen
    expect((await req(p3.cookie, "PUT", `/api/freunde/${lea}/standort`, { dauer: "1h" })).statusCode).toBe(404);
    expect((await req(p3.cookie, "POST", `/api/freunde/${lea}/fahrt`, { reise: { id: "x" }, ende: new Date(Date.now() + 3_600_000).toISOString() })).statusCode).toBe(404);
    // Partner: Vorschlag + Bestätigung
    expect((await req(p1.cookie, "POST", `/api/freunde/${mia}/partner`)).json().zustand).toBe("vorgeschlagen");
    expect((await req(p2.cookie, "GET", "/api/freunde")).json().freunde[0].partnerAnfrage).toBe("freund");
    expect((await req(p2.cookie, "POST", `/api/freunde/${lea}/partner`)).json().zustand).toBe("partner");
    // Standort: nur einseitig -> keine Position angenommen, nichts sichtbar
    await req(p1.cookie, "PUT", `/api/freunde/${mia}/standort`, { dauer: "1h" });
    expect((await req(p1.cookie, "POST", "/api/freunde/standort", { lat: 51.34, lon: 12.38, genauigkeitM: 10 })).json().geteilt).toBe(false);
    expect((await req(p2.cookie, "GET", "/api/freunde")).json().freunde[0].standort).toBeNull();
    // beidseitig -> sichtbar
    await req(p2.cookie, "PUT", `/api/freunde/${lea}/standort`, { dauer: "dauerhaft" });
    expect((await req(p1.cookie, "POST", "/api/freunde/standort", { lat: 51.34, lon: 12.38, genauigkeitM: 10 })).json().geteilt).toBe(true);
    const f2 = (await req(p2.cookie, "GET", "/api/freunde")).json().freunde[0];
    expect(f2.standort).toMatchObject({ lat: 51.34, lon: 12.38 });
    expect(f2.ichTeileBis).toBe("dauerhaft");
    // Position außerhalb Deutschlands / Unsinn abgelehnt
    expect((await req(p1.cookie, "POST", "/api/freunde/standort", { lat: 40, lon: 12, genauigkeitM: 10 })).statusCode).toBe(400);
    // Lea beendet -> Position sofort weg
    await req(p1.cookie, "PUT", `/api/freunde/${mia}/standort`, { dauer: "aus" });
    expect((await req(p2.cookie, "GET", "/api/freunde")).json().freunde[0].standort).toBeNull();
    expect((await db.query("SELECT count(*)::int n FROM standort_live")).rows[0].n).toBe(0);
    // Gemeinsam fahren
    const ende = new Date(Date.now() + 3_600_000).toISOString();
    expect((await req(p1.cookie, "POST", `/api/freunde/${mia}/fahrt`, { reise: { id: "r1", abschnitte: [] }, ende })).statusCode).toBe(201);
    const ft = (await req(p2.cookie, "GET", "/api/freunde")).json().fahrten;
    expect(ft).toMatchObject([{ richtung: "an_mich", freund: lea, spitzname: "Lea", reise: { id: "r1" }, angenommen: false, freundAktiv: false }]);
    // Lea sieht ihre ausgehende Einladung; Mia kann vor dem Annehmen nicht „begleite gerade“ melden, Tom gar nicht
    expect((await req(p1.cookie, "GET", "/api/freunde")).json().fahrten).toMatchObject([{ richtung: "von_mir", freund: mia, spitzname: "Mia", angenommen: false, freundAktiv: false }]);
    expect((await req(p2.cookie, "POST", `/api/freunde/fahrten/${ft[0].id}/aktiv`, { aktiv: true })).statusCode).toBe(404);
    expect((await req(p3.cookie, "POST", `/api/freunde/fahrten/${ft[0].id}/aktiv`, { aktiv: true })).statusCode).toBe(404);
    expect((await req(p1.cookie, "POST", `/api/freunde/fahrten/${ft[0].id}/aktiv`, { aktiv: true })).json()).toEqual({ ok: true });
    expect((await req(p2.cookie, "GET", "/api/freunde")).json().fahrten[0].freundAktiv).toBe(true);
    expect((await req(p3.cookie, "POST", `/api/freunde/fahrten/${ft[0].id}`, { annehmen: true })).statusCode).toBe(404);
    expect((await req(p2.cookie, "POST", `/api/freunde/fahrten/${ft[0].id}`, { annehmen: true })).json()).toEqual({ ok: true });
    expect((await req(p2.cookie, "POST", `/api/freunde/fahrten/${ft[0].id}/aktiv`, { aktiv: true })).json()).toEqual({ ok: true });
    expect((await req(p1.cookie, "GET", "/api/freunde")).json().fahrten[0]).toMatchObject({ angenommen: true, freundAktiv: true });
    await req(p1.cookie, "POST", `/api/freunde/fahrten/${ft[0].id}/aktiv`, { aktiv: false });
    expect((await req(p2.cookie, "GET", "/api/freunde")).json().fahrten[0].freundAktiv).toBe(false);
    // Mitteilung zur Einladung – nur bekannte Push-Dienste, neutraler Text, genau einmal, ohne Abo kein Versand
    const abo = { endpoint: "https://web.push.apple.com/QGeinladung1", keys: { p256dh: "BPtestschluessel0123456789", auth: "authtest0123" } };
    expect((await req(p2.cookie, "PUT", "/api/konto/push", { ...abo, endpoint: "https://evil.example/x" })).statusCode).toBe(400);
    expect((await req(p2.cookie, "PUT", "/api/konto/push", abo)).json()).toEqual({ ok: true });
    const gesendet: { an: string; text: string }[] = [];
    const sender: PushSender = async (a, n) => { gesendet.push({ an: a.endpoint, text: n }); return { status: 201 }; };
    await db.query("UPDATE fahrt_geteilt SET push_status = 'offen'"); // die angenommene Einladung oben entfällt
    expect((await einladungenVersenden(db, sender, new Date())).versendet).toBe(0);
    expect((await req(p1.cookie, "POST", `/api/freunde/${mia}/fahrt`, { reise: { id: "r2", abschnitte: [] }, ende })).statusCode).toBe(201);
    expect((await req(p2.cookie, "POST", `/api/freunde/${lea}/fahrt`, { reise: { id: "r3", abschnitte: [] }, ende })).statusCode).toBe(201); // Lea hat kein Abo
    expect(await einladungenVersenden(db, sender, new Date())).toEqual({ versendet: 1, ohneAbo: 1, fehlgeschlagen: 0 });
    expect(gesendet).toHaveLength(1);
    expect(gesendet[0]!.an).toBe(abo.endpoint);
    expect(JSON.parse(gesendet[0]!.text)).toMatchObject({ ...EINLADUNG_TEXT, url: "/?fahrten=einladungen" });
    expect(gesendet[0]!.text).not.toMatch(/Lea|r2/);
    expect((await einladungenVersenden(db, sender, new Date())).versendet).toBe(0);
    await req(p2.cookie, "DELETE", "/api/konto/push", { endpoint: abo.endpoint });
    expect((await db.query("SELECT count(*)::int n FROM konto_push")).rows[0].n).toBe(0);
    // Kommentare: Lea meldet mit Grund; Mia (Freundin) sieht ihn mit Spitzname, Tom nicht
    const melde = { idempotenz: "freund-melde-1", fahrtId: "f|1", haltId: "h1", haltName: "Halt", linie: "11", kategorie: "ueberfuellung", grund: "Klassenfahrt an Bord" };
    expect((await req(p1.cookie, "POST", "/api/meldungen", melde)).statusCode).toBeLessThan(300);
    expect((await req(p1.cookie, "POST", "/api/meldungen", { ...melde, idempotenz: "freund-melde-2", kategorie: "wartezeit", minuten: 5, grund: "So ein Idiot von Fahrer" })).statusCode).toBe(400);
    const sicht = async (c: string) => (await req(c, "GET", "/api/meldungen?fahrtId=f%7C1")).json().gruppen[0].kommentare;
    expect(await sicht(p2.cookie)).toMatchObject([{ von: "Lea", text: "Klassenfahrt an Bord" }]);
    expect(await sicht(p1.cookie)).toMatchObject([{ von: "Du" }]);
    expect(await sicht(p3.cookie)).toEqual([]);
    // Entfernen: Freundschaft und geteilte Fahrten weg
    expect((await req(p2.cookie, "DELETE", `/api/freunde/${lea}`)).json()).toEqual({ ok: true });
    expect((await req(p1.cookie, "GET", "/api/freunde")).json().freunde).toEqual([]);
    expect(await sicht(p2.cookie)).toEqual([]);
  });

  it("Freunde belohnen: gemeinsam gefahren nur unter Freunden, Partner seit, Freundes-Kiez, Geschenke einmalig mit Plausibilität", async () => {
    const a = await app("offen");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 3 });
    await k.adminSicherstellen("chef@example.org");
    const chef = await anmelden(a, "chef@example.org");
    const p1 = await anmelden(a, "gb1@example.org", code), p2 = await anmelden(a, "gb2@example.org", code), p3 = await anmelden(a, "gb3@example.org", code);
    const req = (c: string, method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: unknown) => a.inject({ method, url, headers: { cookie: c, origin: ORIGIN }, ...(payload !== undefined ? { payload: payload as object } : {}) });
    for (const [c, n] of [[p1.cookie, "Lea"], [p2.cookie, "Mia"], [p3.cookie, "Tom"], [chef.cookie, "Chef"]] as const) await req(c, "PUT", "/api/freunde/profil", { spitzname: n, figur: null });
    const befreunden = async (x: string, y: string) => { const c = (await req(x, "POST", "/api/freunde/code")).json().code; await req(y, "POST", "/api/freunde/einloesen", { code: c }); };
    await befreunden(p1.cookie, p2.cookie);
    await befreunden(chef.cookie, p1.cookie);
    const lea = (await req(p2.cookie, "GET", "/api/freunde")).json().freunde[0].id as string;
    const mia = (await req(p1.cookie, "GET", "/api/freunde")).json().freunde.find((f: { spitzname: string }) => f.spitzname === "Mia").id as string;
    // Gemeinsam: Lea meldet zuerst (noch niemand), Mia später → beide sehen einander; Tom (kein Freund) auf derselben Fahrt nie
    expect((await req(p1.cookie, "POST", "/api/freunde/gemeinsam", { fahrtId: "trip-1" })).json().freunde).toEqual([]);
    expect((await req(p3.cookie, "POST", "/api/freunde/gemeinsam", { fahrtId: "trip-1" })).json().freunde).toEqual([]);
    expect((await req(p2.cookie, "POST", "/api/freunde/gemeinsam", { fahrtId: "trip-1" })).json().freunde).toEqual([{ freund: lea, spitzname: "Lea", partner: false, fahrtId: "trip-1" }]);
    expect((await req(p1.cookie, "POST", "/api/freunde/gemeinsam", { fahrtId: null })).json().freunde).toMatchObject([{ freund: mia, spitzname: "Mia" }]);
    expect((await req(p3.cookie, "POST", "/api/freunde/gemeinsam", { fahrtId: null })).json().freunde).toEqual([]);
    expect((await req(p3.cookie, "POST", "/api/freunde/gemeinsam", { fahrtId: 5 })).statusCode).toBe(400);
    // Partner: seit wann (für die Auszeichnung), beim Beenden wieder leer
    await req(p1.cookie, "POST", `/api/freunde/${mia}/partner`); await req(p2.cookie, "POST", `/api/freunde/${lea}/partner`);
    const ps = (await req(p2.cookie, "GET", "/api/freunde")).json().freunde[0].partnerSeit as string;
    expect(Math.abs(Date.parse(ps) - Date.now())).toBeLessThan(60_000);
    expect((await req(p2.cookie, "POST", "/api/freunde/gemeinsam", { fahrtId: null })).json().freunde[0].partner).toBe(true);
    // Freundes-Kiez: Konto-ID nur für Freunde
    const kiez = { haltName: "Testplatz", lat: 51.3, lon: 12.3, spitzname: "Lea", figur: {}, teile: [], sortiment: [{ id: "limo", preis: 5 }] };
    expect((await req(p1.cookie, "PUT", "/api/kiez", kiez)).statusCode).toBeLessThan(300);
    const amHalt = async (c: string) => (await req(c, "POST", "/api/kiez/am-halt", { halte: [{ lat: 51.3, lon: 12.3 }] })).json().kieze;
    expect((await amHalt(p2.cookie))[0].freundId).toBe(lea);
    expect((await amHalt(p3.cookie))[0].freundId).toBeUndefined();
    // Kiez eines Freundes lesend – nur Freunde, ohne Koordinaten; ohne geöffneten Kiez 404
    const fk = (await req(p2.cookie, "GET", `/api/freunde/${lea}/kiez`)).json();
    expect(fk).toEqual({ haltName: "Testplatz", spitzname: "Lea", figur: {}, teile: [] });
    const tomId = (await db.query("SELECT id FROM konto WHERE email = 'gb3@example.org'")).rows[0].id as string;
    expect((await req(p2.cookie, "GET", `/api/freunde/${tomId}/kiez`)).statusCode).toBe(404); // kein Freund
    expect((await req(p1.cookie, "GET", `/api/freunde/${mia}/kiez`)).json().fehler).toMatch(/noch nicht geöffnet/);
    expect((await req(p2.cookie, "GET", "/api/freunde/kein-uuid/kiez")).statusCode).toBe(400);
    // Geschenke: nur Admin, an Freund oder per Adresse; Fremde per Freund-ID abgelehnt
    expect((await req(p1.cookie, "POST", "/api/admin/geschenk", { email: "gb2@example.org", anzahl: 10 })).statusCode).toBe(403);
    expect((await req(chef.cookie, "POST", "/api/admin/geschenk", { freund: mia, anzahl: 10 })).statusCode).toBe(404);
    expect((await req(chef.cookie, "POST", "/api/admin/geschenk", { email: "niemand@example.org", anzahl: 10 })).statusCode).toBe(404);
    expect((await req(chef.cookie, "POST", "/api/admin/geschenk", { email: "gb2@example.org", anzahl: 501 })).statusCode).toBe(400);
    post.length = 0;
    const g1 = (await req(chef.cookie, "POST", "/api/admin/geschenk", { freund: lea, anzahl: 300, grund: "Danke fürs Testen" })).json();
    expect(g1.gesendet).toBe(true);
    expect(post.at(-1)).toMatchObject({ an: "gb1@example.org", betreff: "Du hast 300 Funken geschenkt bekommen" });
    await req(chef.cookie, "POST", "/api/admin/geschenk", { email: " GB2@example.org ", anzahl: 20, mail: false });
    expect(post).toHaveLength(1);
    expect((await req(chef.cookie, "GET", "/api/admin/geschenke")).json().geschenke).toHaveLength(2);
    // Einlösen genau einmal; fremdes Geschenk nicht
    const offen = (await req(p1.cookie, "GET", "/api/geschenke")).json().geschenke;
    expect(offen).toMatchObject([{ anzahl: 300, grund: "Danke fürs Testen", von: "Chef" }]);
    expect((await req(p2.cookie, "POST", `/api/geschenke/${offen[0].id}/einloesen`)).statusCode).toBe(409);
    // Plausibilität: Sicherung mit +600 an einem Tag geht nur mit dem eingelösten Geschenk durch
    const spiel = (f: number, g: number) => req(p1.cookie, "PUT", "/api/konto/spiel", { daten: { spiel: { funken: f }, figur: { aussehen: {}, um: 1 } }, geaendert: g });
    expect((await spiel(100, 1)).statusCode).toBe(200);
    expect((await spiel(700, 2)).statusCode).toBe(409);
    expect((await req(p1.cookie, "POST", `/api/geschenke/${offen[0].id}/einloesen`)).json()).toEqual({ anzahl: 300, grund: "Danke fürs Testen", teil: null, alsFunken: true });
    expect((await req(p1.cookie, "POST", `/api/geschenke/${offen[0].id}/einloesen`)).statusCode).toBe(409);
    expect((await req(p1.cookie, "GET", "/api/geschenke")).json().geschenke).toEqual([]);
    expect((await spiel(700, 3)).statusCode).toBe(200);
    // Freundes-Geschenke – Preis vom Server, nur an Freunde, Tagesgrenze, Teil oder als Funken
    const chefId = (await db.query("SELECT konto_id FROM konto_profil WHERE spitzname = 'Chef'")).rows[0].konto_id as string;
    expect((await req(p1.cookie, "POST", "/api/geschenke/teil", { freund: chefId, teil: "hut.linienmuetze" })).statusCode).toBe(400); // Ko-fi unverkäuflich
    expect((await req(p1.cookie, "POST", "/api/geschenke/teil", { freund: tomId, teil: "kiez.bank" })).statusCode).toBe(404); // kein Freund
    const t1 = (await req(p1.cookie, "POST", "/api/geschenke/teil", { freund: chefId, teil: "begleiter.hund" })).json();
    expect(t1.preis).toBe(220);
    expect((await req(p1.cookie, "POST", "/api/geschenke/teil", { freund: chefId, teil: "begleiter.katze" })).statusCode).toBe(429); // 220 + 200 > 300
    const t2 = (await req(p1.cookie, "POST", "/api/geschenke/teil", { freund: chefId, teil: "kiez.baum" })).json();
    const chefOffen = (await req(chef.cookie, "GET", "/api/geschenke")).json().geschenke as { id: string; teil: string | null; von: string }[];
    expect(chefOffen.filter((g) => g.teil).map((g) => g.teil).sort()).toEqual(["begleiter.hund", "kiez.baum"]);
    expect((await req(chef.cookie, "POST", `/api/geschenke/${t1.id}/einloesen`, {})).json()).toMatchObject({ teil: "begleiter.hund", alsFunken: false });
    expect((await req(chef.cookie, "POST", `/api/geschenke/${t2.id}/einloesen`, { alsFunken: true })).json()).toMatchObject({ teil: "kiez.baum", anzahl: 40, alsFunken: true });
    const summe = (await db.query("SELECT coalesce(sum(anzahl),0)::int s FROM funken_geschenk WHERE an = $1 AND (teil IS NULL OR als_funken)", [chefId])).rows[0].s as number;
    expect(summe).toBe(40); // nur das als Funken eingelöste Teil zählt für die Plausibilität
    // Tagesgrenze je Admin
    await db.query("UPDATE funken_geschenk SET anzahl = 1000");
    expect((await req(chef.cookie, "POST", "/api/admin/geschenk", { freund: lea, anzahl: 100 })).statusCode).toBe(429);
  });

  it("Heimathalte in der Konto-Sicherung: nur zum Server passende Halte, falsche Felder abgelehnt", async () => {
    const a = await app("offen");
    const code = await new Konten(db).einladungErstellen({ maxNutzungen: 1 });
    const p = await anmelden(a, "hs@example.org", code);
    const req = (method: "GET" | "PUT", url: string, payload?: unknown) => a.inject({ method, url, headers: { cookie: p.cookie, origin: ORIGIN }, ...(payload !== undefined ? { payload: payload as object } : {}) });
    expect((await req("PUT", "/api/konto/heimat/fest1", { lat: 51.1585, lon: 11.9688 })).statusCode).toBe(200);
    const halt = (lat: number, lon: number) => ({ name: "Testhalt", zusatz: null, lat, lon, seit: 1 });
    const heimat = { plaetze: { fest1: halt(51.1585, 11.9688), fest2: halt(52.52, 13.4) }, benutzt: ["fest1", "fest2"], letzteAenderung: null, geaendert: 20 };
    const daten = { spiel: { funken: 1, verdient: { g: 1 } }, figur: { aussehen: {}, um: 1 }, heimat };
    expect((await req("PUT", "/api/konto/spiel", { daten, geaendert: 20 })).statusCode).toBe(200);
    // fest2 kennt der Server nicht (an der Monatsregel vorbei) -> nicht gespeichert; fest1 bleibt mit Name und Lage
    const gelesen = (await req("GET", "/api/konto/spiel")).json() as { daten: { heimat: typeof heimat } };
    expect(Object.keys(gelesen.daten.heimat.plaetze)).toEqual(["fest1"]);
    expect(gelesen.daten.heimat.plaetze.fest1).toEqual(halt(51.1585, 11.9688));
    // lokale Messwerte oder unbekannte Felder werden nicht angenommen
    const mitVerkehr = { ...daten, heimat: { ...heimat, plaetze: { fest1: { ...halt(51.1585, 11.9688), verkehr: { abf: 3, um: 1 } } } } };
    expect((await req("PUT", "/api/konto/spiel", { daten: mitVerkehr, geaendert: 21 })).statusCode).toBe(400);
  });

  it("Heimatorte: 1 Änderung je Monat auch serverseitig, grob gerundet; Pause bei vielen fernen Anfragen, Admin-Freunde ausgenommen", async () => {
    const a = await app("offen");
    const k = new Konten(db);
    const code = await k.einladungErstellen({ maxNutzungen: 2 });
    const adminCode = await k.einladungErstellen({ email: "chef@example.org", rolle: "admin" });
    const p1 = await anmelden(a, "h1@example.org", code), p2 = await anmelden(a, "h2@example.org", code), chef = await anmelden(a, "chef@example.org", adminCode);
    const req = (c: string, method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: unknown) => a.inject({ method, url, headers: { cookie: c, origin: ORIGIN }, ...(payload !== undefined ? { payload: payload as object } : {}) });
    expect((await req(p1.cookie, "PUT", "/api/konto/heimat/fest1", { lat: 51.3173, lon: 12.2901 })).statusCode).toBe(200);
    expect((await req(p1.cookie, "PUT", "/api/konto/heimat/fest2", { lat: 51.05, lon: 13.74 })).statusCode).toBe(200); // erstes Belegen frei
    const gesp = (await db.query("SELECT lat, lon FROM konto_heimat WHERE platz = 'fest1'")).rows[0];
    expect(gesp.lat).toBeCloseTo(51.3, 5); expect(gesp.lon).toBeCloseTo(12.3, 5); // auf 0,05° gerundet
    expect((await req(p1.cookie, "PUT", "/api/konto/heimat/fest1", { lat: 51.34, lon: 12.37 })).statusCode).toBe(200); // erste Änderung
    const zweite = await req(p1.cookie, "PUT", "/api/konto/heimat/fest2", { lat: 52.52, lon: 13.4 });
    expect(zweite.statusCode).toBe(409); expect(zweite.json().fehler).toMatch(/einmal im Monat/);
    // Entfernen und neu belegen zählt als Änderung
    expect((await req(p1.cookie, "DELETE", "/api/konto/heimat/fest2")).statusCode).toBe(200);
    expect((await req(p1.cookie, "PUT", "/api/konto/heimat/fest2", { lat: 52.52, lon: 13.4 })).statusCode).toBe(409);
    expect((await req(p1.cookie, "GET", "/api/konto/heimat")).json().naechsteAenderung).toBeTruthy();
    // Entfernungsregel: 10 ferne Anfragen ok, die 11. pausiert; nah bleibt erlaubt? (Pause gilt dann für alles)
    const fern = (c: string) => req(c, "GET", "/api/nearby?lat=48.14&lon=11.58&radius=500&minuten=30");
    for (let i = 0; i < 10; i++) expect((await fern(p1.cookie)).statusCode).not.toBe(429);
    const elf = await fern(p1.cookie);
    expect(elf.statusCode).toBe(429); expect(elf.json().fehler).toMatch(/Pause/); expect(Number(elf.headers["retry-after"])).toBeGreaterThan(200);
    expect((await req(p1.cookie, "GET", "/api/nearby?lat=51.34&lon=12.37&radius=500&minuten=30")).statusCode).toBe(429); // während der Pause
    // Ohne Heimatort keine Regel; Admin-Freund ausgenommen
    for (let i = 0; i < 12; i++) expect((await fern(p2.cookie)).statusCode).not.toBe(429);
    await req(p2.cookie, "PUT", "/api/konto/heimat/fest1", { lat: 51.34, lon: 12.37 });
    await req(chef.cookie, "PUT", "/api/freunde/profil", { spitzname: "Chef", figur: null });
    await req(p2.cookie, "PUT", "/api/freunde/profil", { spitzname: "Mia", figur: null });
    const fc = (await req(chef.cookie, "POST", "/api/freunde/code")).json().code;
    await req(p2.cookie, "POST", "/api/freunde/einloesen", { code: fc });
    for (let i = 0; i < 14; i++) expect((await fern(p2.cookie)).statusCode).not.toBe(429);
  });

  it("Zugang anfragen: ohne Konto möglich, gleiche Antwort, Mail an Admin, Annehmen = Einladung per Mail, Ablehnen mit Grund", async () => {
    const a = await app("invite");
    const k = new Konten(db);
    const admin = await anmelden(a, "chef@example.org", await k.einladungErstellen({ email: "chef@example.org", rolle: "admin" }));
    const nutzerCode = await k.einladungErstellen({ email: "nutzer@example.org" });
    const nutzer = await anmelden(a, "nutzer@example.org", nutzerCode);
    post.length = 0;
    const frag = (b: object) => a.inject({ method: "POST", url: "/api/zugang/anfrage", headers: { origin: ORIGIN }, payload: b });
    // ohne Einverständnis / mit Honigtopf / mit Schimpfwort abgelehnt
    expect((await frag({ email: "neu@example.org", zweck: "ausprobieren" })).statusCode).toBe(400);
    expect((await frag({ email: "neu@example.org", zweck: "ausprobieren", einverstanden: true, webseite: "spam" })).statusCode).toBe(400);
    expect((await frag({ email: "neu@example.org", zweck: "ausprobieren", einverstanden: true, text: "ihr Idioten" })).statusCode).toBe(400);
    const r1 = await frag({ email: "Neu@Example.org", name: "Mia", zweck: "pendeln", text: "Ich fahre täglich S1", einverstanden: true });
    const r2 = await frag({ email: "nutzer@example.org", zweck: "pendeln", einverstanden: true }); // hat schon ein Konto
    expect(r1.statusCode).toBe(202); expect(r2.statusCode).toBe(202); expect(r1.json()).toEqual(r2.json()); // nichts verraten
    await new Promise((x) => setTimeout(x, 30));
    expect(post.filter((m) => m.an === "chef@example.org").length).toBe(1);
    expect(post.find((m) => m.an === "chef@example.org")!.text).toMatch(/Zweck: Für meine täglichen Wege/);
    // Nur Verwaltung sieht die Liste
    expect((await a.inject({ url: "/api/zugang/anfragen", headers: { cookie: nutzer.cookie } })).statusCode).toBe(403);
    const liste = (await a.inject({ url: "/api/zugang/anfragen", headers: { cookie: admin.cookie } })).json().anfragen;
    expect(liste).toMatchObject([{ email: "neu@example.org", name: "Mia", zweck: "pendeln", status: "offen" }]);
    // Annehmen -> Einladung per Mail; damit klappt die Anmeldung
    post.length = 0;
    const an = await a.inject({ method: "POST", url: `/api/zugang/anfragen/${liste[0].id}`, headers: { cookie: admin.cookie, origin: ORIGIN }, payload: { annehmen: true } });
    expect(an.json()).toEqual({ ok: true, mailGesendet: true });
    const einladung = post.find((m) => m.an === "neu@example.org")!.text;
    const code = /einladung=([A-Za-z0-9_-]+)/.exec(einladung)![1]!;
    const neu = await anmelden(a, "neu@example.org", code);
    expect((await a.inject({ url: "/api/auth/ich", headers: { cookie: neu.cookie } })).json().angemeldet).toBe(true);
    expect((await a.inject({ method: "POST", url: `/api/zugang/anfragen/${liste[0].id}`, headers: { cookie: admin.cookie, origin: ORIGIN }, payload: { annehmen: true } })).statusCode).toBe(404); // schon entschieden
    // Ablehnen mit Grund
    await frag({ email: "presse@example.org", zweck: "presse", einverstanden: true });
    const id2 = (await a.inject({ url: "/api/zugang/anfragen", headers: { cookie: admin.cookie } })).json().anfragen.find((x: { email: string }) => x.email === "presse@example.org").id;
    post.length = 0;
    await a.inject({ method: "POST", url: `/api/zugang/anfragen/${id2}`, headers: { cookie: admin.cookie, origin: ORIGIN }, payload: { annehmen: false, grund: "Gerade nur Familie und Freunde" } });
    expect(post.find((m) => m.an === "presse@example.org")!.text).toMatch(/Begründung: Gerade nur Familie und Freunde/);
  });

  it("Fehler melden: 1×/Stunde, Bot-Schutz, Mail mit Sperr-Links, Bestätigung, Sperre stumm, Verwaltung", async () => {
    const a = await app("invite");
    const k = new Konten(db);
    const admin = await anmelden(a, "chef@example.org", await k.einladungErstellen({ email: "chef@example.org", rolle: "admin" }));
    const nutzer = await anmelden(a, "melder@example.org", await k.einladungErstellen({ email: "melder@example.org" }));
    post.length = 0;
    const melde = (c: string | null, b: object, ip = "10.0.0.1") => a.inject({ method: "POST", url: "/api/fehler/melden", remoteAddress: ip, headers: { origin: ORIGIN, ...(c ? { cookie: c } : {}) }, payload: b });
    const gut = { text: "Karte bleibt beim Zoomen hängen", kontext: { seite: "radar", version: "test" }, dauerMs: 8000 };
    expect((await melde(nutzer.cookie, { ...gut, dauerMs: 500 })).statusCode).toBe(400); // zu schnell (Bot)
    expect((await melde(nutzer.cookie, { ...gut, webseite: "x" })).statusCode).toBe(400); // Honigtopf
    expect((await melde(nutzer.cookie, { ...gut, text: "kurz" })).statusCode).toBe(400);
    expect((await melde(nutzer.cookie, { ...gut, text: "Ihr Idioten, nichts geht" })).statusCode).toBe(400);
    expect((await melde(nutzer.cookie, gut)).statusCode).toBe(201);
    expect((await melde(nutzer.cookie, gut, "10.0.0.9")).statusCode).toBe(429); // gleiches Konto, andere IP
    expect((await melde(null, gut)).statusCode).toBe(429); // gleiche IP ohne Konto
    await new Promise((x) => setTimeout(x, 30));
    const mail = post.find((m) => m.an === "chef@example.org")!.text;
    expect(mail).toMatch(/Karte bleibt beim Zoomen/); expect(mail).toMatch(/melder@example.org/);
    const link = /IP sperren: \S+\/api\/fehler\/sperre\?t=(\S+)/.exec(mail)![1]!;
    // GET zeigt nur die Bestätigung, sperrt nicht
    const bestaetigung = await a.inject({ url: `/api/fehler/sperre?t=${link}` });
    expect(bestaetigung.statusCode).toBe(200); expect(bestaetigung.body).toMatch(/<form method="post"/);
    expect((await db.query("SELECT count(*)::int n FROM sperre")).rows[0].n).toBe(0);
    expect((await a.inject({ url: `/api/fehler/sperre?t=${link.slice(0, -2)}xx` })).statusCode).toBe(400); // gefälscht
    const sperre = await a.inject({ method: "POST", url: "/api/fehler/sperre", headers: { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded" }, payload: `t=${encodeURIComponent(link)}` });
    expect(sperre.statusCode).toBe(200); expect(sperre.body).toMatch(/Gesperrt/);
    // Gesperrte IP: Antwort gleich (201), aber nichts gespeichert, keine Mail
    await db.query("UPDATE fehlerbericht SET erstellt_um = now() - interval '2 hours'");
    post.length = 0;
    expect((await melde(null, gut)).statusCode).toBe(201);
    expect((await db.query("SELECT count(*)::int n FROM fehlerbericht")).rows[0].n).toBe(1);
    await new Promise((x) => setTimeout(x, 30));
    expect(post.length).toBe(0);
    // Verwaltung: Liste, Sperre aufheben, erledigt; Nutzer darf nicht
    expect((await a.inject({ url: "/api/fehler", headers: { cookie: nutzer.cookie } })).statusCode).toBe(403);
    const l = (await a.inject({ url: "/api/fehler", headers: { cookie: admin.cookie } })).json().berichte;
    expect(l).toMatchObject([{ konto: "melder@example.org", ipGesperrt: true, kontoGesperrt: false, status: "offen" }]);
    const akt = (aktion: string) => a.inject({ method: "POST", url: `/api/fehler/${l[0].id}`, headers: { cookie: admin.cookie, origin: ORIGIN }, payload: { aktion } });
    expect((await akt("ip_frei")).statusCode).toBe(200);
    expect((await akt("erledigt")).statusCode).toBe(200);
    expect((await a.inject({ url: "/api/fehler", headers: { cookie: admin.cookie } })).json().berichte[0]).toMatchObject({ ipGesperrt: false, status: "erledigt" });
  });
  it("Betrieb: Einladungsmodus zur Laufzeit, freie Registrierung, Statistik, Messung, Alarm-Bericht", async () => {
    const mail = async (an: string, betreff: string, text: string, html?: string) => { post.push({ an, text, betreff, html }); };
    const b = new Betrieb(db, { zugangStandard: "invite", mail, berichtAn: [], appOrigin: ORIGIN, routerBasis: null });
    await b.laden();
    const a = await app("invite", b);
    const k = new Konten(db);
    await k.adminSicherstellen("chefin@example.org");
    const admin = (await anmelden(a, "chefin@example.org")).cookie;
    const code = await k.einladungErstellen({});
    const nutzer = (await anmelden(a, "nutzer@example.org", code)).cookie;
    // nur Admin
    expect((await a.inject({ url: "/api/admin/betrieb", headers: { cookie: nutzer } })).statusCode).toBe(403);
    expect((await a.inject({ method: "PUT", url: "/api/admin/zugang", headers: { cookie: nutzer, origin: ORIGIN }, payload: { nurMitAnmeldung: false, registrierungFrei: true } })).statusCode).toBe(403);
    expect((await a.inject({ url: "/api/admin/betrieb" })).statusCode).toBe(401);
    // Einladungsmodus an: fremde Adresse bekommt keine Mail
    post.length = 0;
    await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "neu@example.org" } });
    await new Promise((r) => setTimeout(r, 20));
    expect(post).toHaveLength(0);
    // Admin schaltet aus: offen lesen + freie Registrierung
    const s = await a.inject({ method: "PUT", url: "/api/admin/zugang", headers: { cookie: admin, origin: ORIGIN }, payload: { nurMitAnmeldung: false, registrierungFrei: true } });
    expect(s.json().zugang).toMatchObject({ nurMitAnmeldung: false, registrierungFrei: true });
    expect((await a.inject({ url: "/api/auth/ich" })).json()).toMatchObject({ zugang: "offen", registrierungFrei: true });
    expect((await a.inject({ url: "/api/nearby?lat=51.2&lon=12" })).statusCode).toBe(200);
    const neu = await anmelden(a, "neu@example.org");
    expect((await a.inject({ url: "/api/auth/ich", headers: { cookie: neu.cookie } })).json()).toMatchObject({ angemeldet: true, konto: { email: "neu@example.org", rolle: "nutzer" } });
    // Link angefordert, dann Registrierung geschlossen: Einlösen legt kein Konto an
    post.length = 0;
    await a.inject({ method: "POST", url: "/api/auth/link", headers: { origin: ORIGIN }, payload: { email: "spaet@example.org" } });
    await new Promise((r) => setTimeout(r, 20));
    const token = tokenAus(post.at(-1)!.text);
    await a.inject({ method: "PUT", url: "/api/admin/zugang", headers: { cookie: admin, origin: ORIGIN }, payload: { nurMitAnmeldung: true, registrierungFrei: false } });
    expect((await a.inject({ method: "POST", url: "/api/auth/einloesen", headers: { origin: ORIGIN }, payload: { token } })).statusCode).toBe(400);
    expect((await db.query("SELECT 1 FROM konto WHERE email = 'spaet@example.org'")).rowCount).toBe(0);
    expect((await a.inject({ url: "/api/nearby?lat=51.2&lon=12" })).statusCode).toBe(401);
    // bestehendes Konto bleibt nutzbar
    expect((await a.inject({ url: "/api/nearby?lat=51.2&lon=12", headers: { cookie: neu.cookie } })).statusCode).toBe(200);
    // Einstellung überlebt einen Neustart
    const b2 = new Betrieb(db, { zugangStandard: "offen", mail, berichtAn: [], appOrigin: ORIGIN, routerBasis: null });
    await b2.laden();
    expect(b2.zugang()).toMatchObject({ nurMitAnmeldung: true, registrierungFrei: false });
    b2.stoppen();
    // Statistik: Konten und Besucher (nur gezählt, keine IP in der DB)
    const st = (await a.inject({ url: "/api/admin/betrieb", headers: { cookie: admin } })).json();
    expect(st.statistik.konten).toMatchObject({ gesamt: 3, neu24h: 3, verwaltung: 1 });
    expect(st.statistik.besucher.heute).toBeGreaterThanOrEqual(1);
    expect(st.statistik.besucher.angemeldetHeute).toBe(1); // nur „neu“ hat Daten abgerufen, Admin-Aufrufe zählen nicht
    expect(st.statistik.tage).toHaveLength(30);
    expect(st.jetzt.kerne).toBeGreaterThan(0);
    // Messung speichern -> Verlauf; Tageszahlen ohne IP
    await b.messen(true);
    expect((await a.inject({ url: "/api/admin/betrieb", headers: { cookie: admin } })).json().verlauf).toHaveLength(1);
    const tag = (await db.query("SELECT * FROM nutzung_tag")).rows[0];
    expect(Object.keys(tag).sort()).toEqual(["anfragen", "angemeldet", "besucher", "tag"]);
    // Alarme aus Grenzwerten
    const w = { ...(st.jetzt as Messwerte), last5: 99, kerne: 4, routerOk: false, routerMs: 5000, besucher60: 999 };
    expect(b.alarme(w, 0).map((x) => x.art)).toEqual(expect.arrayContaining(["last", "router", "ansturm"]));
    // Bericht jetzt senden: an Admins (ohne BERICHT_EMAIL), Text + HTML
    post.length = 0;
    const r = await a.inject({ method: "POST", url: "/api/admin/bericht", headers: { cookie: admin, origin: ORIGIN }, payload: {} });
    expect(r.json()).toEqual({ gesendet: 1 });
    expect(post[0]).toMatchObject({ an: "chefin@example.org" });
    expect(post[0]!.text).toMatch(/== Server ==/);
    expect(post[0]!.html).toMatch(/<table/);
    b.stoppen();
  });
});
