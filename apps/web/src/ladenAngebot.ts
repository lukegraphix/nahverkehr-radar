/**
 * Laden-Angebot: was es gerade zu kaufen gibt – rein aus Spielstand, Kiez und Saison berechnet (testbar).
 * Regel: Der Laden zeigt nur, was man noch nicht hat. Auszeichnungen und Ko-fi-Dankeschöns sind unverkäuflich und
 * stehen unter „Erfolge“. Saisonware (Figur und Kiez) hat einen eigenen Reiter, der Funkturm auch.
 */
import { AUSSTATTUNG, type AusstattungsArt, type Hut } from "./hute.ts";
import { ALLE_WAREN, ANTENNEN, imLaden, KIEZ, type Ware } from "./kiez.ts";
import { SAISONS, type SaisonId } from "./wirtschaft.ts";

export type Abteilung = "figur" | "kiez" | "funkturm" | "saison";
export type Angebot = { art: "figur"; id: string; preis: number; stueck: Hut; figurArt: AusstattungsArt } | { art: "ware"; id: string; preis: number; ware: Ware };

export const FIGUR_ARTEN: AusstattungsArt[] = ["hut", "kleidung", "umhang", "begleiter"];
const ART_VON = new Map(FIGUR_ARTEN.flatMap((a) => AUSSTATTUNG[a].map((h) => [h.id, a] as const)));
const STUECK = new Map(FIGUR_ARTEN.flatMap((a) => AUSSTATTUNG[a].map((h) => [h.id, h] as const)));
export const WARE = new Map(ALLE_WAREN.map((w) => [w.id, w]));

/** Figur-Stück ist kaufbar (nicht Auszeichnung, nicht Ko-fi). */
export const figurKaufbar = (h: Hut) => h.preis !== null && !h.kofi && !h.meilenstein;
/** Name eines Teils (Figur oder Kiez) für Meldungen und Geschenke. */
export const teilName = (id: string) => STUECK.get(id)?.name ?? WARE.get(id)?.name ?? id;
/** Gehört zu einem einzelnen Kiez (Abholen: Kiez wählen) – auch Funkturm und Ausbauten. */
export const istKiezTeil = (id: string) => WARE.get(id)?.art === "kiez" || id.startsWith("ausruestung.antenne.");

export interface LadenLage {
  /** Figur-Besitz: gekauft (ohne Kiez-Präfix), Auszeichnungen, Extras */
  figurHat: (h: Hut) => boolean;
  /** Kaufbuch aus Sicht des gewählten Kiezes (Besitz, auch Ausgeblendetes) */
  kiezBesitz: Record<string, unknown>;
  saisons: SaisonId[];
  /** Zum Verschenken auch Eigenes zeigen */
  alles?: boolean;
}

/** Feste-Saison für den eigenen Reiter (Weihnachten, Halloween, Ostern), sonst die erste Saison mit Ware. */
export function saisonReiter(saisons: SaisonId[]): SaisonId | null {
  return saisons.find((s) => SAISONS[s].fest) ?? null;
}

export function angebot(abt: Abteilung, l: LadenLage, figurArt?: AusstattungsArt): Angebot[] {
  const figur = (h: Hut, a: AusstattungsArt): Angebot => ({ art: "figur", id: h.id, preis: h.preis!, stueck: h, figurArt: a });
  const ware = (w: Ware): Angebot => ({ art: "ware", id: w.id, preis: w.preis!, ware: w });
  const offenFigur = (h: Hut) => figurKaufbar(h) && (l.alles || !l.figurHat(h));
  const offenWare = (w: Ware) => (l.alles ? (w.preis ?? 0) > 0 : imLaden(w, l.kiezBesitz, l.saisons) && !l.kiezBesitz[w.id]);
  if (abt === "figur") {
    const arten = figurArt ? [figurArt] : FIGUR_ARTEN;
    return arten.flatMap((a) => AUSSTATTUNG[a].filter((h) => !h.saison && offenFigur(h)).map((h) => figur(h, a))).sort((x, y) => x.preis - y.preis);
  }
  if (abt === "kiez") {
    return KIEZ.filter((w) => w.id !== "kiez.funkturm" && !w.angebot && !w.nurInSaison && offenWare(w)).map(ware);
  }
  if (abt === "funkturm") {
    const turm = WARE.get("kiez.funkturm")!;
    return [turm, ...ANTENNEN].filter((w) => offenWare(w)).map(ware);
  }
  // Saison: Figur-Stücke und Kiez-Deko der laufenden Saisons
  const fig = FIGUR_ARTEN.flatMap((a) => AUSSTATTUNG[a].filter((h) => h.saison && l.saisons.includes(h.saison) && offenFigur(h)).map((h) => figur(h, a)));
  const kiez = KIEZ.filter((w) => (w.angebot || w.nurInSaison) && l.saisons.includes((w.angebot ?? w.nurInSaison)!) && offenWare(w)).map(ware);
  return [...kiez, ...fig];
}

export const figurArtVon = (id: string) => ART_VON.get(id) ?? null;
export const stueckVon = (id: string) => STUECK.get(id);
