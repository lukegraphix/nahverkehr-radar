/**
 * Wie lange kennst du einen Besucher schon? (0039) Erstes Treffen je Spitzname, nur auf diesem Gerät.
 * Daraus entstehen auf der Bank kleine Gesten: ab 7 Tagen Umarmung, ab 14 Tagen ein Herz, ab 30 Tagen ein Kuss.
 */
import { testFlag } from "./testmodus.ts";

const KEY = () => (testFlag() ? "radar.test.kiez.bekannt" : "radar.kiez.bekannt");
const TAG = 86_400_000;
export const GESTEN = { umarmen: 7, herz: 14, kuss: 30 } as const;

function lesen(): Record<string, number> { try { return JSON.parse(localStorage.getItem(KEY()) ?? "{}") ?? {}; } catch { return {}; } }

/** Erstes Treffen merken und „bekannt seit“ (Zeitstempel) je Name liefern. */
export function bekanntSeit(namen: string[], jetzt = Date.now()): Record<string, number> {
  const l = lesen();
  let neu = false;
  for (const n of namen) if (n && !l[n]) { l[n] = jetzt; neu = true; }
  if (neu) try { localStorage.setItem(KEY(), JSON.stringify(l)); } catch { /* privat */ }
  return l;
}
export const tageBekannt = (seit: number | undefined, jetzt = Date.now()) => (seit ? Math.floor((jetzt - seit) / TAG) : 0);
