/**
 * Outfits lesen/anlegen/löschen. Live im Konto (Server). Im Testmodus getrennt auf dem Gerät
 * („radar.test.outfits“), damit Tests keine echten Outfits anlegen und „Zurücksetzen“ sie wieder entfernt.
 */
import { ApiFehler, outfitAnlegen, outfitEntfernen, outfitsLesen, type KontoOutfit } from "./api.ts";
import { testFlag } from "./testmodus.ts";

export const TEST_OUTFITS_KEY = "radar.test.outfits";
const GRENZE = 10;
const lokal = (): KontoOutfit[] => { try { return JSON.parse(localStorage.getItem(TEST_OUTFITS_KEY) ?? "[]") as KontoOutfit[]; } catch { return []; } };
const lokalSetzen = (l: KontoOutfit[]) => { try { localStorage.setItem(TEST_OUTFITS_KEY, JSON.stringify(l)); } catch { /* privat */ } };

export async function outfitsHolen(signal?: AbortSignal): Promise<{ outfits: KontoOutfit[]; limit: number }> {
  if (!testFlag()) return outfitsLesen(signal);
  return { outfits: lokal(), limit: GRENZE };
}

export async function outfitSpeichern(o: KontoOutfit): Promise<KontoOutfit> {
  if (!testFlag()) return outfitAnlegen(o);
  const l = lokal();
  const rest = l.filter((x) => x.id !== o.id);
  if (rest.length === l.length && l.length >= GRENZE) throw new ApiFehler(null, 409);
  lokalSetzen([o, ...rest]);
  return o;
}

export async function outfitLoeschen(id: string): Promise<void> {
  if (!testFlag()) { await outfitEntfernen(id); return; }
  lokalSetzen(lokal().filter((x) => x.id !== id));
}
