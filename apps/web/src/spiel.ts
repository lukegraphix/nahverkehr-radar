/**
 * „Mein Radar“ – Gamification G1 (0022): Funken, Stempelheft (Stationen/Linien), Wochenziele, Serie.
 * Reine Regeln (`ereignis`) + kleiner Gerätespeicher. Belohnt wird hilfreiches, ehrliches Verhalten:
 * - Fahrt nur mit GPS-erkanntem Einstieg (nicht „Ich bin drin“ von Hand)
 * - „Alles gut?“ nur in der Fahrt, auf Kurs; „Pünktlich“ = „Verspätet“ = gleich viele Funken (kein Anreiz zum Übertreiben)
 * - jede Belohnung höchstens einmal je Fahrt/Abschnitt
 */
import { useSyncExternalStore } from "react";
import type { Verkehrsmittel } from "@radar/contracts";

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
}
export const LEER: Spielstand = { funken: 0, verlauf: [], halte: {}, linien: {}, woche: { kw: "", zaehler: {}, erledigt: [] }, serie: { letzterTag: null, tage: 0 }, belohnt: [], checkins: {} };

export type Ereignis =
  | { art: "einstieg"; schluessel: string; halt: { key: string; name: string }; linie: { linie: string; vm: Verkehrsmittel; betreiber: string; farbe: string }; umstieg: boolean }
  | { art: "ausstieg"; halt: { key: string; name: string }; farbe: string }
  | { art: "checkin"; fahrtId: string };

/** ISO-Kalenderwoche „2026-W49“ (Berliner Ortszeit genügt hier auf Tagesgenauigkeit). */
export function isoWoche(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const tag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - tag);
  const jahr = t.getUTCFullYear();
  const kw = Math.ceil(((t.getTime() - Date.UTC(jahr, 0, 1)) / 86_400_000 + 1) / 7);
  return `${jahr}-W${String(kw).padStart(2, "0")}`;
}
const tagKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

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

export function ereignis(alt: Spielstand, e: Ereignis, jetzt: Date): { stand: Spielstand; gewinne: { plus: number; grund: string }[] } {
  const s: Spielstand = structuredClone(alt);
  const gewinne: { plus: number; grund: string }[] = [];
  const gib = (plus: number, grund: string) => { s.funken += plus; gewinne.push({ plus, grund }); };
  const kw = isoWoche(jetzt);
  if (s.woche.kw !== kw) s.woche = { kw, zaehler: {}, erledigt: [] };
  const zaehle = (z: Zaehler) => { s.woche.zaehler[z] = (s.woche.zaehler[z] ?? 0) + 1; };

  if (e.art === "einstieg") {
    if (s.belohnt.includes(e.schluessel)) return { stand: alt, gewinne: [] };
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
    zaehle("checkins");
  }
  for (const z of wochenziele(kw)) {
    if (!s.woche.erledigt.includes(z.id) && (s.woche.zaehler[z.zaehler] ?? 0) >= z.ziel) { s.woche.erledigt.push(z.id); gib(z.funken, `Wochenziel: ${z.text}`); }
  }
  s.verlauf = [...s.verlauf, ...gewinne.map((g) => ({ um: jetzt.getTime(), ...g }))].slice(-50);
  return { stand: s, gewinne };
}

// ---------- Gerätespeicher ----------
const KEY = "radar.spiel";
let stand: Spielstand = (() => { try { return { ...LEER, ...(JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {}) }; } catch { return { ...LEER }; } })();
const hoerer = new Set<() => void>();
type Gewinn = { plus: number; grund: string; id: number };
let letzteGewinne: Gewinn[] = [];
let gewinnId = 0;
export const spielstand = () => stand;
export const gewinnListe = () => letzteGewinne;

export function spielEreignis(e: Ereignis, jetzt = new Date()): number {
  const r = ereignis(stand, e, jetzt);
  if (!r.gewinne.length) return 0;
  stand = r.stand;
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* privat */ }
  letzteGewinne = [...letzteGewinne, ...r.gewinne.map((g) => ({ ...g, id: ++gewinnId }))].slice(-4);
  hoerer.forEach((h) => h());
  const ids = r.gewinne.map(() => gewinnId);
  setTimeout(() => { letzteGewinne = letzteGewinne.filter((g) => !ids.includes(g.id)); hoerer.forEach((h) => h()); }, 4200);
  return r.gewinne.reduce((a, g) => a + g.plus, 0);
}
const abo = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };
export const useSpiel = () => useSyncExternalStore(abo, spielstand, spielstand);
export const useGewinne = () => useSyncExternalStore(abo, gewinnListe, gewinnListe);

/** Stabiler Schlüssel einer Station über Fahrplanwechsel hinweg (Name + ~100 m). */
export const haltKey = (name: string, lat: number, lon: number) => `${name}@${lat.toFixed(3)},${lon.toFixed(3)}`;
