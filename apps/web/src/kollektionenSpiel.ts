/**
 * Kiezkollektionen in der App: Tagebuch der Aktionen (nur pseudonyme Schlüssel je Tag, kein Standortverlauf),
 * Auswertung nach packages/contracts/src/kollektionen.ts und Vergabe über den Server (je Konto und Etappe einmal).
 * Gäste spielen lokal; erfüllte Etappen werden nach dem Anmelden mit ihrem ursprünglichen Tag nachgereicht.
 */
import { useSyncExternalStore } from "react";
import { auswerten, etappeHaken, KOLLEKTIONEN, plusTage, tagBerlin, tageVereinen, type Aufgabe, type Auswertung, type Kollektion, type KollektionStand, type Tag, type Tagebuch } from "@radar/contracts";
import type { Reise } from "@radar/contracts";
import { ApiFehler } from "./api.ts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";
import { testFlag } from "./testmodus.ts";
import { hinweisZeigen } from "./spiel.ts";
import { extrasAktualisieren, testKollektionSetzen } from "./extras.ts";

export interface KollektionenDaten { buch: Tagebuch; salz: string; geaendert: number }
interface ServerEtappe { kollektion: string; etappe: number; start: string; tag: string }

const key = () => (testFlag() ? "radar.test.kollektionen" : "radar.kollektionen");
const HALTEN_TAGE = 400;
const hoerer = new Set<() => void>();
let server: ServerEtappe[] = lesenServer();
let serverAktiv = true;
let version = 0;

function lesen(): KollektionenDaten {
  try {
    const d = JSON.parse(localStorage.getItem(key()) ?? "null") as Partial<KollektionenDaten> | null;
    if (d && typeof d === "object" && d.buch && typeof d.salz === "string") return { buch: d.buch, salz: d.salz, geaendert: Number(d.geaendert) || 0 };
  } catch { /* defekt: neu */ }
  return { buch: {}, salz: Math.random().toString(36).slice(2, 12), geaendert: 0 };
}
function schreiben(d: KollektionenDaten) {
  try { localStorage.setItem(key(), JSON.stringify(d)); } catch { /* voll/privat */ }
  version++;
  for (const h of hoerer) h();
}
function lesenServer(): ServerEtappe[] { try { return JSON.parse(localStorage.getItem("radar.kollektionen.server") ?? "[]") as ServerEtappe[]; } catch { return []; } }

/** Kurzer, nicht umkehrbarer Schlüssel (FNV-1a) mit Salz des Kontos/Geräts. */
export function pseudonym(salz: string, text: string): string {
  let h = 0x811c9dc5;
  for (const c of salz + "|" + text) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
/** Gleicher Halt auch über verschiedene Gleise: Name + grobes Raster (~1–2 km). */
export const haltZaehlKey = (name: string, lat: number, lon: number) => `${name}@${(Math.round(lat * 50) / 50).toFixed(2)},${(Math.round(lon * 50) / 50).toFixed(2)}`;
const ort = (lat: number, lon: number) => `${lat.toFixed(2)},${lon.toFixed(2)}`;

// ---------- Testmodus: eigenes Testdatum, eigenes Tagebuch, keine Vergabe im Konto ----------
const TEST_TAG = "radar.test.kollektionen.tag";
export const testTag = (): string | null => { if (!testFlag()) return null; try { return localStorage.getItem(TEST_TAG); } catch { return null; } };
/** Heutiger Tag für die Kollektionen (im Testmodus das gewählte Testdatum). */
export const heuteKollektion = () => testTag() ?? tagBerlin();
export function testTagSetzen(t: string | null): void {
  try { if (t) localStorage.setItem(TEST_TAG, t); else localStorage.removeItem(TEST_TAG); } catch { /* privat */ }
  version++; testTeile(); for (const h of hoerer) h();
}
export function testZuruecksetzen(): void {
  try { localStorage.removeItem("radar.test.kollektionen"); localStorage.removeItem(TEST_TAG); } catch { /* privat */ }
  version++; testTeile(); for (const h of hoerer) h();
}
/** Im Testmodus erspielte Teile auf diesem Gerät tragbar machen. */
function testTeile(): void {
  if (!testFlag()) { testKollektionSetzen([]); return; }
  testKollektionSetzen(kollektionenStand().flatMap((v) => v.vergeben.flatMap((t, i) => (t ? v.k.etappen[i]!.teile : []))));
}

/** Eine Aktion für den heutigen Tag eintragen (idempotent: Mengen werden vereinigt). */
export function merken(teil: Tag, jetzt = new Date()): void {
  const d = lesen();
  const t = testTag() ?? tagBerlin(jetzt);
  const grenze = plusTage(t, -HALTEN_TAGE);
  const buch = Object.fromEntries(Object.entries(tageVereinen(d.buch, { [t]: teil })).filter(([x]) => x >= grenze));
  if (JSON.stringify(buch[t]) === JSON.stringify(d.buch[t])) return;
  schreiben({ ...d, buch, geaendert: Date.now() });
  testTeile();
  void vergabenAbgleichen();
}

// ---------- Aktionen aus der App ----------

export const aktion = {
  /** begleitete Fahrt abgeschlossen (Ankunft verbucht) */
  fahrt(reiseId: string, ziel: { name: string; lat: number; lon: number }) {
    const s = lesen().salz; const z = haltZaehlKey(ziel.name, ziel.lat, ziel.lon);
    merken({ f: [pseudonym(s, reiseId)], z: [pseudonym(s, z)], h: [pseudonym(s, z)] });
  },
  /** bestätigter Einstieg in ein Fahrzeug */
  einstieg(halt: { name: string; lat: number; lon: number }, linie: string, betreiber: string, vm: string, umstieg: boolean) {
    const s = lesen().salz;
    merken({ h: [pseudonym(s, haltZaehlKey(halt.name, halt.lat, halt.lon))], l: [pseudonym(s, `${linie.trim().toUpperCase()}|${betreiber}|${vm}`)], v: [vm], ...(umstieg ? { u: 1 as const } : {}) });
  },
  /** erfolgreiche, aktiv ausgelöste Verbindungssuche */
  plan(r: Reise[]) {
    const e = endpunkte(r[0]); if (!e || e.von === e.nach) return;
    const s = lesen().salz;
    merken({ p: [pseudonym(s, `${e.von}>${e.nach}`)], g: [pseudonym(s, `${e.nach}>${e.von}`)], ...(r.some((x) => x.abschnitte.filter((a) => a.art === "fahrt").length >= 2) ? { w: 1 as const } : {}) });
  },
  /** Verlauf einer Verbindung bewusst geöffnet */
  details(r: Reise) {
    const e = endpunkte(r); if (!e) return;
    const s = lesen().salz;
    merken({ d: [`${pseudonym(s, `${e.von}>${e.nach}`)}|${pseudonym(s, r.start.slice(0, 16))}`] });
  },
  tafel() { merken({ t: 1 }); },
  stern() { merken({ s: 1 }); },
  kiez() { merken({ k: 1 }); },
};
function endpunkte(r: Reise | undefined): { von: string; nach: string } | null {
  if (!r?.abschnitte.length) return null;
  const a = r.abschnitte[0]!, b = r.abschnitte.at(-1)!;
  const von = a.art === "fahrt" ? a.einstieg : a.von, nach = b.art === "fahrt" ? b.ausstieg : b.nach;
  return { von: ort(von.lat, von.lon), nach: ort(nach.lat, nach.lon) };
}

// ---------- Sicherung im Konto (mit „Mein Radar mit Konto sichern“) ----------

export const kollektionenFuerKonto = (): KollektionenDaten => lesen();
export function kollektionenUebernehmen(x: Partial<KollektionenDaten> | null | undefined): void {
  if (!x || typeof x !== "object" || !x.buch) return;
  const d = lesen();
  const buch = tageVereinen(d.buch, x.buch);
  // Salz des Kontos gewinnt (dieselben Schlüssel auf allen Geräten); ältere lokale Einträge bleiben gültig
  const salz = typeof x.salz === "string" && x.salz ? x.salz : d.salz;
  if (salz === d.salz && JSON.stringify(buch) === JSON.stringify(d.buch)) return;
  schreiben({ buch, salz, geaendert: Math.max(d.geaendert, Number(x.geaendert) || 0) });
  void vergabenAbgleichen();
}
export const kollektionenAbonnieren = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };

// ---------- Auswertung und Vergabe ----------

export interface KollektionAnsicht { k: Kollektion; a: Auswertung; vergeben: (string | null)[]; offen: { etappe: number; tag: string; start: string }[]; /** erfüllte Aufgaben je erledigter Etappe */ haken: Aufgabe[][] }

/** Etappen nacheinander auswerten: vergebene vom Server, dazu lokal erfüllte (noch nicht gebuchte) Etappen. */
export function kette(k: Kollektion, buch: Tagebuch, srv: ServerEtappe[], heute: string): KollektionAnsicht {
  const eigene = srv.filter((x) => x.kollektion === k.id);
  const st: KollektionStand = { start: eigene.find((x) => x.etappe === 0)?.start ?? null, vergeben: [0, 1, 2].map((i) => eigene.find((x) => x.etappe === i)?.tag ?? null) };
  const offen: KollektionAnsicht["offen"] = [];
  let a = auswerten(k, buch, st, heute);
  for (let i = 0; i < 3 && a.faellig && a.start; i++) {
    st.start = a.start; st.vergeben[a.faellig.etappe] = a.faellig.tag;
    offen.push({ etappe: a.faellig.etappe, tag: a.faellig.tag, start: a.start });
    a = auswerten(k, buch, st, heute);
  }
  const haken = [0, 1, 2].map((i) => (st.vergeben[i] ? etappeHaken(k, buch, st, i) : []));
  return { k, a, vergeben: st.vergeben, offen, haken };
}

let cache: { v: number; s: ServerEtappe[]; tag: string; test: boolean; l: KollektionAnsicht[] } | null = null;
export function kollektionenStand(heute = heuteKollektion()): KollektionAnsicht[] {
  if (cache && cache.v === version && cache.s === server && cache.tag === heute && cache.test === testFlag()) return cache.l;
  const buch = lesen().buch;
  const l = KOLLEKTIONEN.map((k) => kette(k, buch, testFlag() ? [] : server, heute));
  cache = { v: version, s: server, tag: heute, test: testFlag(), l };
  return l;
}
export const useKollektionen = () => useSyncExternalStore(kollektionenAbonnieren, () => kollektionenStand(), () => kollektionenStand());
export const kollektionenAktiv = () => serverAktiv;

let laeuft = false;
/** Server-Stand holen und lokal erfüllte Etappen buchen (nur mit Konto, nie im Testmodus). */
export async function vergabenAbgleichen(): Promise<void> {
  const k = kontoStand();
  if (!k?.angemeldet || testFlag() || laeuft) return;
  laeuft = true;
  try {
    const r = await fetch("/api/kollektionen", { headers: { Accept: "application/json" }, credentials: "same-origin" });
    if (!r.ok) return;
    const j = await r.json() as { aktiv: boolean; etappen: ServerEtappe[] };
    serverAktiv = j.aktiv; serverSetzen(j.etappen);
    if (!j.aktiv) return;
    let neu = false;
    for (const v of kollektionenStand()) for (const o of v.offen) {
      const res = await fetch("/api/kollektionen/etappe", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ kollektion: v.k.id, etappe: o.etappe, start: o.start, tag: o.tag }) });
      if (!res.ok) break; // z. B. Saisonfenster vorbei: nicht weiter versuchen, Anzeige bleibt beim Server-Stand
      serverSetzen([...server.filter((x) => !(x.kollektion === v.k.id && x.etappe === o.etappe)), { kollektion: v.k.id, etappe: o.etappe, start: o.start, tag: o.tag }]);
      neu = true;
    }
    if (neu) extrasAktualisieren();
  } catch (e) { if (!(e instanceof ApiFehler)) { /* offline: später */ } } finally { laeuft = false; }
}
function serverSetzen(l: ServerEtappe[]) {
  server = l;
  try { localStorage.setItem("radar.kollektionen.server", JSON.stringify(l)); } catch { /* privat */ }
  version++;
  for (const h of hoerer) h();
}
/**
 * Meldung für neu erreichte Etappen – auch nach dem Wiederöffnen (gemerkt je Gerät). Mit Konto: vergebene Etappen;
 * als Gast: lokal erspielte (mit Hinweis aufs Anmelden). Im Testmodus getrennt gemerkt.
 */
function neueMelden(): void {
  const k = testFlag() ? "radar.test.kollektionen.gemeldet" : "radar.kollektionen.gemeldet";
  let gemeldet: string[];
  try { gemeldet = JSON.parse(localStorage.getItem(k) ?? "[]") as string[]; } catch { gemeldet = []; }
  const gast = !kontoStand()?.angemeldet && !testFlag();
  const neu: string[] = [];
  for (const v of kollektionenStand()) v.vergeben.forEach((t, i) => {
    if (!t) return;
    const id = `${v.k.id}|${i}`;
    if (gemeldet.includes(id)) return;
    neu.push(id);
    const e = v.k.etappen[i]!;
    hinweisZeigen(`🧭 ${v.k.name}: ${i === 2 ? "Kollektion komplett" : `Etappe ${i + 1} geschafft`} – ${e.belohnung}${gast ? " (zum Behalten anmelden)" : ""}`);
  });
  if (neu.length) try { localStorage.setItem(k, JSON.stringify([...gemeldet, ...neu].slice(-100))); } catch { /* privat */ }
}

export function kollektionenStarten(): void {
  testTeile();
  kollektionenAbonnieren(() => queueMicrotask(neueMelden));
  setTimeout(neueMelden, 1500);
  kontoAbonnieren(() => { if (!kontoStand()?.angemeldet && server.length) serverSetzen([]); void vergabenAbgleichen(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void vergabenAbgleichen(); });
}
