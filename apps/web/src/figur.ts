/**
 * Eigene Positionsfigur: frei gestaltbare Figur als Kartenmarker und im Profil.
 * - Aussehen frei kombinierbar (Editor in Einstellungen → Profil), keine festen Geschlechterpakete.
 * - Lebt ein bisschen: atmet, blinzelt, alle 4–9 s eine Zufallsaktion (umschauen, winken, Uhr, hüpfen, strecken).
 * - Zustände in der Begleitung: laufen, warten (sitzt auf Bank), fahrt (sitzt im Fahrzeugfenster), ankunft (jubelt).
 * Bei „Bewegung reduzieren“ ruhig. Für frei gewählte Kartenpunkte gibt es eine Stecknadel.
 */
import { useSyncExternalStore } from "react";
import { handBallon, halsSchal, HERZBALLON, umhangProfil } from "./figur-accessoires.ts";
import { BEGLEITER_NACH_ID, HUT_NACH_ID, KLEIDUNG_NACH_ID, UMHANG_NACH_ID } from "./hute.ts";
import { SCHNITT_NACH_ID, schnittFarben, schnittFarbenBereinigen } from "./schnitte.ts";
import { geschlossenerUmhang } from "./figur-umhang.ts";
import { freieFrisur, profilHaar, rueckenHaar } from "./figur-haare.ts";
import { hutOffen, hutProfil } from "./figur-hutprofil.ts";
import { kupferHaar, kupferHutOffen } from "./kupferstraehne.ts";
import { figurSchluessel } from "./testmodus.ts";

// ---------- Aussehen ----------
export const HAUT = ["#fde2c8", "#f5cba7", "#e0ac7e", "#c68a5c", "#8d5a3b", "#5c3a24", "#f0d7b2", "#ac7754", "#704838", "#3b241d"] as const;
export const HAARFARBE = ["#2b1d14", "#5a3a22", "#a0652f", "#e2b25a", "#d9d9d9", "#c2410c", "#7c3aed", "#0ea5e9", "#101827", "#8d452d", "#a9a0b0", "#ca6395", "#197862", "#d0bf8a"] as const;
export const STOFF = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#0f172a", "#f59e0b", "#db2777", "#0d9488", "#334155", "#7c2d12", "#e7dcbe", "#3f6212", "#be185d", "#475d91"] as const;
export const AKZENT = ["#ea580c", "#f59e0b", "#2563eb", "#16a34a", "#db2777", "#9333ea", "#0f172a", "#ffffff", "#8b5e3c", "#036b66", "#7e2441", "#cde04f", "#7582b6"] as const;
export const FRISUREN = ["kurz", "lang", "zopf", "dutt", "locken", "undercut", "seitenscheitel", "glatze", "pixie", "buzzcut", "wellen", "afro", "flechtzopf", "microbob"] as const;
export const KOPF = ["muetze", "cap", "kopftuch", "keins"] as const;
export const UNTEN = ["hose", "rock", "kleid"] as const;
export const BART = ["keiner", "stoppel", "voll", "schnurrbart"] as const;
export const ANSTECKER = ["keiner", "regenbogen", "trans", "nichtbinaer", "bi"] as const;

// ---------- Friseur-Frisuren: nur beim Friseur einer bestimmten Stadt ----------
export interface SpezialFrisurDef { name: string; stadt: string; lang: boolean; vorne: (f: string) => string; hinten?: (f: string) => string }
const H = `stroke="#1f2937" stroke-width="1" stroke-linejoin="round"`;
export const SPEZIAL_FRISUREN = {
  "frisur-kupferstraehne": { name: "Kupfersträhne", stadt: "überall", lang: false, vorne: (f) => kupferHaar("vorne", true, f) },
  "frisur-irokese": { name: "Kiez-Irokese", stadt: "Berlin", lang: false,
    vorne: (f) => `<path d="M14 15 Q14 9 18 8 Q15 12 15.5 16 Z M34 15 Q34 9 30 8 Q33 12 32.5 16 Z" fill="${f}" opacity=".35"/><path d="M21 12.5 Q19.5 3 22 -2 L24 2 L25 -3 L26.5 2 L28 -1.5 Q29 4 27 12.5 Z" fill="${f}" ${H}/>` },
  "frisur-messewelle": { name: "Messe-Welle", stadt: "Leipzig", lang: false,
    vorne: (f) => `<path d="M12.6 17 Q11 4.5 24 3.8 Q38.5 3.8 36 14.5 Q33.5 8.5 27 10.2 Q31 12.6 28 15.2 Q21 9.6 15.5 14.6 Q13.6 15.8 12.6 17 Z" fill="${f}" ${H}/>` },
  "frisur-flechtkranz": { name: "Flechtkranz", stadt: "Bayern", lang: false,
    vorne: (f) => `<path d="M13 16 Q13 7 24 7 Q35 7 35 16 Q30 11.5 24 11.5 Q18 11.5 13 16 Z" fill="${f}" ${H}/>${[[13.4, 14.5], [15.4, 10.6], [18.8, 7.8], [22.8, 6.6], [26.8, 6.8], [30.6, 8.4], [33.6, 11.4], [35, 15]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.3" ry="1.7" fill="${f}" ${H}/>`).join("")}` },
  "frisur-surfer": { name: "Küsten-Surfer", stadt: "Küste", lang: true,
    vorne: (f) => `<path d="M13 18 Q12 6 24 6 Q36 6 35 18 Q31 11 26 12 Q27 14.5 24.5 15 Q22 11.5 17 13 Q14.5 15 13 18 Z" fill="${f}" ${H}/>`,
    hinten: (f) => `<path d="M12.5 15 Q10 25 12.5 30 Q11 34 14.5 36 Q16 33 17 35.5 Q19 33 18.5 26 L18.5 16 Z M35.5 15 Q38 25 35.5 30 Q37 34 33.5 36 Q32 33 31 35.5 Q29 33 29.5 26 L29.5 16 Z" fill="${f}" ${H}/>` },
  "frisur-tolle": { name: "Karnevals-Tolle", stadt: "Rheinland", lang: false,
    vorne: (f) => `<path d="M13.4 16 Q13 7 21 5.5 Q30 1 37.5 5 Q34.5 6 33.5 8.5 Q35.5 9.5 34.8 14 Q31 9.6 25 11 Q19 10.4 13.4 16 Z" fill="${f}" ${H}/>` },
  "frisur-barock": { name: "Barock-Locken", stadt: "Dresden", lang: true,
    vorne: (f) => `<path d="M13 16 Q13 7 24 7 Q35 7 35 16 Q30 12 24 12 Q18 12 13 16 Z" fill="${f}" ${H}/>${[[13.6, 12.6], [17.4, 8.6], [24, 7], [30.6, 8.6], [34.4, 12.6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.8" fill="${f}" ${H}/>`).join("")}`,
    hinten: (f) => [[12.2, 19], [12, 24.5], [13, 30], [35.8, 19], [36, 24.5], [35, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${f}" ${H}/>`).join("") },
  "frisur-bob": { name: "Schwaben-Bob", stadt: "Schwaben", lang: true,
    vorne: (f) => `<path d="M13 17 Q12.6 6.5 24 6.5 Q35.4 6.5 35 17 L35 15.6 H13 Z" fill="${f}" ${H}/>`,
    hinten: (f) => `<path d="M12 15 Q11.5 27 13.5 29.5 H17.5 V17 Z M36 15 Q36.5 27 34.5 29.5 H30.5 V17 Z" fill="${f}" ${H}/>` },
  "frisur-wuschel": { name: "Thüringer Wuschel", stadt: "Thüringen", lang: false,
    vorne: (f) => `<path d="M12.8 17 L13.5 11 L11 9 L15.5 8.5 L15 4.5 L19 6.6 L21 2.8 L23.6 5.8 L26.6 2.6 L28 6.2 L32 4 L32 8 L36.5 8.6 L34.4 11.4 L35.4 16 Q30 11 24 12 Q18 11 12.8 17 Z" fill="${f}" ${H}/>` },
  "frisur-banker": { name: "Banker-Scheitel", stadt: "Frankfurt", lang: false,
    vorne: (f) => `<path d="M13 16.5 Q12.6 6.4 24 6.4 Q35.4 6.4 35 16 Q30 9.6 20 10.6 Q16 11.5 13 16.5 Z" fill="${f}" ${H}/><path d="M18 9.2 Q24 7.4 31 8.6" stroke="#fff" stroke-width=".8" opacity=".55" fill="none"/>` },
  "frisur-hafenlocke": { name: "Hafen-Locke", stadt: "Hamburg", lang: false,
    vorne: (f) => `<path d="M13 16 Q13 7 24 7 Q35 7 35 16 Q30 11.5 24 11.5 Q18 11.5 13 16 Z" fill="${f}" ${H}/><path d="M22 10.5 q-4.5 2 -2.2 5.2 q2.8 1.4 3.2 -1.4 q.2 -1.6 -1.4 -1.6" fill="none" stroke="${f.startsWith("url") ? "#1f2937" : f}" stroke-width="2.2" stroke-linecap="round"/>` },
  "frisur-fransen": { name: "Pony-Fransen", stadt: "überall", lang: false,
    vorne: (f) => `<path d="M13 17 Q12.6 6.5 24 6.5 Q35.4 6.5 35 17 L33.5 14 L32 16 L30.5 13.4 L28.6 15.6 L27 13.2 L25 15.4 L23.4 13 L21.6 15.4 L20 13.2 L18.2 15.6 L16.6 13.4 L15 16 Z" fill="${f}" ${H}/>` },
} satisfies Record<string, SpezialFrisurDef>;
export type SpezialFrisur = keyof typeof SPEZIAL_FRISUREN;
export interface Aussehen {
  haut: number; frisur: (typeof FRISUREN)[number] | SpezialFrisur; haarfarbe: number;
  kopf: (typeof KOPF)[number]; kopffarbe: number;
  oberteil: number; unten: (typeof UNTEN)[number]; untenfarbe: number;
  schal: boolean; schalfarbe: number; brille: boolean; bart: (typeof BART)[number]; ohrringe: boolean;
  anstecker: (typeof ANSTECKER)[number];
  /** Frei gewählte Farben (Farbrad, #rrggbb) – überschreiben die Palette. */
  eigene?: Partial<Record<Farbfeld, string>>;
  /** Getragener Hut aus dem Inventar (Punkt 7) – reine Optik. Später: umhang, haustier. */
  hut?: string | null;
  /** Spitzname – für andere sichtbar, wenn du deinen Kiez öffnest. */
  spitzname?: string;
  /** Fanschal (Andenken aus einem Kiez am Stadion) */
  schalMuster?: "uni" | "fan";
  /** Spitzenfarbe (#rrggbb) – nur bei Friseur-Frisuren */
  spitzen?: string | null;
  /** Umhang und Begleiter aus dem Inventar – reine Optik */
  umhang?: string | null;
  begleiter?: string | null;
  /** Kleidung über dem Oberteil, z. B. Weichenjacke – reine Optik */
  kleidung?: string | null;
  /** Eigene Farben je Schnitt (Stoff und Besatz, #rrggbb); fehlt = Standard des Schnitts */
  schnittFarben?: Record<string, { stoff: string; besatz: string }>;
}
/** 2–20 Zeichen: Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich, Unterstrich. */
export const SPITZNAME = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,19}$/u;
export type Farbfeld = "haut" | "haar" | "oberteil" | "unten" | "kopf" | "schal";
const HEX = /^#[0-9a-f]{6}$/i;
/** Nur gültige Werte übernehmen (Daten aus Gerät/Konto landen im SVG – keine fremden Zeichen). */
export function bereinigen(roh: unknown): Aussehen {
  const r = (roh && typeof roh === "object" ? roh : {}) as Record<string, unknown>;
  const idx = (k: keyof Aussehen, n: number) => (Number.isInteger(r[k]) && (r[k] as number) >= 0 && (r[k] as number) < n ? (r[k] as number) : (STANDARD[k] as number));
  const aus = <T extends string>(k: keyof Aussehen, l: readonly T[]) => (l.includes(r[k] as T) ? (r[k] as T) : (STANDARD[k] as T));
  const ja = (k: keyof Aussehen) => (typeof r[k] === "boolean" ? (r[k] as boolean) : (STANDARD[k] as boolean));
  const eigene: Partial<Record<Farbfeld, string>> = {};
  if (r.eigene && typeof r.eigene === "object") for (const [k, v] of Object.entries(r.eigene)) if (["haut", "haar", "oberteil", "unten", "kopf", "schal"].includes(k) && typeof v === "string" && HEX.test(v)) eigene[k as Farbfeld] = v.toLowerCase();
  return {
    haut: idx("haut", HAUT.length), frisur: typeof r.frisur === "string" && Object.hasOwn(SPEZIAL_FRISUREN, r.frisur) ? (r.frisur as SpezialFrisur) : aus("frisur", FRISUREN), haarfarbe: idx("haarfarbe", HAARFARBE.length),
    spitzen: typeof r.spitzen === "string" && HEX.test(r.spitzen) ? r.spitzen.toLowerCase() : null,
    kopf: aus("kopf", KOPF), kopffarbe: idx("kopffarbe", AKZENT.length), oberteil: idx("oberteil", STOFF.length),
    unten: aus("unten", UNTEN), untenfarbe: idx("untenfarbe", STOFF.length), schal: ja("schal"), schalfarbe: idx("schalfarbe", AKZENT.length),
    brille: ja("brille"), bart: aus("bart", BART), ohrringe: ja("ohrringe"), anstecker: aus("anstecker", ANSTECKER), eigene,
    hut: typeof r.hut === "string" && HUT_NACH_ID.has(r.hut) ? r.hut : null,
    spitzname: typeof r.spitzname === "string" && SPITZNAME.test(r.spitzname.trim()) ? r.spitzname.trim() : "",
    schalMuster: r.schalMuster === "fan" ? "fan" : "uni",
    umhang: typeof r.umhang === "string" && UMHANG_NACH_ID.has(r.umhang) ? r.umhang : null,
    kleidung: typeof r.kleidung === "string" && KLEIDUNG_NACH_ID.has(r.kleidung) ? r.kleidung : null,
    ...(schnittFarbenBereinigen(r.schnittFarben) ? { schnittFarben: schnittFarbenBereinigen(r.schnittFarben)! } : {}),
    begleiter: typeof r.begleiter === "string" && BEGLEITER_NACH_ID.has(r.begleiter) ? r.begleiter : null,
  };
}
/** Farbe eines Feldes: eigene Farbe oder Palette. */
export function farbe(a: Aussehen, f: Farbfeld): string {
  const e = a.eigene?.[f];
  if (e && HEX.test(e)) return e;
  switch (f) {
    case "haut": return HAUT[a.haut]!;
    case "haar": return HAARFARBE[a.haarfarbe]!;
    case "oberteil": return STOFF[a.oberteil]!;
    case "unten": return STOFF[a.untenfarbe]!;
    case "kopf": return AKZENT[a.kopffarbe]!;
    case "schal": return AKZENT[a.schalfarbe]!;
  }
}
export const STANDARD: Aussehen = {
  haut: 0, frisur: "kurz", haarfarbe: 2, kopf: "muetze", kopffarbe: 0, oberteil: 0, unten: "hose", untenfarbe: 4,
  schal: true, schalfarbe: 1, brille: false, bart: "keiner", ohrringe: false, anstecker: "keiner",
};
/** Vorschläge als Startpunkt – danach ist alles frei änderbar. */
export const VORSCHLAEGE: Record<string, Partial<Aussehen>> = {
  "Bunt unterwegs": { frisur: "lang", kopf: "keins", unten: "rock", ohrringe: true, bart: "keiner", schal: true, oberteil: 6, untenfarbe: 3, schalfarbe: 1 },
  "Schichtbeginn": { frisur: "kurz", kopf: "cap", unten: "hose", bart: "stoppel", ohrringe: false, schal: false, oberteil: 0, untenfarbe: 4, kopffarbe: 2 },
  "Kiezabend": { frisur: "undercut", haarfarbe: 6, kopf: "keins", unten: "hose", ohrringe: true, anstecker: "nichtbinaer", schal: true, oberteil: 4, untenfarbe: 3, schalfarbe: 5 },
  "Sommerfahrt": { frisur: "wellen", kopf: "keins", unten: "kleid", oberteil: 7, schal: false, brille: true, ohrringe: true },
  "Kalter Bahnsteig": { frisur: "flechtzopf", kopf: "muetze", unten: "hose", oberteil: 3, untenfarbe: 4, kopffarbe: 6, schal: true, schalfarbe: 4 },
  "Wochenendtour": { frisur: "afro", kopf: "keins", unten: "hose", oberteil: 1, untenfarbe: 4, schal: false, brille: true },
};
export function zufallsAussehen(): Aussehen {
  const r = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!;
  const i = (n: number) => Math.floor(Math.random() * n);
  return {
    haut: i(HAUT.length), frisur: r(FRISUREN), haarfarbe: i(HAARFARBE.length), kopf: r(KOPF), kopffarbe: i(AKZENT.length - 1),
    oberteil: i(STOFF.length), unten: r(UNTEN), untenfarbe: i(STOFF.length), schal: Math.random() < 0.6, schalfarbe: i(AKZENT.length - 1),
    brille: Math.random() < 0.3, bart: Math.random() < 0.25 ? r(BART) : "keiner", ohrringe: Math.random() < 0.4, anstecker: Math.random() < 0.3 ? r(ANSTECKER) : "keiner",
  };
}

const KEY = figurSchluessel();
let aktuell: Aussehen = (() => { try { return bereinigen(JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { return { ...STANDARD }; } })();
const hoerer = new Set<() => void>();
const aenderung = new Set<() => void>();
let um: number = (() => { try { return Number(localStorage.getItem(`${KEY}.um`) ?? 0) || 0; } catch { return 0; } })();
export const aussehen = () => aktuell;
/** Zeitpunkt der letzten Änderung im Editor (für die Konto-Sicherung). */
export const aussehenUm = () => um;
export function aussehenAbonnieren(h: () => void) { aenderung.add(h); return () => { aenderung.delete(h); }; }
function ablegen(a: Aussehen, zeit: number, lokal: boolean) {
  aktuell = a; um = zeit;
  try { localStorage.setItem(KEY, JSON.stringify(aktuell)); localStorage.setItem(`${KEY}.um`, String(um)); } catch { /* privat */ }
  hoerer.forEach((h) => h());
  if (lokal) aenderung.forEach((h) => h());
}
export function aussehenSetzen(a: Partial<Aussehen>) { ablegen(bereinigen(vertraeglich(aktuell, a)), Date.now(), true); }
/**
 * Nur eins von beiden, wo es sich stört: Hut aus dem Inventar ↔ Mütze/Cap aus dem Editor, Schnitt (Jacke, Mantel,
 * Latzhose …) ↔ Kleid (bei der Latzhose auch Rock). Das zuletzt Gewählte gewinnt. Das Kopftuch bleibt mit jedem Hut
 * kombinierbar. Ganze Outfits (Hut und Kopf gleichzeitig gesetzt) werden ebenso bereinigt.
 */
export function vertraeglich(alt: Aussehen, neu: Partial<Aussehen>): Aussehen {
  const r = { ...alt, ...neu };
  const kopfStoert = (k: Aussehen["kopf"]) => k === "muetze" || k === "cap";
  if ("hut" in neu && neu.hut && kopfStoert(r.kopf) && !("kopf" in neu && kopfStoert(neu.kopf!))) r.kopf = "keins";
  else if ("kopf" in neu && kopfStoert(neu.kopf!) && r.hut) r.hut = null;
  const untenStoert = (u: Aussehen["unten"], k: string | null | undefined) => u === "kleid" || (u === "rock" && k === "oberteil.latzhose");
  if ("kleidung" in neu && neu.kleidung && SCHNITT_NACH_ID.has(neu.kleidung) && untenStoert(r.unten, neu.kleidung)) r.unten = "hose";
  else if ("unten" in neu && r.kleidung && SCHNITT_NACH_ID.has(r.kleidung) && untenStoert(neu.unten!, r.kleidung)) r.kleidung = null;
  return r;
}
/** Eigene Farbe setzen (null = zurück zur Palette). */
export function eigeneFarbe(f: Farbfeld, hex: string | null) {
  const e = { ...(aktuell.eigene ?? {}) };
  if (hex) e[f] = hex; else delete e[f];
  aussehenSetzen({ eigene: e });
}
/** Aussehen aus dem Konto übernehmen, wenn es neuer ist. */
export function aussehenUebernehmen(a: Partial<Aussehen>, zeit: number) { if (zeit > um) ablegen(bereinigen(a), zeit, false); }
export function useAussehen(): Aussehen {
  return useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, aussehen, aussehen);
}

// ---------- Zeichnung ----------
const dunkler = (hex: string, f = 0.75) => {
  const n = parseInt(hex.slice(1), 16);
  const k = (s: number) => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, "0");
  return `#${k(16)}${k(8)}${k(0)}`;
};

const spezial = (a: Aussehen): SpezialFrisurDef | null => (Object.hasOwn(SPEZIAL_FRISUREN, a.frisur) ? SPEZIAL_FRISUREN[a.frisur as SpezialFrisur] : null);
/** Haarfüllung: Farbverlauf Grund → Spitze bei Friseur-Frisuren, sonst einfarbig. */
const verlaufId = (a: Aussehen, haar: string) => `fh${haar.slice(1)}${(a.spitzen ?? "").slice(1)}`;
function haarDefs(a: Aussehen, haar: string): string {
  if (!spezial(a) || !a.spitzen) return "";
  return `<defs><linearGradient id="${verlaufId(a, haar)}" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-color="${haar}"/><stop offset="1" stop-color="${a.spitzen}"/></linearGradient></defs>`;
}
const haarFuellung = (a: Aussehen, haar: string) => (spezial(a) && a.spitzen ? `url(#${verlaufId(a, haar)})` : haar);

function haarHinten(a: Aussehen, f: string): string {
  if (a.kopf === "kopftuch") return "";
  if (a.frisur === "frisur-kupferstraehne") return kupferHaar("hinterlage", true, f);
  const sp = spezial(a);
  if (sp) return sp.hinten?.(f) ?? "";
  switch (a.frisur) {
    case "lang": return `<path d="M24 6 Q12.5 6 12 18 Q11.5 29 13.5 35 Q15.5 38.5 18.5 36.5 Q21 38 24 36.8 Q27 38 29.5 36.5 Q32.5 38.5 34.5 35 Q36.5 29 36 18 Q35.5 6 24 6 Z" fill="${f}" stroke="#1f2937" stroke-width="1"/>`;
    case "zopf": return `<path d="M33 20 Q41 24 37 34 Q35 30 32 27 Z" fill="${f}" stroke="#1f2937" stroke-width="1"/>`;
    case "locken": return `<g fill="${f}" stroke="#1f2937" stroke-width="0.8">${[[13, 13], [17, 8.5], [24, 7], [31, 8.5], [35, 13], [12.5, 19], [35.5, 19]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.2"/>`).join("")}</g>`;
    default: return freieFrisur(a.frisur, "hinterlage", f);
  }
}
function haarVorne(a: Aussehen, f: string): string {
  if (a.frisur === "frisur-kupferstraehne") return a.kopf === "kopftuch" ? "" : kupferHaar("vorne", kupferHutOffen(a.kopf, a.hut), f);
  if (a.kopf === "kopftuch") return "";
  const sp = spezial(a);
  if (sp) return a.kopf === "keins" ? sp.vorne(f) : "";
  // Lange Haare: Strähnen rahmen das Gesicht und gehen in das Haar hinter dem Kopf über
  const straehnen = `<path d="M13.4 15 Q12.6 22 14.2 27.5 Q15.6 24 15.8 18 Z M34.6 15 Q35.4 22 33.8 27.5 Q32.4 24 32.2 18 Z" fill="${f}" stroke="#1f2937" stroke-width=".8"/>`;
  if (a.kopf !== "keins") return a.frisur === "lang" ? straehnen : a.frisur === "locken" ? `<path d="M13.2 17 Q13 22 14.5 24" stroke="${f}" stroke-width="2.5" fill="none"/><path d="M34.8 17 Q35 22 33.5 24" stroke="${f}" stroke-width="2.5" fill="none"/>` : "";
  switch (a.frisur) {
    case "lang": return `${straehnen}<path d="M13 18 Q12.5 7 24 7 Q35.5 7 35 18 Q31 12.5 25 12.2 Q22 14.5 17 14.6 Q14.5 15.5 13 18 Z" fill="${f}" stroke="#1f2937" stroke-width="1"/>`;
    case "kurz": case "zopf": return `<path d="M13 17 Q13 7 24 7 Q35 7 35 17 Q30 11 24 11.5 Q18 11 13 17 Z" fill="${f}" stroke="#1f2937" stroke-width="1"/>`;
    case "dutt": return `<circle cx="24" cy="5.5" r="4" fill="${f}" stroke="#1f2937" stroke-width="1"/><path d="M13 17 Q13 7 24 7 Q35 7 35 17 Q30 11 24 11.5 Q18 11 13 17 Z" fill="${f}" stroke="#1f2937" stroke-width="1"/>`;
    case "undercut": return `<path d="M16 12 Q24 3 34 11 Q31 13 24 12.5 Q19 12.5 16 12 Z" fill="${f}" stroke="#1f2937" stroke-width="1"/>`;
    case "seitenscheitel": return `<path d="M13 17 Q12.5 7 24 7 Q35.5 7 35 16 Q28 9 21 12.5 Q16 14 13 17 Z" fill="${f}" stroke="#1f2937" stroke-width="1"/>`;
    default: return freieFrisur(a.frisur, "vorne", f);
  }
}
/**
 * Vorderansicht: Haar unter einer deckenden Kopfbedeckung. Die vollständige Frisur wird gezeichnet und oberhalb
 * der Hutkante abgeschnitten – so bleiben Schläfen, Seiten und lange Haare sichtbar (passend zu Profil und Rücken),
 * ohne dass Haar durch flache Hüte sticht. Der Hut liegt darüber.
 */
function haarUnterHut(a: Aussehen, f: string): string {
  if (a.kopf === "kopftuch") return haarVorne(a, f);
  // Kleine Hüte, die nur oben aufsitzen (Kürbis), lassen die ganze Frisur sichtbar
  const deckt = a.hut ? !hutOffen(a.hut) && !AUFSITZEND.has(a.hut) : a.kopf !== "keins";
  if (!deckt) return haarVorne(a.hut ? { ...a, kopf: "keins" } : a, f);
  if (a.frisur === "frisur-kupferstraehne") return haarVorne(a.hut ? { ...a, kopf: "muetze" } : a, f);
  const kante = a.hut ? HUT_KANTE[a.hut] ?? 11.5 : a.kopf === "cap" ? 11 : 13;
  return `<clipPath id="f-haarkante"><rect x="-10" y="${kante}" width="68" height="70"/></clipPath><g clip-path="url(#f-haarkante)">${haarVorne({ ...a, kopf: "keins" }, f)}</g>`;
}
/** Unterkante deckender Hüte in der Vorderansicht (Haar darunter sichtbar); Standard 11,5. */
const HUT_KANTE: Record<string, number> = {};
const AUFSITZEND = new Set(["hut.kuerbis"]);
function kopfbedeckung(a: Aussehen): string {
  const c = farbe(a, "kopf");
  switch (a.kopf) {
    case "muetze": return `<path d="M12.6 16.5 Q13 6 24 6 Q35 6 35.4 16.5 Q30 12 24 12 Q18 12 12.6 16.5 Z" fill="${c}" stroke="#1f2937" stroke-width="1"/><circle cx="24" cy="5.2" r="2.4" fill="${c}" stroke="#1f2937" stroke-width="1"/>`;
    case "cap": return `<path d="M13 15 Q13 6 24 6 Q34 6 34.5 14 Z" fill="${c}" stroke="#1f2937" stroke-width="1"/><path d="M30 13.5 Q38 13 40 15.5 Q35 16.5 30 15.5 Z" fill="${dunkler(c)}" stroke="#1f2937" stroke-width="1"/>`;
    case "kopftuch": return `<path d="M11.5 19 Q11 5 24 5 Q37 5 36.5 19 Q36 30 24 31 Q12 30 11.5 19 Z M15.5 18 Q16 27 24 27.5 Q32 27 32.5 18 Q31 11 24 11 Q17 11 15.5 18 Z" fill="${c}" stroke="#1f2937" stroke-width="1" fill-rule="evenodd"/>
      <path d="M17 8.5 Q24 6.5 31 8.5" stroke="${dunkler(c)}" stroke-width=".8" fill="none"/>
      <g class="f-schleife"><path d="M24 31 Q19.5 28.5 18.6 31.4 Q19.2 34 24 31.6 Z M24 31 Q28.5 28.5 29.4 31.4 Q28.8 34 24 31.6 Z" fill="${c}" stroke="#1f2937" stroke-width=".8" stroke-linejoin="round"/>
        <path d="M23.4 31.6 L21.6 36 M24.6 31.6 L26.6 35.6" stroke="${c}" stroke-width="2" stroke-linecap="round"/><path d="M23.4 31.6 L21.6 36 M24.6 31.6 L26.6 35.6" stroke="#1f2937" stroke-width=".5" fill="none"/>
        <ellipse cx="24" cy="31.3" rx="1.5" ry="1.3" fill="${dunkler(c)}" stroke="#1f2937" stroke-width=".7"/></g>`;
    default: return "";
  }
}
function bart(a: Aussehen, f: string): string {
  switch (a.bart) {
    case "stoppel": return `<path d="M16.5 22 Q17 28 24 28.5 Q31 28 31.5 22 Q28 26.5 24 26.6 Q20 26.5 16.5 22 Z" fill="${f}" opacity=".45"/>`;
    case "voll": return `<path d="M15.5 20 Q15.5 30 24 31 Q32.5 30 32.5 20 Q30 25 27.5 24.5 Q24 26 20.5 24.5 Q18 25 15.5 20 Z" fill="${f}" stroke="#1f2937" stroke-width=".8"/>`;
    case "schnurrbart": return `<path d="M19.5 23 Q22 21.5 24 22.6 Q26 21.5 28.5 23 Q26 24 24 23.3 Q22 24 19.5 23 Z" fill="${f}"/>`;
    default: return "";
  }
}
function bartProfil(a: Aussehen, farbe: string): string {
  switch (a.bart) {
    case "stoppel": return `<path d="M24.7 23 Q29.6 25.8 34.6 21.4 Q33.6 28.7 27.6 28.7 Q25.5 27 24.7 23Z" fill="${farbe}" opacity=".45"/>`;
    case "voll": return `<path d="M22.8 21.7 Q26.1 24.1 29.7 24 Q32.9 24.1 34.4 21.5 Q35 27.8 32.2 30.3 Q28.6 32 25.3 29.2Z" fill="${farbe}" ${H}/>`;
    case "schnurrbart": return `<path d="M29 22.7 Q31.4 21 34.3 22.1 L34.9 23.3 Q32.7 23.8 29 22.7Z" fill="${farbe}"/>`;
    default: return "";
  }
}
function kopfbedeckungProfil(a: Aussehen): string {
  const c = farbe(a, "kopf");
  if (a.kopf === "kopftuch") return `<path d="M12.1 20.6 Q10.8 6.8 22.2 5.2 Q32.8 3.8 36 13.9 L33.2 14.7 Q29.1 10.1 24.7 11.6 Q19.9 13.1 20.3 19.7 Q20.7 25.4 26.6 28.6 L25.6 32.6 Q13.6 31.2 12.1 20.6 Z" fill="${c}" ${H}/>
    <path d="M14 24 Q11 30 9.6 34 Q12.6 33.6 14.6 31.6 Q15 34.6 16.6 35.4 Q16.6 30.6 17 27" fill="${c}" ${H}/>
    <path d="M16.1 13 Q20 6.6 30.1 8.6" stroke="${dunkler(c)}" stroke-width=".8" fill="none"/>${a.hut ? hutProfil(a.hut) : ""}`;
  if (a.hut) return hutProfil(a.hut);
  if (a.kopf === "cap") return `<path d="M12.2 16.2 Q12.2 8.1 20.4 6.7 Q30.3 4.7 34.1 10.8 L35 14.5 Q24.2 12.1 12.2 16.2Z" fill="${c}" ${H}/>
    <path d="M30.6 14.3 Q36.7 12.5 41.1 15 Q39.3 17.2 32.9 16.7Z" fill="${dunkler(c)}" ${H}/><path d="M17 11.7 Q20 8.8 26 8.8" fill="none" stroke="${dunkler(c)}" stroke-width=".65"/>`;
  if (a.kopf === "muetze") return `<circle cx="21.5" cy="5.8" r="2.5" fill="${c}" ${H}/><path d="M11.9 18 Q11.3 8.2 21.1 6.7 Q30.8 5 35 14.8 Q24.2 12.2 11.9 18Z" fill="${c}" ${H}/>
    <path d="M12.1 16.3 Q22.2 11.7 34.7 13.7 L35 15.6 Q23.1 14.3 12.3 18.5Z" fill="${dunkler(c, .88)}" ${H}/>`;
  return "";
}

function anstecker(a: Aussehen, profil = false): string {
  const streifen: Record<string, string[]> = {
    regenbogen: ["#e40303", "#ff8c00", "#ffed00", "#008026", "#004dff", "#750787"],
    trans: ["#5bcefa", "#f5a9b8", "#ffffff", "#f5a9b8", "#5bcefa"],
    nichtbinaer: ["#fcf434", "#ffffff", "#9c59d1", "#2c2c2c"],
    bi: ["#d60270", "#d60270", "#9b4f96", "#0038a8", "#0038a8"],
  };
  const s = streifen[a.anstecker];
  if (!s) return "";
  const h = 5 / s.length;
  return `<g transform="${profil ? "translate(29.5 37) scale(.43 .65)" : "translate(25.5 38)"}"><rect x="-0.4" y="-0.4" width="5.8" height="5.8" rx="1" fill="#fff" stroke="#1f2937" stroke-width=".6"/>${s.map((c, i) => `<rect x="0" y="${(i * h).toFixed(2)}" width="5" height="${(h + 0.05).toFixed(2)}" fill="${c}"/>`).join("")}</g>`;
}

// ---------- Hut + Aura (Antennen-Stufe) ----------
let auraStufe = 0;
/** Fund-Stufe: ab 1 (Turm gebaut) Rucksack mit Antenne, ab 2 Funken an der Spitze. */
export function auraSetzen(stufe: number) { if (stufe !== auraStufe) { auraStufe = stufe; hoerer.forEach((h) => h()); } }
const AURA_FARBE = ["#e2e8f0", "#bae6fd", "#86efac", "#fde047", "#f0abfc", "#fbbf24"];
/** Hut der Figur. Die Funken-Stufe zeigt jetzt die Antenne am Rucksack, nicht mehr ein Kranz um den Hut. */
function hutUndAura(a: Aussehen, ruecken: boolean): string {
  const hut = a.hut ? HUT_NACH_ID.get(a.hut) : undefined;
  return hut ? `<g class="f-hut">${ruecken ? hut.svgHinten ?? hut.svg : hut.svg}</g>` : "";
}

/** SVG der Figur (viewBox 48×62). Zustands-Elemente (Bank, Fenster) sind immer da und werden per CSS gezeigt. */
export type Ansicht = "vorne" | "seite" | "hinten";

/** Rucksack mit Funkantenne (ab gebautem Funkturm): Funken sprühen an der Antennenspitze. */
function antenne(spitze: [number, number], fuss: [number, number], stufe: number): string {
  // stufe = Fund-Stufe: 1 = Turm gebaut (Antenne ohne Funken), 2–6 = Ausbau 1–5 (mehr Funken, Aurafarbe)
  const st = Math.max(0, Math.min(5, stufe - 1));
  if (stufe <= 0) return "";
  const [x, y] = spitze;
  const funken = Array.from({ length: st ? 1 + st : 0 }, (_, i) => { const w = (i / (1 + st)) * Math.PI * 2; return `<path class="f-funke" style="animation-delay:${(i * 0.33).toFixed(2)}s" d="M${(x + Math.cos(w) * 4.5).toFixed(1)} ${(y + Math.sin(w) * 4.5).toFixed(1)} m0 -1.8 l.6 1.2 l1.2 .6 l-1.2 .6 l-.6 1.2 l-.6 -1.2 l-1.2 -.6 l1.2 -.6 Z" fill="${AURA_FARBE[st]}" stroke="#1f2937" stroke-width=".3"/>`; }).join("");
  return `<g class="f-antenne"><path class="f-antennenstab" d="M${fuss[0]} ${fuss[1]} L${x} ${y}" stroke="#475569" stroke-width="1.1" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="1.5" fill="${AURA_FARBE[st]}" stroke="#1f2937" stroke-width=".6"/><circle class="f-antennenhalter" cx="${fuss[0]}" cy="${fuss[1]}" r="1.25" fill="#334155" stroke="#1f2937" stroke-width=".5"/>${funken}</g>`;
}

/** SVG der Figur (viewBox 48×62) in drei Ansichten. Seite = Blick nach rechts (links per Spiegelung). */
let figurSvgNummer = 0;
export function figurSvg(a: Aussehen = aktuell, breite = 46, ansicht: Ansicht = "vorne", stufe = auraStufe): string {
  const haut = farbe(a, "haut"), haarFarbe = farbe(a, "haar"), ob = farbe(a, "oberteil"), un = farbe(a, "unten"), schal = farbe(a, "schal");
  const haar = haarFuellung(a, haarFarbe);
  const hose = a.unten === "hose";
  const schnitt = a.kleidung ? SCHNITT_NACH_ID.get(a.kleidung) : undefined;
  const sf = schnitt ? schnittFarben(schnitt, a.schnittFarben) : null;
  // Latzhose: Hosenbeine im Stoff des Schnitts
  const beinFarbe = schnitt?.faerbtBeine && sf ? sf.stoff : hose ? un : "#1e293b";
  const armFarbe = dunkler(ob, 0.82);
  const jacke = Boolean(schnitt);
  const sv = sf ? ` style="--stoff:${sf.stoff};--besatz:${sf.besatz};--haut:${haut}"` : "";
  const eb = schnitt?.ansicht[ansicht];
  // Weichenjacke: Ärmel aus der Vorlage (vorne/hinten gleiche Armlage), in der Seitenansicht als Stoffbahn mit Bündchen
  const aermel = (klasse: string, [vonX, vonY]: readonly [number, number], [endX, endY]: readonly [number, number]) => {
    if (!jacke) return `<path d="M${vonX} ${vonY} L${endX} ${endY}" stroke="${armFarbe}"/>`;
    // eigene Gruppe: .f-arm > path gilt nur für Strich-Arme
    if (ansicht !== "seite") {
      // Ärmel hängen gerade (Mitte x 14/34); Kurzarm: nackter Unterarm bis zur Hand
      const links = klasse.includes("f-arm-l"), x = links ? 14 : 34;
      const unterarm = eb!.aermelEnde < 45 ? `<path d="M${x} ${eb!.aermelEnde - 1} V46.6" stroke="${haut}" stroke-width="4.4" stroke-linecap="round" fill="none"/>` : "";
      return `<g class="f-aermel"${sv}>${unterarm}${links ? eb!.armL : eb!.armR}</g>`;
    }
    return `<g class="f-aermel"${sv}>${eb!.armProfil}</g>`;
  };
  // V5: geschlossener Umhang verdeckt Arme, Ärmel (auch der Weichenjacke) und Hände in jeder Pose;
  // der Herzballon bleibt am ursprünglichen Griffpunkt unter dem Stoff
  const cape = geschlossenerUmhang(a.umhang, ansicht);
  const arm = ([vonX, vonY]: [number, number], [handX0, handY0]: [number, number],
    klasse: string, traegt: boolean, uhr = false, aermelende = [handX0, handY0 - .5]) => {
    // Schnitte (vorne/hinten): Hand am Ende des gerade hängenden Ärmels
    const amAermel = Boolean(eb);
    const handX = amAermel ? (ansicht === "seite" ? 24 : klasse.includes("f-arm-l") ? 14 : 34) : handX0, handY = amAermel ? 47.4 : handY0;
    const mitBallon = traegt && a.begleiter === HERZBALLON;
    if (cape) return mitBallon ? handBallon(handX, handY, ansicht, true) : "";
    const anker = mitBallon ? ` style="--f-schulter-x:${vonX}px;--f-schulter-y:${vonY}px"` : "";
    return `<g class="f-arm ${klasse}${mitBallon ? " f-arm-mit-ballon" : ""}"${anker}>
      ${aermel(klasse, [vonX, vonY], [aermelende[0]!, aermelende[1]!])}
      ${mitBallon ? handBallon(handX, handY, ansicht) : ""}
      <circle class="f-handflaeche" cx="${handX}" cy="${handY}" r="2.6" fill="${haut}" stroke="#1f2937" stroke-width="1"/>
      ${uhr ? `<circle cx="${amAermel ? 14 : 11}" cy="${amAermel ? 44.6 : 41.6}" r="1.6" class="f-uhr"/>` : ""}</g>`;
  };
  const hals = a.schal ? halsSchal(ansicht, schal, dunkler(schal, .79), a.schalMuster === "fan") : "";
  const begleiter = a.begleiter && a.begleiter !== HERZBALLON ? BEGLEITER_NACH_ID.get(a.begleiter)?.svg ?? "" : "";
  const rucksack = stufe > 0;
  const kupfer = a.frisur === "frisur-kupferstraehne";
  const kupferOffen = kupferHutOffen(a.kopf, a.hut);
  const umhangSvg = !cape && a.umhang ? UMHANG_NACH_ID.get(a.umhang)?.svg ?? "" : "";
  // Rumpf der Jacke je Ansicht (vorne aus der Vorlage), über Hüfte und Rock, unter Gurten und Anstecker
  const jackeRumpf = !eb ? "" : `<g class="f-jacke"${sv}>${eb.torso}</g>`;
  const bein = (x: number, k: string) => `<g class="f-bein ${k}"><rect x="${x}" y="46" width="5.4" height="11" rx="2.2" fill="${beinFarbe}" stroke="#1f2937" stroke-width=".7"/><path d="M${x - 0.4} 56 h6.4 v1.2 q0 1.6 -1.6 1.6 h-3.2 q-1.6 0 -1.6 -1.6 Z" fill="#1f2937"/></g>`;
  const huefte = (x0: number, x1: number) => (hose ? `<path d="M${x0} 43 H${x1} V47.5 Q${x1} 50.2 ${x1 - 2.8} 50.2 H${x0 + 2.8} Q${x0} 50.2 ${x0} 47.5 Z" fill="${un}" stroke="#1f2937" stroke-width="1"/>` : "");
  const rock = (x0: number, x1: number) => (a.unten === "rock" ? `<path d="M${x0 + 1} 45 L${x1 - 1} 45 L${x1 + 2} 53 L${x0 - 2} 53 Z" fill="${un}" stroke="#1f2937" stroke-width="1"/>` : "");
  const inventarHut = hutUndAura(a, ansicht === "hinten");
  const kopfTeile = `${a.hut && a.kopf !== "kopftuch" ? "" : kopfbedeckung(a)}${inventarHut}`;
  const idEnde = `-f${++figurSvgNummer}`;
  const rahmen = (innen: string) => `<svg viewBox="0 0 48 62" width="${breite}" height="${Math.round((breite * 62) / 48)}" aria-hidden="true" class="f-svg f-${ansicht}">
  <g class="f-bank"><rect x="4" y="48" width="40" height="3.5" rx="1.5" fill="#92400e"/><rect x="8" y="51" width="3" height="8" fill="#78350f"/><rect x="37" y="51" width="3" height="8" fill="#78350f"/></g>
  ${haarDefs(a, haarFarbe)}
  <ellipse class="f-schatten" cx="24" cy="59" rx="10" ry="2.6"/>
  ${innen}
  ${begleiter && ansicht !== "hinten" ? `<g class="f-begleiter">${begleiter}</g>` : ""}
  <g class="f-sport"><ellipse class="f-seil" cx="24" cy="32" rx="19" ry="28" fill="none" stroke="#7c2d12" stroke-width="1.2"/><g class="f-ball"><circle cx="40" cy="54" r="4.2" fill="#f97316" stroke="#1f2937" stroke-width="1"/><path d="M36 54 H44 M40 50 V58" stroke="#1f2937" stroke-width=".6"/></g></g>
  <g class="f-fenster"><rect x="5" y="25" width="38" height="30" rx="5" fill="none" stroke="var(--fz-farbe, #ea580c)" stroke-width="4"/><rect x="3" y="50" width="42" height="10" rx="3" fill="var(--fz-farbe, #ea580c)"/></g>
  ${begleiter && ansicht === "hinten" ? `<g class="f-begleiter">${begleiter}</g>` : ""}
</svg>`.replace(/id="([^"]+)"/g, `id="$1${idEnde}"`).replace(/url\(#([^)]+)\)/g, `url(#$1${idEnde})`);

  if (ansicht === "seite") {
    // Blick nach rechts: schmaler Körper, ein Auge, Rucksack und Umhang am Rücken (links)
    const bedeckt = a.hut ? !hutOffen(a.hut) : a.kopf !== "keins";
    const profil = a.kopf === "kopftuch" ? "" : kupfer ? kupferHaar("seite", kupferOffen, haar) : profilHaar(a.frisur, bedeckt, haar);
    const koerper = a.unten === "kleid" ? `<path d="M19 29 Q24 27.5 30 29 L33 53 L15 53 Z" fill="${ob}" stroke="#1f2937" stroke-width="1.2"/>` : `<rect x="18" y="29" width="12.5" height="21" rx="6" fill="${ob}" stroke="#1f2937" stroke-width="1.2"/>`;
    const umhang = umhangProfil(a.umhang, umhangSvg, rucksack);
    const sack = rucksack ? `<g class="f-rucksack"><rect x="11.5" y="31" width="7.5" height="13" rx="3" fill="#b45309" stroke="#1f2937" stroke-width="1"/><rect x="12.5" y="37" width="5.5" height="4" rx="1.2" fill="#92400e"/></g>` : "";
    return rahmen(`<g class="f-koerper">
    ${sack}${umhang.hinten}
    <g class="f-beine">${bein(20, "f-bein-l")}${bein(22.8, "f-bein-r")}</g>
    ${koerper}${huefte(18, 30.5)}${rock(18, 30.5)}${jackeRumpf}
    ${anstecker(a, true)}
    ${arm([24.5, 33], [26.8, 44.6], "f-arm-r f-arm-seite", true, false, [26.5, 44])}
    ${umhang.vorne}${hals}${cape}
    <g class="f-kopf">
      <path d="M13 18 C13 11.6 17.3 7 24 7 C30.1 7 34.2 10.9 34.9 17.5 Q35 19 36.3 20.8 Q36.7 21.7 34.8 22 Q34 27 28.7 28.9 Q19.8 31.1 15.9 26.5 Q13 23.4 13 18Z" fill="${haut}" stroke="#1f2937" stroke-width="1.15" stroke-linejoin="round"/>
      ${profil}
      ${a.kopf !== "kopftuch" ? `<path d="M22.4 19.4 C20.1 16.1 17.8 19.8 19.9 22.4 Q21 23.6 22 22" fill="${dunkler(haut, .91)}" stroke="#1f2937" stroke-width=".65"/>${a.ohrringe ? `<circle cx="20.7" cy="23" r="1.13" fill="#fbbf24" stroke="#1f2937" stroke-width=".5"/>` : ""}` : ""}
      ${bartProfil(a, haarFarbe)}${kopfbedeckungProfil(a)}
      <g class="f-augen"><circle cx="30.5" cy="18.5" r="1.7" fill="#1f2937"/></g>
      ${a.brille ? `<g fill="none" stroke="#1f2937" stroke-width="1"><circle cx="30.5" cy="18.5" r="3.2"/><path d="M27.3 18.3 L21 19"/></g>` : ""}
      <path d="M30.5 24 Q32.5 25.3 34 23.6" class="f-mund"/>
    </g>
    ${rucksack ? antenne([8.1, 18.9], [15.35, 34.25], stufe) : ""}
  </g>`);
  }

  if (ansicht === "hinten") {
    // Rücken: Haare decken den Kopf, Umhang und Rucksack vollständig sichtbar
    const kahl = a.frisur === "glatze";
    const hinterkopf = a.kopf === "kopftuch" ? `<circle cx="24" cy="18" r="11.6" fill="${farbe(a, "kopf")}" stroke="#1f2937" stroke-width="1.2"/><path d="M17 9 Q24 6.5 31 9" stroke="${dunkler(farbe(a, "kopf"))}" stroke-width=".8" fill="none"/>
      <path d="M20 27.5 Q24 30.5 28 27.5 L27 33 Q25.4 31.6 24 34.6 Q22.6 31.6 21 33 Z" fill="${farbe(a, "kopf")}" stroke="#1f2937" stroke-width=".9" stroke-linejoin="round"/>`
      : kahl ? "" : `<path d="M12.6 18 Q12.6 6.5 24 6.5 Q35.4 6.5 35.4 18 Q35.4 26 31 28 Q24 30 17 28 Q12.6 26 12.6 18 Z" fill="${haar}" stroke="#1f2937" stroke-width="1"/>`;
    const lang = a.kopf !== "kopftuch" && a.frisur === "zopf" ? `<path d="M22 27 Q20 36 24 42 Q28 36 26 27 Z" fill="${haar}" stroke="#1f2937" stroke-width="1"/><path d="M21.6 31 h4.8 M22 35 h4" stroke="${dunkler(haarFarbe)}" stroke-width=".8"/>`
      : a.frisur === "dutt" && a.kopf === "keins" && (!a.hut || hutOffen(a.hut)) ? `<circle cx="24" cy="6.5" r="4.2" fill="${haar}" stroke="#1f2937" stroke-width="1"/>` : "";
    const offen = a.hut ? hutOffen(a.hut) : a.kopf === "keins";
    const frisiert = a.kopf === "kopftuch" ? "" : rueckenHaar(!offen && a.frisur === "afro" ? "locken" : a.frisur, haar);
    const neueKurzfrisur = offen ? freieFrisur(a.frisur, "ruecken", haar) : "";
    const koerper = a.unten === "kleid" ? `<path d="M16 29 Q24 27 32 29 L36 53 L12 53 Z" fill="${ob}" stroke="#1f2937" stroke-width="1.2"/>` : `<rect x="15" y="29" width="18" height="21" rx="8" fill="${ob}" stroke="#1f2937" stroke-width="1.2"/>`;
    const umhang = umhangSvg ? `<g class="f-umhang f-umhang-ruecken">${umhangSvg}</g>` : "";
    const sack = rucksack ? `<g class="f-rucksack"><rect x="17.5" y="31.5" width="13" height="14" rx="3.5" fill="#b45309" stroke="#1f2937" stroke-width="1"/><rect x="19" y="38.5" width="10" height="5" rx="1.5" fill="#92400e" stroke="#1f2937" stroke-width=".6"/><path d="M20 31.5 V29.5 M28 31.5 V29.5" stroke="#78350f" stroke-width="1.6"/></g>` : "";
    return rahmen(`<g class="f-koerper">
    <g class="f-beine">${bein(17.8, "f-bein-l")}${bein(24.8, "f-bein-r")}</g>
    ${koerper}${huefte(15.6, 32.4)}${rock(16, 32)}${jackeRumpf}
    ${arm([16, 33], [10, 44.5], "f-arm-l", true)}
    ${arm([32, 33], [38, 44.5], "f-arm-r", false)}
    ${umhang}${cape ? hals + cape + sack : sack + hals}
    <g class="f-kopf">
      <circle cx="24" cy="18" r="11" fill="${haut}" stroke="#1f2937" stroke-width="1.3"/>
      <ellipse cx="12.6" cy="19.5" rx="1.6" ry="2.4" fill="${haut}" stroke="#1f2937" stroke-width=".7"/><ellipse cx="35.4" cy="19.5" rx="1.6" ry="2.4" fill="${haut}" stroke="#1f2937" stroke-width=".7"/>
      ${kupfer && a.kopf !== "kopftuch" ? kupferHaar("hinten", kupferOffen, haar) : frisiert || neueKurzfrisur || hinterkopf + lang}<g class="f-hut-ruecken" transform="translate(48 0) scale(-1 1)">${a.kopf === "kopftuch" ? inventarHut : kopfTeile}</g>
    </g>
    ${rucksack ? antenne([36.8, 18.25], [28.75, 33.8], stufe) : ""}
  </g>`);
  }

  // Vorderansicht
  const koerper = a.unten === "kleid"
    ? `<path d="M16 29 Q24 27 32 29 L36 53 L12 53 Z" fill="${ob}" stroke="#1f2937" stroke-width="1.2"/>`
    : `<rect x="15" y="29" width="18" height="21" rx="8" fill="${ob}" stroke="#1f2937" stroke-width="1.2"/>`;
  const gurte = rucksack ? `<path class="f-rucksack-gurt" d="M17.5 30.5 Q18.5 38 17 44 M31.7 29.55 Q32.65 31.1 32.55 34.2 Q31.0 39.0 31 44" stroke="#78350f" stroke-width="1.6" fill="none" stroke-linecap="round"/>` : "";
  return rahmen(`<g class="f-koerper">
    ${umhangSvg ? `<g class="f-umhang">${umhangSvg}</g>` : ""}
    <g class="f-haar-hinten">${haarHinten(a, haar)}</g>
    <g class="f-beine">${bein(17.8, "f-bein-l")}${bein(24.8, "f-bein-r")}</g>
    <g class="f-beine-sitz">${[17.6, 24.6].map((x) => `<rect x="${x}" y="45.5" width="5.8" height="6" rx="2.6" fill="${beinFarbe}" stroke="#1f2937" stroke-width=".7"/><rect x="${x + 0.3}" y="50" width="5.2" height="6.6" rx="2" fill="${beinFarbe}" stroke="#1f2937" stroke-width=".7"/><path d="M${x - 0.1} 55.6 h6.2 v1.2 q0 1.5 -1.5 1.5 h-3.2 q-1.5 0 -1.5 -1.5 Z" fill="#1f2937"/>`).join("")}</g>
    ${koerper}${huefte(15.6, 32.4)}${rock(16, 32)}${jackeRumpf}${gurte}
    ${anstecker(a)}
    ${arm([16, 33], [10, 44.5], "f-arm-l", false, true)}
    ${arm([32, 33], [38, 44.5], "f-arm-r", true)}
    ${hals}${cape}
    <g class="f-kopf">
      <circle cx="24" cy="18" r="11" fill="${haut}" stroke="#1f2937" stroke-width="1.3"/>
      ${a.ohrringe && a.kopf !== "kopftuch" ? `<circle cx="13.2" cy="22" r="1.3" fill="#fbbf24" stroke="#1f2937" stroke-width=".5"/><circle cx="34.8" cy="22" r="1.3" fill="#fbbf24" stroke="#1f2937" stroke-width=".5"/>` : ""}
      ${bart(a, haarFarbe)}
      ${haarUnterHut(a, haar)}${kopfTeile}
      <g class="f-augen"><circle cx="20" cy="19" r="1.7" fill="#1f2937"/><circle cx="28" cy="19" r="1.7" fill="#1f2937"/></g>
      ${a.brille ? `<g fill="none" stroke="#1f2937" stroke-width="1"><circle cx="20" cy="19" r="3.3"/><circle cx="28" cy="19" r="3.3"/><path d="M23.3 19 L24.7 19"/></g>` : ""}
      <path d="M20.5 23.6 Q24 26.6 27.5 23.6" class="f-mund"/>
    </g>
    ${rucksack ? antenne([38, 14.25], [32.55, 34.2], stufe) : ""}
  </g>`);
}

/**
 * Figur im Fahrzeug: kleines Fahrzeug in Linienfarbe mit Fenster; darin Kopf und Schultern der Figur,
 * sauber auf das Fenster zugeschnitten – nichts ragt heraus (Begleiter bleibt draußen).
 */
export function fahrzeugSvg(a: Aussehen = aktuell, breite = 46, stufe = auraStufe, mit: Mitfahrer | null = null): string {
  if (mit) return fahrzeugZuZweitSvg(a, breite, stufe, mit);
  // Eigene Kennungen für Verläufe im Fenster: dieselbe Figur liegt (ausgeblendet) daneben, deren Verläufe würden sonst nicht greifen
  const innen = figurSvg({ ...a, begleiter: null }, 38, "vorne", stufe)
    .replace(/^<svg[^>]*>/, `<svg x="7" y="12" width="34" height="27" viewBox="4 -1 40 32" preserveAspectRatio="xMidYMin slice" overflow="hidden">`)
    .replace(/id="([^"]+)"/g, 'id="$1-fz"').replace(/url\(#([^)]+)\)/g, "url(#$1-fz)");
  return `<svg viewBox="0 0 48 62" width="${breite}" height="${Math.round((breite * 62) / 48)}" aria-hidden="true" class="f-fahrzeug-svg">
  <ellipse cx="24" cy="59.5" rx="18" ry="2.4" fill="rgb(0 0 0 / .22)"/>
  <rect x="3" y="5" width="42" height="50" rx="9" fill="var(--fz-farbe, #ea580c)" stroke="#1f2937" stroke-width="1.4"/>
  <rect x="9" y="6.8" width="30" height="4.2" rx="1.5" fill="#1f2937"/><rect x="11" y="8" width="17" height="1.8" rx=".9" fill="#fbbf24" class="f-anzeige"/>
  <rect x="7" y="12" width="34" height="27" rx="4" fill="#bae6fd" stroke="#1f2937" stroke-width="1.2"/>
  ${innen}
  <path d="M10 37 L19 14" stroke="#fff" stroke-width="1.6" opacity=".45"/>
  <rect x="7" y="12" width="34" height="27" rx="4" fill="none" stroke="#1f2937" stroke-width="1.2"/>
  <rect x="3" y="42" width="42" height="4" fill="rgb(255 255 255 / .28)"/>
  <circle cx="10.5" cy="49.5" r="2.6" fill="#fef3c7" stroke="#1f2937" stroke-width="1"/><circle cx="37.5" cy="49.5" r="2.6" fill="#fef3c7" stroke="#1f2937" stroke-width="1"/>
  <rect x="17" y="47.5" width="14" height="3" rx="1.5" fill="#1f2937" opacity=".55"/>
  <circle cx="12" cy="56.5" r="3" fill="#1f2937"/><circle cx="36" cy="56.5" r="3" fill="#1f2937"/>
</svg>`;
}

/** Partnerreise: wer in derselben Fahrt sitzt (Figur des Freundes; Partner bekommen ein Herz). */
export interface Mitfahrer { aussehen: Aussehen; partner: boolean }
/**
 * Gemeinsame Fahrt: breiteres Fahrzeug, beide Köpfe im selben Fenster, leicht zueinander geneigt.
 * Gleiche Höhe wie das Einzelfahrzeug; die Mitte bleibt auf dem GPS-Punkt (das Bild ragt links und rechts gleich weit hinaus).
 */
function fahrzeugZuZweitSvg(a: Aussehen, breite: number, stufe: number, mit: Mitfahrer): string {
  const kopf = (x: Aussehen, st: number, k: string) => figurSvg({ ...x, begleiter: null }, 38, "vorne", st)
    .replace(/^<svg[^>]*>/, `<svg width="29" height="25" viewBox="4 -1 40 32" preserveAspectRatio="xMidYMin slice" overflow="hidden">`)
    .replace(/id="([^"]+)"/g, `id="$1-${k}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${k})`);
  const voll = Math.round((breite * 72) / 48);
  return `<svg viewBox="-12 0 72 62" width="${voll}" height="${Math.round((breite * 62) / 48)}" style="margin-left:${-Math.round((voll - breite) / 2)}px" aria-hidden="true" class="f-fahrzeug-svg zu-zweit">
  <ellipse cx="24" cy="59.5" rx="28" ry="2.4" fill="rgb(0 0 0 / .22)"/>
  <rect x="-9" y="5" width="66" height="50" rx="10" fill="var(--fz-farbe, #ea580c)" stroke="#1f2937" stroke-width="1.4"/>
  <rect x="5" y="6.8" width="38" height="4.2" rx="1.5" fill="#1f2937"/><rect x="7" y="8" width="22" height="1.8" rx=".9" fill="#fbbf24" class="f-anzeige"/>
  <rect x="-5" y="12" width="58" height="27" rx="4" fill="#bae6fd" stroke="#1f2937" stroke-width="1.2"/>
  <svg x="-5" y="12" width="58" height="27" overflow="hidden">
    <g transform="translate(2 2) rotate(7 14.5 25)">${kopf(a, stufe, "fz1")}</g>
    <g transform="translate(27 2) rotate(-7 14.5 25)">${kopf(mit.aussehen, 0, "fz2")}</g>
  </svg>
  ${mit.partner ? `<path class="f-zu-zweit-herz" d="M24 17.6 c-1.6 -1.3 -3.2 -2.4 -3.2 -3.9 c0 -1 .8 -1.7 1.7 -1.7 c.6 0 1.1 .3 1.5 .8 c.4 -.5 .9 -.8 1.5 -.8 c.9 0 1.7 .7 1.7 1.7 c0 1.5 -1.6 2.6 -3.2 3.9Z" fill="#f43f5e" stroke="#1f2937" stroke-width=".5"/>` : ""}
  <path d="M-1 37 L8 14" stroke="#fff" stroke-width="1.6" opacity=".45"/>
  <rect x="-5" y="12" width="58" height="27" rx="4" fill="none" stroke="#1f2937" stroke-width="1.2"/>
  <rect x="-9" y="42" width="66" height="4" fill="rgb(255 255 255 / .28)"/>
  <circle cx="-1.5" cy="49.5" r="2.6" fill="#fef3c7" stroke="#1f2937" stroke-width="1"/><circle cx="49.5" cy="49.5" r="2.6" fill="#fef3c7" stroke="#1f2937" stroke-width="1"/>
  <rect x="15" y="47.5" width="18" height="3" rx="1.5" fill="#1f2937" opacity=".55"/>
  <circle cx="6" cy="56.5" r="3.3" fill="#1f2937"/><circle cx="42" cy="56.5" r="3.3" fill="#1f2937"/>
</svg>`;
}

// ---------- Marker / Animation ----------
const AKTIONEN = ["links", "rechts", "winken", "uhr", "huepfen", "strecken", "winken", "links"] as const;
/** Sport zu Hause (G2): Grundübungen immer, Seil/Ball/Yoga mit dem passenden Kiez-Teil. */
export const SPORT = ["hampelmann", "kniebeuge", "joggen", "strecken", "seil", "ball", "yoga"] as const;
export type Sport = (typeof SPORT)[number];
export type Aktion = (typeof AKTIONEN)[number] | Sport;
const ALLE: readonly Aktion[] = [...new Set<Aktion>([...AKTIONEN, ...SPORT])];
const DAUER: Record<Aktion, number> = { links: 1400, rechts: 1400, winken: 1800, uhr: 2000, huepfen: 900, strecken: 1500, hampelmann: 2400, kniebeuge: 2400, joggen: 2800, seil: 2400, ball: 2400, yoga: 3200 };
export type Zustand = "frei" | "laufen" | "warten" | "fahrt" | "ankunft";

const PIN_SVG = `<svg viewBox="0 0 32 44" width="30" height="41" aria-hidden="true"><ellipse cx="16" cy="42" rx="7" ry="2" fill="rgb(0 0 0 / .2)"/>
  <path d="M16 2C8.8 2 3 7.6 3 14.6 3 24 16 40 16 40s13-16 13-25.4C29 7.6 23.2 2 16 2z" fill="#2563eb" stroke="#fff" stroke-width="2.5"/><circle cx="16" cy="14.5" r="5" fill="#fff"/></svg>`;

export type Blick = "vorne" | "links" | "rechts" | "hinten";
export interface FigurSteuerung { el: HTMLElement; stoppen: () => void; zustand: (z: Zustand, fahrzeugFarbe?: string) => void; aktion: (a: Aktion) => void;
  /** Gemeinsame Fahrt: Freund im selben Fahrzeug zeigen (null = allein) */
  mitfahrer?: (m: Mitfahrer | null) => void;
  /** Drehen: vorne, links, rechts (Seitenansicht, gespiegelt), hinten */
  blick: (b: Blick) => void; pausieren: (an: boolean) => void }

export function figurErzeugen(art: "mensch" | "pin", titel: string, opt: { zuhause?: () => readonly Sport[]; aussehen?: Aussehen } = {}): FigurSteuerung {
  const el = document.createElement("div");
  el.className = art === "mensch" ? "figur" : "figur-pin";
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", titel);
  if (art === "pin") { el.innerHTML = PIN_SVG; return { el, stoppen: () => {}, zustand: () => {}, aktion: () => {}, blick: () => {}, pausieren: () => {} }; }
  let blick: Blick = "vorne";
  let pause = false;
  let mit: Mitfahrer | null = null;
  const zeichnen = () => {
    const aus = opt.aussehen ?? aktuell, st = opt.aussehen ? 0 : auraStufe;
    el.innerHTML = `${figurSvg(aus, 46, blick === "vorne" ? "vorne" : blick === "hinten" ? "hinten" : "seite", st)}${art === "mensch" && !opt.zuhause ? fahrzeugSvg(aus, 46, st, mit) : ""}<span class="f-puls"></span>`;
    el.classList.toggle("f-blick-links", blick === "links");
  };
  zeichnen();
  if (!opt.aussehen) hoerer.add(zeichnen); // Editor-Änderungen sofort auf der Karte (fremde Figuren bleiben fest)

  const ruhig = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let aus: ReturnType<typeof setTimeout> | null = null;
  let zustand: Zustand = "frei";
  const tun = (a: Aktion) => {
    for (const x of ALLE) el.classList.remove(`fa-${x}`);
    void el.offsetWidth;
    el.classList.add(`fa-${a}`);
    if (aus) clearTimeout(aus);
    aus = setTimeout(() => el.classList.remove(`fa-${a}`), DAUER[a]);
  };
  // Beim Warten öfter auf die Uhr, beim Fahren und Laufen öfter umschauen
  const auswahl = (): Aktion => {
    const r = Math.random();
    if (opt.zuhause) { const sp = opt.zuhause(); return r < 0.8 && sp.length ? sp[Math.floor(Math.random() * sp.length)]! : r < 0.9 ? "winken" : "links"; }
    if (zustand === "warten" && r < 0.5) return "uhr";
    if (zustand === "fahrt") return r < 0.45 ? "links" : r < 0.85 ? "rechts" : "winken";
    if (zustand === "laufen") return r < 0.5 ? "links" : "rechts";
    return AKTIONEN[Math.floor(Math.random() * AKTIONEN.length)]!;
  };
  const naechste = () => {
    const warte = opt.zuhause ? 1800 + Math.random() * 2500 : 4000 + Math.random() * 5000;
    timer = setTimeout(() => { if (document.visibilityState === "visible" && !pause && blick === "vorne") tun(auswahl()); naechste(); }, warte);
  };
  const start = ruhig ? null : setTimeout(() => { if (!pause && blick === "vorne") tun("winken"); }, 600);
  if (!ruhig) naechste();
  // Blinzeln als kurzer Takt statt Endlos-Animation: zwischen zwei Lidschlägen wird nichts neu gezeichnet
  let lid: ReturnType<typeof setTimeout> | null = null;
  const blinzeln = () => { lid = setTimeout(() => {
    if (document.visibilityState === "visible" && !pause) { el.classList.add("f-blinzelt"); setTimeout(() => el.classList.remove("f-blinzelt"), 260); }
    blinzeln();
  }, 3000 + Math.random() * 4000); };
  if (!ruhig) blinzeln();
  el.addEventListener("click", (e) => { e.stopPropagation(); if (!ruhig) tun("winken"); });
  return {
    el,
    stoppen: () => { if (timer) clearTimeout(timer); if (aus) clearTimeout(aus); if (start) clearTimeout(start); if (lid) clearTimeout(lid); hoerer.delete(zeichnen); },
    zustand: (z, farbe) => {
      zustand = z;
      for (const x of ["laufen", "warten", "fahrt", "ankunft"]) el.classList.remove(`fz-${x}`);
      if (z !== "frei") el.classList.add(`fz-${z}`);
      if (farbe) el.style.setProperty("--fz-farbe", farbe);
    },
    aktion: (a) => { if (!ruhig) tun(a); },
    blick: (b) => { if (b !== blick) { blick = b; zeichnen(); } },
    mitfahrer: (m) => { if (JSON.stringify(m) !== JSON.stringify(mit)) { mit = m; zeichnen(); } },
    pausieren: (an) => { pause = an; },
  };
}
