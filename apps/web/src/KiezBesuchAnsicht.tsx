/**
 * Kiez-Besuche (0026): fremden Kiez ansehen und am Stand kaufen; eigener Bereich „Besuche“ im Kiez
 * (öffnen/schließen, Einnahmen abholen, Rucksack, Handelsware für die Markthalle).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ApiFehler, kiezAbholen, kiezIch, kiezKaufen, type OeffentlicherKiez } from "./api.ts";
import { bereinigen, figurSvg } from "./figur.ts";
import { kiezSzene, KIEZ, standStufe } from "./kiez.ts";
import { frischerRucksack, handelSetzen, HALTBAR_TAGE, spielEreignis, useSpiel } from "./spiel.ts";
import { HANDEL, handelErlaubt, handelsPreis, kiezHeimat, kiezOeffnen, kiezZumachen, PRODUKT_NACH_ID, useBesuchbar, useKiezOffen } from "./kiezBesuch.ts";
import { saisonsAm } from "./wirtschaft.ts";
import { useKonto } from "./konto.ts";
import { useAussehen } from "./figur.ts";
import { Schalter } from "./EinstellungenAnsicht.tsx";

export function KiezBesuchDialog({ kiez, onZu }: { kiez: OeffentlicherKiez; onZu: () => void }) {
  const sp = useSpiel();
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const teile = Object.fromEntries(kiez.teile.filter((t) => KIEZ.some((w) => w.id === t)).map((t) => [t, 1]));
  const produkte = kiez.sortiment.filter((e) => PRODUKT_NACH_ID.has(e.id));
  const std = new Date().getHours();
  const szene = kiezSzene(teile, { saisons: saisonsAm(new Date()), ortsMerkmale: [], heimat: { name: kiez.haltName, lat: kiez.lat, lon: kiez.lon } }, std >= 18 || std < 7,
    produkte.filter((p) => !p.handel).map((p) => PRODUKT_NACH_ID.get(p.id)!.symbol));
  async function kaufen(id: string, preis: number) {
    setLaeuft(true); setMeldung(null);
    try {
      const r = await kiezKaufen(kiez.id, id);
      spielEreignis({ art: "kiezkauf", kaufId: `${kiez.id}|${Date.now()}|${Math.random().toString(36).slice(2, 6)}`, produkt: id, preis: r.preis ?? preis, herkunft: { haltName: r.haltName, lat: r.lat, lon: r.lon } });
      setMeldung({ text: `${PRODUKT_NACH_ID.get(id)!.symbol} gekauft – ${kiez.spitzname} freut sich. Liegt in deinem Rucksack.`, gut: true });
    } catch (e) { setMeldung({ text: e instanceof ApiFehler ? e.message : "Kauf gerade nicht möglich", gut: false }); }
    finally { setLaeuft(false); }
  }
  return createPortal(
    <div className="modal-hg" role="dialog" aria-modal="true" aria-labelledby="kb-titel" onClick={onZu}>
      <div className="modal kiez-besuch" onClick={(e) => e.stopPropagation()}>
        <div className="kb-kopf"><strong id="kb-titel">Kiez von {kiez.spitzname}</strong><span className="klein">am {kiez.haltName}</span>
          <button className="knopf" onClick={onZu} aria-label="Schließen">✕</button></div>
        <div className="kiez-buehne">
          <div dangerouslySetInnerHTML={{ __html: szene }} />
          <div className="kiez-figur" dangerouslySetInnerHTML={{ __html: `<div class="figur">${figurSvg(bereinigen(kiez.figur))}</div>` }} />
        </div>
        <h3 className="pr-titel">Am Stand</h3>
        {produkte.length === 0 ? <p className="klein leer">Hier gibt es noch keinen Stand.</p> : (
          <ul className="kb-produkte">
            {produkte.map((e) => {
              const p = PRODUKT_NACH_ID.get(e.id)!;
              return (
                <li key={e.id}>
                  <span className="kb-symbol" aria-hidden>{p.symbol}</span>
                  <span className="kl-text"><strong>{p.name}</strong>{e.handel && <span className="klein kl-saison">Importware</span>}</span>
                  <button className="knopf kl-kaufen" disabled={laeuft || sp.funken < e.preis} onClick={() => void kaufen(e.id, e.preis)}>{sp.funken < e.preis ? `noch ${e.preis - sp.funken} ✦` : `Kaufen · ${e.preis} ✦`}</button>
                </li>
              );
            })}
          </ul>
        )}
        {meldung && <p className={`klein${meldung.gut ? "" : " warn"}`} role="status">{meldung.text}</p>}
        <p className="klein">Deine Funken gehen an {kiez.spitzname}. Gekauftes kannst du mit einer Markthalle in deinem Kiez weiterverkaufen, wenn es mindestens {HANDEL.mindestKm} km von dir entfernt gekauft wurde.</p>
      </div>
    </div>,
    document.body,
  );
}

/** Bereich „Besuche“ im eigenen Kiez. */
export function KiezBesucheBereich() {
  const sp = useSpiel();
  const a = useAussehen();
  const { stand } = useKonto();
  const { offen, fehler } = useKiezOffen();
  const besuchbar = useBesuchbar();
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [einnahmen, setEinnahmen] = useState<{ summe: number; anzahl: number } | null>(null);
  const [besuch, setBesuch] = useState<OeffentlicherKiez | null>(null);
  const angemeldet = Boolean(stand?.angemeldet);
  useEffect(() => { if (angemeldet && offen) kiezIch().then((r) => setEinnahmen(r.einnahmen)).catch(() => {}); }, [angemeldet, offen]);
  const heimat = kiezHeimat();
  const rucksack = Object.entries(frischerRucksack(sp.rucksack)).filter(([id]) => PRODUKT_NACH_ID.has(id));
  const erlaubt = new Set(handelErlaubt(sp, heimat));
  const markthalle = standStufe(sp.gekauft) >= 3;
  return (
    <>
      <h3 className="pr-titel">Besuche</h3>
      <div className="einst-karte">
        <div className="einst-zeile">
          <div className="einst-text"><span>Kiez für Besuche öffnen</span>
            <span className="klein">Andere Fahrgäste, die an {heimat ? heimat.name : "deinem Heimathalt"} vorbeifahren, sehen deinen Kiez mit Spitzname{a.spitzname ? ` „${a.spitzname}“` : ""} und kaufen an deinem Stand. Geteilt werden nur Haltestelle, Spitzname, Figur, Kiez und Sortiment – nie deine E-Mail.</span></div>
          <div className="einst-wert"><Schalter label="Kiez für Besuche öffnen" an={offen} onChange={async (b) => {
            setHinweis(null);
            if (!angemeldet) { setHinweis("Dafür bitte unter Einstellungen → Konto anmelden."); return; }
            setHinweis(b ? await kiezOeffnen() : await kiezZumachen());
          }} /></div>
        </div>
        {(hinweis || fehler) && <p className="klein warn einst-hinweis" role="status">{hinweis ?? fehler}</p>}
        {offen && (
          <div className="einst-zeile">
            <div className="einst-text"><span>Einnahmen von Besuchern</span><span className="klein">{einnahmen ? (einnahmen.anzahl ? `${einnahmen.anzahl} ${einnahmen.anzahl === 1 ? "Verkauf" : "Verkäufe"} · ${einnahmen.summe} ✦` : "Noch keine neuen Verkäufe") : "…"} · höchstens 40 ✦ am Tag</span></div>
            <div className="einst-wert"><button className="knopf kl-kaufen" disabled={!einnahmen?.summe} onClick={async () => {
              try { const r = await kiezAbholen(); spielEreignis({ art: "verkaeufe", summe: r.summe, anzahl: r.anzahl, verkauft: r.verkauft }); setEinnahmen({ summe: 0, anzahl: 0 }); }
              catch { setHinweis("Abholen gerade nicht möglich."); }
            }}>Abholen</button></div>
          </div>
        )}
      </div>
      {besuchbar.length > 0 && <>
        <h3 className="pr-titel">Unterwegs vorbeigefahren</h3>
        <ul className="kb-liste">{besuchbar.map((b) => (
          <li key={b.kiez.id}><button className="knopf" onClick={() => setBesuch(b.kiez)}>🏠 {b.kiez.spitzname}<span className="klein"> · {b.kiez.haltName}</span></button></li>
        ))}</ul>
        <p className="klein">Besuchbar bis 24 h nach dem Vorbeifahren.</p>
      </>}
      <h3 className="pr-titel">Rucksack</h3>
      {rucksack.length === 0 ? <p className="klein leer">Leer – kaufe unterwegs in anderen Kiezen ein.</p> : (
        <ul className="kb-produkte">
          {rucksack.map(([id, w]) => {
            const p = PRODUKT_NACH_ID.get(id)!;
            const tage = Math.max(1, Math.ceil(HALTBAR_TAGE - (Date.now() - w.um) / 86_400_000));
            const darf = erlaubt.has(id);
            const an = sp.handel.includes(id);
            return (
              <li key={id}>
                <span className="kb-symbol" aria-hidden>{p.symbol}</span>
                <span className="kl-text"><strong>{w.anzahl}× {p.name}</strong><span className="klein">aus {w.herkunft.haltName} · noch {tage} {tage === 1 ? "Tag" : "Tage"} frisch</span></span>
                {markthalle && darf ? <button className={`knopf${an ? " kl-kaufen" : ""}`} aria-pressed={an} disabled={!an && sp.handel.length >= HANDEL.plaetze}
                    onClick={() => handelSetzen(an ? sp.handel.filter((x) => x !== id) : [...sp.handel, id])}>{an ? `Im Stand · ${handelsPreis(p)} ✦` : "Anbieten"}</button>
                  : <span className="klein">{markthalle ? `unter ${HANDEL.mindestKm} km` : "Markthalle nötig"}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {besuch && <KiezBesuchDialog kiez={besuch} onZu={() => setBesuch(null)} />}
    </>
  );
}
