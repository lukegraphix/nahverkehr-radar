/**
 * Freunde in der App: Liste, geteilte Fahrten und – nur bei beidseitiger Freigabe – Positionen.
 * - Abgleich jede Minute (Einladungen sollen zügig ankommen), bei laufender Standortfreigabe alle 30 s,
 *   nur bei sichtbarer App und mit Konto.
 * - Die eigene Position geht nur hinaus, wenn du mit mindestens einem Freund beidseitig teilst
 *   (der Server nimmt sie sonst gar nicht an) – nie im Hintergrund, nie als Verlauf.
 */
import { useSyncExternalStore } from "react";
import { freundeLaden, standortSenden, standortZurueckziehen, type FreundEintrag, type GeteilteFahrt } from "./api.ts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";
import { positionHolen } from "./standort.ts";
import { partnerTagePruefen } from "./sozial.ts";

export interface FreundeStand { geladen: boolean; profil: { spitzname: string; figur: unknown } | null; freunde: FreundEintrag[]; fahrten: GeteilteFahrt[]; fehler: string | null }
let stand: FreundeStand = { geladen: false, profil: null, freunde: [], fahrten: [], fehler: null };
const hoerer = new Set<() => void>();
const setzen = (s: Partial<FreundeStand>) => { stand = { ...stand, ...s }; hoerer.forEach((h) => h()); };

export const beidseitig = (f: FreundEintrag) => Boolean(f.ichTeileBis && f.freundTeiltBis);
export const teileGerade = () => stand.freunde.filter(beidseitig);

let laeuft: Promise<void> | null = null;
export function freundeAktualisieren(): Promise<void> {
  if (!kontoStand()?.angemeldet) { setzen({ geladen: true, freunde: [], fahrten: [], profil: null }); return Promise.resolve(); }
  laeuft ??= freundeLaden()
    .then((r) => { setzen({ geladen: true, profil: r.profil, freunde: r.freunde, fahrten: r.fahrten, fehler: null }); partnerTagePruefen(r.freunde); })
    .catch((e: Error) => setzen({ geladen: true, fehler: e.message }))
    .finally(() => { laeuft = null; void positionTeilen(); });
  return laeuft;
}

let letzteGesendet = 0;
let hatGesendet = false;
/** Eigene Position senden – nur bei beidseitiger Freigabe und sichtbarer App, höchstens alle 25 s. */
async function positionTeilen() {
  const aktiv = teileGerade().length > 0;
  if (!aktiv) { if (hatGesendet) { hatGesendet = false; await standortZurueckziehen().catch(() => {}); } return; }
  if (document.visibilityState !== "visible" || Date.now() - letzteGesendet < 25_000) return;
  letzteGesendet = Date.now();
  try {
    const p = await positionHolen();
    await standortSenden({ lat: Math.round(p.lat * 1e5) / 1e5, lon: Math.round(p.lon * 1e5) / 1e5, genauigkeitM: Math.min(5000, Math.round(p.genauigkeitM)) });
    hatGesendet = true;
  } catch { /* kein Standort – später erneut */ }
}

let takt: ReturnType<typeof setTimeout> | null = null;
function planen() {
  if (takt) clearTimeout(takt);
  if (!hoerer.size) return;
  takt = setTimeout(async () => {
    if (document.visibilityState === "visible") await freundeAktualisieren();
    planen();
  }, teileGerade().length ? 30_000 : 60_000);
}

export function freundeAbonnieren(h: () => void) {
  const erster = hoerer.size === 0;
  hoerer.add(h);
  if (erster) { void freundeAktualisieren(); planen(); }
  return () => { hoerer.delete(h); if (!hoerer.size && takt) { clearTimeout(takt); takt = null; } };
}
export const freundeStand = () => stand;
export const useFreunde = () => useSyncExternalStore(freundeAbonnieren, freundeStand, freundeStand);

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && hoerer.size) void freundeAktualisieren(); });
  kontoAbonnieren(() => { if (hoerer.size) void freundeAktualisieren(); });
}
