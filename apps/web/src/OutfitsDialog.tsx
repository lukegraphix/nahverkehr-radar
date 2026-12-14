import { useEffect, useRef, useState, type FormEvent } from "react";
import type { KontoOutfit } from "./api.ts";
import { outfitLoeschen as outfitEntfernen, outfitSpeichern as outfitAnlegen, outfitsHolen as outfitsLesen } from "./outfitSpeicher.ts";
import { aussehen, aussehenSetzen, bereinigen, figurSvg, SPEZIAL_FRISUREN, type Aussehen } from "./figur.ts";
import { AUSSTATTUNG } from "./hute.ts";
import { spielstand } from "./spiel.ts";
import { hatExtra } from "./extras.ts";

function outfitTragen(roh: unknown): boolean {
  const { spitzname: _spitzname, ...figur } = bereinigen(roh);
  const spiel = spielstand();
  let fehlt = false;
  for (const art of ["hut", "kleidung", "umhang", "begleiter"] as const) {
    const stueck = AUSSTATTUNG[art].find((item) => item.id === figur[art]);
    if (stueck && !spiel.gekauft[stueck.id] && !(stueck.meilenstein && spiel.auszeichnungen[stueck.meilenstein]) && !hatExtra(stueck.id)) {
      figur[art] = null;
      fehlt = true;
    }
  }
  if (Object.hasOwn(SPEZIAL_FRISUREN, figur.frisur) && !spiel.gekauft[figur.frisur] && !spiel.andenken[figur.frisur] && !hatExtra(figur.frisur)) {
    figur.frisur = "kurz";
    figur.spitzen = null;
    fehlt = true;
  }
  if (figur.schalMuster === "fan" && !spiel.andenken.schal) {
    figur.schalMuster = "uni";
    fehlt = true;
  }
  aussehenSetzen(figur);
  return fehlt;
}

interface Entwurf {
  id: string;
  aussehen: Omit<Aussehen, "spitzname">;
}

/** start="neu": direkt „Neues Outfit“ (Rückfrage vor einem Vorschlag); nachSpeichern: danach weiter. */
export function OutfitsDialog({ konto, schliessen, start, nachSpeichern, vorname }: { konto: boolean; schliessen: () => void; start?: "neu"; nachSpeichern?: () => void; /** Name vorbelegen (Ko-fi-Set) */ vorname?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [liste, setListe] = useState<KontoOutfit[] | null>(null);
  const [limit, setLimit] = useState(0);
  const [versuch, setVersuch] = useState(0);
  const [entwurf, setEntwurf] = useState<Entwurf | null>(null);
  const [name, setName] = useState("");
  const [loeschen, setLoeschen] = useState<KontoOutfit | null>(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [fehler, setFehler] = useState("");
  const [status, setStatus] = useState("");
  const [ersetzen, setErsetzen] = useState("");
  // vor dem Anziehen fragen, ob das jetzige Aussehen gesichert werden soll (wie bei Vorschlag/Zufall)
  const [tragenFrage, setTragenFrage] = useState<KontoOutfit | null>(null);
  const [danachTragen, setDanachTragen] = useState<KontoOutfit | null>(null);
  const anziehen = (o: KontoOutfit) => {
    setFehler("");
    setStatus(outfitTragen(o.aussehen)
      ? `„${o.name}“ angezogen. Einzelne Stücke sind in deinem Inventar hier noch nicht verfügbar.`
      : `„${o.name}“ angezogen.`);
  };
  const voll = Boolean(liste && limit && liste.length >= limit);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  useEffect(() => {
    if (!konto) return;
    const abbruch = new AbortController();
    outfitsLesen(abbruch.signal).then(({ outfits, limit }) => {
      setListe(outfits);
      setLimit(limit);
      if (start === "neu") neu();
    }).catch((e: Error) => { if (!abbruch.signal.aborted) setFehler(e.message); });
    return () => abbruch.abort();
  }, [konto, versuch]);

  function neu() {
    const { spitzname: _spitzname, ...figur } = aussehen();
    setEntwurf({ id: crypto.randomUUID(), aussehen: figur });
    setName(vorname ?? "");
    setErsetzen("");
    setFehler("");
    setStatus("");
  }

  async function speichern(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!entwurf || !name.trim() || beschaeftigt || (voll && !ersetzen)) return;
    setBeschaeftigt(true);
    setFehler("");
    try {
      // Alle Plätze belegt: gewählten Eintrag überschreiben (gleiche Kennung)
      const outfit = await outfitAnlegen({ ...entwurf, id: voll ? ersetzen : entwurf.id, name: name.trim() });
      setListe((alt) => [outfit, ...(alt ?? []).filter((x) => x.id !== outfit.id)]);
      setEntwurf(null);
      setStatus(`„${outfit.name}“ gespeichert.`);
      if (danachTragen) { const t = danachTragen; setDanachTragen(null); anziehen(t); }
      if (nachSpeichern) { nachSpeichern(); schliessen(); }
    } catch (e) { setFehler((e as Error).message); }
    finally { setBeschaeftigt(false); }
  }

  async function entfernen() {
    if (!loeschen || beschaeftigt) return;
    setBeschaeftigt(true);
    setFehler("");
    try {
      await outfitEntfernen(loeschen.id);
      setListe((alt) => (alt ?? []).filter((x) => x.id !== loeschen.id));
      setStatus(`„${loeschen.name}“ gelöscht.`);
      setLoeschen(null);
    } catch (e) { setFehler((e as Error).message); }
    finally { setBeschaeftigt(false); }
  }

  function zurListe() {
    setLoeschen(null);
    setTragenFrage(null);
    setDanachTragen(null);
    setEntwurf(null);
    setFehler("");
    setStatus("");
  }

  return (
    <dialog ref={dialog} className="outfits-dialog" aria-labelledby="outfits-titel"
      onCancel={(e) => { e.preventDefault(); if (!beschaeftigt) { if (loeschen || entwurf || tragenFrage) zurListe(); else schliessen(); } }}>
      <header className="outfits-kopf">
        <h2 id="outfits-titel">{start === "neu" && entwurf ? "Aktuelles Aussehen speichern" : "Outfits"}</h2>
        <button type="button" className="knopf outfits-x" aria-label="Outfits schließen" disabled={beschaeftigt} onClick={schliessen}>×</button>
      </header>
      {!konto ? <p>Melde dich an, um Outfits in deinem Konto zu speichern.</p>
        : tragenFrage ? (
          <section aria-label="Aktuelles Aussehen speichern?">
            <h3>Aktuelles Aussehen speichern?</h3>
            <p>„{tragenFrage.name}“ ersetzt dein Aussehen. Vorher als Outfit speichern?</p>
            <div className="outfits-aktionen">
              <button type="button" className="knopf" onClick={() => setTragenFrage(null)}>Abbrechen</button>
              <button type="button" className="knopf" onClick={() => { const o = tragenFrage; setTragenFrage(null); anziehen(o); }}>Ohne Speichern</button>
              <button type="button" className="primaer" autoFocus onClick={() => { setDanachTragen(tragenFrage); setTragenFrage(null); neu(); }}>Ja, speichern</button>
            </div>
          </section>
        ) : loeschen ? (
          <section aria-label="Löschen bestätigen">
            <h3>„{loeschen.name}“ löschen?</h3>
            <p>Der gespeicherte Eintrag wird aus deinem Konto entfernt.</p>
            <div className="outfits-aktionen">
              <button type="button" autoFocus className="knopf" disabled={beschaeftigt} onClick={zurListe}>Abbrechen</button>
              <button type="button" className="knopf outfits-gefahr" disabled={beschaeftigt} onClick={() => void entfernen()}>Outfit löschen</button>
            </div>
          </section>
        ) : entwurf ? (
          <form onSubmit={speichern}>
            <h3>Neues Outfit</h3>
            <label htmlFor="outfit-name">Name</label>
            <input id="outfit-name" className="ed-text" autoFocus maxLength={40} required value={name} disabled={beschaeftigt} onChange={(e) => setName(e.target.value)} />
            {voll && liste && <>
              <p className="klein">Alle {limit} Plätze sind belegt. Welches Outfit soll überschrieben werden?</p>
              <div className="outfits-ersetzen" role="radiogroup" aria-label="Outfit überschreiben">
                {liste.map((o) => <label key={o.id} className="outfit-ersetzen"><input type="radio" name="ersetzen" value={o.id} checked={ersetzen === o.id} onChange={() => setErsetzen(o.id)} /> {o.name}</label>)}
              </div>
            </>}
            <div className="outfits-aktionen">
              <button type="button" className="knopf" disabled={beschaeftigt} onClick={() => { if (start === "neu") schliessen(); else zurListe(); }}>Abbrechen</button>
              <button type="submit" className="primaer" disabled={!name.trim() || beschaeftigt || (voll && !ersetzen)}>{voll ? "Überschreiben" : "Speichern"}</button>
            </div>
          </form>
        ) : liste ? (
          <>
            <button type="button" className="primaer" onClick={neu}>+ Neues Outfit</button>
            <p className="klein">{liste.length} von {limit} Plätzen belegt{voll ? " – beim Speichern wählst du, welches Outfit überschrieben wird" : ""}.</p>
            {liste.length ? <ul className="outfits-liste">
              {liste.map((o) => <li key={o.id}>
                <button type="button" className="knopf outfit-tragen" aria-label={`„${o.name}“ anziehen`} onClick={() => { setStatus(""); setTragenFrage(o); }}>
                  <span className="outfit-bild figur" aria-hidden="true" dangerouslySetInnerHTML={{ __html: figurSvg(bereinigen(o.aussehen), 32, "vorne", 0) }} />
                  <span>{o.name}</span>
                </button>
                <button type="button" className="knopf outfits-x" aria-label={`„${o.name}“ löschen`} onClick={() => { setLoeschen(o); setFehler(""); setStatus(""); }}>×</button>
              </li>)}
            </ul> : <p>Hier erscheinen deine gespeicherten Outfits.</p>}
          </>
        ) : !fehler ? <p role="status">Outfits werden geladen …</p>
          : <button type="button" className="knopf" onClick={() => { setFehler(""); setVersuch((v) => v + 1); }}>Erneut versuchen</button>}
      {fehler && <p className="warn" role="alert">{fehler}</p>}
      {status && <p className="klein" role="status">{status}</p>}
    </dialog>
  );
}
