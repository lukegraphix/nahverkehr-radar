import { useEffect, useState } from "react";
import { extrasJetzt, testExtrasFreigeben, useAbholbar } from "./extras.ts";
import { alsGesehen, EXTRA_NAME, KOFI_PAKETE } from "./katalog.ts";
import { testFlag } from "./testmodus.ts";
import { HinweisFenster } from "./InfoKnopf.tsx";
import { kofiSets } from "./kofiOutfits.ts";
import { springe } from "./sprung.ts";

/**
 * Neues Ko-fi-Dankeschön (oder von der Verwaltung vergeben) → beim Öffnen der App ein Fenster statt nur ein Punkt
 * am Laden. „Abholen“ markiert es als gesehen, öffnet den Figur-Editor, legt je Set ein Outfit an und zieht es an.
 * „Später“ blendet es nur für diese Sitzung aus.
 */
export function KofiDank() {
  const [spaeter, setSpaeter] = useState(false);
  const neu = useAbholbar();
  // Erst zeigen, wenn kein anderes Fenster offen ist (Kurzanleitung, „Daten übernehmen“, App-Installation …)
  const [frei, setFrei] = useState(false);
  useEffect(() => {
    if (!neu.length || spaeter || frei) return;
    const pruefen = () => { if (!document.querySelector('[aria-modal="true"], dialog[open]')) setFrei(true); };
    pruefen();
    const t = setInterval(pruefen, 1500);
    return () => clearInterval(t);
  }, [neu.length, spaeter, frei]);
  if (!neu.length || spaeter || !frei) return null;
  return (
    <HinweisFenster titel="💛 Danke für deine Unterstützung!" schliessen={() => setSpaeter(true)}
      ok={{ text: "Abholen & anziehen", aktion: () => kofiAbholen(neu) }}>
      <p>Neu für dich:</p>
      <ul>{neu.map((id) => <li key={id}>{EXTRA_NAME[id] ?? id}</li>)}</ul>
    </HinweisFenster>
  );
}

/** Abholen: als gesehen merken und in den Editor springen – dort entstehen die Ko-fi-Outfits. */
export function kofiAbholen(neu: string[]): void {
  // Testmodus: nur im Test freischalten (Live-Merker bleibt unberührt, „Zurücksetzen“ sperrt wieder)
  if (testFlag()) testExtrasFreigeben(neu); else alsGesehen(neu.map((id) => `extra:${id}`));
  const sets = kofiSets(extrasJetzt()).filter((st) => KOFI_PAKETE[st].some((id) => neu.includes(id)));
  springe(sets.length ? { ziel: "editor", kofi: sets } : { ziel: "editor" });
}
