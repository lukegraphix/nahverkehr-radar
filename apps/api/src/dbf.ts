/**
 * Adapter für die eigene DBF-Instanz (db-infoscreen, JSON v3, IRIS-Backend), Entscheidung 0002.
 *
 * Regeln (DATEN.md):
 * - nur auf Nachfrage für eine konkrete Station, nie in Schleifen über Stationslisten
 * - pro Station höchstens alle 60 s ein Abruf, gleichzeitige Anfragen gebündelt, Ergebnis für alle Nutzer geteilt
 * - globales Budget je Minute, Retry-After respektieren
 * - nur sehr sichere Zuordnungen übernehmen; Mehrdeutiges bleibt beim Fahrplanwert
 */
import type { Ereignis, Quellenstatus } from "@radar/contracts";

export interface DbfAbfahrt {
  train: string;
  trainClasses?: string[];
  trainNumber?: string;
  destination: string;
  scheduledDeparture: string | null;
  scheduledArrival: string | null;
  delayDeparture: number | null;
  delayArrival: number | null;
  platform: string | null;
  scheduledPlatform: string | null;
  isCancelled: number | boolean;
  missingRealtime?: boolean;
  route?: { name: string; isCancelled?: number | boolean }[];
}

interface CacheEintrag { abgerufenUm: number; abfahrten: DbfAbfahrt[] | null; fehler: string | null }

const FERN = new Set(["ICE", "IC", "EC", "ECE", "EN", "NJ", "RJ", "RJX", "TGV", "FLX", "IR"]);
const ZEITZONE = "Europe/Berlin";

/**
 * Gattung + Linie aus DBF "train". Das erste Wort ist je nach Betreiber die Gattung ("RE RE10", "S S1",
 * "ICE 1611") oder ein Betreiberkürzel ("ABR RB25" = Abellio, "EB RB76" = Erfurter Bahn, beobachtet 04.12.2026).
 * Im Nahverkehr zählt deshalb nur die Linie im zweiten Wort; die Gattung wird aus ihr abgeleitet.
 */
export function dbfLinie(a: DbfAbfahrt): { gattung: string; linie: string | null } {
  const [erstes = "", zweites = ""] = a.train.trim().split(/\s+/, 2);
  if (FERN.has(erstes)) return { gattung: erstes, linie: null }; // Fernverkehr: Zugnummer statt Linie
  if (erstes === "Bus") return { gattung: "Bus", linie: zweites || null };
  const linie = zweites || erstes;
  return { gattung: /^[A-Z]+/.exec(linie)?.[0] ?? erstes, linie };
}

/** Gattung + Linie aus unserem Liniennamen ("RE10", "S6", "ICE 28"). */
export function eigeneLinie(linie: string): { gattung: string; linie: string | null } {
  const m = /^([A-Z]+)\s?(\S*)/.exec(linie.trim());
  const gattung = m?.[1] ?? "";
  if (FERN.has(gattung)) return { gattung, linie: null };
  return { gattung, linie: linie.replace(/\s+/g, "") };
}

/** "HH:MM" in Berliner Ortszeit -> Date, Datum so gewählt, dass es am nächsten an "jetzt" liegt. */
export function hhmmZuDatum(hhmm: string, jetzt: Date): Date {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: ZEITZONE, year: "numeric", month: "2-digit", day: "2-digit" });
  let beste: Date | null = null;
  for (const tage of [-1, 0, 1]) {
    const tag = fmt.format(new Date(jetzt.getTime() + tage * 86_400_000)); // JJJJ-MM-TT in Berlin
    const kandidat = berlinNachUtc(tag, h, m);
    if (!beste || Math.abs(kandidat.getTime() - jetzt.getTime()) < Math.abs(beste.getTime() - jetzt.getTime())) beste = kandidat;
  }
  return beste!;
}

function berlinNachUtc(tag: string, h: number, m: number): Date {
  // Erst als UTC annehmen, dann um den Berliner Offset dieses Zeitpunkts korrigieren (Sommer-/Winterzeit).
  const utc = new Date(`${tag}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  const teile = new Intl.DateTimeFormat("en-US", { timeZone: ZEITZONE, timeZoneName: "longOffset" }).formatToParts(utc);
  const off = teile.find((t) => t.type === "timeZoneName")?.value ?? "GMT+01:00";
  const mm = /GMT([+-])(\d{2}):(\d{2})/.exec(off);
  const min = mm ? (mm[1] === "-" ? -1 : 1) * (Number(mm[2]) * 60 + Number(mm[3])) : 60;
  return new Date(utc.getTime() - min * 60_000);
}

function berlinHHMM(iso: string): string {
  return new Intl.DateTimeFormat("de-DE", { timeZone: ZEITZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

function schluessel(gattung: string, linie: string | null, hhmm: string): string {
  return `${gattung}|${linie ?? ""}|${hhmm}`;
}

export interface Abgleich { ereignisse: Ereignis[]; zugeordnet: number; mehrdeutig: number; ohnePartner: number }

/**
 * Ergänzt Bahn-Abfahrten aus dem Fahrplan um DBF-Prognosen, wenn Gattung, Linie (bei Nahverkehr)
 * und Planzeit auf beiden Seiten genau einmal vorkommen. Alles andere bleibt unverändert.
 */
export function abgleichen(ereignisse: Ereignis[], dbf: DbfAbfahrt[], abgerufenUm: Date, gueltigSek = 120): Abgleich {
  const dbfNachKey = new Map<string, DbfAbfahrt[]>();
  for (const a of dbf) {
    if (!a.scheduledDeparture) continue;
    const { gattung, linie } = dbfLinie(a);
    if (gattung === "Bus") continue; // Ersatzverkehr: keine sichere Zuordnung zu GTFS-Fahrten
    const k = schluessel(gattung, linie, a.scheduledDeparture);
    dbfNachKey.set(k, [...(dbfNachKey.get(k) ?? []), a]);
  }
  const eigeneNachKey = new Map<string, number[]>();
  ereignisse.forEach((e, i) => {
    if (e.art !== "abfahrt" || !["fernzug", "regionalzug", "s_bahn"].includes(e.verkehrsmittel)) return;
    const { gattung, linie } = eigeneLinie(e.linie);
    const k = schluessel(gattung, linie, berlinHHMM(e.zeit.geplant));
    eigeneNachKey.set(k, [...(eigeneNachKey.get(k) ?? []), i]);
  });

  let zugeordnet = 0, mehrdeutig = 0;
  const erg = ereignisse.map((e) => ({ ...e, halt: { ...e.halt }, zeit: { ...e.zeit }, quellen: [...e.quellen] }));
  const gueltigBis = new Date(abgerufenUm.getTime() + gueltigSek * 1000).toISOString();
  for (const [k, idx] of eigeneNachKey) {
    const partner = dbfNachKey.get(k);
    if (!partner) continue;
    if (idx.length !== 1 || partner.length !== 1) { mehrdeutig += idx.length; continue; }
    const e = erg[idx[0]!]!;
    const a = partner[0]!;
    zugeordnet++;
    if (!e.quellen.includes("dbf")) e.quellen.push("dbf");
    if (a.platform) e.halt.steig = a.platform;
    if (a.scheduledPlatform) e.halt.steigGeplant = a.scheduledPlatform;
    if (Boolean(a.isCancelled)) e.ausfall = true;
    if (!a.missingRealtime && a.delayDeparture !== null && a.delayDeparture !== undefined) {
      const erwartet = new Date(new Date(e.zeit.geplant).getTime() + a.delayDeparture * 60_000).toISOString();
      e.zeit = { geplant: e.zeit.geplant, erwartet, typ: "prognose", quelle: "dbf", beobachtetUm: abgerufenUm.toISOString(), gueltigBis };
    }
  }
  const ohnePartner = [...dbfNachKey.keys()].filter((k) => !eigeneNachKey.has(k)).length;
  return { ereignisse: erg, zugeordnet, mehrdeutig, ohnePartner };
}

export class DbfClient {
  private cache = new Map<string, CacheEintrag>();
  private laufend = new Map<string, Promise<CacheEintrag>>();
  private budget: number[] = [];
  private gesperrtBis = 0;
  private letzterFehler: { um: number; text: string } | null = null;
  private letzterErfolg = 0;

  constructor(
    private readonly basis: string | null,
    private readonly opts = { mindestAbstandSek: 60, budgetProMinute: 20, timeoutMs: 6000 },
  ) {}

  get konfiguriert(): boolean { return Boolean(this.basis); }

  /** Liefert Abfahrten einer Station (geteilt, höchstens alle 60 s neu). null = keine Daten verfügbar. */
  async abfahrten(station: string): Promise<CacheEintrag> {
    if (!this.basis) return { abgerufenUm: 0, abfahrten: null, fehler: "nicht konfiguriert" };
    const alt = this.cache.get(station);
    if (alt && Date.now() - alt.abgerufenUm < this.opts.mindestAbstandSek * 1000) return alt;
    const offen = this.laufend.get(station);
    if (offen) return offen;
    const jetzt = Date.now();
    this.budget = this.budget.filter((t) => jetzt - t < 60_000);
    if (jetzt < this.gesperrtBis || this.budget.length >= this.opts.budgetProMinute) {
      return alt ?? { abgerufenUm: 0, abfahrten: null, fehler: "Abrufbudget erschöpft" };
    }
    this.budget.push(jetzt);
    const p = this.abrufen(station).finally(() => this.laufend.delete(station));
    this.laufend.set(station, p);
    return p;
  }

  private async abrufen(station: string): Promise<CacheEintrag> {
    const url = new URL(`/${encodeURIComponent(station)}`, this.basis!);
    url.searchParams.set("version", "3");
    url.searchParams.set("limit", "60");
    let eintrag: CacheEintrag;
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(this.opts.timeoutMs), redirect: "follow" });
      if (r.status === 429 || r.status === 503) {
        const ra = Number(r.headers.get("retry-after"));
        this.gesperrtBis = Date.now() + (Number.isFinite(ra) && ra > 0 ? ra : 120) * 1000;
      }
      const typ = r.headers.get("content-type") ?? "";
      const body = typ.includes("json") ? ((await r.json()) as { departures?: DbfAbfahrt[]; error?: string }) : null;
      if (!r.ok || !body || body.error || !Array.isArray(body.departures)) {
        throw new Error(body?.error ? "DBF meldet Fehler" : `DBF HTTP ${r.status}`);
      }
      eintrag = { abgerufenUm: Date.now(), abfahrten: body.departures, fehler: null };
      this.letzterErfolg = eintrag.abgerufenUm;
    } catch (e) {
      const text = (e as Error).name === "TimeoutError" ? "DBF antwortet nicht" : (e as Error).message;
      this.letzterFehler = { um: Date.now(), text };
      // Letzten guten Stand behalten (mit Alter), sonst Fehler cachen, damit keine Wiederholungsschleife entsteht.
      const alt = this.cache.get(station);
      eintrag = alt?.abfahrten ? { ...alt, fehler: text } : { abgerufenUm: Date.now(), abfahrten: null, fehler: text };
      if (!alt?.abfahrten) this.cache.set(station, eintrag);
      return eintrag;
    }
    this.cache.set(station, eintrag);
    if (this.cache.size > 2000) this.cache.delete(this.cache.keys().next().value!);
    return eintrag;
  }

  status(jetzt = new Date()): Quellenstatus {
    const basis = { id: "dbf" as const, datenstand: null, gueltigBis: null, geprueftUm: jetzt.toISOString() };
    if (!this.basis) return { ...basis, zustand: "nicht_konfiguriert", hinweis: "Bahnhofstafel (DBF) ist nicht eingerichtet" };
    const fehlerAktuell = this.letzterFehler && this.letzterFehler.um > this.letzterErfolg && jetzt.getTime() - this.letzterFehler.um < 5 * 60_000;
    if (fehlerAktuell) return { ...basis, zustand: "ausgefallen", hinweis: `Bahnhofstafel nicht erreichbar (${this.letzterFehler!.text}); Planzeiten werden angezeigt` };
    if (jetzt.getTime() < this.gesperrtBis) return { ...basis, zustand: "eingeschraenkt", hinweis: "Bahnhofstafel drosselt Anfragen" };
    return { ...basis, zustand: "ok", hinweis: null };
  }
}
