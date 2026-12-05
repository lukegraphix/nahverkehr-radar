/**
 * Kiez-Wirtschaft (0024) – reine, erweiterbare Regeln. Alles ist Daten:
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
/** Alle Saisons, die an diesem Tag gelten (Jahreszeit + ggf. Fest). */
export function saisonsAm(d: Date): SaisonId[] {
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
  | { art: "stand"; proTag: number }
  | { art: "fundradius"; stufe: number }
  | { art: "haustier" };

/** Kontext für Einkommen: Verkehr am Heimathalt (Abfahrten/Stunde) und spätere Ortsmerkmale (z. B. „kino“). */
export interface KiezKontext { abfahrtenProStunde: number | null; ortsMerkmale: string[]; saisons: SaisonId[] }

/** Viel Verkehr am Heimathalt = mehr Kundschaft (0,8 … 1,2). */
export const verkehrsFaktor = (abf: number | null) => (abf === null ? 1 : 0.8 + 0.4 * Math.min(1, Math.max(0, abf) / 20));

// ---------- Stand-Produkte ----------
export interface Produkt { id: string; name: string; symbol: string; /** Bedingung: Saison und/oder Ortsmerkmal */ saison?: SaisonId; ort?: string; faktor: number; rang: number }
/** Höchster Rang gewinnt. Ortsmerkmale (Kino → Popcorn …) kommen mit Umgebungsdaten später dazu. */
export const PRODUKTE: Produkt[] = [
  { id: "popcorn", name: "Popcorn", symbol: "🍿", ort: "kino", faktor: 1.3, rang: 30 },
  { id: "brezel", name: "Brezeln", symbol: "🥨", ort: "stadion", faktor: 1.3, rang: 30 },
  { id: "kaffee", name: "Kaffee to go", symbol: "☕", ort: "hochschule", faktor: 1.2, rang: 25 },
  { id: "lebkuchen", name: "Lebkuchen & Kinderpunsch", symbol: "🍪", saison: "weihnachten", faktor: 1.25, rang: 20 },
  { id: "kuerbis", name: "Kürbissuppe", symbol: "🎃", saison: "halloween", faktor: 1.2, rang: 20 },
  { id: "schokohase", name: "Schokohasen", symbol: "🐰", saison: "ostern", faktor: 1.2, rang: 20 },
  { id: "eis", name: "Eis & Limonade", symbol: "🍦", saison: "sommer", faktor: 1.2, rang: 10 },
  { id: "maronen", name: "Heiße Maronen", symbol: "🌰", saison: "herbst", faktor: 1, rang: 10 },
  { id: "tee", name: "Heißer Tee", symbol: "🍵", saison: "winter", faktor: 1, rang: 10 },
  { id: "blumen", name: "Blumen", symbol: "💐", saison: "fruehling", faktor: 1, rang: 10 },
  { id: "limo", name: "Limonade", symbol: "🍋", faktor: 1, rang: 0 },
];
export function standProdukt(k: Pick<KiezKontext, "saisons" | "ortsMerkmale">): Produkt {
  return PRODUKTE.filter((p) => (!p.saison || k.saisons.includes(p.saison)) && (!p.ort || k.ortsMerkmale.includes(p.ort)))
    .sort((a, b) => b.rang - a.rang)[0]!;
}

// ---------- Einkommen / Kasse ----------
export const KASSE = { maxTage: 2, aktivTage: 7, deckelProTag: 30 } as const;

/** Einkommen pro Tag aller gebauten Teile (gedeckelt). */
export function einkommenProTag(effekte: Effekt[], k: KiezKontext): number {
  let summe = 0;
  for (const e of effekte) {
    if (e.art === "einkommen") summe += e.proTag;
    if (e.art === "stand") summe += e.proTag * standProdukt(k).faktor * verkehrsFaktor(k.abfahrtenProStunde);
  }
  return Math.min(KASSE.deckelProTag, summe);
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
export const ANTENNE = {
  /** Radius in Metern je Stufe (0 = ohne Antenne). */
  radius: [80, 160, 260, 380, 520, 700] as const,
  preis: [0, 60, 150, 300, 600, 1000] as const,
  funkenJeFund: 2,
  maxFundeJeTag: 10,
  dichte: 0.35,
  maxAbstandM: 700,
} as const;
export const fundRadius = (stufe: number) => ANTENNE.radius[Math.max(0, Math.min(ANTENNE.radius.length - 1, stufe))]!;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export interface FundOrt { key: string; lat: number; lon: number }
/** Feste Fundorte des Tages an den Halten einer Strecke (für alle gleich). */
export function fundOrte(halte: { key: string; lat: number; lon: number }[], tag: string): FundOrt[] {
  const aus: FundOrt[] = [];
  for (const h of halte) {
    const x = hash(`${h.key}|${tag}`);
    if ((x % 1000) / 1000 >= ANTENNE.dichte) continue;
    const winkel = ((x >>> 10) % 360) * (Math.PI / 180);
    const abstand = ((x >>> 19) % 1000) / 1000 * ANTENNE.maxAbstandM;
    const dLat = (abstand * Math.cos(winkel)) / 111_320;
    const dLon = (abstand * Math.sin(winkel)) / (111_320 * Math.cos((h.lat * Math.PI) / 180));
    aus.push({ key: `${h.key}|${tag}`, lat: h.lat + dLat, lon: h.lon + dLon });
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
