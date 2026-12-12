/** Extras des Kontos (0066): Ko-fi-Willkommenspakete und von der Verwaltung vergebene Teile. Auf dem Gerät gemerkt (offline tragbar). */
import { useSyncExternalStore } from "react";
import { extrasLaden } from "./api.ts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";

const KEY = "radar.extras";
let ids: ReadonlySet<string> = (() => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]); } catch { return new Set<string>(); } })();
const hoerer = new Set<() => void>();
const setzen = (l: string[]) => { ids = new Set(l); try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* privat */ } hoerer.forEach((h) => h()); };

let laeuft = false;
export function extrasAktualisieren(): void {
  const k = kontoStand();
  if (k && !k.angemeldet) { if (ids.size) setzen([]); return; } // abgemeldet: Extras gehören zum Konto
  if (!k?.angemeldet || laeuft) return;
  laeuft = true;
  extrasLaden().then((r) => setzen(r.gegenstaende)).catch(() => { /* später erneut */ }).finally(() => { laeuft = false; });
}
export function extrasStarten(): void {
  kontoAbonnieren(extrasAktualisieren);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") extrasAktualisieren(); });
}
export const hatExtra = (id: string) => ids.has(id);
export const useExtras = () => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, () => ids, () => ids);
