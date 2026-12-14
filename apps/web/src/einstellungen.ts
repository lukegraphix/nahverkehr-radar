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
}
const STANDARD: Einstellungen = { thema: "system", fahrzeuge: true, umstiegsreserveMin: 2, zugangMin: 2, reserveMin: 3, liveStandard: false, grosseZiele: false, fahrtenSync: false, spielSync: false, fahrzeugKamera: "linie" };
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
export function setzen(teil: Partial<Einstellungen>) {
  const e = { ...einstellungen(), ...teil };
  try { localStorage.setItem(KEY, JSON.stringify(e)); } catch { /* privat */ }
  themaAnwenden(e.thema);
  hoerer.forEach((h) => h());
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
