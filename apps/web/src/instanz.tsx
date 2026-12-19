/**
 * Rechtliche Links der eigenen Instanz (Impressum, Datenschutz, Quellcode) aus /api/instanz.
 * Die Texte selbst stehen beim Betreiber, nicht im Repository (docs/konfiguration.md, Abschnitt „Angaben der Instanz“).
 */
import { useEffect, useState } from "react";
import { projektLinks } from "./appVersion.ts";

export interface Instanz { impressum: string | null; datenschutz: string | null; quellcode: string; spenden: string | null; kollektionen: boolean; kofiTiers: boolean }
const STANDARD: Instanz = { impressum: null, datenschutz: null, quellcode: "https://github.com/lukegraphix/nahverkehr-radar", spenden: null, kollektionen: true, kofiTiers: false };

let cache: Promise<Instanz> | null = null;
function laden(): Promise<Instanz> {
  cache ??= fetch("/api/instanz", { headers: { Accept: "application/json" } })
    .then((r) => (r.ok ? (r.json() as Promise<Instanz>) : STANDARD))
    .catch(() => { cache = null; return STANDARD; });
  return cache;
}

export function useInstanz(): Instanz {
  const [i, setI] = useState<Instanz>(STANDARD);
  useEffect(() => { let aktiv = true; void laden().then((x) => { if (aktiv) setI(x); }); return () => { aktiv = false; }; }, []);
  return i;
}

/** Kompakte Linkzeile (Anmeldeseite, Konto). */
export function RechtLinks({ className = "klein" }: { className?: string }) {
  const i = useInstanz();
  return (
    <nav className="recht-links" aria-label="Rechtliches">
      {i.impressum && <a className={className} href={i.impressum} target="_blank" rel="noopener">Impressum</a>}
      {i.datenschutz && <a className={className} href={i.datenschutz} target="_blank" rel="noopener">Datenschutz</a>}
      <a className={className} href="/quellen.html">Quellen und Lizenzen</a>
      <a className={className} href={projektLinks(i.quellcode).quellcode} target="_blank" rel="noopener">Quellcode (AGPL-3.0)</a>
      {i.spenden && <a className={className} href={i.spenden} target="_blank" rel="noopener">☕ Serverkosten unterstützen</a>}
    </nav>
  );
}
