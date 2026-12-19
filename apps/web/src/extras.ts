/** Extras des Kontos: Ko-fi-Willkommenspakete und von der Verwaltung vergebene Teile. Auf dem Gerät gemerkt (offline tragbar). */
import { useSyncExternalStore } from "react";
import { extrasLaden } from "./api.ts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";
import { testFlag } from "./testmodus.ts";
import { useGesehen } from "./katalog.ts";

const KEY = "radar.extras";
/**
 * Im Testmodus gilt ein Stück erst als vorhanden, wenn es im Testmodus abgeholt wurde („radar.test.extras“).
 * „Zurücksetzen“ löscht diese Liste – so lässt sich das Ko-fi-Abholen immer wieder von vorn testen.
 */
export const TEST_EXTRAS_KEY = "radar.test.extras";
const lesen = (k: string) => { try { return new Set(JSON.parse(localStorage.getItem(k) ?? "[]") as string[]); } catch { return new Set<string>(); } };
let roh: ReadonlySet<string> = lesen(KEY);
let testFrei: ReadonlySet<string> = lesen(TEST_EXTRAS_KEY);
let testKollektion: ReadonlySet<string> = new Set();
let ids: ReadonlySet<string> = roh;
const hoerer = new Set<() => void>();
const neuBerechnen = () => { ids = testFlag() ? new Set([...[...roh].filter((id) => testFrei.has(id)), ...testKollektion]) : roh; hoerer.forEach((h) => h()); };
/** Testmodus: im Kollektionen-Test erspielte Teile tragbar machen (nur auf diesem Gerät, nie im Konto). */
export function testKollektionSetzen(l: string[]): void { testKollektion = new Set(l); neuBerechnen(); }
neuBerechnen();
const setzen = (l: string[]) => { roh = new Set(l); try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* privat */ } neuBerechnen(); };
/** Testmodus: diese Stücke gelten ab jetzt als abgeholt. */
export function testExtrasFreigeben(l: string[]): void {
  testFrei = new Set([...testFrei, ...l]);
  try { localStorage.setItem(TEST_EXTRAS_KEY, JSON.stringify([...testFrei])); } catch { /* privat */ }
  neuBerechnen();
}
/** Testmodus: alle im Test abgeholten Stücke vergessen. */
export function testExtrasLeeren(): void {
  testFrei = new Set();
  try { localStorage.removeItem(TEST_EXTRAS_KEY); } catch { /* privat */ }
  neuBerechnen();
}
/** Alle Stücke, die das Konto laut Server hat (auch im Testmodus, noch nicht abgeholt). */
export const extrasImKonto = () => roh;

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
const hoeren = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };
const useKontoExtras = () => useSyncExternalStore(hoeren, () => roh, () => roh);
const useTestFrei = () => useSyncExternalStore(hoeren, () => testFrei, () => testFrei);
/** Stücke, die zum Abholen bereitliegen – live: noch nicht als gesehen markiert; Testmodus: noch nicht im Test abgeholt. */
export function useAbholbar(): string[] {
  const konto = useKontoExtras();
  const frei = useTestFrei();
  const gesehen = useGesehen();
  return testFlag() ? [...konto].filter((id) => !frei.has(id)) : [...konto].filter((id) => !gesehen.has(`extra:${id}`));
}
export const extrasJetzt = () => ids;
