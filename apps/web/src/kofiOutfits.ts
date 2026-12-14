import { ApiFehler } from "./api.ts";
import { outfitSpeichern as outfitAnlegen, outfitsHolen as outfitsLesen } from "./outfitSpeicher.ts";
import { aussehen, aussehenSetzen, type Aussehen } from "./figur.ts";
import { KOFI_PAKETE } from "./katalog.ts";
import { KOFI_STUFE_NAME, type KofiStufe } from "./kofi-extras.ts";

const REIHE: KofiStufe[] = ["kiezatelier", "liniencrew", "fruehschicht"];
export const kofiOutfitName = (st: KofiStufe) => `Ko-fi ${KOFI_STUFE_NAME[st]}`;

/** Aktuelle Figur mit allen Stücken eines Ko-fi-Sets (Hut, Jacke, Umhang, Begleiter, Frisur). */
export function kofiFigur(st: KofiStufe, basis: Aussehen = aussehen()): Omit<Aussehen, "spitzname"> {
  const { spitzname: _s, ...f } = basis;
  for (const id of KOFI_PAKETE[st]) {
    if (id.startsWith("hut.")) f.hut = id;
    else if (id.startsWith("oberteil.")) f.kleidung = id;
    else if (id.startsWith("umhang.")) f.umhang = id;
    else if (id.startsWith("begleiter.")) f.begleiter = id;
    else if (id.startsWith("frisur-")) { f.frisur = id as Aussehen["frisur"]; f.spitzen = null; }
  }
  return f;
}

/** Sets, die vollständig im Konto sind (höchstes zuerst). */
export const kofiSets = (extras: ReadonlySet<string>) => REIHE.filter((st) => KOFI_PAKETE[st].every((id) => extras.has(id)));

/**
 * Je Ko-fi-Set ein Outfit „Ko-fi <Stufe>“ im Konto anlegen (gleicher Name → überschreiben) und das höchste anziehen.
 * Ist kein Platz frei, liefert die Funktion den Namen zurück – dann fragt der Outfit-Dialog, welches ersetzt wird.
 */
export async function kofiOutfitsAnlegen(sets: KofiStufe[]): Promise<{ gespeichert: string[]; voll: string | null }> {
  const sortiert = REIHE.filter((st) => sets.includes(st));
  if (!sortiert.length) return { gespeichert: [], voll: null };
  const basis = aussehen();
  const liste = (await outfitsLesen().catch(() => ({ outfits: [] as { id: string; name: string }[] }))).outfits;
  const gespeichert: string[] = [];
  let voll: string | null = null;
  for (const st of sortiert) {
    const name = kofiOutfitName(st);
    const id = liste.find((o) => o.name === name)?.id ?? crypto.randomUUID();
    try { await outfitAnlegen({ id, name, aussehen: kofiFigur(st, basis) }); gespeichert.push(name); }
    catch (e) { if (e instanceof ApiFehler && e.status === 409) { if (st === sortiert[0]) voll = name; } else throw e; }
  }
  aussehenSetzen(kofiFigur(sortiert[0]!, basis)); // höchstes Set direkt anziehen
  return { gespeichert, voll };
}
