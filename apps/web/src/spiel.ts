/**
 * „Mein Radar“ – Gamification G1: Funken, Stempelheft (Stationen/Linien), Wochenziele, Serie.
 * Reine Regeln (`ereignis`) + kleiner Gerätespeicher. Belohnt wird hilfreiches, ehrliches Verhalten:
 * - Fahrt nur mit GPS-erkanntem Einstieg (nicht „Ich bin drin“ von Hand)
 * - „Alles gut?“ nur in der Fahrt, auf Kurs; „Pünktlich“ = „Verspätet“ = gleich viele Funken (kein Anreiz zum Übertreiben)
 * - jede Belohnung höchstens einmal je Fahrt/Abschnitt
 */
import { platzSchluessel, type KiezId, type KiezInfo } from "./kieze.ts";
import { useSyncExternalStore } from "react";
import type { Verkehrsmittel } from "@radar/contracts";
import { spielSchluessel, testmodusAktiv } from "./testmodus.ts";
import { MEILENSTEINE, regionenAusHalten, STATISTIK_LEER, type Statistik } from "./hute.ts";
import { GENIESSEN, haltbarTage, PRODUKTE, SAMMELBUCH_BONUS, sammelbar } from "./wirtschaft.ts";

export const FUNKEN = {
  fahrt: 10, abschluss: 10, neueStation: 5, neueLinie: 15, checkin: 3, checkinMaxJeFahrt: 5, serieJeTag: 2, serieMax: 20, wochenziel: 25,
} as const;

export type Zaehler = "fahrten" | "neueLinie" | "neueStation" | "checkins" | "umstiege";
export interface Wochenziel { id: string; text: string; ziel: number; zaehler: Zaehler; funken: number }
export const ZIELE: Wochenziel[] = [
  { id: "fahrten3", text: "3 Fahrten mit Begleitung", ziel: 3, zaehler: "fahrten", funken: 25 },
  { id: "linie1", text: "1 neue Linie fahren", ziel: 1, zaehler: "neueLinie", funken: 25 },
  { id: "checkin3", text: "3× „Alles gut?“ beantworten", ziel: 3, zaehler: "checkins", funken: 25 },
  { id: "station2", text: "2 neue Stationen entdecken", ziel: 2, zaehler: "neueStation", funken: 25 },
  { id: "umstieg1", text: "Eine Fahrt mit Umstieg", ziel: 1, zaehler: "umstiege", funken: 25 },
  { id: "fahrten5", text: "5 Fahrten mit Begleitung", ziel: 5, zaehler: "fahrten", funken: 40 },
  { id: "checkin6", text: "6× „Alles gut?“ beantworten", ziel: 6, zaehler: "checkins", funken: 40 },
];

export interface Stempel { name: string; um: number; farbe?: string }
export interface LinienStempel { linie: string; vm: Verkehrsmittel; betreiber: string; um: number }
export interface Spielstand {
  funken: number;
  verlauf: { um: number; plus: number; grund: string }[];
  halte: Record<string, Stempel>;
  linien: Record<string, LinienStempel>;
  woche: { kw: string; zaehler: Partial<Record<Zaehler, number>>; erledigt: string[] };
  serie: { letzterTag: string | null; tage: number };
  belohnt: string[];
  checkins: Record<string, number>;
  /** G2: verdiente Funken je Gerät (Zusammenführen ohne Doppelzählung) und Gekauftes mit Preis. */
  verdient: Record<string, number>;
  gekauft: Record<string, { um: number; preis: number }>;
  /** letzte Änderung (ms) – für die Konto-Sicherung */
  geaendert: number;
  /** Kiez-Kasse (Einkommen seit), Funkenfunde des Tages, letzte begleitete Fahrt */
  kasse: { seit: number };
  funde: { tag: string; keys: string[] };
  letzteFahrt: number | null;
  /** Zähler für Meilensteine und erreichte Auszeichnungen (schalten Hüte frei) */
  statistik: Statistik;
  auszeichnungen: Record<string, number>;
  /** Ausgaben in fremden Kiezen (je Kauf), Rucksack mit gekauften Waren, gewählte Handelsware für die Markthalle */
  ausgaben: Record<string, { um: number; preis: number }>;
  rucksack: Record<string, RucksackWare>;
  handel: string[];
  /** Sammelbuch (erstes Mal je Spezialität/Andenken), Andenken für immer, aktive Stärkungen (Genießen, bis-Zeiten) */
  sammelbuch: Record<string, { um: number; halt: string }>;
  andenken: Record<string, { um: number; halt: string }>;
  staerkungen: number[];
  /** Welches Gebäude auf welchem Platz steht (mehrere je Platz möglich, z. B. Café oder Friseur am Eckhaus) */
  platziert?: Record<string, string>;
  /** ausgeblendete Kiez-Teile (Schlüssel wie im Kaufbuch), zuletzt gesetzter Zustand gewinnt */
  ausgeblendet?: Record<string, { um: number; aus: boolean }>;
  /** Käufe in Bahnhofs-Kiezen (je Tag begrenzt) */
  npcKaeufe?: { tag: string; je: Record<string, number> };
  /** gewählte Ortschaft des Kiez (Stadt, Land, Berge, Ostsee, Nordsee) – für Kiez 1 */
  ort?: string;
  /** weitere Kieze (Stadt, bei Urlaubskiezen fester Halt), gezeigter Kiez, Ortschaft und Kasse je Kiez (Kiez 1: ort/kasse) */
  kieze?: Partial<Record<KiezId, KiezInfo>>;
  kiezAktiv?: KiezId;
  kiezOrte?: Partial<Record<KiezId, string>>;
  kassen?: Partial<Record<KiezId, number>>;
  /** NPC-Besuche im Testmodus (für die Kiez-Szene) */
  npcBesuche?: { name: string; figur: unknown; produkt: string; um: number }[];
  /** Gemeinsam gefahren (Schlüssel „Tag|Freund“ → Fahrt), gemeinsame Fahrten je Freund, erste Käufe in Freundes-Kiezen (Freund → Zeit) */
  sozial?: { gemeinsam: Record<string, string>; mit: Record<string, number>; freundKieze: Record<string, number> };
  /** Tagesaufgaben (Dailys) */
  tag: { datum: string; zaehler: Partial<Record<TagesZaehler, number>>; erledigt: string[] };
}
export type TagesZaehler = "fahrten" | "checkins" | "funde" | "besuche" | "einsammeln" | "geniessen";
export interface Tagesziel { id: string; text: string; ziel: number; zaehler: TagesZaehler; funken: number }
export const TAGESZIELE: Tagesziel[] = [
  { id: "t-fahrt", text: "1 Fahrt mit Begleitung", ziel: 1, zaehler: "fahrten", funken: 8 },
  { id: "t-fahrt2", text: "2 Fahrten mit Begleitung", ziel: 2, zaehler: "fahrten", funken: 12 },
  { id: "t-checkin", text: "1× „Alles gut?“ beantworten", ziel: 1, zaehler: "checkins", funken: 8 },
  { id: "t-fund", text: "1 Funkenfund unterwegs", ziel: 1, zaehler: "funde", funken: 8 },
  { id: "t-besuch", text: "In einem anderen Kiez einkaufen", ziel: 1, zaehler: "besuche", funken: 8 },
  { id: "t-kasse", text: "Die Kiez-Kasse leeren", ziel: 1, zaehler: "einsammeln", funken: 5 },
  { id: "t-geniessen", text: "Etwas aus dem Rucksack genießen", ziel: 1, zaehler: "geniessen", funken: 5 },
];
export const TAGESBONUS = 10;
/** Drei Tagesaufgaben, für alle gleich und je Tag fest; höchstens eine Fahrt-Aufgabe. */
export function tagesziele(datum: string): Tagesziel[] {
  let h = 7;
  for (const c of datum) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pool = [...TAGESZIELE];
  const aus: Tagesziel[] = [];
  const gesehen = new Set<TagesZaehler>();
  while (aus.length < 3 && pool.length) {
    h = (h * 1103515245 + 12345) >>> 0;
    const z = pool.splice(h % pool.length, 1)[0]!;
    if (gesehen.has(z.zaehler)) continue;
    gesehen.add(z.zaehler); aus.push(z);
  }
  return aus;
}
export interface RucksackWare { anzahl: number; um: number; herkunft: { haltName: string; lat: number; lon: number } }
export const HALTBAR_TAGE = 14;
export const LEER: Spielstand = { funken: 0, verlauf: [], halte: {}, linien: {}, woche: { kw: "", zaehler: {}, erledigt: [] }, serie: { letzterTag: null, tage: 0 }, belohnt: [], checkins: {}, verdient: {}, gekauft: {}, geaendert: 0, kasse: { seit: 0 }, funde: { tag: "", keys: [] }, letzteFahrt: null, statistik: { ...STATISTIK_LEER }, auszeichnungen: {}, ausgaben: {}, rucksack: {}, handel: [], sammelbuch: {}, andenken: {}, staerkungen: [], tag: { datum: "", zaehler: {}, erledigt: [] } };

/** Kontostand = alles Verdiente minus alles Gekaufte. Funken lassen sich nie für Geld kaufen. */
export const kontostand = (s: Pick<Spielstand, "verdient" | "gekauft"> & { ausgaben?: Spielstand["ausgaben"] }) =>
  Object.values(s.verdient).reduce((a, n) => a + n, 0) - Object.values(s.gekauft).reduce((a, k) => a + k.preis, 0)
  - Object.values(s.ausgaben ?? {}).reduce((a, k) => a + k.preis, 0);
const PRODUKT = new Map(PRODUKTE.map((p) => [p.id, p]));
/** Haltbarkeit einer Ware in Tagen (je Warenart). */
export const haltbarkeit = (id: string) => { const p = PRODUKT.get(id); return (p && haltbarTage(p)) ?? HALTBAR_TAGE; };
/** Rucksack ohne Verdorbenes. */
export function frischerRucksack(r: Spielstand["rucksack"], jetzt = Date.now()): Spielstand["rucksack"] {
  return Object.fromEntries(Object.entries(r ?? {}).filter(([id, w]) => w.anzahl > 0 && jetzt - w.um < haltbarkeit(id) * 86_400_000));
}
export const aktiveStaerkungen = (s: Pick<Spielstand, "staerkungen">, jetzt = Date.now()) => (s.staerkungen ?? []).filter((b) => b > jetzt);

/** Alten Gerätestand (G1, nur `funken`) übernehmen. */
export function normalisieren(roh: Partial<Spielstand> | null, geraet: string): Spielstand {
  const s: Spielstand = { ...structuredClone(LEER), ...(roh ?? {}) };
  if (!roh?.verdient) s.verdient = s.funken > 0 ? { [geraet]: s.funken } : {};
  s.gekauft ??= {};
  s.kasse ??= { seit: 0 }; s.funde ??= { tag: "", keys: [] }; s.letzteFahrt ??= null;
  s.statistik = { ...STATISTIK_LEER, ...(s.statistik ?? {}) }; s.auszeichnungen ??= {};
  s.ausgaben ??= {}; s.rucksack ??= {}; s.handel ??= [];
  // Antennen-Stufen brauchen jetzt den Funkturm – wer schon ausgebaut hat, bekommt ihn geschenkt
  if (s.gekauft["ausruestung.antenne.1"] && !s.gekauft["kiez.funkturm"]) s.gekauft = { ...s.gekauft, "kiez.funkturm": { um: s.gekauft["ausruestung.antenne.1"].um, preis: 0 } }; s.sammelbuch ??= {}; s.andenken ??= {}; s.staerkungen ??= []; s.tag ??= { datum: "", zaehler: {}, erledigt: [] };
  s.funken = kontostand(s);
  return s;
}

/** Kaufen im Funken-Laden. Nur mit genug Funken, jedes Stück einmal. */
export function kaufen(alt: Spielstand, id: string, preis: number, jetzt: Date): { stand: Spielstand } | { fehler: string } {
  if (alt.gekauft[id]) return { fehler: "Hast du schon" };
  if (!Number.isInteger(preis) || preis < 0) return { fehler: "Nicht kaufbar" };
  if (kontostand(alt) < preis) return { fehler: `Dir fehlen noch ${preis - kontostand(alt)} Funken` };
  const s = structuredClone(alt);
  s.gekauft[id] = { um: jetzt.getTime(), preis };
  s.funken = kontostand(s);
  s.geaendert = jetzt.getTime();
  return { stand: s };
}

/**
 * Zwei Stände (Gerät/Konto) zusammenführen – kommutativ und ohne Doppelzählung:
 * Funken je Gerät als Maximum, Gekauftes/Stempel als Vereinigung, Wochenzähler als Maximum.
 */
export function zusammenfuehren(a: Spielstand, b: Spielstand): Spielstand {
  const max = (x: Record<string, number>, y: Record<string, number>) => {
    const r = { ...x };
    for (const [k, v] of Object.entries(y)) r[k] = Math.max(r[k] ?? 0, v);
    return r;
  };
  const frueher = <T extends { um: number }>(x: Record<string, T>, y: Record<string, T>) => {
    const r = { ...x };
    for (const [k, v] of Object.entries(y)) if (!r[k] || v.um < r[k]!.um) r[k] = v;
    return r;
  };
  let woche: Spielstand["woche"];
  if (a.woche.kw === b.woche.kw) woche = { kw: a.woche.kw, zaehler: max(a.woche.zaehler as Record<string, number>, b.woche.zaehler as Record<string, number>), erledigt: [...new Set([...a.woche.erledigt, ...b.woche.erledigt])] };
  else woche = structuredClone(a.woche.kw > b.woche.kw ? a.woche : b.woche);
  const sa = a.serie.letzterTag ?? "", sb = b.serie.letzterTag ?? "";
  const serie = sa === sb ? { letzterTag: a.serie.letzterTag, tage: Math.max(a.serie.tage, b.serie.tage) } : { ...(sa > sb ? a.serie : b.serie) };
  const vk = (v: Spielstand["verlauf"][number]) => `${v.um}|${v.grund}`;
  const verlauf = [...new Map([...a.verlauf, ...b.verlauf].map((v) => [vk(v), v])).values()].sort((x, y) => x.um - y.um).slice(-50);
  const s: Spielstand = {
    funken: 0, verlauf, woche, serie,
    halte: frueher(a.halte, b.halte), linien: frueher(a.linien, b.linien),
    belohnt: [...new Set([...a.belohnt, ...b.belohnt])].slice(-200),
    checkins: max(a.checkins, b.checkins),
    verdient: max(a.verdient, b.verdient),
    gekauft: frueher(a.gekauft, b.gekauft),
    geaendert: Math.max(a.geaendert, b.geaendert),
    kasse: { seit: Math.max(a.kasse?.seit ?? 0, b.kasse?.seit ?? 0) },
    funde: (a.funde?.tag ?? "") === (b.funde?.tag ?? "") ? { tag: a.funde?.tag ?? "", keys: [...new Set([...(a.funde?.keys ?? []), ...(b.funde?.keys ?? [])])] }
      : structuredClone((a.funde?.tag ?? "") > (b.funde?.tag ?? "") ? a.funde : b.funde),
    letzteFahrt: Math.max(a.letzteFahrt ?? 0, b.letzteFahrt ?? 0) || null,
    statistik: (() => { const x = { ...STATISTIK_LEER, ...(a.statistik ?? {}) }, y = { ...STATISTIK_LEER, ...(b.statistik ?? {}) };
      return { fahrten: Math.max(x.fahrten, y.fahrten), checkins: Math.max(x.checkins, y.checkins), wochenziele: Math.max(x.wochenziele, y.wochenziele), frueh: x.frueh || y.frueh, nacht: x.nacht || y.nacht,
        buddy: Math.max(x.buddy, y.buddy), partnerTage: Math.max(x.partnerTage, y.partnerTage) }; })(),
    sozial: (() => {
      const x = a.sozial, y = b.sozial;
      if (!x && !y) return undefined;
      // Gemeinsam: Vereinigung (gleiche Fahrt auf zwei Geräten zählt einmal); je Freund das Maximum; Freundes-Kieze: früheste Zeit
      const gemeinsam = { ...(x?.gemeinsam ?? {}), ...(y?.gemeinsam ?? {}) };
      const fk = { ...(x?.freundKieze ?? {}) };
      for (const [k, v] of Object.entries(y?.freundKieze ?? {})) fk[k] = Math.min(fk[k] ?? v, v);
      return { gemeinsam: Object.fromEntries(Object.entries(gemeinsam).sort(([p], [q]) => p.localeCompare(q)).slice(-60)), mit: max(x?.mit ?? {}, y?.mit ?? {}), freundKieze: fk };
    })(),
    ausgaben: { ...(a.ausgaben ?? {}), ...(b.ausgaben ?? {}) },
    sammelbuch: frueher(a.sammelbuch ?? {}, b.sammelbuch ?? {}),
    andenken: frueher(a.andenken ?? {}, b.andenken ?? {}),
    staerkungen: [...new Set([...(a.staerkungen ?? []), ...(b.staerkungen ?? [])])].sort().slice(-4),
    tag: (a.tag?.datum ?? "") === (b.tag?.datum ?? "")
      ? { datum: a.tag?.datum ?? "", zaehler: max((a.tag?.zaehler ?? {}) as Record<string, number>, (b.tag?.zaehler ?? {}) as Record<string, number>), erledigt: [...new Set([...(a.tag?.erledigt ?? []), ...(b.tag?.erledigt ?? [])])] }
      : structuredClone((a.tag?.datum ?? "") > (b.tag?.datum ?? "") ? a.tag : b.tag),
    rucksack: a.geaendert >= b.geaendert ? structuredClone(a.rucksack ?? {}) : structuredClone(b.rucksack ?? {}),
    platziert: a.geaendert >= b.geaendert ? { ...(a.platziert ?? {}) } : { ...(b.platziert ?? {}) },
    ausgeblendet: (() => {
      const r = { ...(a.ausgeblendet ?? {}) };
      for (const [k, v] of Object.entries(b.ausgeblendet ?? {})) if (!r[k] || v.um > r[k]!.um) r[k] = v;
      return r;
    })(),
    ort: a.geaendert >= b.geaendert ? a.ort : b.ort,
    kieze: (() => {
      const r: Partial<Record<KiezId, KiezInfo>> = { ...(a.kieze ?? {}) };
      for (const [k, v] of Object.entries(b.kieze ?? {}) as [KiezId, KiezInfo][]) {
        const x = r[k];
        if (!x) { r[k] = v; continue; }
        const frueh = v.angelegt < x.angelegt ? v : x, spaet = frueh === v ? x : v;
        r[k] = { ...frueh, verkehr: (spaet.verkehr?.um ?? 0) > (frueh.verkehr?.um ?? 0) ? spaet.verkehr : frueh.verkehr,
          umgebung: (spaet.umgebung?.um ?? 0) > (frueh.umgebung?.um ?? 0) ? spaet.umgebung : frueh.umgebung };
      }
      return r;
    })(),
    kiezAktiv: a.geaendert >= b.geaendert ? a.kiezAktiv : b.kiezAktiv,
    kiezOrte: a.geaendert >= b.geaendert ? { ...(a.kiezOrte ?? {}) } : { ...(b.kiezOrte ?? {}) },
    kassen: max((a.kassen ?? {}) as Record<string, number>, (b.kassen ?? {}) as Record<string, number>) as Spielstand["kassen"],
    handel: a.geaendert >= b.geaendert ? [...(a.handel ?? [])] : [...(b.handel ?? [])],
    auszeichnungen: (() => { const r = { ...(a.auszeichnungen ?? {}) }; for (const [k, v] of Object.entries(b.auszeichnungen ?? {})) r[k] = Math.min(r[k] ?? v, v); return r; })(),
  };
  s.funken = kontostand(s);
  return s;
}

export type Ereignis =
  | { art: "einstieg"; schluessel: string; halt: { key: string; name: string }; linie: { linie: string; vm: Verkehrsmittel; betreiber: string; farbe: string }; umstieg: boolean }
  | { art: "ausstieg"; halt: { key: string; name: string }; farbe: string }
  /** Begleitete Reise mit GPS-bestätigter Mitfahrt am Ziel angekommen – genau einmal je Reise. */
  | { art: "abschluss"; schluessel: string; halt: { key: string; name: string }; farbe: string }
  | { art: "checkin"; fahrtId: string }
  /** Kasse des Kiez leeren (Betrag aus wirtschaft.kasse) */
  | { art: "einkommen"; betrag: number; neuSeit: number; kiez?: KiezId }
  /** Funkenfund der Antenne an einem festen Fundort des Tages */
  | { art: "fund"; key: string; tag: string; plus: number; max: number }
  /** Nur Admin-Testmodus (eigener Spielstand): Funken zum Testen */
  | { art: "test"; plus: number }
  /** In einem fremden Kiez gekauft (vom Server bestätigt) */
  | { art: "kiezkauf"; kaufId: string; produkt: string; preis: number; menge?: number; herkunft: RucksackWare["herkunft"] }
  /** Ware aus dem Rucksack genießen: +5 % Kiez-Einnahmen für 24 h (höchstens 2 gleichzeitig) */
  | { art: "geniessen"; produkt: string }
  /** Mit einem Freund dieselbe Fahrt mit GPS-Einstieg (vom Server abgeglichen) */
  | { art: "gemeinsam"; fahrtId: string; freund: string; spitzname: string; partner: boolean }
  /** Erster Kauf im Kiez eines Freundes (einmal je Freund) */
  | { art: "freundkiez"; freund: string; spitzname: string }
  /** Funken-Geschenk der Verwaltung (vom Server einmalig eingelöst) */
  | { art: "geschenk"; id: string; anzahl: number; grund: string | null }
  /** Partnerschaft besteht seit … Tagen (aus der Freundesliste; nur für die Auszeichnung) */
  | { art: "partnertage"; tage: number }
  /** Einnahmen aus Besuchen abgeholt (Server-Kassenbuch); verkaufte Handelsware verlässt den Rucksack */
  | { art: "verkaeufe"; summe: number; anzahl: number; verkauft: Record<string, number> };

/** ISO-Kalenderwoche „2026-W49“ (Berliner Ortszeit genügt hier auf Tagesgenauigkeit). */
export function isoWoche(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const tag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - tag);
  const jahr = t.getUTCFullYear();
  const kw = Math.ceil(((t.getTime() - Date.UTC(jahr, 0, 1)) / 86_400_000 + 1) / 7);
  return `${jahr}-W${String(kw).padStart(2, "0")}`;
}
export const tagKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Drei Wochenziele, für alle gleich und je Woche fest (Prüfsumme der Woche). */
export function wochenziele(kw: string): Wochenziel[] {
  let h = 0;
  for (const c of kw) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pool = [...ZIELE];
  const aus: Wochenziel[] = [];
  const gesehen = new Set<Zaehler>();
  while (aus.length < 3 && pool.length) {
    h = (h * 1103515245 + 12345) >>> 0;
    const z = pool.splice(h % pool.length, 1)[0]!;
    if (gesehen.has(z.zaehler)) continue; // keine zwei Ziele mit gleichem Zähler
    gesehen.add(z.zaehler); aus.push(z);
  }
  return aus;
}

/** Meilensteine, die erreicht, aber noch nicht vergeben sind. */
export function neueAuszeichnungen(s: Spielstand) {
  const st = { statistik: { ...STATISTIK_LEER, ...(s.statistik ?? {}) }, linien: Object.keys(s.linien).length, halte: Object.keys(s.halte).length, serie: s.serie.tage, sammelbuch: Object.keys(s.sammelbuch ?? {}).length, regionen: regionenAusHalten(Object.keys(s.halte)) };
  return MEILENSTEINE.filter((m) => !s.auszeichnungen?.[m.id] && m.wert(st) >= m.ziel);
}
export function meilensteinWert(s: Spielstand, id: string): number {
  const m = MEILENSTEINE.find((x) => x.id === id);
  return m ? m.wert({ statistik: { ...STATISTIK_LEER, ...(s.statistik ?? {}) }, linien: Object.keys(s.linien).length, halte: Object.keys(s.halte).length, serie: s.serie.tage, sammelbuch: Object.keys(s.sammelbuch ?? {}).length, regionen: regionenAusHalten(Object.keys(s.halte)) }) : 0;
}

const TAG_ZAEHLER: Partial<Record<Ereignis["art"], TagesZaehler>> = { einstieg: "fahrten", checkin: "checkins", fund: "funde", kiezkauf: "besuche", einkommen: "einsammeln", geniessen: "geniessen" };
/** Regeln + Tagesaufgaben: zählt nur, wenn das Ereignis tatsächlich etwas bewirkt hat. */
export function ereignis(alt: Spielstand, e: Ereignis, jetzt: Date, geraet = "lokal"): { stand: Spielstand; gewinne: { plus: number; grund: string }[] } {
  const r = ereignisKern(alt, e, jetzt, geraet);
  const z = TAG_ZAEHLER[e.art];
  if (!z || r.stand === alt) return r;
  const s = r.stand;
  const heute = tagKey(jetzt);
  if (s.tag?.datum !== heute) s.tag = { datum: heute, zaehler: {}, erledigt: [] };
  s.tag.zaehler[z] = (s.tag.zaehler[z] ?? 0) + 1;
  const ziele = tagesziele(heute);
  const plus = (n: number, grund: string) => { s.funken += n; s.verdient[geraet] = (s.verdient[geraet] ?? 0) + n; r.gewinne.push({ plus: n, grund }); s.verlauf = [...s.verlauf, { um: jetzt.getTime(), plus: n, grund }].slice(-50); };
  for (const t of ziele) if (!s.tag.erledigt.includes(t.id) && (s.tag.zaehler[t.zaehler] ?? 0) >= t.ziel) { s.tag.erledigt.push(t.id); plus(t.funken, `Tagesaufgabe: ${t.text}`); }
  if (ziele.every((t) => s.tag.erledigt.includes(t.id)) && !s.tag.erledigt.includes("bonus")) { s.tag.erledigt.push("bonus"); plus(TAGESBONUS, "Alle Tagesaufgaben geschafft!"); }
  s.funken = kontostand(s);
  return r;
}

function ereignisKern(alt: Spielstand, e: Ereignis, jetzt: Date, geraet = "lokal"): { stand: Spielstand; gewinne: { plus: number; grund: string }[] } {
  const s: Spielstand = structuredClone(alt);
  s.verdient ??= {}; s.gekauft ??= {};
  const gewinne: { plus: number; grund: string }[] = [];
  const gib = (plus: number, grund: string) => { s.funken += plus; s.verdient[geraet] = (s.verdient[geraet] ?? 0) + plus; gewinne.push({ plus, grund }); };
  const kw = isoWoche(jetzt);
  if (s.woche.kw !== kw) s.woche = { kw, zaehler: {}, erledigt: [] };
  const zaehle = (z: Zaehler) => { s.woche.zaehler[z] = (s.woche.zaehler[z] ?? 0) + 1; };

  if (e.art === "kiezkauf") {
    if (s.ausgaben[e.kaufId]) return { stand: alt, gewinne: [] };
    const p = PRODUKT.get(e.produkt);
    s.ausgaben = { ...s.ausgaben, [e.kaufId]: { um: jetzt.getTime(), preis: e.preis } };
    if (p?.art === "andenken" || p?.art === "frisur") {
      s.andenken = { ...s.andenken, [e.produkt]: s.andenken[e.produkt] ?? { um: jetzt.getTime(), halt: e.herkunft.haltName } };
      gewinne.push({ plus: 0, grund: `${p.symbol} ${p.name} – gehört jetzt dir (−${e.preis} ✦)` });
    } else {
      const r = frischerRucksack(s.rucksack, jetzt.getTime());
      const w = r[e.produkt];
      r[e.produkt] = { anzahl: Math.min(20, (w?.anzahl ?? 0) + (e.menge ?? 1)), um: jetzt.getTime(), herkunft: e.herkunft };
      s.rucksack = r;
      gewinne.push({ plus: 0, grund: `🎒 ${e.menge && e.menge > 1 ? `Kiste (${e.menge} Stück)` : "Gekauft"} – im Rucksack (−${e.preis} ✦)` });
    }
    if (p && sammelbar(p) && !s.sammelbuch[e.produkt]) {
      s.sammelbuch = { ...s.sammelbuch, [e.produkt]: { um: jetzt.getTime(), halt: e.herkunft.haltName } };
      gib(SAMMELBUCH_BONUS, `Neu im Sammelbuch: ${p.symbol} ${p.name}`);
    }
    for (const m of neueAuszeichnungen(s)) { s.auszeichnungen[m.id] = jetzt.getTime(); gewinne.push({ plus: 0, grund: `🏅 Auszeichnung „${m.name}“ – ${m.text}` }); }
    s.funken = kontostand(s);
    s.verlauf = [...s.verlauf, ...gewinne.filter((g) => g.plus).map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne };
  }
  if (e.art === "geniessen") {
    const r = frischerRucksack(s.rucksack, jetzt.getTime());
    const aktivJetzt = aktiveStaerkungen(s, jetzt.getTime());
    if (!r[e.produkt] || aktivJetzt.length >= GENIESSEN.maxAktiv) return { stand: alt, gewinne: [] };
    r[e.produkt] = { ...r[e.produkt]!, anzahl: r[e.produkt]!.anzahl - 1 };
    if (!r[e.produkt]!.anzahl) { delete r[e.produkt]; s.handel = s.handel.filter((h) => h !== e.produkt); }
    s.rucksack = r;
    s.staerkungen = [...aktivJetzt, jetzt.getTime() + GENIESSEN.stunden * 3_600_000];
    s.geaendert = jetzt.getTime();
    const p = PRODUKT.get(e.produkt);
    return { stand: s, gewinne: [{ plus: 0, grund: `${p?.symbol ?? "😋"} Lecker! Dein Kiez verdient 24 h lang ${GENIESSEN.prozent} % mehr` }] };
  }
  if (e.art === "verkaeufe") {
    if (e.summe <= 0) return { stand: alt, gewinne: [] };
    gib(e.summe, `${e.anzahl} ${e.anzahl === 1 ? "Verkauf" : "Verkäufe"} an Besucher`);
    const r = frischerRucksack(s.rucksack, jetzt.getTime());
    for (const [id, n] of Object.entries(e.verkauft)) if (r[id]) { r[id] = { ...r[id]!, anzahl: Math.max(0, r[id]!.anzahl - n) }; if (!r[id]!.anzahl) { delete r[id]; s.handel = s.handel.filter((h) => h !== id); } }
    s.rucksack = r;
    s.verlauf = [...s.verlauf, ...gewinne.map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne };
  }
  if (e.art === "gemeinsam" || e.art === "freundkiez" || e.art === "geschenk" || e.art === "partnertage") {
    const r = sozialEreignis(s, e, jetzt, gib, (plus, grund) => { gewinne.push({ plus, grund }); });
    if (!r) return { stand: alt, gewinne: [] };
    s.auszeichnungen ??= {};
    for (const m of neueAuszeichnungen(s)) { s.auszeichnungen[m.id] = jetzt.getTime(); gewinne.push({ plus: 0, grund: `🏅 Auszeichnung „${m.name}“ – ${m.text}` }); }
    s.funken = kontostand(s);
    s.verlauf = [...s.verlauf, ...gewinne.filter((g) => g.plus).map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne };
  }
  if (e.art === "test") {
    gib(e.plus, "Testmodus: Funken gutgeschrieben");
    s.verlauf = [...s.verlauf, ...gewinne.map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne };
  }
  if (e.art === "einkommen") {
    const k = e.kiez ?? "k1";
    const seit = k === "k1" ? s.kasse.seit : s.kassen?.[k] ?? 0;
    if (e.betrag <= 0 || e.neuSeit <= seit) return { stand: alt, gewinne: [] };
    if (k === "k1") s.kasse = { seit: e.neuSeit }; else s.kassen = { ...(s.kassen ?? {}), [k]: e.neuSeit };
    gib(e.betrag, "Einnahmen aus deinem Kiez");
    s.verlauf = [...s.verlauf, ...gewinne.map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne };
  }
  if (e.art === "fund") {
    if (s.funde.tag !== e.tag) s.funde = { tag: e.tag, keys: [] };
    if (s.funde.keys.includes(e.key) || s.funde.keys.length >= e.max) return { stand: alt, gewinne: [] };
    s.funde = { tag: e.tag, keys: [...s.funde.keys, e.key] };
    gib(e.plus, "Funkenfund unterwegs");
    s.verlauf = [...s.verlauf, ...gewinne.map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne };
  }
  if (e.art === "einstieg") {
    if (s.belohnt.includes(e.schluessel)) return { stand: alt, gewinne: [] };
    s.letzteFahrt = jetzt.getTime();
    s.statistik = { ...STATISTIK_LEER, ...s.statistik, fahrten: (s.statistik?.fahrten ?? 0) + 1 };
    const std = jetzt.getHours();
    if (std < 4) s.statistik.nacht = true; else if (std < 6) s.statistik.frueh = true;
    s.belohnt = [...s.belohnt, e.schluessel].slice(-200);
    gib(FUNKEN.fahrt, `Fahrt mit ${e.linie.linie} begleitet`);
    zaehle("fahrten");
    if (e.umstieg) zaehle("umstiege");
    if (!s.halte[e.halt.key]) { s.halte[e.halt.key] = { name: e.halt.name, um: jetzt.getTime(), farbe: e.linie.farbe }; gib(FUNKEN.neueStation, `Neue Station: ${e.halt.name}`); zaehle("neueStation"); }
    const lk = `${e.linie.vm}|${e.linie.linie}|${e.linie.betreiber}`;
    if (!s.linien[lk]) { s.linien[lk] = { linie: e.linie.linie, vm: e.linie.vm, betreiber: e.linie.betreiber, um: jetzt.getTime() }; gib(FUNKEN.neueLinie, `Neue Linie: ${e.linie.linie}`); zaehle("neueLinie"); }
    // Serie: einmal je Tag
    const heute = tagKey(jetzt);
    if (s.serie.letzterTag !== heute) {
      const gestern = tagKey(new Date(jetzt.getTime() - 86_400_000));
      s.serie = { letzterTag: heute, tage: s.serie.letzterTag === gestern ? s.serie.tage + 1 : 1 };
      if (s.serie.tage > 1) gib(Math.min(FUNKEN.serieMax, FUNKEN.serieJeTag * s.serie.tage), `Serie: ${s.serie.tage} Tage in Folge`);
    }
  } else if (e.art === "abschluss") {
    if (s.belohnt.includes(e.schluessel)) return { stand: alt, gewinne: [] };
    s.belohnt = [...s.belohnt, e.schluessel].slice(-200);
    gib(FUNKEN.abschluss, `Angekommen: ${e.halt.name}`);
    if (!s.halte[e.halt.key]) { s.halte[e.halt.key] = { name: e.halt.name, um: jetzt.getTime(), farbe: e.farbe }; gib(FUNKEN.neueStation, `Neue Station: ${e.halt.name}`); zaehle("neueStation"); }
  } else if (e.art === "ausstieg") {
    if (!s.halte[e.halt.key]) { s.halte[e.halt.key] = { name: e.halt.name, um: jetzt.getTime(), farbe: e.farbe }; gib(FUNKEN.neueStation, `Neue Station: ${e.halt.name}`); zaehle("neueStation"); }
  } else {
    const n = s.checkins[e.fahrtId] ?? 0;
    if (n >= FUNKEN.checkinMaxJeFahrt) return { stand: alt, gewinne: [] };
    s.checkins = { ...Object.fromEntries(Object.entries(s.checkins).slice(-100)), [e.fahrtId]: n + 1 };
    gib(FUNKEN.checkin, "Danke für dein „Alles gut?“");
    s.statistik = { ...STATISTIK_LEER, ...s.statistik, checkins: (s.statistik?.checkins ?? 0) + 1 };
    zaehle("checkins");
  }
  for (const z of wochenziele(kw)) {
    if (!s.woche.erledigt.includes(z.id) && (s.woche.zaehler[z.zaehler] ?? 0) >= z.ziel) {
      s.woche.erledigt.push(z.id); gib(z.funken, `Wochenziel: ${z.text}`);
      s.statistik = { ...STATISTIK_LEER, ...s.statistik, wochenziele: (s.statistik?.wochenziele ?? 0) + 1 };
    }
  }
  // Meilensteine: neue Auszeichnungen (schalten Hüte frei, nie im Laden)
  s.auszeichnungen ??= {};
  for (const m of neueAuszeichnungen(s)) { s.auszeichnungen[m.id] = jetzt.getTime(); gewinne.push({ plus: 0, grund: `🏅 Auszeichnung „${m.name}“ – ${m.text}` }); }
  s.verlauf = [...s.verlauf, ...gewinne.map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
  s.geaendert = jetzt.getTime();
  return { stand: s, gewinne };
}

/** Belohnungen für Freundschaften. */
export const SOZIAL = { gemeinsam: 10, gemeinsamJeTag: 2, freundKiez: 5 } as const;
type SozialEreignis = Extract<Ereignis, { art: "gemeinsam" | "freundkiez" | "geschenk" | "partnertage" }>;
/** Wendet ein Freundschafts-Ereignis an; false = nichts geändert (schon belohnt, Grenze erreicht). */
function sozialEreignis(s: Spielstand, e: SozialEreignis, jetzt: Date, gib: (plus: number, grund: string) => void, melde: (plus: number, grund: string) => void): boolean {
  const so = s.sozial ?? { gemeinsam: {}, mit: {}, freundKieze: {} };
  s.statistik = { ...STATISTIK_LEER, ...(s.statistik ?? {}) };
  if (e.art === "geschenk") {
    // Eigener Schlüssel im Verdienstbuch: dasselbe Geschenk zählt auch über mehrere Geräte nur einmal
    const k = `geschenk:${e.id}`;
    if (s.verdient[k] || e.anzahl <= 0) return false;
    s.verdient[k] = e.anzahl;
    melde(e.anzahl, `🎁 Geschenk der Verwaltung${e.grund ? `: ${e.grund}` : ""}`);
    return true;
  }
  if (e.art === "partnertage") {
    if (e.tage <= s.statistik.partnerTage) return false;
    s.statistik.partnerTage = e.tage;
    return true;
  }
  if (e.art === "freundkiez") {
    if (so.freundKieze[e.freund]) return false;
    so.freundKieze = { ...so.freundKieze, [e.freund]: jetzt.getTime() };
    s.sozial = so;
    gib(SOZIAL.freundKiez, `Erster Besuch im Kiez von ${e.spitzname}`);
    return true;
  }
  // gemeinsam: je Freund einmal am Tag, höchstens 2 am Tag
  const heute = tagKey(jetzt);
  const key = `${heute}|${e.freund}`;
  if (so.gemeinsam[key]) return false;
  const heuteSchon = Object.keys(so.gemeinsam).filter((k) => k.startsWith(`${heute}|`)).length;
  so.gemeinsam = Object.fromEntries([...Object.entries(so.gemeinsam), [key, e.fahrtId]].sort(([p], [q]) => String(p).localeCompare(String(q))).slice(-60));
  so.mit = { ...so.mit, [e.freund]: (so.mit[e.freund] ?? 0) + 1 };
  s.sozial = so;
  s.statistik.buddy = Math.max(s.statistik.buddy, so.mit[e.freund]!);
  if (heuteSchon < SOZIAL.gemeinsamJeTag) gib(SOZIAL.gemeinsam, `${e.partner ? "💞" : "🤝"} Gemeinsam gefahren mit ${e.spitzname}`);
  return true;
}

// ---------- Gerätespeicher ----------
/** Im Admin-Testmodus eigener Spielstand („radar.spiel.test“), der nie mit dem Konto abgeglichen wird. */
const KEY = spielSchluessel();
/** Zufällige Geräte-ID (nur für die Funken-Zählung je Gerät, kein Tracking). */
export const geraetId: string = (() => {
  try {
    let g = localStorage.getItem("radar.geraet");
    if (!g) { g = Math.random().toString(36).slice(2, 10); localStorage.setItem("radar.geraet", g); }
    return g;
  } catch { return "lokal"; }
})();
let stand: Spielstand = (() => { try { return normalisieren(JSON.parse(localStorage.getItem(KEY) ?? "null"), geraetId); } catch { return normalisieren(null, geraetId); } })();
const hoerer = new Set<() => void>();
const aenderungsHoerer = new Set<(s: Spielstand) => void>();
/** Für die Konto-Sicherung: wird nach jeder lokalen Änderung aufgerufen. */
export function spielAenderungAbonnieren(h: (s: Spielstand) => void) { aenderungsHoerer.add(h); return () => { aenderungsHoerer.delete(h); }; }
function ablegen(neu: Spielstand, lokal: boolean) {
  stand = neu;
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* privat */ }
  hoerer.forEach((h) => h());
  if (lokal) aenderungsHoerer.forEach((h) => h(stand));
}
/** Stand aus dem Konto übernehmen (zusammengeführt). */
export function spielUebernehmen(s: Spielstand) { ablegen(zusammenfuehren(stand, s), false); }
/** Nur Admin-Testmodus: alles freischalten (ohne Kosten) – nur im Test-Spielstand. */
export function testAllesFreischalten(waren: string[], meilensteine: string[], andenken: string[]) {
  if (!testmodusAktiv()) return;
  const t = Date.now();
  const gekauft = { ...stand.gekauft };
  for (const id of waren) gekauft[id] ??= { um: t, preis: 0 };
  const auszeichnungen = { ...stand.auszeichnungen };
  for (const id of meilensteine) auszeichnungen[id] ??= t;
  const and = { ...stand.andenken };
  for (const id of andenken) and[id] ??= { um: t, halt: "Testmodus" };
  ablegen({ ...stand, gekauft, auszeichnungen, andenken: and, letzteFahrt: t, geaendert: t }, true);
}
/** Nur Admin-Testmodus: ein NPC kauft am eigenen Stand. */
export function testNpcBesuch(name: string, figur: unknown, produkt: string, preis: number) {
  if (!testmodusAktiv()) return;
  const r = ereignis(stand, { art: "verkaeufe", summe: preis, anzahl: 1, verkauft: {} }, new Date(), geraetId);
  const neu = { ...r.stand, npcBesuche: [{ name, figur, produkt, um: Date.now() }, ...(r.stand.npcBesuche ?? [])].slice(0, 8) };
  letzteGewinne = [...letzteGewinne, ...r.gewinne.map((g) => ({ ...g, id: ++gewinnId }))].slice(-4);
  ablegen(neu, true);
}

/** Kauf in einem Bahnhofs-Kiez zählen; false = Tagesgrenze erreicht. */
export function npcKaufZaehlen(kiezId: string, jeKiez: number, jeTag: number): string | null {
  const tag = tagKey(new Date());
  const k = stand.npcKaeufe?.tag === tag ? stand.npcKaeufe : { tag, je: {} as Record<string, number> };
  const summe = Object.values(k.je).reduce((a, n) => a + n, 0);
  if (summe >= jeTag) return `Höchstens ${jeTag} Käufe am Tag in Bahnhofs-Kiezen`;
  if ((k.je[kiezId] ?? 0) >= jeKiez) return "Hier hast du heute schon eingekauft – morgen wieder";
  ablegen({ ...stand, npcKaeufe: { tag, je: { ...k.je, [kiezId]: (k.je[kiezId] ?? 0) + 1 } } }, true);
  return null;
}
/** Ortschaft wählen (nur freigeschaltete), je Kiez. */
export function ortWaehlen(ort: string, kiez: KiezId = "k1") {
  ablegen(kiez === "k1" ? { ...stand, ort, geaendert: Date.now() } : { ...stand, kiezOrte: { ...(stand.kiezOrte ?? {}), [kiez]: ort }, geaendert: Date.now() }, true);
}
/** Gebäude auf einen Platz stellen (Kiez-Inventar), je Kiez. */
export function platzieren(platz: string, ware: string, kiez: KiezId = "k1") { ablegen({ ...stand, platziert: { ...(stand.platziert ?? {}), [platzSchluessel(kiez, platz)]: ware }, geaendert: Date.now() }, true); }
/** Kiez-Teil ausblenden oder wieder aufstellen (Schlüssel wie im Kaufbuch, z. B. „k2:kiez.ball“). */
export function ausblendenSetzen(schluessel: string, aus: boolean, jetzt = Date.now()) {
  ablegen({ ...stand, ausgeblendet: { ...(stand.ausgeblendet ?? {}), [schluessel]: { um: jetzt, aus } }, geaendert: jetzt }, true);
}
/** Geschenk an einen Freund bezahlen (Server hat es angenommen) – zählt als Ausgabe. */
export function geschenkBezahlen(geschenkId: string, preis: number, jetzt = Date.now()) {
  if (stand.ausgaben[`geschenk:${geschenkId}`]) return;
  const s = { ...stand, ausgaben: { ...stand.ausgaben, [`geschenk:${geschenkId}`]: { um: jetzt, preis } }, geaendert: jetzt };
  ablegen({ ...s, funken: kontostand(s) }, true);
}
/** Geschenktes Teil übernehmen (kostet nichts). Liefert false, wenn es schon da ist. */
export function geschenkTeilUebernehmen(schluessel: string, jetzt = Date.now()): boolean {
  if (stand.gekauft[schluessel]) return false;
  ablegen({ ...stand, gekauft: { ...stand.gekauft, [schluessel]: { um: jetzt, preis: 0 } }, geaendert: jetzt }, true);
  return true;
}
/** Gezeigten Kiez wählen. */
export function kiezAktivSetzen(kiez: KiezId) { if (stand.kiezAktiv !== kiez) ablegen({ ...stand, kiezAktiv: kiez, geaendert: Date.now() }, true); }
/** Kiez-Angaben setzen: Gründen (neuer Eintrag) oder Stadt/Verkehr/Umgebung ergänzen. Kasse eines neuen Kiezes startet jetzt. */
export function kiezInfoSetzen(kiez: KiezId, info: Partial<KiezInfo> & { stadt?: string }) {
  const alt = stand.kieze?.[kiez];
  const neu = { angelegt: alt?.angelegt ?? Date.now(), stadt: info.stadt ?? alt?.stadt ?? "", ...alt, ...info } as KiezInfo;
  const kassen = !alt && kiez !== "k1" ? { ...(stand.kassen ?? {}), [kiez]: Date.now() } : stand.kassen;
  ablegen({ ...stand, kieze: { ...(stand.kieze ?? {}), [kiez]: neu }, kassen, geaendert: Date.now() }, true);
}
/** Nur Admin-Testmodus: Rucksack mit Waren aus verschiedenen Städten füllen. */
export function testRucksackFuellen(waren: { id: string; anzahl: number; herkunft: RucksackWare["herkunft"] }[]) {
  if (!testmodusAktiv()) return;
  const r = frischerRucksack(stand.rucksack);
  for (const w of waren) r[w.id] = { anzahl: Math.min(20, (r[w.id]?.anzahl ?? 0) + w.anzahl), um: Date.now(), herkunft: w.herkunft };
  ablegen({ ...stand, rucksack: r, geaendert: Date.now() }, true);
}

/** Handelsware für die Markthalle wählen (höchstens 2). */
export function handelSetzen(ids: string[]) { ablegen({ ...stand, handel: ids.slice(0, 2), geaendert: Date.now() }, true); }
export function spielKaufen(id: string, preis: number): string | null {
  const r = kaufen(stand, id, preis, new Date());
  if ("fehler" in r) return r.fehler;
  ablegen(r.stand, true);
  return null;
}
type Gewinn = { plus: number; grund: string; id: number };
let letzteGewinne: Gewinn[] = [];
let gewinnId = 0;
export const spielstand = () => stand;
export const gewinnListe = () => letzteGewinne;

export function spielEreignis(e: Ereignis, jetzt = new Date()): number {
  if (e.art === "test" && !testmodusAktiv()) return 0;
  const r = ereignis(stand, e, jetzt, geraetId);
  if (!r.gewinne.length) return 0;
  const neu = r.gewinne.map((g) => ({ ...g, id: ++gewinnId }));
  letzteGewinne = [...letzteGewinne, ...neu].slice(-4);
  ablegen(r.stand, true);
  const ids = neu.map((g) => g.id);
  setTimeout(() => { letzteGewinne = letzteGewinne.filter((g) => !ids.includes(g.id)); hoerer.forEach((h) => h()); }, 5500);
  return r.gewinne.reduce((a, g) => a + g.plus, 0);
}
/** Hinweis oben einblenden (ohne Funken), z. B. für erreichte Kollektionsetappen. */
export function hinweisZeigen(grund: string): void {
  const g = { plus: 0, grund, id: ++gewinnId };
  letzteGewinne = [...letzteGewinne, g].slice(-4);
  hoerer.forEach((h) => h());
  setTimeout(() => { letzteGewinne = letzteGewinne.filter((x) => x.id !== g.id); hoerer.forEach((h) => h()); }, 7000);
}
export const spielAbonnieren = (h: () => void) => abo(h);
const abo = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };
export const useSpiel = () => useSyncExternalStore(abo, spielstand, spielstand);
export const useGewinne = () => useSyncExternalStore(abo, gewinnListe, gewinnListe);

/** Stabiler Schlüssel einer Station über Fahrplanwechsel hinweg (Name + ~100 m). */
export const haltKey = (name: string, lat: number, lon: number) => `${name}@${lat.toFixed(3)},${lon.toFixed(3)}`;
