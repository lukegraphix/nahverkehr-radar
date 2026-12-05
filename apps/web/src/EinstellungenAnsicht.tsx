/** Seite „Einstellungen“: Darstellung (Hell/Dunkel/System), Karte, Reise-Standards, Konto, Daten, Legende, Quellen. */
import { useState, type ReactNode } from "react";
import { VM_NAME } from "./format.ts";
import { fahrten, loeschen } from "./fahrten.ts";
import { setzen, useEinstellungen, type Thema } from "./einstellungen.ts";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { kartenbildSvg, UiSymbol } from "./symbole.tsx";
import { Logo } from "./Logo.tsx";
import { aussehen, figurSvg, useAussehen } from "./figur.ts";
import { useSpiel } from "./spiel.ts";
import { ALLE_FAHRZEUGTYPEN, FAHRZEUG_NAME, fahrzeugSvg, fahrzeugTyp } from "./fahrzeugbilder.ts";

function Gruppe({ titel, children }: { titel: string; children: ReactNode }) {
  return <section className="einst-gruppe"><h2>{titel}</h2><div className="einst-karte">{children}</div></section>;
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

export function EinstellungenAnsicht({ konto, onAnleitung, onProfil }: { konto?: ReactNode; onAnleitung?: () => void; onProfil?: () => void }) {
  const sp = useSpiel();
  useAussehen(); // Vorschau aktualisieren, wenn die Figur geändert wird
  const e = useEinstellungen();
  const [loeschFrage, setLoeschFrage] = useState(false);
  const [geloescht, setGeloescht] = useState<number | null>(null);
  const THEMEN: { id: Thema; name: string; symbol: string }[] = [
    { id: "system", name: "System", symbol: "◐" }, { id: "hell", name: "Hell", symbol: "☀" }, { id: "dunkel", name: "Dunkel", symbol: "☾" },
  ];
  return (
    <div className="einstellungen">
      {onProfil && (
        <button className="profil-karte" onClick={onProfil}>
          <span className="pk-figur" aria-hidden dangerouslySetInnerHTML={{ __html: figurSvg(aussehen(), 54) }} />
          <span className="pk-text"><strong>Mein Radar</strong><span className="klein">{sp.funken} Funken ✦ · {Object.keys(sp.linien).length} Linien · Figur gestalten</span></span>
          <UiSymbol name="rechts" groesse={18} />
        </button>
      )}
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

      <Gruppe titel="Legende">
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
          <li><span className="leg-ich" /> Dein Standort (nur während der Begleitung)</li>
        </ul>
      </Gruppe>

      {onAnleitung && (
        <Gruppe titel="Hilfe">
          <button className="einst-link" onClick={onAnleitung}><UiSymbol name="info" groesse={18} /> Kurzanleitung ansehen <UiSymbol name="rechts" groesse={16} /></button>
          <p className="klein einst-hinweis">Route planen, Fahrt nehmen, Begleitung, Verspätung melden, Meldungen bewerten, Anmelden – jeweils als kurzes Video.</p>
        </Gruppe>
      )}

      <Gruppe titel="Über">
        <div className="ueber"><Logo groesse={56} /><div><strong>Nahverkehr-Radar</strong><br /><span className="klein">Planzeiten aus dem Deutschlandfahrplan (DELFI über gtfs.de), Karte © OpenStreetMap-Mitwirkende. Echtzeit noch nicht freigegeben.</span></div></div>
        <a className="einst-link" href="/quellen.html"><UiSymbol name="info" groesse={18} /> Quellen und Lizenzen</a>
        <a className="einst-link" href="https://github.com/lukegraphix/nahverkehr-radar" target="_blank" rel="noopener"><UiSymbol name="route" groesse={18} /> Quellcode (AGPL-3.0)</a>
      </Gruppe>
    </div>
  );
}
