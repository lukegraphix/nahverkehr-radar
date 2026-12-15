/** Seite „Einstellungen“: Darstellung (Hell/Dunkel/System), Karte, Reise-Standards, Konto, Daten, Legende, Quellen. */
import { useState, type ReactNode } from "react";
import { VM_NAME } from "./format.ts";
import { fahrten, loeschen } from "./fahrten.ts";
import { setzen, useEinstellungen, type FahrzeugKamera, type Thema } from "./einstellungen.ts";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { kartenbildSvg, UiSymbol } from "./symbole.tsx";
import { Logo } from "./Logo.tsx";
import { FehlerMeldenFormular } from "./FehlerMelden.tsx";
import { ALLE_FAHRZEUGTYPEN, FAHRZEUG_NAME, fahrzeugSvg, fahrzeugTyp } from "./fahrzeugbilder.ts";
import { useInstanz } from "./instanz.tsx";
import { APP_REVISION, APP_VERSION, projektLinks } from "./appVersion.ts";

function Gruppe({ titel, children }: { titel: string; children: ReactNode }) {
  return <section className="einst-gruppe"><h2>{titel}</h2><div className="einst-karte">{children}</div></section>;
}
/** Selten gebraucht (Legende, Hilfe, Über): eingeklappt, damit die Einstellungen kurz bleiben. */
function KlappGruppe({ titel, children }: { titel: string; children: ReactNode }) {
  return <details className="einst-gruppe einst-klapp"><summary><h2>{titel}</h2></summary><div className="einst-karte">{children}</div></details>;
}
function Zeile({ titel, info, children }: { titel: string; info?: string; children: ReactNode }) {
  return <div className="einst-zeile"><div className="einst-text"><span>{titel}</span>{info && <span className="klein">{info}</span>}</div><div className="einst-wert">{children}</div></div>;
}
export function Schalter({ an, onChange, label }: { an: boolean; onChange: (b: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={an} aria-label={label} className={`schalter-knopf${an ? " an" : ""}`} onClick={() => onChange(!an)}><span /></button>;
}
function Auswahl({ wert, werte, onChange, label }: { wert: number; werte: number[]; onChange: (n: number) => void; label: string }) {
  return <select aria-label={label} value={wert} onChange={(e) => onChange(Number(e.target.value))}>{werte.map((w) => <option key={w} value={w}>{w} min</option>)}</select>;
}

export function EinstellungenAnsicht({ konto, onAnleitung, onInstallieren }: { konto?: ReactNode; onAnleitung?: () => void; onInstallieren?: () => void }) {
  const e = useEinstellungen();
  const instanz = useInstanz();
  const projekt = projektLinks(instanz.quellcode);
  const [loeschFrage, setLoeschFrage] = useState(false);
  const [geloescht, setGeloescht] = useState<number | null>(null);
  const THEMEN: { id: Thema; name: string; symbol: string }[] = [
    { id: "system", name: "System", symbol: "◐" }, { id: "hell", name: "Hell", symbol: "☀" }, { id: "dunkel", name: "Dunkel", symbol: "☾" },
  ];
  return (
    <div className="einstellungen">
      <Gruppe titel="Darstellung">
        <div className="thema-wahl" role="radiogroup" aria-label="Farbschema">
          {THEMEN.map((t) => (
            <button key={t.id} role="radio" aria-checked={e.thema === t.id} className={`thema-knopf thema-${t.id}`} onClick={() => setzen({ thema: t.id })}>
              <span className="thema-vorschau" aria-hidden><span>{t.symbol}</span></span>{t.name}
            </button>
          ))}
        </div>
        <Zeile titel="Große Bedienelemente" info="Größere Schrift und Tippflächen">
          <Schalter label="Große Bedienelemente" an={e.grosseZiele} onChange={(b) => setzen({ grosseZiele: b })} />
        </Zeile>
      </Gruppe>

      <Gruppe titel="Karte">
        <Zeile titel="Fahrzeuge anzeigen" info="Position nach Fahrplan, keine Live-Ortung">
          <Schalter label="Fahrzeuge anzeigen" an={e.fahrzeuge} onChange={(b) => setzen({ fahrzeuge: b })} />
        </Zeile>
        <Zeile titel="Tipp auf ein Fahrzeug" info="Was die Kamera danach macht">
          <select aria-label="Tipp auf ein Fahrzeug" value={e.fahrzeugKamera} onChange={(x) => setzen({ fahrzeugKamera: x.target.value as FahrzeugKamera })}>
            <option value="kein_zoom">Kein Zoom</option>
            <option value="folgen">Fahrzeug folgen</option>
            <option value="linie">Ganze Linie</option>
          </select>
        </Zeile>
      </Gruppe>

      <Gruppe titel="Reise">
        <Zeile titel="Umstiegsreserve" info="Zusätzliche Zeit bei jedem Umstieg">
          <Auswahl label="Umstiegsreserve" wert={e.umstiegsreserveMin} werte={[0, 2, 5, 10]} onChange={(n) => setzen({ umstiegsreserveMin: n })} />
        </Zeile>
        <Zeile titel="Zugangspuffer" info="Weg zum Bahnsteig, Treppen, Aufzug">
          <Auswahl label="Zugangspuffer" wert={e.zugangMin} werte={[0, 1, 2, 3, 5]} onChange={(n) => setzen({ zugangMin: n })} />
        </Zeile>
        <Zeile titel="Persönliche Reserve" info="Wird von der Losgehzeit abgezogen">
          <Auswahl label="Persönliche Reserve" wert={e.reserveMin} werte={[0, 2, 3, 5, 10]} onChange={(n) => setzen({ reserveMin: n })} />
        </Zeile>
        <Zeile titel="Live-Updates vorschlagen" info="Beim Begleiten standardmäßig einschalten (zeigt Linie und Halt auf dem Sperrbildschirm)">
          <Schalter label="Live-Updates standardmäßig" an={e.liveStandard} onChange={(b) => setzen({ liveStandard: b })} />
        </Zeile>
      </Gruppe>

      {konto && <Gruppe titel="Konto">{konto}</Gruppe>}

      <Gruppe titel="Daten auf diesem Gerät">
        <Zeile titel="Gespeicherte Fahrten" info={geloescht !== null ? `${geloescht} Fahrten gelöscht, Erinnerungen gestoppt` : `${fahrten().length} Fahrten`}>
          {!loeschFrage ? <button className="knopf warn" onClick={() => setLoeschFrage(true)}>Alle löschen</button> : (
            <span className="fk-frage"><button className="knopf warn" onClick={async () => { const l = fahrten(); for (const f of l) await loeschen(f.id); setGeloescht(l.length); setLoeschFrage(false); }}>Ja, löschen</button>
              <button className="knopf" onClick={() => setLoeschFrage(false)}>Nein</button></span>
          )}
        </Zeile>
        <p className="klein einst-hinweis">Deine genaue Position verlässt das Gerät nicht; für Abfahrten wird sie auf ca. 100 m gerundet, für Fußwege kurz an den eigenen Router gegeben.</p>
      </Gruppe>

      <KlappGruppe titel="Legende">
        <table className="legende-tabelle">
          <thead><tr><th>Verkehrsmittel</th><th>Halt</th><th>Fahrzeug</th><th>Linie</th></tr></thead>
          <tbody>
            {(["fernzug", "regionalzug", "s_bahn", "u_bahn", "tram", "bus", "faehre"] as const).map((v) => (
              <tr key={v}>
                <td>{VM_NAME[v]}</td>
                <td><img alt="" width={28} height={28} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(kartenbildSvg(v, "kreis", 64))}`} /></td>
                <td><img alt="" width={48} height={24} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(fahrzeugSvg(fahrzeugTyp(v, { fernzug: "ICE", regionalzug: "RE", s_bahn: "S1", u_bahn: "U2", tram: "11", bus: "800", faehre: "F1", seilbahn: "", sonstiges: "" }[v]), 96))}`} /></td>
                <td><LinienMarke vm={v} linie={{ fernzug: "ICE 28", regionalzug: "RE10", s_bahn: "S1", u_bahn: "U2", tram: "11", bus: "800", faehre: "F1", seilbahn: "", sonstiges: "" }[v]} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="legende-titel">Fahrzeuge auf der Karte</h3>
        <ul className="legende-fahrzeuge">
          {ALLE_FAHRZEUGTYPEN.filter((t) => t !== "sonstig").map((t) => (
            <li key={t}><img alt="" width={64} height={32} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(fahrzeugSvg(t, 128))}`} /><span>{FAHRZEUG_NAME[t]}</span></li>
          ))}
        </ul>
        <p className="klein">Position nach Fahrplan bzw. Prognose zwischen zwei Halten – keine GPS-Ortung der Fahrzeuge.</p>
        <ul className="legende-weiteres">
          <li><span className="leg-linie fuss" /> Fußweg</li>
          <li><span className="leg-linie fahrt" /> Fahrt (Farbe = Verkehrsmittel), gestrichelt = Verlauf nur geschätzt</li>
          <li><span className="leg-gleis">Gl. 2</span> Gleis/Steig (ab starker Vergrößerung)</li>
          <li><span className="leg-ich" /> Deine Figur – während der Begleitung im Fahrzeug, wenn du laut Plan mitfährst</li>
          <li><span className="suchpunkt-klein leg-punkt" /> Kleiner Punkt: Ort für „In der Nähe“, solange eine Begleitung läuft</li>
        </ul>
      </KlappGruppe>

      <Gruppe titel="Hilfe und Feedback">
        <FehlerMeldenFormular seite="Einstellungen" />
        {onAnleitung && <button className="einst-link" onClick={onAnleitung}><UiSymbol name="info" groesse={18} /> Kurzanleitung ansehen <UiSymbol name="rechts" groesse={16} /></button>}
        {onAnleitung && <p className="klein einst-hinweis">Nähe & Bahnhof, Route, Fahrt nehmen, Begleitung, Melden, Bewerten, Anmelden, Mein Radar und App-Installation.</p>}
        {onInstallieren && <button className="einst-link" onClick={onInstallieren}><UiSymbol name="hoch" groesse={18} /> Als App installieren <UiSymbol name="rechts" groesse={16} /></button>}
        {onInstallieren && <p className="klein einst-hinweis">Startet vom Home-Bildschirm wie eine normale App – mit Erinnerungen auch bei gesperrtem Bildschirm.</p>}
        {instanz.spenden && <a className="einst-link spenden-link" href={instanz.spenden} target="_blank" rel="noopener"><span aria-hidden>☕</span> Serverkosten unterstützen <UiSymbol name="rechts" groesse={16} /></a>}
        {instanz.spenden && <p className="klein einst-hinweis">Die App ist kostenlos und ohne Werbung. Wer mag, hilft mit einer kleinen Spende beim Betrieb dieser Instanz (Server, Fahrplandaten-Updates). Freiwillig – alle Funktionen bleiben gleich.</p>}
      </Gruppe>
      <KlappGruppe titel="Über / Selbst hosten">
        <div className="ueber"><Logo groesse={56} /><div><strong>Nahverkehr-Radar</strong><br /><span className="klein app-version">Version {APP_VERSION}{APP_REVISION && <> · {APP_REVISION.slice(0, 7)}</>}</span><br /><span className="klein">Fahrplan: Deutschlandfahrplan der DELFI e.V. (CC BY 4.0). Echtzeit: Verspätungen und Ausfälle an Bahnhöfen aus der Bahnhofstafel, sofern diese Instanz sie eingerichtet hat – sonst Planzeiten. Fahrzeuge auf der Karte sind aus Fahrplan und Verspätungen berechnet, keine GPS-Positionen. Fahrgastmeldungen stammen von Nutzern. Karte © OpenStreetMap-Mitwirkende.</span></div></div>
        {projekt.neu && <a className="einst-link" href={projekt.neu} target="_blank" rel="noopener"><UiSymbol name="liste" groesse={18} /> Was ist neu?</a>}
        <a className="einst-link" href={projekt.quellcode} target="_blank" rel="noopener"><UiSymbol name="route" groesse={18} /> Quellcode (AGPL-3.0)</a>
        {projekt.selbstHosten && <a className="einst-link" href={projekt.selbstHosten} target="_blank" rel="noopener"><UiSymbol name="ebenen" groesse={18} /> Selbst hosten</a>}
        {projekt.fehler && <a className="einst-link" href={projekt.fehler} target="_blank" rel="noopener"><UiSymbol name="melden" groesse={18} /> Fehler melden (GitHub)</a>}
        {projekt.vorschlag && <a className="einst-link" href={projekt.vorschlag} target="_blank" rel="noopener"><UiSymbol name="ziel" groesse={18} /> Verbesserung vorschlagen</a>}
        {instanz.spenden && <a className="einst-link" href={instanz.spenden} target="_blank" rel="noopener"><span aria-hidden>☕</span> Projekt unterstützen</a>}
        <a className="einst-link" href="/roadmap/roadmap.pdf" target="_blank" rel="noopener noreferrer" type="application/pdf" aria-label="Roadmap & Ausblick (PDF, öffnet in neuem Tab)"><UiSymbol name="karte" groesse={18} /> Roadmap &amp; Ausblick <span className="einst-zusatz" aria-hidden>PDF</span></a>
        <a className="einst-link" href="/quellen.html"><UiSymbol name="info" groesse={18} /> Quellen und Lizenzen</a>
        {instanz.impressum && <a className="einst-link" href={instanz.impressum} target="_blank" rel="noopener"><UiSymbol name="info" groesse={18} /> Impressum</a>}
        {instanz.datenschutz && <a className="einst-link" href={instanz.datenschutz} target="_blank" rel="noopener"><UiSymbol name="info" groesse={18} /> Datenschutzerklärung</a>}
      </KlappGruppe>
    </div>
  );
}
