/**
 * „Meine Fahrten“: gemerkte und begleitete Reisen auf dem Gerät (ohne Konto, localStorage).
 * Hier liegen auch die Zugangsdaten zu Erinnerungen, damit jede Fahrt jederzeit gestoppt werden kann.
 * Regel: Wird eine Fahrt gelöscht oder eine Begleitung beendet, werden Erinnerung und Live-Updates auf dem Server abgebrochen.
 */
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
}

const KEY = "radar.fahrten";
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
  const neu: GespeicherteFahrt = alt ? { ...alt, reise, suche: suche ?? alt.suche, begleitet: alt.begleitet || begleitet }
    : { id: reise.id, reise, suche, angelegt: Date.now(), begleitet, wache: null, liveAn: false };
  schreiben([...l.filter((f) => f.id !== reise.id), neu]);
  return neu;
}

export function aendern(id: string, teil: Partial<GespeicherteFahrt>) {
  schreiben(lesenRoh().map((f) => (f.id === id ? { ...f, ...teil } : f)));
}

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
  await erinnerungStoppen(id);
  schreiben(lesenRoh().filter((f) => f.id !== id));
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
