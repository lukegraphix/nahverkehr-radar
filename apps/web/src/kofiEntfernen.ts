/**
 * (nur Admin): Ko-fi-Stücke aus dem eigenen Konto entfernen, um das Abholen erneut zu testen.
 * Danach ist alles wie bei einem Konto ohne Mitgliedschaft: Stücke weg, Figur ohne Ko-fi-Teile, „Ko-fi …“-Outfits
 * gelöscht, Abhol-Merker zurückgesetzt. Eine neue (simulierte) Mitgliedschaft zeigt das Dankeschön-Fenster wieder.
 */
import { adminExtrasEntfernen, outfitEntfernen, outfitsLesen } from "./api.ts";
import { extrasAktualisieren, testExtrasLeeren } from "./extras.ts";
import { aussehen, aussehenSetzen, type Aussehen } from "./figur.ts";
import { KOFI_PAKETE, nichtMehrGesehen } from "./katalog.ts";
import { TEST_OUTFITS_KEY } from "./outfitSpeicher.ts";

const KOFI_TEILE = new Set(Object.values(KOFI_PAKETE).flat());

/** Ko-fi-Teile aus einer Figur nehmen (Hut, Jacke, Umhang, Begleiter, Frisur). */
export function ohneKofi(a: Partial<Aussehen>): Partial<Aussehen> {
  const f: Partial<Aussehen> = { ...a };
  for (const k of ["hut", "kleidung", "umhang", "begleiter"] as const) if (f[k] && KOFI_TEILE.has(f[k]!)) f[k] = null;
  if (f.frisur && KOFI_TEILE.has(f.frisur)) { f.frisur = "kurz"; f.spitzen = null; }
  return f;
}

export async function kofiAusKontoEntfernen(): Promise<number> {
  const { entfernt } = await adminExtrasEntfernen();
  // Figur (aktueller Modus) und die jeweils andere gespeicherte Figur (live/test) bereinigen
  aussehenSetzen(ohneKofi(aussehen()));
  for (const key of ["radar.figur", "radar.figur.test"]) {
    try { const roh = localStorage.getItem(key); if (roh) localStorage.setItem(key, JSON.stringify(ohneKofi(JSON.parse(roh) as Partial<Aussehen>))); } catch { /* privat */ }
  }
  // „Ko-fi …“-Outfits löschen – im Konto (auch aus dem Testmodus heraus) und im Testspeicher des Geräts
  try { for (const o of (await outfitsLesen()).outfits) if (o.name.startsWith("Ko-fi ")) await outfitEntfernen(o.id); } catch { /* später erneut */ }
  try {
    const t = JSON.parse(localStorage.getItem(TEST_OUTFITS_KEY) ?? "[]") as { name: string }[];
    localStorage.setItem(TEST_OUTFITS_KEY, JSON.stringify(t.filter((o) => !o.name.startsWith("Ko-fi "))));
  } catch { /* privat */ }
  testExtrasLeeren();
  nichtMehrGesehen([...KOFI_TEILE].map((id) => `extra:${id}`));
  extrasAktualisieren();
  return entfernt;
}
