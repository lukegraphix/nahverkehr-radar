/**
 * Rucksack: eigenes Fenster mit allem, was die Figur dabei hat – als Kachelraster mit Anzahl.
 * Antippen zeigt Herkunft, Frische und was man damit tun kann (genießen, aufstellen, in der Markthalle anbieten).
 * Andenken (verderben nie) stehen mit im Raster. Geöffnet über den Rucksack-Knopf neben der Figur.
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import { InfoKnopf } from "./InfoKnopf.tsx";
import { aktiveStaerkungen, frischerRucksack, haltbarkeit, handelSetzen, spielEreignis, useSpiel } from "./spiel.ts";
import { PRODUKT_NACH_ID } from "./kiezBesuch.ts";
import { aktiverKiezStand, EIGENER_UMKREIS_KM, HANDEL, handelErlaubt, handelsPreis, kiezHeimat } from "./kiezBesuch.ts";
import { abstandM, GENIESSEN } from "./wirtschaft.ts";
import { standStufe } from "./kiez.ts";
import { heimatListe, heimatStand } from "./heimat.ts";
import { UiSymbol } from "./symbole.tsx";

export interface RucksackKachel { id: string; anzahl: number; andenken: boolean; herkunft: string; um: number; tageFrisch: number | null }

/** Inhalt des Rucksacks als Kacheln: frische Waren zuerst (nach Ablauf), dann Andenken. */
export function rucksackKacheln(s: { rucksack: Record<string, { anzahl: number; um: number; herkunft: { haltName: string } }>; andenken: Record<string, { um: number; halt: string }> }, jetzt = Date.now()): RucksackKachel[] {
  const waren = Object.entries(frischerRucksack(s.rucksack as never, jetzt) as typeof s.rucksack).filter(([id]) => PRODUKT_NACH_ID.has(id))
    .map(([id, w]) => ({ id, anzahl: w.anzahl, andenken: false, herkunft: w.herkunft.haltName, um: w.um, tageFrisch: Math.max(1, Math.ceil(haltbarkeit(id) - (jetzt - w.um) / 86_400_000)) }))
    .sort((a, b) => (a.tageFrisch ?? 0) - (b.tageFrisch ?? 0));
  const andenken = Object.entries(s.andenken ?? {}).filter(([id]) => PRODUKT_NACH_ID.get(id)?.art === "andenken")
    .map(([id, a]) => ({ id, anzahl: 1, andenken: true, herkunft: a.halt, um: a.um, tageFrisch: null }));
  return [...waren, ...andenken];
}

export function RucksackKnopf({ klein = false }: { klein?: boolean }) {
  const sp = useSpiel();
  const [auf, setAuf] = useState(false);
  const n = rucksackKacheln(sp).reduce((a, k) => a + k.anzahl, 0);
  return <>
    <button className={`knopf rucksack-knopf${klein ? " rk-klein" : ""}`} onClick={() => setAuf(true)} aria-label={`Rucksack öffnen, ${n} Sachen`}>
      <span aria-hidden className="rk-symbol">🎒</span> Rucksack{n > 0 && <span className="rk-zahl">{n}</span>}
    </button>
    {auf && <RucksackDialog onZu={() => setAuf(false)} />}
  </>;
}

export function RucksackDialog({ onZu }: { onZu: () => void }) {
  const sp = useSpiel();
  const kacheln = rucksackKacheln(sp);
  const [wahl, setWahl] = useState<string | null>(null);
  const k = kacheln.find((x) => x.id === wahl) ?? null;
  const aktiv = aktiveStaerkungen(sp);
  const staerkungen = aktiv.length;
  const [hinweis, setHinweis] = useState<string | null>(null);
  // Bei vollen Stärkungen nicht still sperren, sondern beim Antippen sagen, warum und ab wann es wieder geht
  const naechsteFrei = staerkungen ? new Date(Math.min(...aktiv)) : null;
  const geniessen = (id: string) => {
    if (staerkungen >= GENIESSEN.maxAktiv) {
      const um = naechsteFrei!, heute = um.toDateString() === new Date().toDateString();
      setHinweis(`Schon ${GENIESSEN.maxAktiv}× genossen. Wieder möglich: ${heute ? "heute" : "morgen"} ab ${um.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr.`);
      return;
    }
    setHinweis(null);
    spielEreignis({ art: "geniessen", produkt: id });
  };
  const heimat = kiezHeimat();
  const erlaubt = new Set(handelErlaubt(sp, heimat));
  const markthalle = standStufe(aktiverKiezStand(sp).gekauft) >= 3;
  const p = k ? PRODUKT_NACH_ID.get(k.id)! : null;
  return createPortal(
    <div className="ef-hintergrund" onClick={(e) => { if (e.target === e.currentTarget) onZu(); }}>
      <div className="ef-fenster rucksack" role="dialog" aria-modal="true" aria-labelledby="rs-titel" data-nicht-neuladen>
        <div className="ef-kopf"><span className="ef-zaehler">{staerkungen ? `😋 gestärkt +${staerkungen * GENIESSEN.prozent} %` : "Dabei"}</span>
          <button className="ef-zu" onClick={onZu} aria-label="Rucksack schließen"><UiSymbol name="schliessen" groesse={20} /></button></div>
        <h2 id="rs-titel">🎒 Rucksack<InfoKnopf titel="Rucksack"><ul><li>Hier landet, was du in Kiezen anderer Fahrgäste kaufst.</li><li>Genießen: +{GENIESSEN.prozent} % Kiez-Einnahmen für {GENIESSEN.stunden} h, höchstens {GENIESSEN.maxAktiv}× gleichzeitig.</li><li>Mit Markthalle kannst du Mitgebrachtes ab {HANDEL.mindestKm} km Entfernung anbieten.</li><li>Andenken verderben nie; ein Fanschal ist im Editor tragbar.</li></ul></InfoKnopf></h2>
        {kacheln.length === 0 ? <p className="leer">Noch leer – kauf unterwegs in anderen Kiezen ein.</p> : (
          <ul className="rs-raster" aria-label="Inhalt">
            {kacheln.map((x) => {
              const pr = PRODUKT_NACH_ID.get(x.id)!;
              return (
                <li key={x.id}><button className={`rs-kachel${wahl === x.id ? " auf" : ""}`} aria-pressed={wahl === x.id} onClick={() => { setHinweis(null); setWahl(wahl === x.id ? null : x.id); }}>
                  <span className="rs-symbol" aria-hidden>{pr.symbol}</span>
                  {x.anzahl > 1 && <span className="rs-anzahl">{x.anzahl}</span>}
                  <span className="rs-name">{pr.name}</span>
                  <span className="rs-frisch">{x.andenken ? "Andenken" : `${x.tageFrisch} ${x.tageFrisch === 1 ? "Tag" : "Tage"}`}</span>
                </button></li>
              );
            })}
          </ul>
        )}
        {k && p && (
          <div className="einst-karte rs-info" role="region" aria-label={p.name}>
            <strong>{p.symbol} {k.anzahl > 1 ? `${k.anzahl}× ` : ""}{p.name}</strong>
            <span className="klein">Aus {k.herkunft} · seit {new Date(k.um).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}{k.andenken ? " · Andenken" : ` · noch ${k.tageFrisch} ${k.tageFrisch === 1 ? "Tag" : "Tage"} frisch`}</span>
            {!k.andenken && (
              <span className="kb-knoepfe">
                <button className={`knopf${staerkungen >= GENIESSEN.maxAktiv ? " rs-voll" : ""}`} aria-describedby={hinweis ? "rs-hinweis" : undefined} onClick={() => geniessen(k.id)}>{p.art === "blumen" ? "Aufstellen" : "Genießen"}</button>
                {markthalle && erlaubt.has(k.id) ? (() => { const an = sp.handel.includes(k.id); return (
                  <button className={`knopf${an ? " kl-kaufen" : ""}`} aria-pressed={an} disabled={!an && sp.handel.length >= HANDEL.plaetze} onClick={() => handelSetzen(an ? sp.handel.filter((x) => x !== k.id) : [...sp.handel, k.id])}>{an ? `Im Stand · ${handelsPreis(p)} ✦` : "In der Markthalle anbieten"}</button>); })()
                  : <span className="klein">{!markthalle ? "Handel: mit Markthalle im Kiez" : heimatListe(heimatStand()).some(({ halt }) => abstandM(sp.rucksack[k.id]!.herkunft, halt) < EIGENER_UMKREIS_KM * 1000) ? "Aus deiner Heimat – kein Handel" : `Handel ab ${HANDEL.mindestKm} km`}</span>}
              </span>
            )}
            {!k.andenken && hinweis && <span id="rs-hinweis" className="rs-hinweis" role="status">⏳ {hinweis}</span>}
            {!k.andenken && <span className="klein">😋 +{GENIESSEN.prozent} % · 24 h · aktiv {staerkungen}/{GENIESSEN.maxAktiv}</span>}
          </div>
        )}
      </div>
    </div>, document.body);
}
