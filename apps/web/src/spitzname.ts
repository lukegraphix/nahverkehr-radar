/**
 * Spitzname: mit Konto eindeutig und auf dem Server reserviert (drei Änderungen frei, danach eine je 30 Tage).
 * Der Server ist maßgeblich; die Figur übernimmt seinen Namen. Gäste haben nur einen lokalen Namen.
 */
import { useSyncExternalStore } from "react";
import { spitznameHolen, spitznamePruefen, spitznamePut } from "./api.ts";
import { aussehen, aussehenSetzen } from "./figur.ts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";
import { testFlag } from "./testmodus.ts";

export interface SpitznameStand { spitzname: string | null; aenderungen: number; freiOhneWarten: number; naechsteAb: string | null }
let stand: SpitznameStand | null = null;
let konflikt: string | null = null;
const hoerer = new Set<() => void>();
const melden = () => hoerer.forEach((h) => h());

export async function spitznameLaden(): Promise<SpitznameStand | null> {
  if (!kontoStand()?.angemeldet) { stand = null; melden(); return null; }
  stand = await spitznameHolen();
  // Server ist maßgeblich: lokale Figur angleichen (nicht im Testmodus, der hat eine eigene Figur)
  if (stand.spitzname && stand.spitzname !== aussehen().spitzname && !testFlag()) aussehenSetzen({ spitzname: stand.spitzname });
  melden();
  return stand;
}
export const spitznameFrei = (name: string) => spitznamePruefen(name);
/** Festlegen oder ändern. Wirft einen Fehler mit verständlicher Meldung (vergeben, Wartezeit). */
export async function spitznameSpeichern(name: string): Promise<void> {
  if (!kontoStand()?.angemeldet) { aussehenSetzen({ spitzname: name.trim() }); return; }
  stand = await spitznamePut(name.trim());
  konflikt = null;
  aussehenSetzen({ spitzname: stand.spitzname ?? name.trim() });
  melden();
}
/** Nach dem Anmelden: lokalen Namen eines Gastes reservieren, wenn das Konto noch keinen hat. */
async function abgleichen(): Promise<void> {
  try {
    const s = await spitznameLaden();
    const lokal = aussehen().spitzname;
    if (s && !s.spitzname && lokal && !testFlag()) {
      try { await spitznameSpeichern(lokal); } catch (e) { konflikt = (e as Error).message; melden(); }
    }
  } catch { /* offline: später */ }
}
export function spitznameStarten(): void { kontoAbonnieren(() => { void abgleichen(); }); }
export const useSpitzname = () => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, () => stand, () => stand);
export const useSpitznameKonflikt = () => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, () => konflikt, () => konflikt);
