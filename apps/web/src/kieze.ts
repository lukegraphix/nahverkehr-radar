/**
 * Getrennte Kieze.
 *
 * Jede Person beginnt mit einem Kiez (k1, am Heimathalt 1). Ist er voll – alle dauerhaften Teile unter „Bauen“ –,
 * lässt sich ein zweiter Kiez (k2, am anderen festen Heimathalt) in einer anderen Stadt gründen. Ist auch der voll,
 * folgen nacheinander bis zu drei Urlaubskieze (u1–u3) am Urlaubshalt, jeweils in einer neuen Stadt; sie bleiben,
 * auch wenn der Urlaubshalt abläuft. Kieze heißen nach ihrer Stadt (wie Unterkünfte auf Airbnb).
 *
 * Speicherung im bestehenden Kaufbuch, damit Funken-Abrechnung, Zusammenführen und Server-Prüfung unverändert bleiben:
 * - Kiez 1 nutzt die bisherigen Schlüssel („kiez.cafe“, Platz „eck“) – vorhandene Spielstände sind ohne Umbau Kiez 1.
 * - Weitere Kieze stellen ihre Kennung voran („k2:kiez.cafe“, Platz „k2:eck“).
 * - Jeder Kiez hat seinen eigenen Funkturm samt Ausbau; die Funkensuche rechnet alle Türme zusammen (fundPunkte).
 */
import { KIEZ } from "./kiez.ts";
import type { HeimatHalt, HeimatStand, Platz } from "./heimat.ts";
import { aktiv as heimatAktiv } from "./heimat.ts";
import type { Spielstand } from "./spiel.ts";

export const KIEZ_IDS = ["k1", "k2", "u1", "u2", "u3"] as const;
export type KiezId = (typeof KIEZ_IDS)[number];
export const URLAUB_IDS = ["u1", "u2", "u3"] as const satisfies readonly KiezId[];
/**
 * Teile, die nicht zu einem einzelnen Kiez gehören. Keine mehr: jeder Kiez hat seinen eigenen Funkturm
 * samt Ausbauten (Schlüssel „k2:kiez.funkturm“, „k2:ausruestung.antenne.1“ …; Kiez 1 ohne Präfix wie bisher).
 */
export const GEMEINSAME_TEILE = new Set<string>();
/** „Voll“: alle dauerhaften Teile unter „Bauen“ (kaufbar, nicht saisonal, nicht nur als Auszeichnung). */
export const VOLL_TEILE = KIEZ.filter((w) => (w.preis ?? 0) > 0 && !w.angebot && !w.nurInSaison).map((w) => w.id);

export interface KiezInfo {
  /** Stadt/Gemeinde (Rückwärtssuche), für „nicht in derselben Stadt“ und den Namen */
  stadt: string;
  /** Nur Urlaubskieze: fester Halt (bleibt, wenn der Urlaubshalt abläuft). Kiez 1/2 folgen ihrem Heimathalt. */
  halt?: { name: string; lat: number; lon: number };
  angelegt: number;
  verkehr?: { abf: number; um: number };
  umgebung?: HeimatHalt["umgebung"];
}

const praefix = (k: KiezId) => (k === "k1" ? "" : `${k}:`);
const PRAEFIX = /^(k2|u1|u2|u3):(.+)$/;
const kiezTeil = (id: string) => (id.startsWith("kiez.") || id.startsWith("ausruestung.antenne.")) && !GEMEINSAME_TEILE.has(id);

/** Schlüssel im Kaufbuch für ein Teil in diesem Kiez. */
export const teilSchluessel = (k: KiezId, id: string) => (kiezTeil(id) ? praefix(k) + id : id);
/** Schlüssel für einen Platz (Gebäudewahl) in diesem Kiez. */
export const platzSchluessel = (k: KiezId, platz: string) => praefix(k) + platz;

/** Sicht eines Kiezes auf das Kaufbuch: gemeinsame Dinge + die Kiez-Teile dieses Kiezes ohne Präfix. */
export function kiezGekauft<T>(gekauft: Record<string, T>, k: KiezId): Record<string, T> {
  const r: Record<string, T> = {};
  for (const [key, v] of Object.entries(gekauft)) {
    const m = PRAEFIX.exec(key);
    if (m) { if (m[1] === k) r[m[2]!] = v; continue; }
    if (kiezTeil(key)) { if (k === "k1") r[key] = v; continue; }
    r[key] = v;
  }
  return r;
}
export function kiezPlatziert(platziert: Record<string, string> | undefined, k: KiezId): Record<string, string> {
  const r: Record<string, string> = {};
  for (const [key, v] of Object.entries(platziert ?? {})) {
    const m = PRAEFIX.exec(key);
    if (m) { if (m[1] === k) r[m[2]!] = v; } else if (k === "k1") r[key] = v;
  }
  return r;
}
export const kiezVoll = (gekauft: Record<string, unknown>, k: KiezId) => { const g = kiezGekauft(gekauft, k); return VOLL_TEILE.every((id) => g[id]); };
export const kiezFortschritt = (gekauft: Record<string, unknown>, k: KiezId) => { const g = kiezGekauft(gekauft, k); return { gebaut: VOLL_TEILE.filter((id) => g[id]).length, alle: VOLL_TEILE.length }; };

/** Welche festen Heimathalte zu Kiez 1 und 2 gehören (Kiez 1: Heimat 1, sonst der erste gesetzte). */
export function festePlaetze(h: HeimatStand, jetzt = new Date()): { k1: Platz | null; k2: Platz | null } {
  const a = heimatAktiv(h, jetzt);
  const k1: Platz | null = a.fest1 ? "fest1" : a.fest2 ? "fest2" : a.temp ? "temp" : null;
  const k2: Platz | null = k1 === "fest1" ? (a.fest2 ? "fest2" : null) : k1 === "fest2" ? (a.fest1 ? "fest1" : null) : null;
  return { k1, k2 };
}

export interface KiezEintrag { id: KiezId; name: string; stadt: string | null; urlaub: boolean; platz: Platz | null; halt: HeimatHalt }

/** Vorhandene Kieze in fester Reihenfolge (nur solche mit Halt). */
export function kiezListe(s: { kieze?: Partial<Record<KiezId, KiezInfo>> }, h: HeimatStand, jetzt = new Date()): KiezEintrag[] {
  const a = heimatAktiv(h, jetzt);
  const f = festePlaetze(h, jetzt);
  const aus: KiezEintrag[] = [];
  const name = (stadt: string | null, halt: { name: string }) => stadt ?? halt.name.split(",")[0]!.trim();
  if (f.k1 && a[f.k1]) aus.push({ id: "k1", platz: f.k1, halt: a[f.k1]!, stadt: s.kieze?.k1?.stadt ?? null, name: name(s.kieze?.k1?.stadt ?? null, a[f.k1]!), urlaub: false });
  if (s.kieze?.k2 && f.k2 && a[f.k2]) aus.push({ id: "k2", platz: f.k2, halt: a[f.k2]!, stadt: s.kieze.k2.stadt, name: s.kieze.k2.stadt, urlaub: false });
  for (const u of URLAUB_IDS) {
    const info = s.kieze?.[u];
    if (info?.halt) aus.push({ id: u, platz: null, stadt: info.stadt, name: info.stadt, urlaub: true,
      halt: { name: info.halt.name, zusatz: null, lat: info.halt.lat, lon: info.halt.lon, seit: info.angelegt, verkehr: info.verkehr, umgebung: info.umgebung } });
  }
  return aus;
}

export type NaechsterKiez =
  | { art: "keiner" }
  | { art: "noch-nicht-voll"; fuer: KiezId; gebaut: number; alle: number }
  | { art: "halt-fehlt"; id: KiezId; text: string }
  | { art: "gruenden"; id: KiezId; platz: Platz; halt: HeimatHalt };

/** Was als Nächstes freigeschaltet werden kann (Reihenfolge k1 → k2 → u1 → u2 → u3). */
export function naechsterKiez(s: { gekauft: Record<string, unknown>; kieze?: Partial<Record<KiezId, KiezInfo>> }, h: HeimatStand, jetzt = new Date()): NaechsterKiez {
  const reihe: KiezId[] = ["k1", "k2", ...URLAUB_IDS];
  const vorhanden = reihe.filter((k) => k === "k1" || s.kieze?.[k]);
  const letzter = vorhanden.at(-1)!;
  const naechster = reihe[reihe.indexOf(letzter) + 1];
  if (!naechster) return { art: "keiner" };
  if (!kiezVoll(s.gekauft, letzter)) return { art: "noch-nicht-voll", fuer: naechster, ...kiezFortschritt(s.gekauft, letzter) };
  const a = heimatAktiv(h, jetzt);
  if (naechster === "k2") {
    const p = festePlaetze(h, jetzt).k2;
    if (!p || !a[p]) return { art: "halt-fehlt", id: "k2", text: "Lege unter „Heimathalte“ eine zweite Heimat in einer anderen Stadt fest – dort entsteht dein zweiter Kiez." };
    return { art: "gruenden", id: "k2", platz: p, halt: a[p]! };
  }
  if (!a.temp) return { art: "halt-fehlt", id: naechster, text: "Lege unter „Heimathalte“ einen Urlaubshalt in einer Stadt fest, in der du noch keinen Kiez hast – dort entsteht dein Urlaubskiez." };
  return { art: "gruenden", id: naechster, platz: "temp", halt: a.temp };
}

/** Darf hier gegründet werden? Nicht in einer Stadt, in der schon ein Kiez liegt. */
export function stadtFrei(stadt: string, s: { kieze?: Partial<Record<KiezId, KiezInfo>> }, k1Stadt: string | null): boolean {
  const n = (x: string) => x.trim().toLocaleLowerCase("de");
  const belegt = [k1Stadt, ...Object.values(s.kieze ?? {}).map((i) => i?.stadt ?? null)].filter((x): x is string => Boolean(x)).map(n);
  return !belegt.includes(n(stadt));
}

/** Gerade gezeigter Kiez (gewählt, sonst der erste). */
export function aktiverKiez(s: { kiezAktiv?: KiezId; kieze?: Partial<Record<KiezId, KiezInfo>> }, h: HeimatStand, jetzt = new Date()): KiezEintrag | null {
  const l = kiezListe(s, h, jetzt);
  return l.find((e) => e.id === s.kiezAktiv) ?? l[0] ?? null;
}

/** Alles, was einen einzelnen Kiez ausmacht, aus dem Spielstand gelesen. */
export function kiezSicht(s: Pick<Spielstand, "gekauft" | "platziert" | "ort" | "kiezOrte" | "kasse" | "kassen"> & { ausgeblendet?: Spielstand["ausgeblendet"] }, k: KiezId) {
  const besitz = kiezGekauft(s.gekauft, k);
  // Ausgeblendetes gehört weiter dir, steht aber nicht im Kiez und wirkt nicht
  const gekauft = Object.fromEntries(Object.entries(besitz).filter(([id]) => !s.ausgeblendet?.[teilSchluessel(k, id)]?.aus));
  return {
    besitz,
    gekauft,
    platziert: kiezPlatziert(s.platziert, k),
    ort: k === "k1" ? s.ort : s.kiezOrte?.[k],
    kasseSeit: k === "k1" ? s.kasse.seit : s.kassen?.[k] ?? 0,
  };
}

/**
 * Funkensuche mit mehreren Türmen. Jeder Kiez kann einen Turm bauen und fünfmal ausbauen. Der erste Turm bringt
 * einmalig den Rucksack mit Antenne und den größten Sprung; weitere Türme tragen deutlich weniger bei. Alle Türme
 * zusammen erreichen genau das bisherige Maximum (Stufe 6: 560 m, 3,6 ✦ je Fund) – es wird nicht höher, nur verteilt.
 *   Kiez 1:  Turm 1,0 + 5 × 0,5  = 3,5   (≈ 325 m, 2,7 ✦)
 *   Kiez 2:  Turm 0,4 + 5 × 0,2  = 1,4   (zusammen 4,9: ≈ 440 m, 3,2 ✦)
 *   Urlaub:  Turm 0,12 + 5 × 0,05 = 0,37 je Urlaubskiez (alle drei: 6,0)
 */
export const TURM_ANTEIL: Record<KiezId, { turm: number; ausbau: number }> = {
  k1: { turm: 1, ausbau: 0.5 }, k2: { turm: 0.4, ausbau: 0.2 }, u1: { turm: 0.12, ausbau: 0.05 }, u2: { turm: 0.12, ausbau: 0.05 }, u3: { turm: 0.12, ausbau: 0.05 },
};
export const MAX_FUNDPUNKTE = 6;
/** Ausbaustufe (0–5) eines Kiez-Turms aus der Kiez-Sicht des Kaufbuchs. */
export function turmAusbau(kiezG: Record<string, unknown>): number {
  let s = 0;
  for (let i = 1; i <= 5; i++) if (kiezG[`ausruestung.antenne.${i}`]) s = i;
  return s;
}
/** Beitrag eines Turms mit dieser Ausbaustufe (ohne Turm: 0). */
export const turmBeitrag = (k: KiezId, gebaut: boolean, ausbau: number) => (gebaut ? TURM_ANTEIL[k].turm + TURM_ANTEIL[k].ausbau * Math.min(5, ausbau) : 0);
/** Fundstärke aller Türme zusammen (0 = nur das Handy, bis 6). Grundlage für Umkreis und Wert der Funde. */
export function fundPunkte(gekauft: Record<string, unknown>, ohne?: KiezId): number {
  let p = 0;
  for (const k of KIEZ_IDS) {
    if (k === ohne) continue;
    const g = kiezGekauft(gekauft, k);
    p += turmBeitrag(k, Boolean(g["kiez.funkturm"]), turmAusbau(g));
  }
  return Math.min(MAX_FUNDPUNKTE, Math.round(p * 100) / 100);
}
