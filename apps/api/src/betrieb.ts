/**
 * Betrieb aus der App: Zugangsschalter zur Laufzeit, Nutzungszahlen und Leistungsmessung mit Alarm-Bericht.
 *
 * Datenschutz:
 * - IP-Adressen werden nur im Arbeitsspeicher gezählt, als HMAC mit einem Tagesschlüssel, der nie gespeichert
 *   und um Mitternacht verworfen wird. In der Datenbank landen nur Tageszahlen (wie viele, nicht wer).
 * - Messwerte enthalten keine Personen- oder Ortsdaten.
 */
import { createHmac, randomBytes } from "node:crypto";
import { statfs } from "node:fs/promises";
import os from "node:os";
import { monitorEventLoopDelay } from "node:perf_hooks";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { MailSender } from "./mail.ts";

export interface Zugang { nurMitAnmeldung: boolean; registrierungFrei: boolean; geaendertUm: string | null }

/** Grenzwerte für Alarme; Pause je Alarmart, damit bei anhaltender Last nicht jede Messung eine Mail auslöst. */
export const SCHWELLEN = {
  lastJeKern: 1.5,          // Last (5 min) je CPU-Kern
  speicherProzent: 90,      // belegter Arbeitsspeicher des Servers
  plattenProzent: 90,
  p95Ms: 2000,              // 95 % der API-Antworten schneller als …
  fehlerAnteil: 0.05,       // Anteil 5xx
  eventLoopMs: 250,         // Verzögerung der API (p99)
  besucherStunde: 300,      // Hinweis für den Einladungsmodus
  neueKontenTag: 100,
  pauseStunden: 6,
  intervallMin: 5,
  aufbewahrungTage: 30,
} as const;

export interface Messwerte {
  um: string;
  last1: number; last5: number; last15: number; kerne: number;
  speicherGesamt: number; speicherFrei: number; prozessRss: number;
  platteGesamt: number | null; platteFrei: number | null;
  dbGroesse: number | null; dbVerbindungen: number | null;
  anfragen: number; anfragenJeMin: number; p50: number | null; p95: number | null; p99: number | null;
  fehler5xx: number; begrenzt429: number; eventLoopP99: number;
  routerOk: boolean | null; routerMs: number | null;
  besucher5: number; besucher60: number; besucherHeute: number; angemeldetHeute: number;
  langsam: { route: string; p95: number; anzahl: number }[];
}

export interface Alarm { art: string; titel: string; wert: string; grenze: string }

const tag = (d = new Date()) => d.toISOString().slice(0, 10);
const quantil = (s: number[], q: number) => (s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))]! : null);
const gb = (b: number | null) => (b == null ? "–" : `${(b / 1024 ** 3).toFixed(1)} GB`);
const pz = (teil: number, ganz: number) => (ganz > 0 ? Math.round((teil / ganz) * 100) : 0);

export class Betrieb {
  private stand: Zugang;
  // Besucher: nur im Speicher, Schlüssel wechselt täglich
  private salz = randomBytes(32);
  private salzTag = tag();
  private gesehen = new Map<string, number>();
  private heuteBesucher = new Set<string>();
  private heuteKonten = new Set<string>();
  private heuteAnfragen = 0;
  private kontoZuletzt = new Map<string, number>();
  // Anfragen im laufenden Messfenster
  private fensterStart = Date.now();
  private dauern: number[] = [];
  private jeRoute = new Map<string, number[]>();
  private anzahl = 0;
  private f5xx = 0;
  private f429 = 0;
  private loop = monitorEventLoopDelay({ resolution: 20 });
  private uhr: NodeJS.Timeout | null = null;
  letzte: Messwerte | null = null;

  constructor(private readonly db: pg.Pool, private readonly o: {
    zugangStandard: "invite" | "offen";
    mail: MailSender | null;
    berichtAn: string[];          // BERICHT_EMAIL; leer = Admin-Konten
    appOrigin: string | null;
    routerBasis: string | null;
    log?: { info: (o: object, m: string) => void; error: (o: object, m: string) => void };
  }) {
    this.stand = { nurMitAnmeldung: o.zugangStandard === "invite", registrierungFrei: false, geaendertUm: null };
    this.loop.enable();
  }

  // ---------- Zugang ----------
  async laden(): Promise<void> {
    const r = await this.db.query<{ wert: Partial<Zugang>; geaendert_um: Date }>("SELECT wert, geaendert_um FROM betrieb_einstellung WHERE name = 'zugang'");
    const w = r.rows[0];
    if (w) this.stand = { nurMitAnmeldung: Boolean(w.wert.nurMitAnmeldung), registrierungFrei: Boolean(w.wert.registrierungFrei), geaendertUm: w.geaendert_um.toISOString() };
  }
  zugang(): Zugang { return this.stand; }
  async zugangSetzen(z: { nurMitAnmeldung: boolean; registrierungFrei: boolean }, von: string): Promise<Zugang> {
    const r = await this.db.query<{ geaendert_um: Date }>(
      `INSERT INTO betrieb_einstellung (name, wert, geaendert_von) VALUES ('zugang', $1, $2)
       ON CONFLICT (name) DO UPDATE SET wert = EXCLUDED.wert, geaendert_um = now(), geaendert_von = EXCLUDED.geaendert_von RETURNING geaendert_um`,
      [JSON.stringify(z), von]);
    this.stand = { ...z, geaendertUm: r.rows[0]!.geaendert_um.toISOString() };
    this.o.log?.info({ ...z }, "Zugang geändert");
    return this.stand;
  }

  // ---------- Zählen ----------
  registrieren(app: FastifyInstance): void {
    app.addHook("onResponse", async (req, reply) => {
      const pfad = req.url.split("?")[0]!;
      if (!pfad.startsWith("/api/")) return;
      const ms = reply.elapsedTime;
      this.anzahl++;
      if (this.dauern.length < 50_000) this.dauern.push(ms);
      const route = `${req.method} ${req.routeOptions?.url ?? "?"}`;
      const l = this.jeRoute.get(route) ?? [];
      if (l.length < 5_000) l.push(ms);
      this.jeRoute.set(route, l);
      // Jeder Serverfehler ins Log – auch bei Routen, deren Anfrage-Log auf „warn“ steht (Anmeldung, Sicherungen)
      if (reply.statusCode >= 500) { this.f5xx++; this.o.log?.error({ route, status: reply.statusCode, ms: Math.round(ms) }, "Serverfehler"); }
      if (reply.statusCode === 429) this.f429++;
      if (!pfad.startsWith("/api/admin/")) this.besuch(req.ip, req.konto?.id ?? null);
    });
  }

  besuch(ip: string, kontoId: string | null, jetzt = Date.now()): void {
    const t = tag(new Date(jetzt));
    if (t !== this.salzTag) { void this.tagSichern(this.salzTag); this.salzTag = t; this.salz = randomBytes(32); this.gesehen.clear(); this.heuteBesucher.clear(); this.heuteKonten.clear(); this.heuteAnfragen = 0; }
    const k = createHmac("sha256", this.salz).update(ip).digest("base64url").slice(0, 16);
    this.gesehen.set(k, jetzt);
    this.heuteBesucher.add(k);
    this.heuteAnfragen++;
    if (kontoId) {
      this.heuteKonten.add(kontoId);
      // „zuletzt aktiv“ höchstens stündlich schreiben
      if (jetzt - (this.kontoZuletzt.get(kontoId) ?? 0) > 3_600_000) {
        this.kontoZuletzt.set(kontoId, jetzt);
        if (this.kontoZuletzt.size > 50_000) this.kontoZuletzt.clear();
        this.db.query("UPDATE konto SET zuletzt_um = now() WHERE id = $1", [kontoId]).catch(() => {});
      }
    }
  }

  besucher(jetzt = Date.now()): { b5: number; b60: number; heute: number; angemeldet: number } {
    let b5 = 0, b60 = 0;
    for (const [k, t] of this.gesehen) {
      if (jetzt - t < 300_000) b5++;
      if (jetzt - t < 3_600_000) b60++;
      else this.gesehen.delete(k);
    }
    return { b5, b60, heute: this.heuteBesucher.size, angemeldet: this.heuteKonten.size };
  }

  private async tagSichern(t = this.salzTag): Promise<void> {
    await this.db.query(
      `INSERT INTO nutzung_tag (tag, besucher, angemeldet, anfragen) VALUES ($1, $2, $3, $4)
       ON CONFLICT (tag) DO UPDATE SET besucher = GREATEST(nutzung_tag.besucher, EXCLUDED.besucher),
         angemeldet = GREATEST(nutzung_tag.angemeldet, EXCLUDED.angemeldet), anfragen = GREATEST(nutzung_tag.anfragen, EXCLUDED.anfragen)`,
      [t, this.heuteBesucher.size, this.heuteKonten.size, this.heuteAnfragen]).catch(() => {});
  }

  // ---------- Messen ----------
  async messen(speichern = true): Promise<Messwerte> {
    const jetzt = Date.now();
    const s = [...this.dauern].sort((a, b) => a - b);
    const minuten = Math.max(1 / 60, (jetzt - this.fensterStart) / 60_000);
    const [l1, l5, l15] = os.loadavg() as [number, number, number];
    let platteGesamt: number | null = null, platteFrei: number | null = null;
    try { const f = await statfs("/"); platteGesamt = f.blocks * f.bsize; platteFrei = f.bavail * f.bsize; } catch { /* ohne Angabe */ }
    let dbGroesse: number | null = null, dbVerbindungen: number | null = null;
    try {
      const r = (await this.db.query<{ g: string; v: number }>("SELECT pg_database_size(current_database())::text g, (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) v")).rows[0]!;
      dbGroesse = Number(r.g); dbVerbindungen = r.v;
    } catch { /* DB nicht erreichbar: bleibt leer und fällt im Bericht auf */ }
    let routerOk: boolean | null = null, routerMs: number | null = null;
    if (this.o.routerBasis) {
      const t0 = performance.now();
      try { const r = await fetch(`${this.o.routerBasis}/api/v1/health`, { signal: AbortSignal.timeout(5000) }); routerOk = r.ok; } catch { routerOk = false; }
      routerMs = Math.round(performance.now() - t0);
    }
    const langsam = [...this.jeRoute].filter(([, l]) => l.length >= 5)
      .map(([route, l]) => ({ route, p95: Math.round(quantil(l.sort((a, b) => a - b), 0.95)!), anzahl: l.length }))
      .sort((a, b) => b.p95 - a.p95).slice(0, 5);
    const b = this.besucher(jetzt);
    const w: Messwerte = {
      um: new Date(jetzt).toISOString(),
      last1: +l1.toFixed(2), last5: +l5.toFixed(2), last15: +l15.toFixed(2), kerne: os.cpus().length || 1,
      speicherGesamt: os.totalmem(), speicherFrei: os.freemem(), prozessRss: process.memoryUsage().rss,
      platteGesamt, platteFrei, dbGroesse, dbVerbindungen,
      anfragen: this.anzahl, anfragenJeMin: Math.round((this.anzahl / minuten) * 10) / 10,
      p50: s.length ? Math.round(quantil(s, 0.5)!) : null, p95: s.length ? Math.round(quantil(s, 0.95)!) : null, p99: s.length ? Math.round(quantil(s, 0.99)!) : null,
      fehler5xx: this.f5xx, begrenzt429: this.f429, eventLoopP99: Math.round(this.loop.percentile(99) / 1e6),
      routerOk, routerMs, besucher5: b.b5, besucher60: b.b60, besucherHeute: b.heute, angemeldetHeute: b.angemeldet, langsam,
    };
    if (speichern) {
      this.fensterStart = jetzt; this.dauern = []; this.jeRoute.clear(); this.anzahl = 0; this.f5xx = 0; this.f429 = 0; this.loop.reset();
      await this.db.query("INSERT INTO leistung_messung (um, werte) VALUES ($1, $2) ON CONFLICT DO NOTHING", [w.um, JSON.stringify(w)]).catch(() => {});
      await this.tagSichern();
      this.letzte = w;
    }
    return w;
  }

  alarme(w: Messwerte, neueKonten24h: number): Alarm[] {
    const a: Alarm[] = [];
    const lk = w.last5 / w.kerne;
    if (lk > SCHWELLEN.lastJeKern) a.push({ art: "last", titel: "Hohe CPU-Last", wert: `${w.last5} bei ${w.kerne} Kernen (${lk.toFixed(2)} je Kern)`, grenze: `${SCHWELLEN.lastJeKern} je Kern` });
    const sp = 100 - pz(w.speicherFrei, w.speicherGesamt);
    if (sp > SCHWELLEN.speicherProzent) a.push({ art: "speicher", titel: "Arbeitsspeicher fast voll", wert: `${sp} % belegt (${gb(w.speicherFrei)} frei)`, grenze: `${SCHWELLEN.speicherProzent} %` });
    if (w.platteGesamt && w.platteFrei != null) {
      const pp = 100 - pz(w.platteFrei, w.platteGesamt);
      if (pp > SCHWELLEN.plattenProzent) a.push({ art: "platte", titel: "Festplatte fast voll", wert: `${pp} % belegt (${gb(w.platteFrei)} frei)`, grenze: `${SCHWELLEN.plattenProzent} %` });
    }
    if (w.p95 != null && w.anfragen >= 20 && w.p95 > SCHWELLEN.p95Ms) a.push({ art: "langsam", titel: "Antworten langsam", wert: `p95 ${w.p95} ms`, grenze: `${SCHWELLEN.p95Ms} ms` });
    if (w.anfragen >= 50 && w.fehler5xx / w.anfragen > SCHWELLEN.fehlerAnteil) a.push({ art: "fehler", titel: "Viele Serverfehler", wert: `${w.fehler5xx} von ${w.anfragen} (${pz(w.fehler5xx, w.anfragen)} %)`, grenze: `${SCHWELLEN.fehlerAnteil * 100} %` });
    if (w.eventLoopP99 > SCHWELLEN.eventLoopMs) a.push({ art: "eventloop", titel: "API ausgelastet (Event-Loop)", wert: `${w.eventLoopP99} ms`, grenze: `${SCHWELLEN.eventLoopMs} ms` });
    if (w.routerOk === false) a.push({ art: "router", titel: "Router (Routensuche) antwortet nicht", wert: `nach ${w.routerMs} ms ohne Antwort`, grenze: "erreichbar" });
    if (w.dbGroesse == null) a.push({ art: "db", titel: "Datenbank nicht erreichbar", wert: "keine Antwort", grenze: "erreichbar" });
    if (w.besucher60 > SCHWELLEN.besucherStunde) a.push({ art: "ansturm", titel: "Viele Besucher – Einladungsmodus erwägen", wert: `${w.besucher60} in der letzten Stunde`, grenze: `${SCHWELLEN.besucherStunde}` });
    if (neueKontenTag(neueKonten24h)) a.push({ art: "konten", titel: "Viele neue Konten", wert: `${neueKonten24h} in 24 h`, grenze: `${SCHWELLEN.neueKontenTag}` });
    return a;
  }

  /** Neue Alarme (nicht in der Pause) markieren und zurückgeben. */
  private async neueAlarme(a: Alarm[]): Promise<Alarm[]> {
    const neu: Alarm[] = [];
    for (const x of a) {
      const r = await this.db.query(
        `INSERT INTO leistung_alarm (art, um) VALUES ($1, now()) ON CONFLICT (art) DO UPDATE SET um = now()
         WHERE leistung_alarm.um < now() - make_interval(hours => $2) RETURNING art`, [x.art, SCHWELLEN.pauseStunden]);
      if (r.rowCount) neu.push(x);
    }
    return neu;
  }

  starten(): void {
    const lauf = async () => {
      try {
        const w = await this.messen(true);
        const st = await this.statistik();
        const neu = await this.neueAlarme(this.alarme(w, st.konten.neu24h));
        if (neu.length) await this.berichtSenden(neu, w);
        await this.db.query("DELETE FROM leistung_messung WHERE um < now() - make_interval(days => $1)", [SCHWELLEN.aufbewahrungTage]);
        await this.db.query("DELETE FROM nutzung_tag WHERE tag < current_date - 400");
      } catch (e) { this.o.log?.error({ err: { message: (e as Error).message } }, "Leistungsmessung fehlgeschlagen"); }
    };
    this.uhr = setInterval(() => void lauf(), SCHWELLEN.intervallMin * 60_000);
    this.uhr.unref();
    setTimeout(() => void lauf(), 60_000).unref();
  }
  stoppen(): void { if (this.uhr) clearInterval(this.uhr); this.loop.disable(); }

  // ---------- Auswertung ----------
  async statistik() {
    const k = (await this.db.query<Record<string, number>>(`SELECT
        count(*)::int gesamt,
        count(*) FILTER (WHERE erstellt_um > now() - interval '24 hours')::int neu24h,
        count(*) FILTER (WHERE erstellt_um > now() - interval '7 days')::int neu7,
        count(*) FILTER (WHERE erstellt_um > now() - interval '30 days')::int neu30,
        count(*) FILTER (WHERE zuletzt_um > now() - interval '24 hours')::int aktiv24h,
        count(*) FILTER (WHERE zuletzt_um > now() - interval '7 days')::int aktiv7,
        count(*) FILTER (WHERE zuletzt_um > now() - interval '30 days')::int aktiv30,
        count(*) FILTER (WHERE rolle <> 'nutzer')::int verwaltung,
        (SELECT count(DISTINCT konto_id)::int FROM konto_fahrt) fahrten_sicherung,
        (SELECT count(*)::int FROM konto_spiel) spiel_sicherung,
        (SELECT count(*)::int FROM freundschaft) freundschaften,
        (SELECT count(*)::int FROM einladung WHERE ablauf > now() AND nutzungen < max_nutzungen) einladungen_offen,
        (SELECT count(*)::int FROM zugang_anfrage WHERE status = 'offen') anfragen_offen,
        (SELECT count(*)::int FROM fehlerbericht WHERE status = 'offen') fehler_offen,
        (SELECT count(*)::int FROM sitzung WHERE ablauf > now()) sitzungen
      FROM konto`)).rows[0]!;
    const tage = (await this.db.query<{ tag: string; besucher: number; angemeldet: number; anfragen: number; neu: number }>(
      `SELECT to_char(d, 'YYYY-MM-DD') tag, coalesce(n.besucher, 0) besucher, coalesce(n.angemeldet, 0) angemeldet, coalesce(n.anfragen, 0) anfragen,
              (SELECT count(*)::int FROM konto WHERE erstellt_um::date = d::date) neu
         FROM generate_series(current_date - 29, current_date, interval '1 day') d LEFT JOIN nutzung_tag n ON n.tag = d::date ORDER BY d`)).rows;
    const b = this.besucher();
    const heute = tage[tage.length - 1];
    if (heute) { heute.besucher = Math.max(heute.besucher, b.heute); heute.angemeldet = Math.max(heute.angemeldet, b.angemeldet); }
    return {
      konten: { gesamt: k.gesamt!, neu24h: k.neu24h!, neu7: k.neu7!, neu30: k.neu30!, aktiv24h: k.aktiv24h!, aktiv7: k.aktiv7!, aktiv30: k.aktiv30!, verwaltung: k.verwaltung!,
        fahrtenSicherung: k.fahrten_sicherung!, spielSicherung: k.spiel_sicherung!, freundschaften: k.freundschaften!, sitzungen: k.sitzungen! },
      offen: { einladungen: k.einladungen_offen!, anfragen: k.anfragen_offen!, fehlerberichte: k.fehler_offen! },
      // nach einem Neustart beginnt die Zählung im Speicher neu – der gespeicherte Tageswert bleibt die Untergrenze
      besucher: { jetzt: b.b5, stunde: b.b60, heute: heute?.besucher ?? b.heute, angemeldetHeute: heute?.angemeldet ?? b.angemeldet },
      tage,
    };
  }

  async verlauf(stunden = 24): Promise<Messwerte[]> {
    return (await this.db.query<{ werte: Messwerte }>("SELECT werte FROM leistung_messung WHERE um > now() - make_interval(hours => $1) ORDER BY um", [stunden])).rows.map((r) => r.werte);
  }

  async empfaenger(): Promise<string[]> {
    if (this.o.berichtAn.length) return this.o.berichtAn;
    return (await this.db.query<{ email: string }>("SELECT email FROM konto WHERE rolle = 'admin'")).rows.map((r) => r.email);
  }

  /** Ausführlicher Bericht (Text + HTML) an BERICHT_EMAIL bzw. die Admins. */
  async berichtSenden(alarme: Alarm[], w?: Messwerte): Promise<number> {
    if (!this.o.mail) return 0;
    const werte = w ?? await this.messen(false);
    const [st, v] = await Promise.all([this.statistik(), this.verlauf(24)]);
    const z = this.zugang();
    const m = berichtInhalt({ alarme, w: werte, st, verlauf: v, zugang: z, app: this.o.appOrigin });
    const an = await this.empfaenger();
    let n = 0;
    for (const a of an) { try { await this.o.mail(a, m.betreff, m.text, m.html); n++; } catch (e) { this.o.log?.error({ err: { message: (e as Error).message } }, "Bericht nicht gesendet"); } }
    return n;
  }
}

function neueKontenTag(n: number) { return n > SCHWELLEN.neueKontenTag; }

type Statistik = Awaited<ReturnType<Betrieb["statistik"]>>;

/** Empfehlungen aus den Werten – kurz und umsetzbar. */
export function empfehlungen(w: Messwerte, st: Statistik, z: Zugang): string[] {
  const e: string[] = [];
  const lk = w.last5 / w.kerne;
  const sp = 100 - pz(w.speicherFrei, w.speicherGesamt);
  if (w.besucher60 > SCHWELLEN.besucherStunde || st.konten.neu24h > SCHWELLEN.neueKontenTag) {
    e.push(z.nurMitAnmeldung ? "Einladungsmodus ist schon an – Anfragen nur noch gezielt annehmen." : "Einladungsmodus einschalten: App → Einstellungen → Konto → Betrieb → „Einladungsmodus“. Bestehende Konten bleiben nutzbar.");
  }
  if (lk > SCHWELLEN.lastJeKern) e.push("CPU: Prüfen, ob andere Dienste auf dem Server gerade viel rechnen (z. B. Fahrplan-Import, Backups). Hält die Last an: Einladungsmodus oder größerer Server / zweite Router-Instanz.");
  if (sp > SCHWELLEN.speicherProzent) e.push("Speicher: Der Router braucht etwa 5 GB. Andere Container prüfen; notfalls Swap oder mehr RAM.");
  if (w.platteGesamt && w.platteFrei != null && 100 - pz(w.platteFrei, w.platteGesamt) > SCHWELLEN.plattenProzent) e.push("Platte: alte Fahrplanstände, Docker-Images (docker image prune) und Sicherungen prüfen.");
  if (w.routerOk === false) e.push("Router: Container-Status und Log prüfen; Routensuche fällt bis dahin aus, Abfahrten laufen weiter.");
  if (w.p95 != null && w.p95 > SCHWELLEN.p95Ms && w.langsam[0]) e.push(`Langsamster Endpunkt: ${w.langsam[0].route} (p95 ${w.langsam[0].p95} ms).`);
  if (w.fehler5xx > 0 && w.anfragen >= 50 && w.fehler5xx / w.anfragen > SCHWELLEN.fehlerAnteil) e.push("Serverfehler: API-Log in Coolify ansehen (Fehlermeldungen ohne Personendaten).");
  if (!e.length) e.push("Keine Maßnahme nötig.");
  return e;
}

/** Hostname aus APP_ORIGIN (ohne Port), sonst Rechnername. */
export function instanzName(app: string | null): string {
  try { if (app) return new URL(app).hostname; } catch { /* ungültige URL */ }
  return os.hostname();
}

function berichtInhalt(o: { alarme: Alarm[]; w: Messwerte; st: Statistik; verlauf: Messwerte[]; zugang: Zugang; app: string | null }): { betreff: string; text: string; html: string } {
  const { w, st, alarme, zugang } = o;
  const sp = 100 - pz(w.speicherFrei, w.speicherGesamt);
  const pp = w.platteGesamt && w.platteFrei != null ? 100 - pz(w.platteFrei, w.platteGesamt) : null;
  const zeit = new Date(w.um).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  // Instanz im Betreff, damit Berichte mehrerer Server (z. B. Test und Live) unterscheidbar sind
  const instanz = instanzName(o.app);
  const betreff = alarme.length ? `⚠️ Nahverkehr-Radar ${instanz}: ${alarme.map((a) => a.titel).join(", ")}` : `Nahverkehr-Radar ${instanz}: Betriebsbericht`;
  // Stundenwerte der letzten 24 h (Maximum je Stunde)
  const stunden = new Map<string, { last: number; p95: number; besucher: number; anfragen: number }>();
  for (const m of o.verlauf) {
    const h = new Date(m.um).toLocaleString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit" });
    const x = stunden.get(h) ?? { last: 0, p95: 0, besucher: 0, anfragen: 0 };
    stunden.set(h, { last: Math.max(x.last, m.last5), p95: Math.max(x.p95, m.p95 ?? 0), besucher: Math.max(x.besucher, m.besucher60), anfragen: x.anfragen + m.anfragen });
  }
  const sMax = { last: Math.max(w.kerne, ...[...stunden.values()].map((s) => s.last)), besucher: Math.max(1, ...[...stunden.values()].map((s) => s.besucher)) };
  const balken = (x: number, max: number, n = 20) => "█".repeat(Math.round((x / max) * n)).padEnd(n, "·");
  const emp = empfehlungen(w, st, zugang);
  const zugangText = `${zugang.nurMitAnmeldung ? "Einladungsmodus AN (nur angemeldet nutzbar)" : "offen (Lesen ohne Konto)"}, neue Konten ${zugang.registrierungFrei ? "frei" : "nur mit Einladung"}`;
  const zeilen: [string, string, boolean][] = [
    ["CPU-Last (1/5/15 min)", `${w.last1} / ${w.last5} / ${w.last15} bei ${w.kerne} Kernen`, w.last5 / w.kerne > SCHWELLEN.lastJeKern],
    ["Arbeitsspeicher", `${sp} % belegt · ${gb(w.speicherFrei)} von ${gb(w.speicherGesamt)} frei`, sp > SCHWELLEN.speicherProzent],
    ["Festplatte", pp == null ? "–" : `${pp} % belegt · ${gb(w.platteFrei)} frei`, pp != null && pp > SCHWELLEN.plattenProzent],
    ["API-Antwortzeit p50/p95/p99", w.p95 == null ? "keine Anfragen" : `${w.p50} / ${w.p95} / ${w.p99} ms`, (w.p95 ?? 0) > SCHWELLEN.p95Ms],
    ["Anfragen", `${w.anfragen} im Fenster (${w.anfragenJeMin}/min) · 5xx: ${w.fehler5xx} · begrenzt (429): ${w.begrenzt429}`, false],
    ["Event-Loop p99", `${w.eventLoopP99} ms`, w.eventLoopP99 > SCHWELLEN.eventLoopMs],
    ["Router", w.routerOk == null ? "nicht geprüft" : w.routerOk ? `ok (${w.routerMs} ms)` : `AUSGEFALLEN (${w.routerMs} ms)`, w.routerOk === false],
    ["Datenbank", w.dbGroesse == null ? "NICHT ERREICHBAR" : `${gb(w.dbGroesse)} · ${w.dbVerbindungen} Verbindungen`, w.dbGroesse == null],
    ["API-Prozess", `${gb(w.prozessRss)} RAM`, false],
  ];
  const nutzung: [string, string][] = [
    ["Besucher gerade (5 min)", String(w.besucher5)], ["Besucher letzte Stunde", String(w.besucher60)], ["Besucher heute", String(w.besucherHeute)],
    ["Angemeldet heute", String(w.angemeldetHeute)],
    ["Konten gesamt", `${st.konten.gesamt} (neu: ${st.konten.neu24h} in 24 h, ${st.konten.neu7} in 7 Tagen)`],
    ["Aktiv (24 h / 7 / 30 Tage)", `${st.konten.aktiv24h} / ${st.konten.aktiv7} / ${st.konten.aktiv30}`],
    ["Mit Sicherung (Fahrten / Spiel)", `${st.konten.fahrtenSicherung} / ${st.konten.spielSicherung}`],
    ["Offen: Anfragen / Einladungen / Fehlerberichte", `${st.offen.anfragen} / ${st.offen.einladungen} / ${st.offen.fehlerberichte}`],
  ];
  const text = [
    "Hallo,", "",
    alarme.length ? "die Leistungsmessung hat Auffälligkeiten gefunden:" : "hier der angeforderte Betriebsbericht.", "",
    ...alarme.map((a) => `  ⚠ ${a.titel}: ${a.wert} (Grenze ${a.grenze})`), ...(alarme.length ? [""] : []),
    `Instanz: ${instanz} · Stand: ${zeit} · Zugang: ${zugangText}`, "",
    "== Empfehlung ==", ...emp.map((x) => `- ${x}`), "",
    "== Server ==", ...zeilen.map(([k, v, rot]) => `${rot ? "⚠ " : "  "}${k.padEnd(30)} ${v}`), "",
    "== Nutzung ==", ...nutzung.map(([k, v]) => `  ${k.padEnd(30)} ${v}`), "",
    "== Letzte 24 Stunden (Maximum je Stunde) ==", "  Uhr  CPU-Last                    Besucher/h",
    ...[...stunden].map(([h, s]) => `  ${h}   ${balken(s.last, sMax.last)} ${s.last.toFixed(1).padStart(5)}  ${balken(s.besucher, sMax.besucher, 12)} ${s.besucher}`), "",
    ...(w.langsam.length ? ["== Langsamste Endpunkte (p95) ==", ...w.langsam.map((l) => `  ${String(l.p95).padStart(6)} ms  ${l.route} (${l.anzahl}×)`), ""] : []),
    ...(o.app ? [`Verlauf und Schalter in der App: ${o.app}/?betrieb=1`, ""] : []),
    `Nächster Alarm derselben Art frühestens in ${SCHWELLEN.pauseStunden} Stunden. Gemessen wird alle ${SCHWELLEN.intervallMin} Minuten.`,
  ].join("\n");
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const td = "padding:6px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top";
  const balkenHtml = (x: number, max: number, farbe: string) => `<div style="display:inline-block;vertical-align:middle;margin-right:6px;background:#f1f5f9;border-radius:4px;width:140px;height:10px"><div style="background:${farbe};height:10px;border-radius:4px;width:${Math.min(100, Math.round((x / max) * 100))}%"></div></div>`;
  const html = `<!doctype html><html lang="de"><body style="margin:0;background:#f8fafc;font:15px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a">
<div style="max-width:640px;margin:0 auto;padding:24px 16px">
<h1 style="font-size:20px;margin:0 0 4px">${alarme.length ? "⚠️ Auffälligkeiten im Betrieb" : "Betriebsbericht"}</h1>
<p style="margin:0 0 16px;color:#475569">${esc(instanz)} · ${esc(zeit)} · ${esc(zugangText)}</p>
${alarme.length ? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:12px 16px;margin-bottom:16px">${alarme.map((a) => `<p style="margin:4px 0"><b>${esc(a.titel)}</b><br>${esc(a.wert)} <span style="color:#64748b">(Grenze ${esc(a.grenze)})</span></p>`).join("")}</div>` : ""}
<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:12px 16px;margin-bottom:16px"><b>Empfehlung</b><ul style="margin:6px 0 0;padding-left:20px">${emp.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
<h2 style="font-size:16px;margin:20px 0 6px">Server</h2>
<table style="border-collapse:collapse;width:100%;background:#fff;border-radius:12px">${zeilen.map(([k, v, rot]) => `<tr><td style="${td};color:#475569">${esc(k)}</td><td style="${td};${rot ? "color:#b91c1c;font-weight:600" : ""}">${esc(v)}</td></tr>`).join("")}</table>
<h2 style="font-size:16px;margin:20px 0 6px">Nutzung</h2>
<table style="border-collapse:collapse;width:100%;background:#fff">${nutzung.map(([k, v]) => `<tr><td style="${td};color:#475569">${esc(k)}</td><td style="${td}">${esc(v)}</td></tr>`).join("")}</table>
<h2 style="font-size:16px;margin:20px 0 6px">Letzte 24 Stunden</h2>
<table style="border-collapse:collapse;width:100%;background:#fff;font-size:13px"><tr><th style="${td};text-align:left">Uhr</th><th style="${td};text-align:left">CPU-Last (max, ${w.kerne} Kerne)</th><th style="${td};text-align:left">Besucher/h</th></tr>
${[...stunden].map(([h, s]) => `<tr><td style="${td}">${h}</td><td style="${td}">${balkenHtml(s.last, sMax.last, s.last / w.kerne > SCHWELLEN.lastJeKern ? "#dc2626" : "#2563eb")} ${s.last.toFixed(1)}</td><td style="${td}">${balkenHtml(s.besucher, sMax.besucher, "#0d9488")} ${s.besucher}</td></tr>`).join("")}</table>
${w.langsam.length ? `<h2 style="font-size:16px;margin:20px 0 6px">Langsamste Endpunkte</h2><table style="border-collapse:collapse;width:100%;background:#fff;font-size:13px">${w.langsam.map((l) => `<tr><td style="${td};font-family:monospace">${esc(l.route)}</td><td style="${td}">p95 ${l.p95} ms</td><td style="${td}">${l.anzahl}×</td></tr>`).join("")}</table>` : ""}
${o.app ? `<p style="margin:20px 0"><a href="${esc(o.app)}/?betrieb=1" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Verlauf und Schalter in der App</a></p>` : ""}
<p style="color:#64748b;font-size:13px">Gemessen wird alle ${SCHWELLEN.intervallMin} Minuten. Dieselbe Alarmart meldet sich frühestens nach ${SCHWELLEN.pauseStunden} Stunden wieder. Besucher werden nur gezählt (Tagesschlüssel im Speicher), keine IP-Adressen gespeichert.</p>
</div></body></html>`;
  return { betreff, text, html };
}
