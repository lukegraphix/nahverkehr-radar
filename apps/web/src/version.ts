/**
 * Neue App-Version erkennen: Die installierte iPhone-App (Home-Bildschirm) hat keinen Neu-laden-Knopf und bleibt
 * im Speicher. Beim Zurückholen und alle 10 min wird index.html frisch geholt und das Haupt-Bundle verglichen.
 * Kein automatisches Neuladen – die App zeigt einen Knopf (Bedienkonzept: nichts springt ungefragt).
 */
import { useEffect, useState } from "react";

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

export function useNeueVersion(): boolean {
  const [da, setDa] = useState(false);
  useEffect(() => {
    const pruefen = () => { if (document.visibilityState === "visible") void neueVersionDa().then((x) => x && setDa(true)); };
    pruefen();
    document.addEventListener("visibilitychange", pruefen);
    const i = setInterval(pruefen, 10 * 60_000);
    return () => { document.removeEventListener("visibilitychange", pruefen); clearInterval(i); };
  }, []);
  return da;
}
