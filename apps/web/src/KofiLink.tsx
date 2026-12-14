import { useInstanz } from "./instanz.tsx";

/** Link zur Ko-fi-Seite (SPENDEN_URL der Instanz) direkt an der Ko-fi-Überschrift; ohne Adresse nichts. */
export function KofiLink() {
  const { spenden } = useInstanz();
  if (!spenden) return null;
  return <a className="kofi-link" href={spenden} target="_blank" rel="noopener">☕ Ko-fi</a>;
}
