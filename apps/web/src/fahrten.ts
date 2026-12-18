/**
 * „Meine Fahrten“: gemerkte und begleitete Reisen auf dem Gerät (localStorage), optional mit dem Konto gesichert (fahrtenSync.ts).
 * Hier liegen auch die Zugangsdaten zu Erinnerungen, damit jede Fahrt jederzeit gestoppt werden kann.
 * Regel: Wird eine Fahrt gelöscht oder eine Begleitung beendet, werden Erinnerung und Live-Updates auf dem Server abgebrochen.
 */
import { begleitungEnde } from "./version.ts";
import type { Reise, Wegpunkt } from "@radar/contracts";
import { wacheLoeschen, wacheLive } from "./api.ts";

export interface FahrtSuche { von: Wegpunkt; vonName: string; nach: Wegpunkt; nachName: string; modus: "jetzt" | "ab" | "an"; zeit: string | null; reserve: number }

export interface GespeicherteFahrt {
  id: string;
  reise: Reise;
  suche: FahrtSuche | null;
  angelegt: number;
  begleitet: boolean;
  wache: { id: string; token: string; alarmUm: string; status: string } | null;
  liveAn: boolean;
  /** Letzte Änderung (ms) – beim Abgleich mit dem Konto gewinnt die neuere. */
  geaendert?: number;
}

/** Anbindung an die Konto-Sicherung (gesetzt von fahrtenSync.ts, sonst aus). */
export interface SyncAnbindung { hoch: (f: GespeicherteFahrt) => void; weg: (id: string, ende: string, geaendert: number) => void }
let sync: SyncAnbindung | null = null;
export function syncAnbinden(s: SyncAnbindung | null) { sync = s; }

import { testFlag } from "./testmodus.ts";
/** Im Admin-Testmodus eigene Liste („radar.test.fahrten“) – Livemodus bleibt unberührt. */
const KEY = testFlag() ? "radar.test.fahrten" : "radar.fahrten";
type Hoerer = () => void;
const hoerer = new Set<Hoerer>();

function lesenRoh(): GespeicherteFahrt[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as GespeicherteFahrt[]; } catch { return []; }
}
function schreiben(l: GespeicherteFahrt[]) {
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* privat */ }
  hoerer.forEach((h) => h());
}

/** Fahrten älter als 24 h nach Ende werden automatisch entfernt (wie auf dem Server). */
export function fahrten(): GespeicherteFahrt[] {
  const l = lesenRoh();
  const frisch = l.filter((f) => Date.parse(f.reise.ende) > Date.now() - 24 * 3_600_000);
  if (frisch.length !== l.length) schreiben(frisch);
  return frisch.sort((a, b) => a.reise.start.localeCompare(b.reise.start));
}

export function abonnieren(h: Hoerer): () => void { hoerer.add(h); return () => { hoerer.delete(h); }; }

export function fahrt(id: string): GespeicherteFahrt | null { return fahrten().find((f) => f.id === id) ?? null; }

export function merken(reise: Reise, suche: FahrtSuche | null, begleitet = false): GespeicherteFahrt {
  const l = lesenRoh();
  const alt = l.find((f) => f.id === reise.id);
  const basis: GespeicherteFahrt = alt ? { ...alt, reise, suche: suche ?? alt.suche, begleitet: alt.begleitet || begleitet }
    : { id: reise.id, reise, suche, angelegt: Date.now(), begleitet, wache: null, liveAn: false };
  // Unverändert (z. B. erneutes Öffnen der Begleitung) -> nichts schreiben, nichts hochladen
  if (alt && JSON.stringify({ ...alt, geaendert: 0 }) === JSON.stringify({ ...basis, geaendert: 0 })) return alt;
  const neu = { ...basis, geaendert: Date.now() };
  schreiben([...l.filter((f) => f.id !== reise.id), neu]);
  sync?.hoch(neu);
  return neu;
}

export function aendern(id: string, teil: Partial<GespeicherteFahrt>) {
  const l = lesenRoh();
  const alt = l.find((f) => f.id === id);
  if (!alt) return; // gelöschte Fahrten werden nie durch eine Änderung zurückgeholt
  // Nichts geändert (z. B. Statusabfrage der Erinnerung alle 30 s) -> nicht schreiben, nicht hochladen
  if (Object.entries(teil).every(([k, v]) => JSON.stringify(alt[k as keyof GespeicherteFahrt]) === JSON.stringify(v))) return;
  const neu: GespeicherteFahrt = { ...alt, ...teil, geaendert: Date.now() };
  schreiben(l.map((f) => (f.id === id ? neu : f)));
  sync?.hoch(neu);
}

/** Abgleich: Serverstand übernehmen, ohne erneut hochzuladen. */
export function uebernehmen(neu: GespeicherteFahrt[], entfernt: string[]) {
  const ids = new Set([...neu.map((f) => f.id), ...entfernt]);
  schreiben([...lesenRoh().filter((f) => !ids.has(f.id)), ...neu]);
}
export const alleRoh = lesenRoh;

/** Erinnerung und Live-Updates auf dem Server abbrechen (Fahrt bleibt gemerkt). */
export async function erinnerungStoppen(id: string): Promise<void> {
  const f = lesenRoh().find((x) => x.id === id);
  if (!f?.wache) return;
  await wacheLive(f.wache.id, f.wache.token, false, []).catch(() => {});
  await wacheLoeschen(f.wache.id, f.wache.token).catch(() => {});
  aendern(id, { wache: null, liveAn: false });
}

/** Begleitung beenden: Erinnerung/Live stoppen, Fahrt bleibt in der Liste. */
export async function begleitungBeenden(id: string): Promise<void> {
  await erinnerungStoppen(id);
  aendern(id, { begleitet: false });
}

/** Fahrt löschen inklusive Erinnerung und Live-Updates. */
export async function loeschen(id: string): Promise<void> {
  const f = lesenRoh().find((x) => x.id === id);
  await erinnerungStoppen(id);
  schreiben(lesenRoh().filter((x) => x.id !== id));
  if (f) sync?.weg(id, f.reise.ende, Date.now());
}

/** Beim Start: Fahrten, die seit über 30 min vorbei sind, gelten nicht mehr als begleitet. */
export function abgelaufeneBegleitungenBeenden() {
  const grenze = Date.now() - 30 * 60_000;
  for (const f of lesenRoh()) if (f.begleitet && begleitungEnde(f.reise) < grenze) aendern(f.id, { begleitet: false });
}

/** Altbestand (vor „Meine Fahrten“): einzelne Erinnerungs-Schlüssel radar.wache.<reiseId> übernehmen. */
export function altbestandUebernehmen(begleitung: Reise | null) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith("radar.wache.")) continue;
      const reiseId = k.slice("radar.wache.".length);
      const w = JSON.parse(localStorage.getItem(k) ?? "null") as { id: string; token: string; daten: { alarmUm: string; status: string } } | null;
      if (w && begleitung?.id === reiseId) {
        merken(begleitung, null, true);
        aendern(reiseId, { wache: { id: w.id, token: w.token, alarmUm: w.daten.alarmUm, status: w.daten.status } });
      }
    }
  } catch { /* privat */ }
}
