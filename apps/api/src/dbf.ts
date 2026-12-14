/**
 * Adapter für die eigene DBF-Instanz (db-infoscreen, JSON v3, IRIS-Backend).
 *
 * Regeln (docs/quellen-und-lizenzen.md):
 * - nur auf Nachfrage für eine konkrete Station, nie in Schleifen über Stationslisten
 * - pro Station höchstens alle 60 s ein Abruf, gleichzeitige Anfragen gebündelt, Ergebnis für alle Nutzer geteilt
 * - globales Budget je Minute, Retry-After respektieren
 * - nur sehr sichere Zuordnungen übernehmen; Mehrdeutiges bleibt beim Fahrplanwert
 */
import type { Ereignis, OffiziellerHinweis, Quellenstatus } from "@radar/contracts";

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
  messages?: { delay?: { text: string; timestamp?: string | null }[]; qos?: { text: string; timestamp?: string | null }[] };
}

/** IRIS-Zeitstempel (Berliner Ortszeit ohne Zone) -> ISO; unbekannt -> null. */
export function irisZeit(t: string | null | undefined): string | null {
  if (!t || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)) return null;
  const roh = new Date(`${t.slice(0, 16)}:00Z`);
  // Offset Berlin für diesen Zeitpunkt bestimmen (MEZ/MESZ)
  const teile = new Intl.DateTimeFormat("en-US", { timeZone: ZEITZONE, timeZoneName: "shortOffset" }).formatToParts(roh).find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
  const h = Number(/GMT([+-]\d+)/.exec(teile)?.[1] ?? 1);
  return new Date(roh.getTime() - h * 3_600_000).toISOString();
}

/**
 * Offizielle Hinweise eines Zugs: Verspätungsgründe (delay) und Qualitätsmeldungen (qos), ohne Dubletten,
 * höchstens 3, neueste zuerst. Reine Wagenreihungs-/Komforttexte bleiben drin – sie sind für Fahrgäste relevant.
 */
export function dbfHinweise(a: DbfAbfahrt): OffiziellerHinweis[] {
  const roh = [...(a.messages?.delay ?? []).map((m) => ({ ...m, art: "grund" as const })), ...(a.messages?.qos ?? []).map((m) => ({ ...m, art: "qualitaet" as const }))];
  const gesehen = new Set<string>();
  return roh
    .filter((m) => m.text?.trim() && !gesehen.has(m.text.trim()) && gesehen.add(m.text.trim()))
    .sort((x, y) => (y.timestamp ?? "").localeCompare(x.timestamp ?? ""))
    .slice(0, 3)
    .map((m) => ({ text: m.text.trim(), art: m.art, quelle: "dbf", um: irisZeit(m.timestamp) }));
}

/** Bahnhofsweite Hinweise: Ersatzverkehr (DBF-Gattung „Bus“ mit Zuglinie), zusammengefasst je Linie. */
export function ersatzverkehrHinweise(abfahrten: DbfAbfahrt[]): OffiziellerHinweis[] {
  const je = new Map<string, { grund: string | null; ziele: Set<string> }>();
  for (const a of abfahrten) {
    const { gattung, linie } = dbfLinie(a);
    if (gattung !== "Bus" || !linie || !/^(RE|RB|S|IRE|MEX|ICE|IC)\d*/.test(linie)) continue;
    const e = je.get(linie) ?? { grund: null, ziele: new Set<string>() };
    e.grund ??= a.messages?.delay?.[0]?.text ?? null;
    if (a.destination) e.ziele.add(a.destination);
    je.set(linie, e);
  }
  return [...je.entries()].slice(0, 4).map(([linie, e]) => ({
    text: `${linie}: Ersatzverkehr mit Bus${e.ziele.size ? ` (Richtung ${[...e.ziele].slice(0, 2).join(", ")})` : ""}${e.grund ? ` – ${e.grund}` : ""}`,
    art: "ersatzverkehr", quelle: "dbf", um: null,
  }));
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

export function berlinHHMM(iso: string): string {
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
  const uebernehmen = (e: Ereignis, a: DbfAbfahrt) => {
    zugeordnet++;
    if (!e.quellen.includes("dbf")) e.quellen.push("dbf");
    if (a.platform) e.halt.steig = a.platform;
    if (a.scheduledPlatform) e.halt.steigGeplant = a.scheduledPlatform;
    if (Boolean(a.isCancelled)) e.ausfall = true;
    const hw = dbfHinweise(a);
    if (hw.length) e.hinweise = hw;
    if (!a.missingRealtime && a.delayDeparture !== null && a.delayDeparture !== undefined) {
      const erwartet = new Date(new Date(e.zeit.geplant).getTime() + a.delayDeparture * 60_000).toISOString();
      e.zeit = { geplant: e.zeit.geplant, erwartet, typ: "prognose", quelle: "dbf", beobachtetUm: abgerufenUm.toISOString(), gueltigBis };
    }
  };
  const offenEigen: number[] = [];
  const benutzt = new Set<DbfAbfahrt>();
  for (const [k, idx] of eigeneNachKey) {
    const partner = dbfNachKey.get(k);
    if (!partner) { offenEigen.push(...idx); continue; }
    if (idx.length !== 1 || partner.length !== 1) { mehrdeutig += idx.length; partner.forEach((x) => benutzt.add(x)); continue; }
    uebernehmen(erg[idx[0]!]!, partner[0]!);
    benutzt.add(partner[0]!);
  }
  // Zweiter Durchgang: Planzeiten, die um genau 1 min abweichen (beobachtet Berlin Hbf S-Bahn, 05.12.2026),
  // nur wenn Gattung+Linie gleich und auf BEIDEN Seiten genau ein Kandidat existiert.
  const minuten = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number) as [number, number]; return h * 60 + m; };
  const nah = (x: number, y: number) => { const d = Math.abs(x - y); return Math.min(d, 1440 - d) === 1; };
  const offenDbf = dbf.filter((a) => a.scheduledDeparture && !benutzt.has(a) && dbfLinie(a).gattung !== "Bus");
  const eigenInfo = offenEigen.map((i) => { const e = erg[i]!; const { gattung, linie } = eigeneLinie(e.linie); return { i, gl: `${gattung}|${linie ?? ""}`, min: minuten(berlinHHMM(e.zeit.geplant)) }; });
  const dbfInfo = offenDbf.map((a) => { const { gattung, linie } = dbfLinie(a); return { a, gl: `${gattung}|${linie ?? ""}`, min: minuten(a.scheduledDeparture!) }; });
  for (const e of eigenInfo) {
    const kand = dbfInfo.filter((x) => x.gl === e.gl && nah(x.min, e.min));
    if (kand.length !== 1) continue;
    const rueck = eigenInfo.filter((y) => y.gl === kand[0]!.gl && nah(y.min, kand[0]!.min));
    if (rueck.length !== 1) continue;
    uebernehmen(erg[e.i]!, kand[0]!.a);
    benutzt.add(kand[0]!.a);
  }
  const ohnePartner = dbf.filter((x) => x.scheduledDeparture && !benutzt.has(x) && dbfLinie(x).gattung !== "Bus").length;
  return { ereignisse: erg, zugeordnet, mehrdeutig, ohnePartner };
}

/**
 * Stationsname für die DBF-Abfrage. Der Fahrplan führt manche Bahnhöfe unter Fremdnamen, die DBF falsch auflöst
 * (beobachtet 05.12.2026: „Leipzig Central Station (FlixTrain)“ -> fremde RB-Station). Nur sichere Umformungen.
 */
export function dbfStationsName(name: string): string {
  return name
    .replace(/\s*\((FlixTrain|FlixBus|Flix)\)\s*$/i, "")
    .replace(/\bCentral Station\b/i, "Hbf")
    .replace(/^S\+U\s+|^S\s+(?=\S)/, "")
    .replace(/\bHauptbahnhof\b/, "Hbf")
    .replace(/\s+Bhf$/, "")
    .trim();
}

export class DbfClient {
  private cache = new Map<string, CacheEintrag>();
  private laufend = new Map<string, Promise<CacheEintrag>>();
  private budget: number[] = [];
  private gesperrtBis = 0;
  private letzterFehler: { um: number; text: string } | null = null;
  private letzterErfolg = 0;
  /** Fehlschläge in Folge (verschiedene Stationen); ein einzelner Fehlschlag betrifft meist nur eine Station. */
  private folgeFehler = 0;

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
      // Antwortet DBF, kennt aber den Namen nicht eindeutig (HTTP 300 „Ambiguous station name“) oder gar nicht, ist das
      // ein Problem dieser einen Station, kein Ausfall: Planzeiten für sie, Status bleibt „ok“.
      if (r.status === 300 || (body?.error && /ambiguous|unknown station|no station|not found/i.test(body.error))) {
        this.letzterErfolg = Date.now(); this.folgeFehler = 0;
        eintrag = { abgerufenUm: Date.now(), abfahrten: null, fehler: "Station bei DBF nicht eindeutig" };
        this.cache.set(station, eintrag);
        return eintrag;
      }
      if (!r.ok || !body || body.error || !Array.isArray(body.departures)) {
        throw new Error(body?.error ? "DBF meldet Fehler" : `DBF HTTP ${r.status}`);
      }
      eintrag = { abgerufenUm: Date.now(), abfahrten: body.departures, fehler: null };
      this.letzterErfolg = eintrag.abgerufenUm; this.folgeFehler = 0;
    } catch (e) {
      const text = (e as Error).name === "TimeoutError" ? "DBF antwortet nicht" : (e as Error).message;
      this.letzterFehler = { um: Date.now(), text }; this.folgeFehler++;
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
    // Ausfall erst ab zwei Fehlschlägen in Folge: Einzelne Stationen (z. B. Bushalt mit Bahnhofsnamen) liefern dauerhaft
    // Fehler, ohne dass die Bahnhofstafel insgesamt ausgefallen ist.
    const fehlerAktuell = this.letzterFehler && this.folgeFehler >= 2 && this.letzterFehler.um > this.letzterErfolg && jetzt.getTime() - this.letzterFehler.um < 5 * 60_000;
    if (fehlerAktuell) return { ...basis, zustand: "ausgefallen", hinweis: `Bahnhofstafel nicht erreichbar (${this.letzterFehler!.text}); Planzeiten werden angezeigt` };
    if (jetzt.getTime() < this.gesperrtBis) return { ...basis, zustand: "eingeschraenkt", hinweis: "Bahnhofstafel drosselt Anfragen" };
    return { ...basis, zustand: "ok", hinweis: null };
  }
}
