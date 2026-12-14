import { useEffect, useState } from "react";

/**
 * Aktuelle Zeit für Anzeigen (Minuten, „vor X s“), alle `intervall` ms neu. Im Hintergrund ruht der Takt
 * (niemand sieht die Anzeige); beim Zurückkehren steht sofort die aktuelle Zeit da und der Takt läuft weiter.
 */
export function useJetzt(intervall: number): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    let i: ReturnType<typeof setInterval> | null = null;
    const sicht = () => {
      if (i) { clearInterval(i); i = null; }
      if (document.visibilityState === "hidden") return;
      setT(Date.now()); i = setInterval(() => setT(Date.now()), intervall);
    };
    sicht(); document.addEventListener("visibilitychange", sicht);
    return () => { if (i) clearInterval(i); document.removeEventListener("visibilitychange", sicht); };
  }, [intervall]);
  return t;
}
