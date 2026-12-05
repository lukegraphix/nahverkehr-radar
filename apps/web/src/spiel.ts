/**
 * „Mein Radar“ – Gamification G1 (0022): Funken, Stempelheft (Stationen/Linien), Wochenziele, Serie.
 * Reine Regeln (`ereignis`) + kleiner Gerätespeicher. Belohnt wird hilfreiches, ehrliches Verhalten:
 * - Fahrt nur mit GPS-erkanntem Einstieg (nicht „Ich bin drin“ von Hand)
 * - „Alles gut?“ nur in der Fahrt, auf Kurs; „Pünktlich“ = „Verspätet“ = gleich viele Funken (kein Anreiz zum Übertreiben)
 * - jede Belohnung höchstens einmal je Fahrt/Abschnitt
 */
import { useSyncExternalStore } from "react";
import type { Verkehrsmittel } from "@radar/contracts";
import { spielSchluessel, testmodusAktiv } from "./testmodus.ts";
import { MEILENSTEINE, STATISTIK_LEER, type Statistik } from "./hute.ts";

export const FUNKEN = {
  fahrt: 10, neueStation: 5, neueLinie: 15, checkin: 3, checkinMaxJeFahrt: 5, serieJeTag: 2, serieMax: 20, wochenziel: 25,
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
  /** 0024: Kiez-Kasse (Einkommen seit), Funkenfunde des Tages, letzte begleitete Fahrt */
  kasse: { seit: number };
  funde: { tag: string; keys: string[] };
  letzteFahrt: number | null;
  /** 0025: Zähler für Meilensteine und erreichte Auszeichnungen (schalten Hüte frei) */
  statistik: Statistik;
  auszeichnungen: Record<string, number>;
  /** 0026: Ausgaben in fremden Kiezen (je Kauf), Rucksack mit gekauften Waren, gewählte Handelsware für die Markthalle */
  ausgaben: Record<string, { um: number; preis: number }>;
  rucksack: Record<string, RucksackWare>;
  handel: string[];
}
export interface RucksackWare { anzahl: number; um: number; herkunft: { haltName: string; lat: number; lon: number } }
export const HALTBAR_TAGE = 14;
export const LEER: Spielstand = { funken: 0, verlauf: [], halte: {}, linien: {}, woche: { kw: "", zaehler: {}, erledigt: [] }, serie: { letzterTag: null, tage: 0 }, belohnt: [], checkins: {}, verdient: {}, gekauft: {}, geaendert: 0, kasse: { seit: 0 }, funde: { tag: "", keys: [] }, letzteFahrt: null, statistik: { ...STATISTIK_LEER }, auszeichnungen: {}, ausgaben: {}, rucksack: {}, handel: [] };

/** Kontostand = alles Verdiente minus alles Gekaufte. Funken lassen sich nie für Geld kaufen (0023). */
export const kontostand = (s: Pick<Spielstand, "verdient" | "gekauft"> & { ausgaben?: Spielstand["ausgaben"] }) =>
  Object.values(s.verdient).reduce((a, n) => a + n, 0) - Object.values(s.gekauft).reduce((a, k) => a + k.preis, 0)
  - Object.values(s.ausgaben ?? {}).reduce((a, k) => a + k.preis, 0);
/** Rucksack ohne Verdorbenes (14 Tage haltbar). */
export function frischerRucksack(r: Spielstand["rucksack"], jetzt = Date.now()): Spielstand["rucksack"] {
  return Object.fromEntries(Object.entries(r ?? {}).filter(([, w]) => w.anzahl > 0 && jetzt - w.um < HALTBAR_TAGE * 86_400_000));
}

/** Alten Gerätestand (G1, nur `funken`) übernehmen. */
export function normalisieren(roh: Partial<Spielstand> | null, geraet: string): Spielstand {
  const s: Spielstand = { ...structuredClone(LEER), ...(roh ?? {}) };
  if (!roh?.verdient) s.verdient = s.funken > 0 ? { [geraet]: s.funken } : {};
  s.gekauft ??= {};
  s.kasse ??= { seit: 0 }; s.funde ??= { tag: "", keys: [] }; s.letzteFahrt ??= null;
  s.statistik = { ...STATISTIK_LEER, ...(s.statistik ?? {}) }; s.auszeichnungen ??= {};
  s.ausgaben ??= {}; s.rucksack ??= {}; s.handel ??= [];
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
      return { fahrten: Math.max(x.fahrten, y.fahrten), checkins: Math.max(x.checkins, y.checkins), wochenziele: Math.max(x.wochenziele, y.wochenziele), frueh: x.frueh || y.frueh, nacht: x.nacht || y.nacht }; })(),
    ausgaben: { ...(a.ausgaben ?? {}), ...(b.ausgaben ?? {}) },
    rucksack: a.geaendert >= b.geaendert ? structuredClone(a.rucksack ?? {}) : structuredClone(b.rucksack ?? {}),
    handel: a.geaendert >= b.geaendert ? [...(a.handel ?? [])] : [...(b.handel ?? [])],
    auszeichnungen: (() => { const r = { ...(a.auszeichnungen ?? {}) }; for (const [k, v] of Object.entries(b.auszeichnungen ?? {})) r[k] = Math.min(r[k] ?? v, v); return r; })(),
  };
  s.funken = kontostand(s);
  return s;
}

export type Ereignis =
  | { art: "einstieg"; schluessel: string; halt: { key: string; name: string }; linie: { linie: string; vm: Verkehrsmittel; betreiber: string; farbe: string }; umstieg: boolean }
  | { art: "ausstieg"; halt: { key: string; name: string }; farbe: string }
  | { art: "checkin"; fahrtId: string }
  /** Kasse des Kiez leeren (Betrag aus wirtschaft.kasse) */
  | { art: "einkommen"; betrag: number; neuSeit: number }
  /** Funkenfund der Antenne an einem festen Fundort des Tages */
  | { art: "fund"; key: string; tag: string; plus: number; max: number }
  /** Nur Admin-Testmodus (eigener Spielstand): Funken zum Testen */
  | { art: "test"; plus: number }
  /** In einem fremden Kiez gekauft (vom Server bestätigt) */
  | { art: "kiezkauf"; kaufId: string; produkt: string; preis: number; herkunft: RucksackWare["herkunft"] }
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
  const st = { statistik: { ...STATISTIK_LEER, ...(s.statistik ?? {}) }, linien: Object.keys(s.linien).length, halte: Object.keys(s.halte).length, serie: s.serie.tage };
  return MEILENSTEINE.filter((m) => !s.auszeichnungen?.[m.id] && m.wert(st) >= m.ziel);
}
export function meilensteinWert(s: Spielstand, id: string): number {
  const m = MEILENSTEINE.find((x) => x.id === id);
  return m ? m.wert({ statistik: { ...STATISTIK_LEER, ...(s.statistik ?? {}) }, linien: Object.keys(s.linien).length, halte: Object.keys(s.halte).length, serie: s.serie.tage }) : 0;
}

export function ereignis(alt: Spielstand, e: Ereignis, jetzt: Date, geraet = "lokal"): { stand: Spielstand; gewinne: { plus: number; grund: string }[] } {
  const s: Spielstand = structuredClone(alt);
  s.verdient ??= {}; s.gekauft ??= {};
  const gewinne: { plus: number; grund: string }[] = [];
  const gib = (plus: number, grund: string) => { s.funken += plus; s.verdient[geraet] = (s.verdient[geraet] ?? 0) + plus; gewinne.push({ plus, grund }); };
  const kw = isoWoche(jetzt);
  if (s.woche.kw !== kw) s.woche = { kw, zaehler: {}, erledigt: [] };
  const zaehle = (z: Zaehler) => { s.woche.zaehler[z] = (s.woche.zaehler[z] ?? 0) + 1; };

  if (e.art === "kiezkauf") {
    if (s.ausgaben[e.kaufId]) return { stand: alt, gewinne: [] };
    s.ausgaben = { ...s.ausgaben, [e.kaufId]: { um: jetzt.getTime(), preis: e.preis } };
    const r = frischerRucksack(s.rucksack, jetzt.getTime());
    const w = r[e.produkt];
    r[e.produkt] = { anzahl: Math.min(9, (w?.anzahl ?? 0) + 1), um: jetzt.getTime(), herkunft: e.herkunft };
    s.rucksack = r;
    s.funken = kontostand(s);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne: [{ plus: 0, grund: `🎒 Gekauft – liegt in deinem Rucksack (−${e.preis} ✦)` }] };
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
  if (e.art === "test") {
    gib(e.plus, "Testmodus: Funken gutgeschrieben");
    s.verlauf = [...s.verlauf, ...gewinne.map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
    s.geaendert = jetzt.getTime();
    return { stand: s, gewinne };
  }
  if (e.art === "einkommen") {
    if (e.betrag <= 0 || e.neuSeit <= s.kasse.seit) return { stand: alt, gewinne: [] };
    s.kasse = { seit: e.neuSeit };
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
  setTimeout(() => { letzteGewinne = letzteGewinne.filter((g) => !ids.includes(g.id)); hoerer.forEach((h) => h()); }, 4200);
  return r.gewinne.reduce((a, g) => a + g.plus, 0);
}
export const spielAbonnieren = (h: () => void) => abo(h);
const abo = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };
export const useSpiel = () => useSyncExternalStore(abo, spielstand, spielstand);
export const useGewinne = () => useSyncExternalStore(abo, gewinnListe, gewinnListe);

/** Stabiler Schlüssel einer Station über Fahrplanwechsel hinweg (Name + ~100 m). */
export const haltKey = (name: string, lat: number, lon: number) => `${name}@${lat.toFixed(3)},${lon.toFixed(3)}`;
