import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Erklärungen stehen nicht mehr als Fließ- oder Aufklapptext in der Ansicht, sondern hinter einem ⓘ-Knopf
 * in einem eigenen Hinweisfenster. Die Ansicht zeigt nur knappe Signale (was man hat, was als Nächstes geht).
 */
export function InfoKnopf({ titel, children }: { titel: string; children: ReactNode }) {
  const [auf, setAuf] = useState(false);
  const knopf = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button" ref={knopf} className="info-knopf" aria-haspopup="dialog" aria-label={`Info: ${titel}`}
        onClick={(e) => { e.stopPropagation(); setAuf(true); }}>ⓘ</button>
      {auf && <HinweisFenster titel={titel} schliessen={() => { setAuf(false); requestAnimationFrame(() => knopf.current?.focus()); }}>{children}</HinweisFenster>}
    </>
  );
}

/** ok: eigener Hauptknopf (z. B. „Abholen“); ohne ok schließt „OK“ nur. */
export function HinweisFenster({ titel, schliessen, children, ok }: { titel: string; schliessen: () => void; children: ReactNode; ok?: { text: string; aktion: () => void } }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = ref.current; el?.showModal(); return () => el?.close(); }, []);
  return (
    <dialog ref={ref} className="outfits-dialog hinweis-fenster" aria-labelledby="hinweis-titel"
      onCancel={(e) => { e.preventDefault(); schliessen(); }} onClick={(e) => { if (e.target === e.currentTarget) schliessen(); }}>
      <header className="outfits-kopf">
        <h2 id="hinweis-titel">{titel}</h2>
        <button type="button" className="knopf outfits-x" aria-label="Schließen" onClick={schliessen}>×</button>
      </header>
      <div className="hinweis-inhalt">{children}</div>
      <div className="outfits-aktionen">{ok && <button type="button" className="knopf" onClick={schliessen}>Später</button>}<button type="button" className="primaer" autoFocus onClick={() => { ok?.aktion(); schliessen(); }}>{ok?.text ?? "OK"}</button></div>
    </dialog>
  );
}
