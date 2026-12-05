/**
 * Störungen und Hinweise an Abfahrten, Verbindungen und in der Begleitung.
 * Zwei klar getrennte Arten (CLAUDE.md):
 * - offiziell: Hinweis der Bahn (DB IRIS über die eigene DBF-Instanz) – blau, „Bahn:“
 * - Fahrgastmeldung: von Nutzern, nicht geprüft – gelb/orange, „Fahrgäste:“
 */
import { useEffect, useMemo, useState } from "react";
import type { OffiziellerHinweis } from "@radar/contracts";
import { meldungenUebersicht, type MeldungKurz } from "./api.ts";

const KURZ: Record<MeldungKurz["kategorie"], string> = {
  wartezeit: "kommt nicht", abweichung: "verspätet", ausfall_anzeige: "Ausfall laut Anzeige", halt_entfaellt: "Halt entfällt", umleitung: "Umleitung", ueberfuellung: "sehr voll",
  puenktlich: "läuft pünktlich",
};

export function fahrgastText(m: MeldungKurz): string {
  const min = m.minutenMedian !== null ? (m.kategorie === "wartezeit" ? ` (${m.minutenMedian} min)` : ` (${m.minutenMedian > 0 ? "+" : ""}${m.minutenMedian} min)`) : "";
  return `${KURZ[m.kategorie]}${min}${m.personen > 1 ? ` · ${m.personen}×` : ""}${m.weitere ? ` +${m.weitere}` : ""}`;
}

/** Kurzübersicht der Fahrgastmeldungen für viele Fahrten, alle 60 s aktualisiert. */
export function useMeldungen(fahrtIds: string[]): Record<string, MeldungKurz> {
  const schluessel = useMemo(() => [...new Set(fahrtIds)].sort().slice(0, 100).join("\n"), [fahrtIds]);
  const [daten, setDaten] = useState<Record<string, MeldungKurz>>({});
  useEffect(() => {
    if (!schluessel) { setDaten({}); return; }
    let aktiv = true;
    const holen = () => meldungenUebersicht(schluessel.split("\n")).then((r) => { if (aktiv) setDaten(r.fahrten); }).catch(() => {});
    holen();
    const i = setInterval(() => { if (document.visibilityState === "visible") holen(); }, 60_000);
    return () => { aktiv = false; clearInterval(i); };
  }, [schluessel]);
  return daten;
}

/** Kleine Marken in einer Listenzeile. */
export function HinweisMarken({ offiziell, fahrgast }: { offiziell?: OffiziellerHinweis[]; fahrgast?: MeldungKurz }) {
  if (!offiziell?.length && !fahrgast) return null;
  return (
    <span className="hinweis-marken">
      {offiziell?.slice(0, 1).map((h) => (
        <span key={h.text} className="hm hm-bahn" title={`Hinweis der Bahn: ${h.text}`}><span aria-hidden>ⓘ</span> {h.text}</span>
      ))}
      {fahrgast && (
        <span className={`hm hm-fahrgast bew-${fahrgast.bewertung}${fahrgast.kategorie === "puenktlich" ? " hm-gut" : ""}`} title="Fahrgastmeldung, nicht geprüft"><span aria-hidden>{fahrgast.kategorie === "puenktlich" ? "✓" : "⚠"}</span> {fahrgastText(fahrgast)}</span>
      )}
    </span>
  );
}

/** Ausführliche Box (Verbindungsdetail, Begleitung, Bahnhofstafel). */
export function HinweisBox({ offiziell, fahrgast, titel }: { offiziell?: OffiziellerHinweis[]; fahrgast?: MeldungKurz | null; titel?: string }) {
  if (!offiziell?.length && !fahrgast) return null;
  return (
    <div className="hinweis-box" role="note">
      {offiziell && offiziell.length > 0 && (
        <div className="hb-bahn">
          <span className="hb-etikett">Hinweis der Bahn{titel ? ` · ${titel}` : ""}</span>
          <ul>{offiziell.map((h) => <li key={h.text}>{h.text}</li>)}</ul>
        </div>
      )}
      {fahrgast && (
        <div className={`hb-fahrgast bew-${fahrgast.bewertung}`}>
          <span className="hb-etikett">Fahrgastmeldung{titel ? ` · ${titel}` : ""} · {fahrgast.bewertung === "mehrfach_gemeldet" ? "mehrfach gemeldet" : fahrgast.bewertung === "umstritten" ? "umstritten" : "unbestätigt"}</span>
          <span>{fahrgastText(fahrgast)}</span>
        </div>
      )}
    </div>
  );
}
