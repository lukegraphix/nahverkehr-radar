/** Geräte-Einstellungen (localStorage): Darstellung, Karte, Reise-Standards. Mit Hook für React. */
import { useEffect, useState } from "react";

export type Thema = "system" | "hell" | "dunkel";
/** Kamera nach Tipp auf ein Fahrzeug: stehen bleiben, dem Fahrzeug folgen oder die ganze Linie zeigen. */
export type FahrzeugKamera = "kein_zoom" | "folgen" | "linie";
export interface Einstellungen {
  thema: Thema;
  fahrzeuge: boolean;
  umstiegsreserveMin: number;
  zugangMin: number;
  reserveMin: number;
  liveStandard: boolean;
  grosseZiele: boolean;
  /** „Meine Fahrten“ mit dem Konto sichern (Opt-in). */
  fahrtenSync: boolean;
  /** Spielstand (Funken, Stempel, Kiez) und Figur mit dem Konto sichern (Opt-in). */
  spielSync: boolean;
  fahrzeugKamera: FahrzeugKamera;
  /** Haltestellenfavoriten als Vorschläge für Von/Nach in der Routensuche (Standard an). */
  favoritenVorschlagen: boolean;
}
const STANDARD: Einstellungen = { favoritenVorschlagen: true, thema: "system", fahrzeuge: true, umstiegsreserveMin: 2, zugangMin: 2, reserveMin: 3, liveStandard: false, grosseZiele: false, fahrtenSync: false, spielSync: false, fahrzeugKamera: "linie" };
const KEY = "radar.einstellungen";
const hoerer = new Set<() => void>();

export function einstellungen(): Einstellungen {
  try {
    const alt = localStorage.getItem("radar.fahrzeuge"); // Altbestand
    const e = { ...STANDARD, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Einstellungen>) };
    if (alt !== null && localStorage.getItem(KEY) === null) e.fahrzeuge = JSON.parse(alt) as boolean;
    return e;
  } catch { return { ...STANDARD }; }
}
export function setzen(teil: Partial<Einstellungen>, um: number | null = Date.now()) {
  const vorher = einstellungen();
  const e = { ...vorher, ...teil };
  try {
    localStorage.setItem(KEY, JSON.stringify(e));
    // Zeitpunkt der letzten eigenen Änderung an Einstellungen, die mit „Mein Radar“ ins Konto gehen
    if (um !== null && KONTO_SCHLUESSEL.some((k) => e[k] !== vorher[k])) localStorage.setItem(UM_KEY, String(um));
  } catch { /* privat */ }
  themaAnwenden(e.thema);
  hoerer.forEach((h) => h());
}

/**
 * Mit „Mein Radar mit Konto sichern“ gesicherte Einstellungen. „Fahrten mit Konto sichern“ geht mit (an/aus gilt dann auf
 * allen Geräten mit „Mein Radar“); „Mein Radar mit Konto sichern“ selbst bleibt je Gerät – es ist die Einwilligung für dieses Gerät.
 */
const KONTO_SCHLUESSEL = ["thema", "fahrzeuge", "umstiegsreserveMin", "zugangMin", "reserveMin", "liveStandard", "grosseZiele", "fahrzeugKamera", "fahrtenSync", "favoritenVorschlagen"] as const;
type KontoWerte = Pick<Einstellungen, (typeof KONTO_SCHLUESSEL)[number]>;
const UM_KEY = "radar.einstellungen.um";
export function einstellungenUm(): number { try { return Number(localStorage.getItem(UM_KEY)) || 0; } catch { return 0; } }
export function einstellungenFuerKonto(): { werte: KontoWerte; geaendert: number } {
  const e = einstellungen();
  return { werte: Object.fromEntries(KONTO_SCHLUESSEL.map((k) => [k, e[k]])) as KontoWerte, geaendert: einstellungenUm() };
}
/** Stand aus dem Konto übernehmen, wenn er neuer ist als die letzte Änderung auf diesem Gerät. Ungültige Werte bleiben unberührt. */
export function einstellungenUebernehmen(s: { werte?: Partial<Record<string, unknown>>; geaendert?: number } | null | undefined): boolean {
  if (!s?.werte || typeof s.geaendert !== "number" || s.geaendert <= einstellungenUm()) return false;
  const teil: Partial<Einstellungen> = {};
  for (const k of KONTO_SCHLUESSEL) {
    const v = s.werte[k];
    if (v !== undefined && typeof v === typeof STANDARD[k]) (teil as Record<string, unknown>)[k] = v;
  }
  setzen(teil, null);
  try { localStorage.setItem(UM_KEY, String(s.geaendert)); } catch { /* privat */ }
  return true;
}

const mq = () => matchMedia("(prefers-color-scheme: dark)");
export const istDunkel = (t: Thema = einstellungen().thema) => t === "dunkel" || (t === "system" && mq().matches);

/** Setzt data-thema und die Browser-Leistenfarbe; „system“ folgt dem Gerät. */
export function themaAnwenden(t: Thema = einstellungen().thema) {
  const html = document.documentElement;
  if (t === "system") html.removeAttribute("data-thema"); else html.setAttribute("data-thema", t);
  html.classList.toggle("grosse-ziele", einstellungen().grosseZiele);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", istDunkel(t) ? "#111827" : "#f8fafc");
}

export function einstellungenAbonnieren(h: () => void) { hoerer.add(h); return () => { hoerer.delete(h); }; }

export function useEinstellungen(): Einstellungen {
  const [e, setE] = useState(einstellungen);
  useEffect(() => {
    const h = () => setE(einstellungen());
    hoerer.add(h);
    const m = mq();
    const sys = () => { themaAnwenden(); h(); };
    m.addEventListener("change", sys);
    return () => { hoerer.delete(h); m.removeEventListener("change", sys); };
  }, []);
  return e;
}

/** Effektiv dunkel (berücksichtigt Systemwechsel). */
export function useDunkel(): boolean {
  const e = useEinstellungen();
  const [sys, setSys] = useState(() => mq().matches);
  useEffect(() => { const m = mq(); const f = () => setSys(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return e.thema === "dunkel" || (e.thema === "system" && sys);
}
