/**
 * Kiez-Wirtschaft – reine, erweiterbare Regeln. Alles ist Daten:
 * - **Saisons** (Kalender, Ostern berechnet) steuern Laden-Angebot, Deko-Sichtbarkeit und Stand-Produkte.
 * - **Effekte** an Waren: Einkommen pro Tag, Verkaufsstand, Fund-Radius (Funkenantenne), Haustier.
 * - **Einkommen** ist bewusst klein und gedeckelt: Grundsatz bleibt „Funken fürs Mitfahren“.
 *   Die Kasse füllt sich nur, solange du in den letzten 7 Tagen mitgefahren bist, und fasst höchstens 2 Tage.
 * - **Funkenfunde:** entlang der Strecke liegen je Tag feste, für alle gleiche Fundorte (Prüfsumme aus Halt + Datum,
 *   damit der Server sie später nachprüfen kann). Die Antennen-Stufe bestimmt den Radius, in dem du sie entdeckst.
 *   Hüte sind reine Optik (Skin + Aura), die Stufe ist eine eigene Ausrüstung – kein Vorteil durch seltene Hüte.
 */

// ---------- Saisons ----------
export type SaisonId = "weihnachten" | "halloween" | "ostern" | "sommer" | "winter" | "fruehling" | "herbst";
export interface Saison { id: SaisonId; name: string; /** besondere Zeit (Laden-Angebot zeitlich begrenzt) */ fest: boolean }
export const SAISONS: Record<SaisonId, Saison> = {
  weihnachten: { id: "weihnachten", name: "Weihnachtszeit", fest: true },
  halloween: { id: "halloween", name: "Halloween", fest: true },
  ostern: { id: "ostern", name: "Ostern", fest: true },
  sommer: { id: "sommer", name: "Sommer", fest: false },
  winter: { id: "winter", name: "Winter", fest: false },
  fruehling: { id: "fruehling", name: "Frühling", fest: false },
  herbst: { id: "herbst", name: "Herbst", fest: false },
};

/** Ostersonntag (Gaußsche Osterformel, Gregorianischer Kalender). */
export function ostersonntag(jahr: number): Date {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(jahr, monat - 1, tag);
}

const md = (d: Date) => (d.getMonth() + 1) * 100 + d.getDate();
/** Admin-Testmodus: Saison simulieren (null = echt). Wird beim Start gesetzt. */
let saisonSimulation: SaisonId[] | null = null;
export function saisonSimulieren(s: SaisonId[] | null) { saisonSimulation = s; }
export const saisonSimuliert = () => saisonSimulation;
/** Alle Saisons, die an diesem Tag gelten (Jahreszeit + ggf. Fest). Im Testmodus ggf. simuliert. */
export function saisonsAm(d: Date): SaisonId[] {
  if (saisonSimulation) return [...saisonSimulation];
  return saisonsEcht(d);
}
export function saisonsEcht(d: Date): SaisonId[] {
  const x = md(d);
  const aus: SaisonId[] = [];
  if (x >= 1124 || x <= 106) aus.push("weihnachten");
  if (x >= 1001 && x <= 1105) aus.push("halloween");
  const o = ostersonntag(d.getFullYear());
  const tage = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - o.getTime()) / 86_400_000);
  if (tage >= -21 && tage <= 7) aus.push("ostern");
  aus.push(x >= 1201 || x < 301 ? "winter" : x < 601 ? "fruehling" : x < 901 ? "sommer" : "herbst");
  return aus;
}

// ---------- Effekte ----------
export type Effekt =
  | { art: "einkommen"; proTag: number }
  /** Verkaufsstand: Grundertrag je Produkt im Sortiment; Stufe bestimmt die Sortimentsgröße */
  | { art: "stand"; proTag: number; stufe: number }
  /** Wartende am Heimathalt (Wartehäuschen): Ertrag skaliert mit dem Verkehr */
  | { art: "wartende"; proTag: number }
  /** Wohlfühl-Deko: +Prozent auf alle Einnahmen (gesamt gedeckelt) */
  | { art: "wohlfuehl"; prozent: number }
  | { art: "fundradius"; stufe: number }
  | { art: "haustier" };

/** Plätze im Kiez: jeder hat einen Typ (was dort stehen kann) und einen Faktor für die wirtschaftliche Entwicklung. */
export type PlatzTyp = "gebaeude" | "klein" | "stand" | "deko" | "sport" | "tier" | "saison" | "start";
export interface KiezPlatz { id: string; name: string; typ: PlatzTyp; faktor: number }
export const KIEZ_PLAETZE: KiezPlatz[] = [
  { id: "eck", name: "Eckhaus", typ: "gebaeude", faktor: 1.1 },
  { id: "kiosk", name: "Ladenplatz", typ: "gebaeude", faktor: 1 },
  { id: "depot", name: "Depot-Grundstück", typ: "gebaeude", faktor: 1.15 },
  { id: "turm", name: "Funkturm", typ: "klein", faktor: 1 },
  { id: "halt", name: "Am Halt", typ: "klein", faktor: 1.2 },
  { id: "markt", name: "Marktplatz", typ: "stand", faktor: 1 },
  { id: "schild", name: "Haltestelle", typ: "start", faktor: 1 },
  { id: "gruen1", name: "Grünfläche", typ: "deko", faktor: 1 },
  { id: "gruen2", name: "Gehweg", typ: "deko", faktor: 1 },
  { id: "platz", name: "Platz", typ: "deko", faktor: 1 },
  { id: "sport1", name: "Sportecke", typ: "sport", faktor: 1 },
  { id: "sport2", name: "Sportecke", typ: "sport", faktor: 1 },
  { id: "sport3", name: "Sportecke", typ: "sport", faktor: 1 },
  { id: "tier1", name: "Tierplatz", typ: "tier", faktor: 1 },
  { id: "tier2", name: "Tierplatz", typ: "tier", faktor: 1 },
  { id: "saison-hinten", name: "Saisonplatz hinten", typ: "saison", faktor: 1 },
  { id: "saison-vorne", name: "Saisonplatz vorne", typ: "saison", faktor: 1 },
  { id: "saison-dach", name: "Saisonplatz Dach", typ: "saison", faktor: 1 },
  { id: "saison-himmel", name: "Saisonplatz Himmel", typ: "saison", faktor: 1 },
];
export const PLATZ_FAKTOR = new Map(KIEZ_PLAETZE.map((p) => [p.id, p.faktor]));

/** Kontext für Einkommen: Verkehr am Heimathalt (Abfahrten/Stunde), Ortsmerkmale (z. B. „kino“), Region, Saisons. */
export interface KiezKontext { abfahrtenProStunde: number | null; ortsMerkmale: string[]; saisons: SaisonId[]; heimat?: { name: string; lat: number; lon: number } | null;
  /** Genießen: +5 % je aktiver Stärkung, höchstens +10 % – zusätzlich zum Wohlfühl-Deckel */
  staerkungProzent?: number }

/** Viel Verkehr am Heimathalt = mehr Kundschaft (0,8 … 1,2). */
export const verkehrsFaktor = (abf: number | null) => (abf === null ? 1 : 0.8 + 0.4 * Math.min(1, Math.max(0, abf) / 20));

// ---------- Stand-Produkte / Sortiment ----------
/** Warenart bestimmt Haltbarkeit und Nutzen. Andenken verderben nie, man hat jedes nur einmal. */
export type Warenart = "getraenk" | "essen" | "suess" | "blumen" | "andenken" | "frisur";
export const HALTBAR_TAGE_JE_ART: Record<Warenart, number | null> = { getraenk: 3, essen: 7, suess: 21, blumen: 4, andenken: null, frisur: null };
export interface Produkt {
  id: string; name: string; symbol: string; art: Warenart;
  /** Andenken, das die Figur tragen kann (Editor) */
  tragbar?: "schal";
  /** Bedingung: Saison, Ortsmerkmal (OSM-Umgebung) oder Region */
  saison?: SaisonId; ort?: string; region?: string;
  /** Spezialität: nur ab Stand-Stufe 2 */
  spezial?: boolean;
  faktor: number; rang: number; preis: number;
}
/** Höchster Rang zuerst. Erweiterbar: einfach Einträge ergänzen. */
export const PRODUKTE: Produkt[] = [
  // Umgebung (ab Stufe 3, Daten aus OpenStreetMap am Heimathalt)
  { id: "popcorn", name: "Popcorn", symbol: "🍿", art: "suess", ort: "kino", faktor: 1.3, rang: 30, preis: 4 },
  { id: "kinokarte", name: "Filmplakat", symbol: "🎬", art: "andenken", ort: "kino", faktor: 1.2, rang: 29, preis: 6 },
  { id: "brezel", name: "Stadion-Brezeln", symbol: "🥨", art: "essen", ort: "stadion", faktor: 1.3, rang: 30, preis: 4 },
  { id: "schal", name: "Fanschal", symbol: "🧣", art: "andenken", tragbar: "schal", ort: "stadion", faktor: 1.2, rang: 29, preis: 6 },
  { id: "kaffee", name: "Kaffee to go", symbol: "☕", art: "getraenk", ort: "hochschule", faktor: 1.2, rang: 25, preis: 3 },
  { id: "eis-zoo", name: "Tiereis", symbol: "🐘", art: "suess", ort: "zoo", faktor: 1.2, rang: 25, preis: 4 },
  { id: "postkarte", name: "Postkarten", symbol: "💌", art: "andenken", ort: "sehenswuerdigkeit", faktor: 1.15, rang: 24, preis: 3 },
  { id: "badeente", name: "Badeente", symbol: "🦆", art: "andenken", ort: "badestelle", faktor: 1.15, rang: 24, preis: 4 },
  { id: "wassereis", name: "Wassereis", symbol: "🍧", art: "suess", ort: "badestelle", faktor: 1.2, rang: 26, preis: 2, saison: "sommer" },
  { id: "pausenbrezel", name: "Pausenbrezel", symbol: "🥨", art: "essen", ort: "theater", faktor: 1.15, rang: 23, preis: 3 },
  { id: "programmheft", name: "Programmheft", symbol: "🎭", art: "andenken", ort: "theater", faktor: 1.1, rang: 22, preis: 4 },
  { id: "obst", name: "Frisches Obst", symbol: "🍏", art: "essen", ort: "markt", faktor: 1.15, rang: 23, preis: 2 },
  { id: "luftballon", name: "Luftballon", symbol: "🎈", art: "andenken", ort: "freizeitpark", faktor: 1.2, rang: 26, preis: 3 },
  // Feste
  { id: "lebkuchen", name: "Lebkuchen & Kinderpunsch", symbol: "🍪", art: "suess", saison: "weihnachten", faktor: 1.25, rang: 20, preis: 3 },
  { id: "bratapfel", name: "Bratäpfel", symbol: "🍎", art: "essen", saison: "weihnachten", faktor: 1.2, rang: 19, preis: 3 },
  { id: "kuerbis", name: "Kürbissuppe", symbol: "🎃", art: "essen", saison: "halloween", faktor: 1.2, rang: 20, preis: 3 },
  { id: "gruselbonbon", name: "Gruselbonbons", symbol: "🍬", art: "suess", saison: "halloween", faktor: 1.15, rang: 19, preis: 2 },
  { id: "schokohase", name: "Schokohasen", symbol: "🐰", art: "suess", saison: "ostern", faktor: 1.2, rang: 20, preis: 3 },
  { id: "bunteeier", name: "Bunte Eier", symbol: "🥚", art: "essen", saison: "ostern", faktor: 1.1, rang: 19, preis: 2 },
  // Jahreszeiten
  { id: "eis", name: "Eis", symbol: "🍦", art: "suess", saison: "sommer", faktor: 1.2, rang: 10, preis: 3 },
  { id: "limo", name: "Limonade", symbol: "🍋", art: "getraenk", saison: "sommer", faktor: 1.1, rang: 9, preis: 2 },
  { id: "maronen", name: "Heiße Maronen", symbol: "🌰", art: "essen", saison: "herbst", faktor: 1, rang: 10, preis: 2 },
  { id: "apfelmost", name: "Apfelsaft frisch gepresst", symbol: "🧃", art: "getraenk", saison: "herbst", faktor: 1, rang: 9, preis: 2 },
  { id: "tee", name: "Heißer Tee", symbol: "🍵", art: "getraenk", saison: "winter", faktor: 1, rang: 10, preis: 2 },
  { id: "suppe", name: "Kartoffelsuppe", symbol: "🥣", art: "essen", saison: "winter", faktor: 1, rang: 9, preis: 3 },
  { id: "blumen", name: "Blumen", symbol: "💐", art: "blumen", saison: "fruehling", faktor: 1, rang: 10, preis: 3 },
  { id: "erdbeeren", name: "Erdbeeren", symbol: "🍓", art: "essen", saison: "fruehling", faktor: 1, rang: 9, preis: 3 },
  { id: "wasser", name: "Wasser", symbol: "💧", art: "getraenk", faktor: 0.9, rang: 0, preis: 1 },
  // Regionale Spezialitäten (ab Stufe 2) – je Haltestelle eine
  { id: "lerche", name: "Leipziger Lerchen", symbol: "🥧", art: "suess", region: "leipzig", spezial: true, faktor: 1.25, rang: 15, preis: 4 },
  { id: "eierschecke", name: "Eierschecke", symbol: "🍰", art: "suess", region: "dresden", spezial: true, faktor: 1.25, rang: 15, preis: 4 },
  { id: "pfannkuchen", name: "Pfannkuchen", symbol: "🍩", art: "suess", region: "berlin", spezial: true, faktor: 1.25, rang: 15, preis: 3 },
  { id: "franzbroetchen", name: "Franzbrötchen", symbol: "🥐", art: "suess", region: "hamburg", spezial: true, faktor: 1.25, rang: 15, preis: 3 },
  { id: "fischbroetchen", name: "Fischbrötchen", symbol: "🐟", art: "essen", region: "kueste", spezial: true, faktor: 1.25, rang: 15, preis: 4 },
  { id: "brezn", name: "Brezn", symbol: "🥨", art: "essen", region: "bayern", spezial: true, faktor: 1.25, rang: 15, preis: 3 },
  { id: "maultaschen", name: "Maultaschen", symbol: "🥟", art: "essen", region: "schwaben", spezial: true, faktor: 1.25, rang: 15, preis: 4 },
  { id: "reibekuchen", name: "Reibekuchen", symbol: "🥔", art: "essen", region: "rheinland", spezial: true, faktor: 1.25, rang: 15, preis: 3 },
  { id: "bratwurst", name: "Thüringer Rostbratwurst (auch vegan)", symbol: "🌭", art: "essen", region: "thueringen", spezial: true, faktor: 1.25, rang: 15, preis: 4 },
  { id: "handkaes", name: "Frankfurter Kranz", symbol: "🎂", art: "suess", region: "frankfurt", spezial: true, faktor: 1.25, rang: 15, preis: 4 },
  { id: "waffeln", name: "Waffeln", symbol: "🧇", art: "suess", spezial: true, faktor: 1.15, rang: 5, preis: 3 },
  { id: "crepes", name: "Crêpes", symbol: "🥞", art: "suess", spezial: true, faktor: 1.15, rang: 5, preis: 3 },
  { id: "zuckerwatte", name: "Zuckerwatte", symbol: "🍭", art: "suess", spezial: true, faktor: 1.15, rang: 5, preis: 2 },
  // Friseur-Frisuren: nur beim Friseur, je Stadt/Region eine; dauerhaft, nicht handelbar
  { id: "frisur-irokese", name: "Frisur „Kiez-Irokese“", symbol: "✂️", art: "frisur", region: "berlin", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-messewelle", name: "Frisur „Messe-Welle“", symbol: "✂️", art: "frisur", region: "leipzig", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-flechtkranz", name: "Frisur „Flechtkranz“", symbol: "✂️", art: "frisur", region: "bayern", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-surfer", name: "Frisur „Küsten-Surfer“", symbol: "✂️", art: "frisur", region: "kueste", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-tolle", name: "Frisur „Karnevals-Tolle“", symbol: "✂️", art: "frisur", region: "rheinland", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-barock", name: "Frisur „Barock-Locken“", symbol: "✂️", art: "frisur", region: "dresden", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-bob", name: "Frisur „Schwaben-Bob“", symbol: "✂️", art: "frisur", region: "schwaben", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-wuschel", name: "Frisur „Thüringer Wuschel“", symbol: "✂️", art: "frisur", region: "thueringen", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-banker", name: "Frisur „Banker-Scheitel“", symbol: "✂️", art: "frisur", region: "frankfurt", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-hafenlocke", name: "Frisur „Hafen-Locke“", symbol: "✂️", art: "frisur", region: "hamburg", faktor: 1, rang: -1, preis: 10 },
  { id: "frisur-fransen", name: "Frisur „Pony-Fransen“", symbol: "✂️", art: "frisur", faktor: 1, rang: -1, preis: 10 },
  { id: "kartoffelpuffer", name: "Kartoffelpuffer", symbol: "🥔", art: "essen", spezial: true, faktor: 1.15, rang: 5, preis: 3 },
];

/** Grobe Regionen über Stadtmittelpunkte (Umkreis in km) – reicht für eine Spezialität. Erweiterbar. */
export const REGIONEN: { id: string; lat: number; lon: number; km: number }[] = [
  { id: "leipzig", lat: 51.34, lon: 12.37, km: 30 }, { id: "dresden", lat: 51.05, lon: 13.74, km: 30 },
  { id: "berlin", lat: 52.52, lon: 13.4, km: 40 }, { id: "hamburg", lat: 53.55, lon: 9.99, km: 35 },
  { id: "kueste", lat: 54.2, lon: 11, km: 160 }, { id: "bayern", lat: 48.6, lon: 11.6, km: 170 },
  { id: "schwaben", lat: 48.75, lon: 9.1, km: 70 }, { id: "rheinland", lat: 50.95, lon: 6.9, km: 70 },
  { id: "thueringen", lat: 50.9, lon: 11.2, km: 80 }, { id: "frankfurt", lat: 50.11, lon: 8.68, km: 40 },
];
export function region(p: { lat: number; lon: number } | null | undefined): string | null {
  if (!p) return null;
  let best: { id: string; d: number } | null = null;
  for (const r of REGIONEN) { const d = abstandM(p, r) / 1000; if (d <= r.km && (!best || d / r.km < best.d)) best = { id: r.id, d: d / r.km }; }
  return best?.id ?? null;
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Spezialität dieser Haltestelle: regionale, sonst eine feste aus der Liste (je Haltestelle verschieden). */
export function spezialitaet(heimat: KiezKontext["heimat"]): Produkt {
  const r = region(heimat);
  const regional = r ? PRODUKTE.find((p) => p.region === r && p.spezial) : undefined;
  if (regional) return regional;
  const frei = PRODUKTE.filter((p) => p.spezial && !p.region);
  return frei[hash(heimat?.name ?? "") % frei.length]!;
}
/**
 * Sortiment des Stands: Stufe 1 = bestes Saisonprodukt, Stufe 2 + Spezialität der Haltestelle,
 * Stufe 3 + Umgebungsprodukt (Kino, Stadion …) oder zweites Saisonprodukt.
 */
export function sortiment(stufe: number, k: Pick<KiezKontext, "saisons" | "ortsMerkmale" | "heimat">): Produkt[] {
  if (stufe <= 0) return [];
  const saison = PRODUKTE.filter((p) => !p.spezial && !p.ort && p.art !== "frisur" && (!p.saison || k.saisons.includes(p.saison))).sort((a, b) => b.rang - a.rang);
  const aus: Produkt[] = [saison[0]!];
  if (stufe >= 2) aus.push(spezialitaet(k.heimat));
  if (stufe >= 3) aus.push(PRODUKTE.filter((p) => p.ort && k.ortsMerkmale.includes(p.ort) && (!p.saison || k.saisons.includes(p.saison))).sort((a, b) => b.rang - a.rang)[0] ?? saison[1] ?? saison[0]!);
  return aus;
}
/** Hauptprodukt (Schild am Stand). */
export function standProdukt(k: Pick<KiezKontext, "saisons" | "ortsMerkmale"> & { heimat?: KiezKontext["heimat"] }): Produkt {
  return sortiment(3, { heimat: null, ...k }).sort((a, b) => b.rang - a.rang)[0]!;
}

// ---------- Einkommen / Kasse ----------
export const KASSE = { maxTage: 2, aktivTage: 7, deckelProTag: 30 } as const;

export const WOHLFUEHL_MAX = 20;
/** Einnahmen je Tag, aufgeschlüsselt – damit sichtbar ist, was sich lohnt. */
export function einkommenDetails(posten: { effekt: Effekt; platzFaktor: number }[], k: KiezKontext): { proTag: number; teile: { art: string; wert: number }[]; wohlfuehl: number } {
  const teile: { art: string; wert: number }[] = [];
  let wohl = 0;
  for (const { effekt: e, platzFaktor: f } of posten) {
    if (e.art === "einkommen") teile.push({ art: "gebaeude", wert: e.proTag * f });
    if (e.art === "wartende") teile.push({ art: "wartende", wert: e.proTag * f * verkehrsFaktor(k.abfahrtenProStunde) });
    if (e.art === "stand") teile.push({ art: "stand", wert: e.proTag * f * verkehrsFaktor(k.abfahrtenProStunde) * sortiment(e.stufe, k).reduce((a, p) => a + p.faktor, 0) / 1.5 });
    if (e.art === "wohlfuehl") wohl += e.prozent;
  }
  const wohlfuehl = Math.min(WOHLFUEHL_MAX, wohl);
  const roh = teile.reduce((a, t) => a + t.wert, 0) * (1 + (wohlfuehl + Math.min(10, k.staerkungProzent ?? 0)) / 100);
  return { proTag: Math.min(KASSE.deckelProTag, Math.round(roh * 10) / 10), teile, wohlfuehl };
}
export function einkommenProTag(effekte: Effekt[], k: KiezKontext): number {
  return einkommenDetails(effekte.map((effekt) => ({ effekt, platzFaktor: 1 })), k).proTag;
}

/**
 * Was liegt in der Kasse? Es zählt nur die Zeit bis 7 Tage nach der letzten begleiteten Fahrt,
 * höchstens 2 Tage Ertrag. Ganze Funken; der Rest bleibt für das nächste Mal (seit wird passend vorgerückt).
 */
export function kasse(seit: number, letzteFahrt: number | null, proTag: number, jetzt: number): { betrag: number; neuSeit: number; voll: boolean; ruht: boolean } {
  if (proTag <= 0 || !letzteFahrt) return { betrag: 0, neuSeit: jetzt, voll: false, ruht: !letzteFahrt };
  const bis = Math.min(jetzt, letzteFahrt + KASSE.aktivTage * 86_400_000);
  const ruht = bis < jetzt;
  const von = Math.max(seit, jetzt - KASSE.maxTage * 86_400_000);
  if (bis <= von) return { betrag: 0, neuSeit: ruht ? jetzt : seit, voll: false, ruht };
  const roh = (proTag * (bis - von)) / 86_400_000;
  const voll = roh >= proTag * KASSE.maxTage - 1e-9;
  const betrag = Math.floor(roh);
  const neuSeit = ruht || voll ? jetzt : von + (betrag / proTag) * 86_400_000;
  return { betrag, neuSeit, voll, ruht };
}

// ---------- Funkenfunde (Antenne) ----------
/**
 * Funkenfunde: Stufe 0 = ohne Turm (nur das Handy sucht), Stufe 1 = Funkturm gebaut (verdoppelt den Ertrag),
 * Stufe 2–6 = Ausbau 1–5 (steigt sanft an, später stärker). Der Wert je Fund darf krumm sein: der Nachkommaanteil ist
 * die Chance auf +1 Funken, fest je Fundort (reproduzierbar).
 */
export const ANTENNE = {
  radius: [80, 180, 230, 290, 360, 450, 560] as const,
  /** Preis je Ausbaustufe 1–5 (der Turm selbst kostet 80 ✦ unter „Bauen“). */
  preis: [0, 60, 150, 300, 600, 1000] as const,
  funkenJeStufe: [2, 2, 2.2, 2.5, 2.8, 3.2, 3.6] as const,
  maxFundeJeTag: 10,
  dichte: 0.35,
  maxAbstandM: 700,
} as const;
export const MAX_FUNDSTUFE = ANTENNE.radius.length - 1;
const stufeKlemmen = (s: number) => Math.max(0, Math.min(MAX_FUNDSTUFE, s));
/** Fundstärke darf krumm sein (mehrere Türme) – Werte zwischen zwei Stufen linear. */
const zwischen = (tabelle: readonly number[], stufe: number) => {
  const s = stufeKlemmen(stufe), i = Math.floor(s), t = s - i;
  return i >= MAX_FUNDSTUFE ? tabelle[MAX_FUNDSTUFE]! : tabelle[i]! + (tabelle[i + 1]! - tabelle[i]!) * t;
};
/** Durchschnittlicher Wert eines Fundes je Stufe (auf 0,1 gerundet). */
export const funkenJeFund = (stufe: number) => Math.round(zwischen(ANTENNE.funkenJeStufe, stufe) * 10) / 10;
/** Tatsächlicher Wert eines Fundes: ganzzahlig, Nachkommaanteil als feste Chance je Fundort. */
export function fundWert(stufe: number, key: string): number {
  const w = funkenJeFund(stufe), ganz = Math.floor(w);
  return ganz + ((hash(`${key}|wert`) % 1000) / 1000 < w - ganz ? 1 : 0);
}
export const fundRadius = (stufe: number) => Math.round(zwischen(ANTENNE.radius, stufe));
/** Anteil der Halte mit Fund im Umkreis (angenähert an die Wirtschaftssimulation). */
export const fundQuote = (stufe: number) => ANTENNE.dichte * (1 - Math.exp(-fundRadius(stufe) / 250));
/** Erwartete Funken je 20 begleitete Halte. */
export const funkenJe20Halte = (stufe: number) => fundQuote(stufe) * 20 * funkenJeFund(stufe);

export interface FundOrt { key: string; lat: number; lon: number }
/**
 * Fundorte an den Halten einer Strecke – zufällig je Begleitung (Saat = Begleitung + Gerät), aber reproduzierbar,
 * damit der Server sie später mit derselben Saat nachprüfen kann.
 */
export function fundOrte(halte: { key: string; lat: number; lon: number }[], tag: string, saat = ""): FundOrt[] {
  const aus: FundOrt[] = [];
  for (const h of halte) {
    const x = hash(`${h.key}|${tag}|${saat}`);
    if ((x % 1000) / 1000 >= ANTENNE.dichte) continue;
    const winkel = ((x >>> 10) % 360) * (Math.PI / 180);
    const abstand = ((x >>> 19) % 1000) / 1000 * ANTENNE.maxAbstandM;
    const dLat = (abstand * Math.cos(winkel)) / 111_320;
    const dLon = (abstand * Math.sin(winkel)) / (111_320 * Math.cos((h.lat * Math.PI) / 180));
    aus.push({ key: `${h.key}|${tag}|${saat}`, lat: h.lat + dLat, lon: h.lon + dLon });
  }
  return aus;
}
export function abstandM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = 6_371_000, f = Math.PI / 180;
  const x = (b.lon - a.lon) * f * Math.cos(((a.lat + b.lat) / 2) * f), y = (b.lat - a.lat) * f;
  return Math.sqrt(x * x + y * y) * r;
}
/** Neu entdeckte Fundorte an dieser Position. */
export function fundePruefen(orte: FundOrt[], pos: { lat: number; lon: number }, stufe: number, schon: readonly string[]): FundOrt[] {
  const r = fundRadius(stufe);
  return orte.filter((o) => !schon.includes(o.key) && abstandM(o, pos) <= r);
}

// ---------- Warenwirtschaft ----------
/** Kiste zum Weiterverkaufen: 5 Stück zum Preis von 4 (nur mit Markthalle, keine Andenken). */
export const KISTE = { menge: 5, preisFaktor: 4 } as const;
export const GENIESSEN = { prozent: 5, stunden: 24, maxAktiv: 2 } as const;
/** Erstes Mal eine Spezialität/ein Andenken: Eintrag ins Sammelbuch + Bonus. */
export const SAMMELBUCH_BONUS = 10;
export const haltbarTage = (p: Pick<Produkt, "art">) => HALTBAR_TAGE_JE_ART[p.art];
/** Zählt fürs Sammelbuch: regionale/feste Spezialitäten, Umgebungsprodukte und Andenken. */
export const sammelbar = (p: Produkt) => Boolean(p.spezial || p.ort || p.region || p.art === "andenken" || p.art === "frisur");
/** Dauerhaft (einmal besitzen, nicht handelbar): Andenken und Frisuren. */
export const dauerhaft = (p: Pick<Produkt, "art">) => p.art === "andenken" || p.art === "frisur";
/** Welche Frisur der Friseur an diesem Heimathalt schneidet (Region, sonst Pony-Fransen). */
export function friseurFrisur(heimat: { lat: number; lon: number } | null | undefined): Produkt {
  const r = region(heimat);
  return PRODUKTE.find((p) => p.art === "frisur" && p.region === r) ?? PRODUKTE.find((p) => p.id === "frisur-fransen")!;
}
