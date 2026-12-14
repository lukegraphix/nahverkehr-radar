/**
 * Automatische App-Aktualisierung. Die installierte iPhone-App (Home-Bildschirm) hat keinen Neu-laden-Knopf
 * und bleibt im Speicher. Ablauf:
 * - Beim Zurückholen der App: neue Version? -> sofort neu laden (bevor der Nutzer etwas tippt).
 * - Während die App offen ist: alle 10 min prüfen; neu laden, sobald 2 min nichts bedient wurde.
 * - Nie mitten in einer Eingabe (Textfeld fokussiert, Melde-Dialog/Frage offen); dauert das länger, erscheint ein Knopf.
 * Begleitung und „Meine Fahrten“ liegen im Gerätespeicher und laufen nach dem Neuladen weiter; der Reiter bleibt.
 */
import { useEffect, useState } from "react";

const NACH_UPDATE = "radar.nachUpdate";
const eigenesBundle = () => document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute("src") ?? null;

export async function neueVersionDa(): Promise<boolean> {
  const jetzt = eigenesBundle();
  if (!jetzt) return false; // Entwicklung (Vite) ohne Bundle-Namen
  try {
    const html = await (await fetch("/index.html", { cache: "no-store" })).text();
    const neu = /<script[^>]+type="module"[^>]+src="(\/assets\/[^"]+)"/.exec(html)?.[1] ?? null;
    return Boolean(neu && neu !== jetzt);
  } catch { return false; }
}

/** Darf jetzt neu geladen werden, ohne etwas zu unterbrechen? */
export function neuladenSicher(): boolean {
  const a = document.activeElement;
  if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT")) return false;
  return !document.querySelector(".melden-karte, .frage, .antwort-feld, [data-nicht-neuladen]");
}

export function neuLaden(zustand: Record<string, unknown>) {
  try { sessionStorage.setItem(NACH_UPDATE, JSON.stringify({ ...zustand, um: Date.now() })); } catch { /* privat */ }
  location.reload();
}

/** Einmal nach einem automatischen Update: gemerkter Zustand (z. B. Reiter) oder null. */
export function nachUpdate<T extends Record<string, unknown>>(): (T & { um: number }) | null {
  try {
    const roh = sessionStorage.getItem(NACH_UPDATE);
    if (!roh) return null;
    sessionStorage.removeItem(NACH_UPDATE);
    const z = JSON.parse(roh) as T & { um: number };
    return Date.now() - z.um < 60_000 ? z : null;
  } catch { return null; }
}

/**
 * Hook: kümmert sich selbst ums Neuladen. Liefert true, wenn eine neue Version wartet, aber gerade nicht sicher
 * neu geladen werden kann (dann zeigt die App einen Knopf).
 */
export function useAutoUpdate(zustand: () => Record<string, unknown>): boolean {
  const [wartet, setWartet] = useState(false);
  useEffect(() => {
    let letzteBedienung = Date.now();
    let bereit = false;
    let leerlauf: ReturnType<typeof setInterval> | null = null;
    const bedient = () => { letzteBedienung = Date.now(); };
    const versuchen = (sofort: boolean) => {
      if (!bereit) return;
      if (neuladenSicher() && (sofort || Date.now() - letzteBedienung > 2 * 60_000)) neuLaden(zustand());
      else setWartet(true);
    };
    const pruefen = async (sofort: boolean) => {
      if (document.visibilityState !== "visible") return;
      if (!bereit) bereit = await neueVersionDa();
      // der Leerlauf-Takt hat erst etwas zu tun, wenn eine neue Version bereitliegt
      if (bereit && !leerlauf) leerlauf = setInterval(() => versuchen(false), 30_000);
      versuchen(sofort);
    };
    const sicht = () => { if (document.visibilityState === "visible") void pruefen(true); };
    void pruefen(false);
    document.addEventListener("visibilitychange", sicht);
    for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, bedient, { passive: true });
    const i = setInterval(() => void pruefen(false), 10 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", sicht);
      for (const e of ["pointerdown", "keydown"]) window.removeEventListener(e, bedient);
      clearInterval(i); if (leerlauf) clearInterval(leerlauf);
    };
  }, []);
  return wartet;
}
