/**
 * Heimathalte (G2, 0023): bis zu 2 feste + 1 temporärer (z. B. Urlaub).
 * - Datenschutz: immer eine Haltestelle, keine Adresse. Mit Konto kennt der Server den auf ~5 km gerundeten Ort
 *   (Änderungs- und Entfernungsregel, 0041). Name und genaue Lage gehen nur mit eingeschalteter Konto-Sicherung
 *   („Mein Radar mit Konto sichern“, 0043) ins Konto, damit ein neues Gerät sie übernimmt.
 * - Erstes Belegen eines Platzes ist frei; danach höchstens eine Änderung in 30 Tagen (über alle Plätze, 0041).
 * - Entfernen geht immer (eigene Daten löschen darf nie warten), zählt aber nicht als Änderung –
 *   ein erneutes Belegen desselben Platzes ist dann eine Änderung.
 * - Der temporäre Platz endet automatisch (höchstens 60 Tage).
 */
import { useSyncExternalStore } from "react";

export const PLAETZE = ["fest1", "fest2", "temp"] as const;
export type Platz = (typeof PLAETZE)[number];
export const PLATZ_NAME: Record<Platz, string> = { fest1: "Heimathalt 1", fest2: "Heimathalt 2", temp: "Unterwegs-Heimat" };
export const MONAT_MS = 30 * 86_400_000;
/** @deprecated alter Name */
export const WOCHE_MS = MONAT_MS;
export const TEMP_MAX_TAGE = 60;

export interface HeimatHalt { name: string; zusatz: string | null; lat: number; lon: number; seit: number; bis?: string; /** Abfahrten/Stunde (für die Kiez-Kundschaft), lokal gemessen */ verkehr?: { abf: number; um: number };
  /** Umgebung (OSM, 0027): Kino, Stadion, Hochschule … im Umkreis von 800 m */
  umgebung?: { merkmale: { art: string; name: string | null; abstandM: number }[]; um: number } }
export interface HeimatStand { plaetze: Partial<Record<Platz, HeimatHalt>>; benutzt: Platz[]; letzteAenderung: number | null;
  /** 0043: Zeitpunkt der letzten eigenen Änderung (Setzen/Entfernen) – für die Konto-Sicherung, neuere gewinnt */
  geaendert?: number }
export const HEIMAT_LEER: HeimatStand = { plaetze: {}, benutzt: [], letzteAenderung: null };

/** Abgelaufenen temporären Halt ausblenden. */
export function aktiv(s: HeimatStand, jetzt: Date): Partial<Record<Platz, HeimatHalt>> {
  const p = { ...s.plaetze };
  if (p.temp?.bis && new Date(`${p.temp.bis}T23:59:59`).getTime() < jetzt.getTime()) delete p.temp;
  return p;
}

/** Ab wann wieder geändert werden darf (null = jetzt). */
export function naechsteAenderung(s: HeimatStand, jetzt: Date): Date | null {
  if (s.letzteAenderung === null) return null;
  const ab = s.letzteAenderung + MONAT_MS;
  return ab > jetzt.getTime() ? new Date(ab) : null;
}

/** Ist das Setzen dieses Platzes eine (limitierte) Änderung? */
export const istAenderung = (s: HeimatStand, platz: Platz) => s.benutzt.includes(platz);

export function heimatSetzen(s: HeimatStand, platz: Platz, halt: Omit<HeimatHalt, "seit"> | null, jetzt: Date):
  { ok: true; stand: HeimatStand } | { ok: false; grund: string } {
  if (!halt) {
    const plaetze = { ...s.plaetze }; delete plaetze[platz];
    return { ok: true, stand: { ...s, plaetze } };
  }
  if (platz === "temp") {
    if (!halt.bis || !/^\d{4}-\d{2}-\d{2}$/.test(halt.bis)) return { ok: false, grund: "Bitte ein Enddatum wählen" };
    const tage = (new Date(`${halt.bis}T23:59:59`).getTime() - jetzt.getTime()) / 86_400_000;
    if (tage < 0) return { ok: false, grund: "Das Enddatum liegt in der Vergangenheit" };
    if (tage > TEMP_MAX_TAGE) return { ok: false, grund: `Höchstens ${TEMP_MAX_TAGE} Tage` };
  }
  const aenderung = istAenderung(s, platz);
  if (aenderung) {
    const ab = naechsteAenderung(s, jetzt);
    if (ab) return { ok: false, grund: `Nächste Änderung ab ${ab.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}` };
  }
  const neu: HeimatHalt = { name: halt.name, zusatz: halt.zusatz, lat: halt.lat, lon: halt.lon, seit: jetzt.getTime(), ...(platz === "temp" ? { bis: halt.bis } : {}) };
  return {
    ok: true,
    stand: {
      plaetze: { ...s.plaetze, [platz]: neu },
      benutzt: aenderung ? s.benutzt : [...s.benutzt, platz],
      letzteAenderung: aenderung ? jetzt.getTime() : s.letzteAenderung,
    },
  };
}

// ---------- Gerätespeicher ----------
const KEY = "radar.heimat";
let stand: HeimatStand = (() => { try { return { ...HEIMAT_LEER, ...(JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {}) }; } catch { return { ...HEIMAT_LEER }; } })();
const hoerer = new Set<() => void>();
export const heimatStand = () => stand;
/** Mit Konto (0041): zuerst der Server (verbindliche Monatsregel), dann das Gerät. Ohne Konto nur das Gerät. */
export async function heimatAendernMitKonto(platz: Platz, halt: Omit<HeimatHalt, "seit"> | null, angemeldet: boolean): Promise<string | null> {
  const lokal = halt ? heimatSetzen(stand, platz, halt, new Date()) : null;
  if (lokal && !lokal.ok) return lokal.grund;
  if (angemeldet) {
    try {
      const r = await fetch(`/api/konto/heimat/${platz}`, halt
        ? { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lat: halt.lat, lon: halt.lon, ...(halt.bis ? { bis: halt.bis } : {}) }) }
        : { method: "DELETE" });
      if (!r.ok) { const j = (await r.json().catch(() => null)) as { fehler?: string } | null; return j?.fehler ?? "Heimathalt konnte nicht gespeichert werden."; }
    } catch { return "Keine Verbindung – Heimathalte lassen sich nur online ändern."; }
  }
  return heimatAendern(platz, halt);
}
/** Beim Anmelden: lokale Heimathalte, die der Server noch nicht kennt, einmalig nachtragen (erstes Belegen ist frei). */
export async function heimatAnKontoMelden(): Promise<void> {
  try {
    const r = await fetch("/api/konto/heimat"); if (!r.ok) return;
    const d = (await r.json()) as { plaetze: { platz: Platz; gesetzt: boolean }[] };
    for (const { platz, halt } of heimatListe()) {
      if (d.plaetze.some((x) => x.platz === platz)) continue;
      await fetch(`/api/konto/heimat/${platz}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lat: halt.lat, lon: halt.lon, ...(halt.bis ? { bis: halt.bis } : {}) }) }).catch(() => {});
    }
  } catch { /* später erneut */ }
}
export function heimatAendern(platz: Platz, halt: Omit<HeimatHalt, "seit"> | null): string | null {
  const r = heimatSetzen(stand, platz, halt, new Date());
  if (!r.ok) return r.grund;
  stand = { ...r.stand, geaendert: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* privat */ }
  hoerer.forEach((h) => h());
  return null;
}

// ---------- Konto-Sicherung (0043) ----------
export type HeimatSync = { plaetze: Partial<Record<Platz, Omit<HeimatHalt, "verkehr" | "umgebung">>>; benutzt: Platz[]; letzteAenderung: number | null; geaendert: number };
/** Stand vor 0043 kennt kein „geaendert“: dann zählt die letzte bekannte Belegung. */
export const heimatGeaendert = (s: HeimatStand = stand) =>
  s.geaendert ?? Math.max(s.letzteAenderung ?? 0, ...Object.values(s.plaetze).map((h) => h?.seit ?? 0), 0);
/** Was ins Konto geht: nur Halt, Lage, Zeiten – lokale Messwerte (Verkehr, Umgebung) bleiben auf dem Gerät. */
export function heimatFuerKonto(s: HeimatStand = stand): HeimatSync {
  const plaetze: HeimatSync["plaetze"] = {};
  for (const p of PLAETZE) {
    const h = s.plaetze[p]; if (!h) continue;
    // gleiche Grenzen wie der Server (Deutschland) – ein Halt außerhalb würde sonst die ganze Sicherung ablehnen lassen
    if (!(h.lat >= 47 && h.lat <= 55.2 && h.lon >= 5.5 && h.lon <= 15.5) || !h.name) continue;
    plaetze[p] = { name: h.name.slice(0, 120), zusatz: h.zusatz ? h.zusatz.slice(0, 120) : null, lat: h.lat, lon: h.lon, seit: Math.round(h.seit), ...(h.bis ? { bis: h.bis } : {}) };
  }
  return { plaetze, benutzt: [...s.benutzt], letzteAenderung: s.letzteAenderung, geaendert: heimatGeaendert(s) };
}
/**
 * Stand aus dem Konto übernehmen, wenn er neuer ist. Das ist keine Änderung im Sinne der Monatsregel (der Server kennt
 * die Halte schon) – daher ohne heimatSetzen und ohne Serveraufruf. Lokale Messwerte bleiben beim selben Halt erhalten.
 */
export function heimatUebernehmen(k: HeimatSync): boolean {
  if (!k || typeof k.geaendert !== "number" || k.geaendert <= heimatGeaendert()) return false;
  const plaetze: HeimatStand["plaetze"] = {};
  for (const p of PLAETZE) {
    const h = k.plaetze?.[p]; if (!h) continue;
    const alt = stand.plaetze[p];
    const gleich = alt && Math.abs(alt.lat - h.lat) < 1e-6 && Math.abs(alt.lon - h.lon) < 1e-6;
    plaetze[p] = { ...h, ...(gleich && alt.verkehr ? { verkehr: alt.verkehr } : {}), ...(gleich && alt.umgebung ? { umgebung: alt.umgebung } : {}) };
  }
  stand = { plaetze, benutzt: PLAETZE.filter((p) => k.benutzt?.includes(p)), letzteAenderung: k.letzteAenderung ?? null, geaendert: k.geaendert };
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* privat */ }
  hoerer.forEach((h) => h());
  return true;
}
/** Verkehr am Heimathalt merken (keine Änderung im Sinne der Wochenregel). */
export function heimatVerkehrSetzen(platz: Platz, abf: number) {
  const h = stand.plaetze[platz]; if (!h) return;
  stand = { ...stand, plaetze: { ...stand.plaetze, [platz]: { ...h, verkehr: { abf, um: Date.now() } } } };
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* privat */ }
  hoerer.forEach((x) => x());
}
export function heimatUmgebungSetzen(platz: Platz, merkmale: { art: string; name: string | null; abstandM: number }[]) {
  const h = stand.plaetze[platz]; if (!h) return;
  stand = { ...stand, plaetze: { ...stand.plaetze, [platz]: { ...h, umgebung: { merkmale: merkmale.slice(0, 12), um: Date.now() } } } };
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* privat */ }
  hoerer.forEach((x) => x());
}
export function heimatAbonnieren(h: () => void) { hoerer.add(h); return () => { hoerer.delete(h); }; }
export const useHeimat = () => useSyncExternalStore(heimatAbonnieren, heimatStand, heimatStand);
/** Aktive Heimathalte als Liste (für Schnellwahl und Karte). */
export function heimatListe(s: HeimatStand = stand, jetzt = new Date()): { platz: Platz; halt: HeimatHalt }[] {
  const a = aktiv(s, jetzt);
  return PLAETZE.flatMap((p) => (a[p] ? [{ platz: p, halt: a[p]! }] : []));
}

// ---------- Aktiver Heimathalt für den Kiez (0028) ----------
const AKTIV_KEY = "radar.heimat.aktiv";
let aktivPlatz: Platz | null = (() => { try { const v = localStorage.getItem(AKTIV_KEY); return (PLAETZE as readonly string[]).includes(v ?? "") ? (v as Platz) : null; } catch { return null; } })();
/** Welcher Heimathalt im Kiez gezeigt (und bei Besuchen geöffnet) wird. */
export function aktiverHeimat(s: HeimatStand = stand, jetzt = new Date()): { platz: Platz; halt: HeimatHalt } | null {
  const a = aktiv(s, jetzt);
  if (aktivPlatz && a[aktivPlatz]) return { platz: aktivPlatz, halt: a[aktivPlatz]! };
  for (const p of PLAETZE) if (a[p]) return { platz: p, halt: a[p]! };
  return null;
}
export function heimatAktivSetzen(p: Platz) {
  aktivPlatz = p;
  try { localStorage.setItem(AKTIV_KEY, p); } catch { /* privat */ }
  stand = { ...stand };
  hoerer.forEach((h) => h());
}
/** Karte: Tipp aufs Haus öffnet den Kiez dieses Heimathalts. */
export function kiezAmHeimatOeffnen(p: Platz) {
  heimatAktivSetzen(p);
  window.dispatchEvent(new CustomEvent("radar:kiez-oeffnen"));
}
