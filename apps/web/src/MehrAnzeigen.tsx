/**
 * Lange Listen kürzen (0061): zeigt die ersten `grenze` Einträge und darunter „Mehr anzeigen (n)“ / „Weniger anzeigen“.
 * Kein Scrollen beim Auf- oder Zuklappen (UX-Vorgabe: kein Auto-Scroll); der Knopf bleibt an seiner Stelle unter der Liste.
 */
import { useId, useState, type ReactNode } from "react";

export function MehrListe<T>({ eintraege, grenze, className, als = "ul", rolle, label, children }: {
  eintraege: T[]; grenze: number; className?: string; als?: "ul" | "div"; rolle?: string; label?: string;
  children: (x: T, i: number) => ReactNode;
}) {
  const [offen, setOffen] = useState(false);
  const id = useId();
  // Ein einzelner versteckter Eintrag lohnt keinen Knopf
  const kuerzen = eintraege.length > grenze + 1;
  const sichtbar = kuerzen && !offen ? eintraege.slice(0, grenze) : eintraege;
  const Liste = als;
  return (
    <>
      <Liste id={id} className={className} role={rolle} aria-label={label}>{sichtbar.map(children)}</Liste>
      {kuerzen && (
        <button type="button" className="mehr-knopf" aria-expanded={offen} aria-controls={id} onClick={() => setOffen(!offen)}>
          {offen ? "Weniger anzeigen" : `Mehr anzeigen (${eintraege.length - grenze})`}
        </button>
      )}
    </>
  );
}
