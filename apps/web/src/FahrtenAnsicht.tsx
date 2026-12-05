/** Reiter „Fahrten“: gemerkte und begleitete Reisen verwalten (begleiten, anpassen, Erinnerung stoppen, löschen). */
import { useEffect, useState } from "react";
import type { Reise } from "@radar/contracts";
import { uhrzeit } from "./format.ts";
import { useEinstellungen } from "./einstellungen.ts";
import { useKonto } from "./konto.ts";
import { abgleichen } from "./fahrtenSync.ts";
import { abonnieren, erinnerungStoppen, fahrten, loeschen, type FahrtSuche, type GespeicherteFahrt } from "./fahrten.ts";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { UiSymbol, VmSymbol } from "./symbole.tsx";

const tag = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" });

function strecke(f: GespeicherteFahrt): string {
  if (f.suche) return `${f.suche.vonName} → ${f.suche.nachName}`;
  const a = f.reise.abschnitte;
  const erst = a[0], letzt = a.at(-1);
  const von = erst ? (erst.art === "fuss" ? erst.von.name : erst.einstieg.name) : "";
  const nach = letzt ? (letzt.art === "fuss" ? letzt.nach.name : letzt.ausstieg.name) : "";
  return `${von} → ${nach}`;
}

function Karte({ f, aktiv, jetzt, onBegleiten, onOeffnen, onAnpassen }: {
  f: GespeicherteFahrt; aktiv: boolean; jetzt: number;
  onBegleiten: (r: Reise) => void; onOeffnen: () => void; onAnpassen: (s: FahrtSuche) => void;
}) {
  const [frage, setFrage] = useState(false);
  const vorbei = Date.parse(f.reise.ende) < jetzt;
  const laeuft = !vorbei && Date.parse(f.reise.start) <= jetzt;
  return (
    <li className={`fahrt-karte${aktiv ? " aktiv" : ""}${vorbei ? " vorbei" : ""}`}>
      <div className="fk-kopf">
        <span className="fk-zeit"><strong>{uhrzeit(f.reise.start)} – {uhrzeit(f.reise.ende)}</strong><span className="klein"> · {tag.format(new Date(f.reise.start))} · {f.reise.dauerMin} min</span></span>
        {laeuft && <span className="fk-badge gruen">läuft</span>}
        {vorbei && <span className="fk-badge">vorbei</span>}
      </div>
      <div className="fk-strecke">{strecke(f)}</div>
      <div className="reise-kette">
        {f.reise.abschnitte.map((a, i) => a.art === "fuss"
          ? <span key={i} className="kette-fuss"><VmSymbol vm="fuss" groesse={16} />{a.dauerMin}</span>
          : <LinienMarke key={i} vm={a.verkehrsmittel} linie={a.linie} />)}
      </div>
      <div className="fk-status">
        {aktiv && <span className="fk-badge gruen"><UiSymbol name="route" groesse={14} /> wird begleitet</span>}
        {f.wache && <span className="fk-badge blau"><UiSymbol name="glocke" groesse={14} /> Erinnerung {f.wache.status === "versendet" ? "versendet" : `um ${uhrzeit(f.wache.alarmUm)}`}</span>}
        {f.wache && f.liveAn && <span className="fk-badge lila">Live-Updates an</span>}
      </div>
      <div className="fk-aktionen">
        {aktiv ? <button className="knopf haupt" onClick={onOeffnen}>Begleitung öffnen</button>
          : !vorbei && <button className="knopf haupt" onClick={() => onBegleiten(f.reise)}>Begleiten</button>}
        {f.suche && <button className="knopf" onClick={() => onAnpassen(f.suche!)}>Anpassen</button>}
        {f.wache && <button className="knopf" onClick={() => void erinnerungStoppen(f.id)}>Erinnerung stoppen</button>}
        {!frage ? <button className="knopf warn" onClick={() => setFrage(true)}>Löschen</button> : (
          <span className="fk-frage">Wirklich löschen{f.wache ? " (Erinnerung wird gestoppt)" : ""}?
            <button className="knopf warn" onClick={() => void loeschen(f.id)}>Ja</button><button className="knopf" onClick={() => setFrage(false)}>Nein</button></span>
        )}
      </div>
    </li>
  );
}

export function FahrtenAnsicht({ aktiveId, onBegleiten, onOeffnen, onAnpassen, onNeu }: {
  aktiveId: string | null; onBegleiten: (r: Reise) => void; onOeffnen: () => void; onAnpassen: (s: FahrtSuche) => void; onNeu: () => void;
}) {
  const [liste, setListe] = useState(fahrten);
  const e = useEinstellungen();
  const { stand } = useKonto();
  const sync = e.fahrtenSync && Boolean(stand?.angemeldet);
  // Beim Öffnen der Liste kurz mit dem Konto abgleichen
  useEffect(() => { if (sync) void abgleichen(); }, [sync]);
  const [jetzt, setJetzt] = useState(Date.now());
  useEffect(() => abonnieren(() => setListe(fahrten())), []);
  useEffect(() => { const i = setInterval(() => setJetzt(Date.now()), 30_000); return () => clearInterval(i); }, []);
  const anstehend = liste.filter((f) => Date.parse(f.reise.ende) >= jetzt);
  const vorbei = liste.filter((f) => Date.parse(f.reise.ende) < jetzt);
  return (
    <section aria-label="Meine Fahrten">
      {liste.length === 0 && (
        <div className="leer-karte">
          <p>Noch keine Fahrten. Plane eine Verbindung und tippe auf <strong>„Merken“</strong> oder <strong>„Begleiten“</strong> – dann erscheint sie hier.</p>
          <button className="primaer" onClick={onNeu}><UiSymbol name="suche" groesse={20} /> Verbindung planen</button>
        </div>
      )}
      {anstehend.length > 0 && <><h2>Anstehend</h2><ul className="fahrten">{anstehend.map((f) => <Karte key={f.id} f={f} aktiv={f.id === aktiveId} jetzt={jetzt} onBegleiten={onBegleiten} onOeffnen={onOeffnen} onAnpassen={onAnpassen} />)}</ul></>}
      {vorbei.length > 0 && <><h2>Vorbei (wird nach 24 h entfernt)</h2><ul className="fahrten">{vorbei.map((f) => <Karte key={f.id} f={f} aktiv={false} jetzt={jetzt} onBegleiten={onBegleiten} onOeffnen={onOeffnen} onAnpassen={onAnpassen} />)}</ul></>}
      <p className="klein">{sync ? "Fahrten sind mit deinem Konto gesichert und erscheinen auch auf deinen anderen Geräten." : "Fahrten werden nur auf diesem Gerät gespeichert. Tipp: Unter Einstellungen → Konto kannst du sie mit deinem Konto sichern."}</p>
    </section>
  );
}
