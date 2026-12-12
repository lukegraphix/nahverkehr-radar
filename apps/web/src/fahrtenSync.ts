/**
 * „Meine Fahrten“ mit dem Konto sichern (Opt-in, Einstellungen → Konto).
 * - Nur aktiv, wenn angemeldet UND eingeschaltet.
 * - Jede lokale Änderung wird hochgeladen, Löschungen als Grabstein; die neuere Änderung gewinnt.
 * - Abgleich beim Start, beim Anmelden/Einschalten und wenn die App wieder sichtbar wird.
 * - Fehlgeschlagene Uploads bleiben als „offen“ markiert und gehen beim nächsten Abgleich mit.
 */
import { kontoFahrtEntfernen, kontoFahrten, kontoFahrtSpeichern } from "./api.ts";
import { alleRoh, syncAnbinden, uebernehmen, type GespeicherteFahrt } from "./fahrten.ts";
import { einstellungen, einstellungenAbonnieren } from "./einstellungen.ts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";

const WEG = "radar.fahrten.weg";
type Grabstein = { id: string; ende: string; geaendert: number };
const lesen = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } };
const speichern = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privat */ } };

export type SyncStatus = { zustand: "aus" | "laeuft" | "ok" | "fehler"; um: number | null; text?: string };
let status: SyncStatus = { zustand: "aus", um: null };
const hoerer = new Set<() => void>();
const setzen = (s: SyncStatus) => { status = s; hoerer.forEach((h) => h()); };
export const syncStatus = () => status;
export function syncAbonnieren(h: () => void) { hoerer.add(h); return () => { hoerer.delete(h); }; }

import { testFlag } from "./testmodus.ts";
import { sicherungFuerDiesesKonto } from "./kontoBindung.ts";
/** Nie im Testmodus: Test-Fahrten dürfen nicht ins Konto (und damit auf andere Geräte) gelangen. */
export const syncAktiv = () => einstellungen().fahrtenSync && Boolean(kontoStand()?.angemeldet) && sicherungFuerDiesesKonto() && !testFlag();

async function hoch(f: GespeicherteFahrt) {
  await kontoFahrtSpeichern(f.id, f, f.reise.ende, f.geaendert ?? f.angelegt);
}

let laeuft: Promise<void> | null = null;
/** Vollständiger Abgleich Gerät ↔ Konto. */
export function abgleichen(): Promise<void> {
  if (!syncAktiv()) { setzen({ zustand: "aus", um: null }); return Promise.resolve(); }
  laeuft ??= (async () => {
    setzen({ zustand: "laeuft", um: status.um });
    try {
      // 1) offene Löschungen senden
      const weg = lesen<Grabstein[]>(WEG, []);
      for (const g of weg) await kontoFahrtEntfernen(g.id, g.ende, g.geaendert);
      speichern(WEG, []);
      // 2) Serverstand holen und zusammenführen
      const server = (await kontoFahrten()).fahrten;
      const lokal = new Map(alleRoh().map((f) => [f.id, f]));
      const neu: GespeicherteFahrt[] = [];
      const entfernt: string[] = [];
      for (const s of server) {
        const l = lokal.get(s.id);
        const lZeit = l ? l.geaendert ?? l.angelegt : -1;
        // Gelöscht gewinnt, solange die lokale Fahrt nicht erst nach dem Löschen neu angelegt wurde (0038)
        if (s.geloescht) { if (l && l.angelegt <= s.geaendert) entfernt.push(s.id); continue; }
        if (!l || s.geaendert > lZeit) neu.push(s.daten as GespeicherteFahrt);
      }
      if (neu.length || entfernt.length) uebernehmen(neu, entfernt);
      // 3) lokal Neueres hochladen
      const serverZeit = new Map(server.map((s) => [s.id, s.geaendert]));
      for (const f of alleRoh()) {
        const z = f.geaendert ?? f.angelegt;
        if (entfernt.includes(f.id)) continue;
        if (!serverZeit.has(f.id) || z > serverZeit.get(f.id)!) await hoch({ ...f, geaendert: z });
      }
      setzen({ zustand: "ok", um: Date.now() });
    } catch (e) {
      setzen({ zustand: "fehler", um: status.um, text: (e as Error).message });
    } finally { laeuft = null; }
  })();
  return laeuft;
}

/** Einmal beim Start aufrufen. */
export function syncStarten() {
  syncAnbinden({
    hoch: (f) => { if (syncAktiv()) hoch(f).then(() => setzen({ zustand: "ok", um: Date.now() })).catch(() => setzen({ zustand: "fehler", um: status.um, text: "Nicht gesichert – wird nachgeholt" })); },
    weg: (id, ende, geaendert) => {
      if (!syncAktiv()) return;
      kontoFahrtEntfernen(id, ende, geaendert).catch(() => speichern(WEG, [...lesen<Grabstein[]>(WEG, []), { id, ende, geaendert }]));
    },
  });
  let vorher = syncAktiv();
  const pruefen = () => { const jetzt = syncAktiv(); if (jetzt && !vorher) void abgleichen(); if (!jetzt) setzen({ zustand: "aus", um: null }); vorher = jetzt; };
  kontoAbonnieren(pruefen);
  einstellungenAbonnieren(pruefen);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void abgleichen(); });
  void abgleichen();
}
