/** Seite „Einstellungen“: aufgeräumte Startliste mit Unterseiten (Benachrichtigungen, Darstellung, Karte, Reise, Konto, Datenschutz, Hilfe, Über, Verwaltung). */
import { useEffect, useState, type ReactNode } from "react";
import { useKonto } from "./konto.ts";
import { SpitznameEinstellung } from "./SpitznameFelder.tsx";
import { benachrichtigungenLaden, benachrichtigungenSetzen } from "./api.ts";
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

type Seite = "benachrichtigungen" | "darstellung" | "karte" | "reise" | "konto" | "datenschutz" | "hilfe" | "ueber" | "verwaltung";
const SEITEN: { id: Seite; symbol: string; titel: string; info: string }[] = [
  { id: "benachrichtigungen", symbol: "🔔", titel: "Benachrichtigungen", info: "E-Mail, Live-Updates, Erinnerungen" },
  { id: "darstellung", symbol: "🎨", titel: "Darstellung", info: "Hell, Dunkel, große Bedienelemente" },
  { id: "karte", symbol: "🗺️", titel: "Karte", info: "Fahrzeuge, Kamera, Legende" },
  { id: "reise", symbol: "🚆", titel: "Reise & Begleitung", info: "Umstiegs- und Zugangszeiten, Reserve, Favoriten" },
  { id: "konto", symbol: "👤", titel: "Konto & Sicherung", info: "Anmelden, Fahrten und Mein Radar sichern" },
  { id: "datenschutz", symbol: "🔒", titel: "Datenschutz", info: "Standort, gespeicherte Daten, Datenschutzerklärung" },
  { id: "hilfe", symbol: "💬", titel: "Hilfe & Feedback", info: "Anleitung, Fehler melden, Wünsche" },
  { id: "ueber", symbol: "ℹ️", titel: "Über die App", info: "Version, Neuigkeiten, Quellcode, Lizenzen" },
];

/** Benachrichtigungen per E-Mail (nur mit Konto) – Standard aus. */
function MailSchalter() {
  const angemeldet = Boolean(useKonto().stand?.angemeldet);
  const [w, setW] = useState<{ mailKollektion: boolean; mailMoeglich: boolean } | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => { if (angemeldet) benachrichtigungenLaden().then(setW).catch(() => setFehler("Gerade nicht abrufbar")); }, [angemeldet]);
  if (!angemeldet) return <p className="klein einst-hinweis">E-Mail-Benachrichtigungen gibt es mit Konto (Konto &amp; Sicherung).</p>;
  if (w && !w.mailMoeglich) return null;
  return <>
    <Zeile titel="E-Mail bei Kollektionen" info="Wenn du eine Etappe oder Kollektion geschafft hast">
      <Schalter label="E-Mail bei Kollektionen" an={Boolean(w?.mailKollektion)} onChange={async (b) => {
        setFehler(null); setW((x) => (x ? { ...x, mailKollektion: b } : x));
        try { await benachrichtigungenSetzen({ mailKollektion: b }); } catch { setFehler("Nicht gespeichert – bitte erneut versuchen"); setW((x) => (x ? { ...x, mailKollektion: !b } : x)); }
      }} />
    </Zeile>
    {fehler && <p className="klein fehler" role="status">{fehler}</p>}
  </>;
}

export function EinstellungenAnsicht({ konto, verwaltung, onAnleitung, onInstallieren, start }: { konto?: ReactNode; verwaltung?: ReactNode; onAnleitung?: () => void; onInstallieren?: () => void; start?: Seite }) {
  const e = useEinstellungen();
  const instanz = useInstanz();
  const kst = useKonto().stand;
  const projekt = projektLinks(instanz.quellcode);
  const [seite, setSeite] = useState<Seite | null>(start ?? null);
  const [loeschFrage, setLoeschFrage] = useState(false);
  const [geloescht, setGeloescht] = useState<number | null>(null);
  const THEMEN: { id: Thema; name: string; symbol: string }[] = [
    { id: "system", name: "System", symbol: "◐" }, { id: "hell", name: "Hell", symbol: "☀" }, { id: "dunkel", name: "Dunkel", symbol: "☾" },
  ];
  const rolle = kst?.konto?.rolle;
  const verwalten = rolle === "admin" || rolle === "moderator" || rolle === "betreiber";
  const link = (href: string, symbol: Parameters<typeof UiSymbol>[0]["name"], text: string, extern = true) =>
    <a className="einst-link" href={href} {...(extern ? { target: "_blank", rel: "noopener" } : {})}><UiSymbol name={symbol} groesse={18} /> {text} <UiSymbol name="rechts" groesse={16} /></a>;

  if (!seite) return (
    <div className="einstellungen einst-start">
      <button className="einst-konto-karte" onClick={() => setSeite("konto")}>
        <span className="einst-konto-bild" aria-hidden><UiSymbol name="person" groesse={22} /></span>
        <span className="einst-text"><strong>{kst?.konto ? kst.konto.email : "Nicht angemeldet"}</strong><span className="klein">{kst?.konto ? "Konto & Sicherung" : "Anmelden, um Fortschritt und Fahrten zu sichern"}</span></span>
        <UiSymbol name="rechts" groesse={16} />
      </button>
      {instanz.spenden && <a className="einst-unterstuetzen" href={instanz.spenden} target="_blank" rel="noopener"><span aria-hidden>☕</span><span className="einst-text"><strong>Unterstützen</strong><span className="klein">Freiwillig für die Serverkosten – ohne Spielvorteile</span></span><UiSymbol name="rechts" groesse={16} /></a>}
      <nav className="einst-karte einst-menue" aria-label="Einstellungen">
        {[...SEITEN.filter((x) => x.id !== "konto"), ...(verwalten ? [{ id: "verwaltung" as const, symbol: "🛠️", titel: "Verwaltung", info: "Betrieb, Testmodus, Einladungen, Moderation" }] : [])].map((x) => (
          <button key={x.id} className="einst-menue-zeile" onClick={() => setSeite(x.id)}>
            <span className="einst-menue-symbol" aria-hidden>{x.symbol}</span>
            <span className="einst-text"><span>{x.titel}</span><span className="klein">{x.info}</span></span>
            <UiSymbol name="rechts" groesse={16} />
          </button>
        ))}
      </nav>
      <p className="klein einst-version">Nahverkehr-Radar {APP_VERSION}</p>
    </div>
  );

  const titel = seite === "verwaltung" ? "Verwaltung" : SEITEN.find((x) => x.id === seite)!.titel;
  return (
    <div className="einstellungen einst-unterseite">
      <button className="zurueck" onClick={() => setSeite(null)}><UiSymbol name="links" groesse={18} /> Einstellungen</button>
      <h2 className="einst-seitentitel">{titel}</h2>
      {seite === "benachrichtigungen" && <>
        <Gruppe titel="E-Mail"><MailSchalter /></Gruppe>
        <Gruppe titel="Begleitung">
          <Zeile titel="Live-Updates vorschlagen" info="Beim Begleiten standardmäßig einschalten (Linie und Halt auf dem Sperrbildschirm)">
            <Schalter label="Live-Updates standardmäßig" an={e.liveStandard} onChange={(b) => setzen({ liveStandard: b })} />
          </Zeile>
          {onInstallieren && <button className="einst-link" onClick={onInstallieren}><UiSymbol name="hoch" groesse={18} /> Als App installieren <UiSymbol name="rechts" groesse={16} /></button>}
          {onInstallieren && <p className="klein einst-hinweis">Erinnerungen kommen auch bei gesperrtem Bildschirm, wenn die App installiert ist.</p>}
        </Gruppe>
      </>}
      {seite === "darstellung" && <Gruppe titel="Darstellung">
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
      </Gruppe>}
      {seite === "karte" && <>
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
      </>}
      {seite === "reise" && <Gruppe titel="Reise">
        <Zeile titel="Umstiegsreserve" info="Zusätzliche Zeit bei jedem Umstieg">
          <Auswahl label="Umstiegsreserve" wert={e.umstiegsreserveMin} werte={[0, 2, 5, 10]} onChange={(n) => setzen({ umstiegsreserveMin: n })} />
        </Zeile>
        <Zeile titel="Zugangspuffer" info="Weg zum Bahnsteig, Treppen, Aufzug">
          <Auswahl label="Zugangspuffer" wert={e.zugangMin} werte={[0, 1, 2, 3, 5]} onChange={(n) => setzen({ zugangMin: n })} />
        </Zeile>
        <Zeile titel="Persönliche Reserve" info="Wird von der Losgehzeit abgezogen">
          <Auswahl label="Persönliche Reserve" wert={e.reserveMin} werte={[0, 2, 3, 5, 10]} onChange={(n) => setzen({ reserveMin: n })} />
        </Zeile>
        <Zeile titel="Favoriten vorschlagen" info="Gespeicherte Haltestellen als Vorschläge für Von und Nach">
          <Schalter label="Favoriten vorschlagen" an={e.favoritenVorschlagen} onChange={(b) => setzen({ favoritenVorschlagen: b })} />
        </Zeile>
      </Gruppe>}
      {seite === "konto" && <Gruppe titel="Spitzname"><SpitznameEinstellung /></Gruppe>}
      {seite === "konto" && konto && <Gruppe titel="Konto">{konto}</Gruppe>}
      {seite === "datenschutz" && <>
        <Gruppe titel="Standort">
          <p className="klein einst-hinweis">Deine genaue Position verlässt das Gerät nicht; für Abfahrten wird sie auf ca. 100 m gerundet, für Fußwege kurz an den eigenen Router gegeben. Kollektionen speichern nur pseudonyme Tageseinträge, keinen Standortverlauf.</p>
        </Gruppe>
        <Gruppe titel="Daten auf diesem Gerät">
          <Zeile titel="Gespeicherte Fahrten" info={geloescht !== null ? `${geloescht} Fahrten gelöscht, Erinnerungen gestoppt` : `${fahrten().length} Fahrten`}>
            {!loeschFrage ? <button className="knopf warn" onClick={() => setLoeschFrage(true)}>Alle löschen</button> : (
              <span className="fk-frage"><button className="knopf warn" onClick={async () => { const l = fahrten(); for (const f of l) await loeschen(f.id); setGeloescht(l.length); setLoeschFrage(false); }}>Ja, löschen</button>
                <button className="knopf" onClick={() => setLoeschFrage(false)}>Nein</button></span>
            )}
          </Zeile>
        </Gruppe>
        <Gruppe titel="Rechtliches">
          {instanz.datenschutz && link(instanz.datenschutz, "info", "Datenschutzerklärung")}
          {instanz.impressum && link(instanz.impressum, "info", "Impressum")}
          <button className="einst-link" onClick={() => setSeite("konto")}><UiSymbol name="person" groesse={18} /> Konto und gesicherte Daten löschen <UiSymbol name="rechts" groesse={16} /></button>
        </Gruppe>
      </>}
      {seite === "hilfe" && <>
        <Gruppe titel="Hilfe">
          {onAnleitung && <button className="einst-link" onClick={onAnleitung}><UiSymbol name="info" groesse={18} /> Kurzanleitung ansehen <UiSymbol name="rechts" groesse={16} /></button>}
          {onInstallieren && <button className="einst-link" onClick={onInstallieren}><UiSymbol name="hoch" groesse={18} /> Als App installieren <UiSymbol name="rechts" groesse={16} /></button>}
        </Gruppe>
        <Gruppe titel="Fehler und Wünsche">
          <FehlerMeldenFormular seite="Einstellungen" />
          {projekt.fehler && link(projekt.fehler, "melden", "Fehler auf GitHub melden")}
          {projekt.vorschlag && link(projekt.vorschlag, "ziel", "Verbesserung vorschlagen")}
        </Gruppe>
      </>}
      {seite === "ueber" && <Gruppe titel="Über die App">
        <div className="ueber"><Logo groesse={56} /><div><strong>Nahverkehr-Radar</strong><br /><span className="klein app-version">Version {APP_VERSION}{APP_REVISION && <> · {APP_REVISION.slice(0, 7)}</>}</span><br /><span className="klein">Fahrplan: Deutschlandfahrplan der DELFI e.V. (CC BY 4.0). Echtzeit: Verspätungen und Ausfälle an Bahnhöfen aus der Bahnhofstafel, sofern diese Instanz sie eingerichtet hat – sonst Planzeiten. Fahrzeuge auf der Karte sind aus Fahrplan und Verspätungen berechnet, keine GPS-Positionen. Fahrgastmeldungen stammen von Nutzern. Karte © OpenStreetMap-Mitwirkende.</span></div></div>
        {projekt.neu && <a className="einst-link" href={projekt.neu} target="_blank" rel="noopener"><UiSymbol name="liste" groesse={18} /> Was ist neu?</a>}
        <a className="einst-link" href={projekt.quellcode} target="_blank" rel="noopener"><UiSymbol name="route" groesse={18} /> Quellcode (AGPL-3.0)</a>
        {projekt.selbstHosten && <a className="einst-link" href={projekt.selbstHosten} target="_blank" rel="noopener"><UiSymbol name="ebenen" groesse={18} /> Selbst hosten</a>}
        {instanz.spenden && <a className="einst-link" href={instanz.spenden} target="_blank" rel="noopener"><span aria-hidden>☕</span> Projekt unterstützen</a>}
        <a className="einst-link" href="/roadmap/"><UiSymbol name="karte" groesse={18} /> Roadmap &amp; Ausblick</a>
        <a className="einst-link" href="/quellen.html"><UiSymbol name="info" groesse={18} /> Quellen und Lizenzen</a>
        {instanz.impressum && <a className="einst-link" href={instanz.impressum} target="_blank" rel="noopener"><UiSymbol name="info" groesse={18} /> Impressum</a>}
        {instanz.datenschutz && <a className="einst-link" href={instanz.datenschutz} target="_blank" rel="noopener"><UiSymbol name="info" groesse={18} /> Datenschutzerklärung</a>}
        {instanz.spenden && <p className="klein einst-hinweis">Die App ist kostenlos und ohne Werbung. Wer mag, hilft mit einer kleinen Spende beim Betrieb dieser Instanz (Server, Fahrplandaten-Updates). Freiwillig – alle Funktionen bleiben gleich.</p>}
      </Gruppe>}
      {seite === "verwaltung" && verwalten && verwaltung && <Gruppe titel="Verwaltung">{verwaltung}</Gruppe>}
    </div>
  );
}
