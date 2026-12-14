/**
 * Kurzanleitung für neue Nutzer: dezentes Fenster mit kurzen Schritten und echten Bildschirmaufnahmen der App.
 * Erscheint einmal beim ersten Start (nach der Anmeldung), danach jederzeit unter Einstellungen → Kurzanleitung.
 * Videos: stumm, Schleife, playsInline (iOS), nur der sichtbare Schritt lädt.
 */
import { useEffect, useRef, useState } from "react";
import { UiSymbol } from "./symbole.tsx";

const SCHLUESSEL = "radar.einfuehrung";
const VERSION = "1";

interface Schritt { id: string; titel: string; text: string; video?: string; bild?: "homescreen" | "meinradar" }

export const SCHRITTE: Schritt[] = [
  { id: "start", titel: "Willkommen beim Radar", text: "In der Nähe zeigt alle Abfahrten um dich herum, die Fahrzeuge ziehen nach Fahrplan über die Karte. Öffne den Filter und wähle S-Bahn. Tippe auf das Haltesymbol in der Karte und dann auf Bahnhofsansicht. Über „Alle Halte“ kommst du zurück zur gefilterten Liste.", video: "naehe" },
  { id: "route", titel: "Route planen", text: "Oben auf „Wohin?“ tippen, Ziel eingeben, Verbindung wählen. Mit „Merken“ landet sie unter Fahrten, mit „Begleiten“ führt dich die App bis zum Steig.", video: "route" },
  { id: "nehmen", titel: "Einfach einsteigen", text: "Steht die Bahn schon da? Abfahrt antippen, „Diese Fahrt nehmen“ – dann nur noch das Ziel. Den Rest plant die App.", video: "nehmen" },
  { id: "begleiten", titel: "Begleitung & Karte", text: "Während der Begleitung: Knöpfe rechts für ganze Strecke oder deine Position. Haltestellen in Listen antippen – die Karte springt hin, mit Steig und Ampel zum Queren.", video: "begleiten" },
  { id: "melden", titel: "Verspätung melden", text: "Kommt nichts oder ist es voll? In der Fahrt „Beobachtung melden“ – Kategorie wählen, Minuten mit +/–, senden. Andere sehen es sofort.", video: "melden" },
  { id: "bewerten", titel: "Meldungen bewerten", text: "Gelbe Karten sind Beobachtungen anderer Fahrgäste. Mit „Stimmt“ oder „Stimmt nicht“ hilfst du allen – blaue Hinweise sind offizielle Störungsmeldungen der Verkehrsunternehmen.", video: "bewerten" },
  { id: "konto", titel: "Anmelden ohne Passwort", text: "Einstellungen → Konto: E-Mail eingeben, 6-stelligen Code aus der Mail eintippen. Mit Konto sind Fahrten, Figur und Kiez auf allen Geräten gesichert.", video: "anmelden" },
  { id: "meinradar", titel: "Mein Radar: Figur, Funken, Kiez", text: "Unter „Mein Radar“ wohnt deine Figur. Fährst du wirklich mit (GPS bestätigt), gibt es Funken – damit baust du deinen Kiez und holst Hüte im Laden. Freunde hinzufügen: gemeinsame Fahrten bringen extra Funken.", bild: "meinradar" },
  { id: "app", titel: "Als App & mit Erinnerung", text: "iPhone: Safari → Teilen → „Zum Home-Bildschirm“. Android: gleich im Anschluss mit einem Tipp installieren (oder Menü ⋮ → „App installieren“). Nur als App kommen Erinnerungen zum Losgehen auch bei gesperrtem Bildschirm. Updates spielt die App selbst ein.", bild: "homescreen" },
];

export function einfuehrungGesehen(): boolean {
  try { return localStorage.getItem(SCHLUESSEL) === VERSION; } catch { return true; }
}
function merkenGesehen() { try { localStorage.setItem(SCHLUESSEL, VERSION); } catch { /* privat */ } }

/**
 * Schritt „Als App“: animiertes Mini-Telefon mit einem an mobile Browser angelehnten Ablauf (eigene Gestaltung, kein
 * Nachbau einer echten Oberfläche): Teilen antippen → Menü → „Zum Home-Bildschirm“ → Icon erscheint. HTML statt SVG-Text,
 * damit Beschriftungen bei jeder Systemschrift umbrechen statt über Kästen zu ragen.
 */
export function HomescreenBild() {
  return (
    <div className="hs-telefon" role="img" aria-label="Im Browser auf Teilen tippen, dann „Zum Home-Bildschirm“ wählen – das Radar erscheint als App-Symbol.">
      <div className="hs-bildschirm">
        <div className="hs-browser">
          <div className="hs-adresse"><span className="hs-schloss" aria-hidden>🔒</span><span>nahverkehr-radar</span></div>
          <div className="hs-seite">
            <div className="hs-karte" />
            <div className="hs-panel"><span /><span /><span /></div>
          </div>
          <div className="hs-leiste">
            <span className="hs-pfeil">‹</span><span className="hs-pfeil">›</span>
            <span className="hs-teilen" aria-hidden><span className="hs-tipp hs-tipp1" />
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M5 11v9h14v-9" /></svg>
            </span>
            <span className="hs-pfeil">☐</span><span className="hs-pfeil">⧉</span>
          </div>
          <div className="hs-menue">
            <div className="hs-zeile">Link kopieren</div>
            <div className="hs-zeile hs-ziel"><span className="hs-plus">＋</span><span className="hs-text">Zum Home-Bildschirm</span><span className="hs-tipp hs-tipp2" /></div>
            <div className="hs-zeile">Lesezeichen</div>
          </div>
        </div>
        <div className="hs-home">
          {Array.from({ length: 7 }, (_, i) => <span key={i} className="hs-app" />)}
          <span className="hs-app hs-radar"><img src="/icon-192.png" alt="" /><em>Radar</em></span>
        </div>
      </div>
    </div>
  );
}

/** Schritt „Mein Radar“: schlichte Übersichtskacheln statt Video (Bereich kam nach den Aufnahmen hinzu). */
function MeinRadarBild() {
  const kacheln = [["✨", "Funken", "fürs Mitfahren"], ["🏘️", "Kiez", "bauen & besuchen"], ["🎩", "Hüte", "im Laden"], ["👥", "Freunde", "gemeinsam fahren"]];
  return (
    <div className="mr-bild" role="img" aria-label="Mein Radar: Funken fürs Mitfahren, Kiez bauen, Hüte im Laden, Freunde">
      <img src="/icon-192.png" alt="" className="mr-logo" />
      <div className="mr-kacheln">{kacheln.map(([z, t, u]) => <span key={t} className="mr-kachel"><span aria-hidden>{z}</span><b>{t}</b><em>{u}</em></span>)}</div>
    </div>
  );
}

export function Einfuehrung({ offen, onSchliessen }: { offen: boolean; onSchliessen: () => void }) {
  const [i, setI] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const s = SCHRITTE[i]!;
  useEffect(() => { if (offen) { setI(0); setTimeout(() => dialog.current?.focus(), 50); } }, [offen]);
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") schliessen();
      if (e.key === "ArrowRight") setI((n) => Math.min(SCHRITTE.length - 1, n + 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [offen]);
  if (!offen) return null;
  function schliessen() { merkenGesehen(); onSchliessen(); }
  const letzter = i === SCHRITTE.length - 1;
  return (
    <div className="ef-hintergrund" onClick={(e) => { if (e.target === e.currentTarget) schliessen(); }}>
      <div className="ef-fenster" role="dialog" aria-modal="true" aria-labelledby="ef-titel" tabIndex={-1} ref={dialog} data-nicht-neuladen>
        <div className="ef-kopf">
          <span className="ef-zaehler">Kurzanleitung · {i + 1}/{SCHRITTE.length}</span>
          <button className="ef-zu" onClick={schliessen} aria-label="Kurzanleitung schließen"><UiSymbol name="schliessen" groesse={20} /></button>
        </div>
        <div className="ef-medium">
          {s.video
            ? (
              <video key={s.video} poster={`/anleitung/${s.video}.jpg`} autoPlay muted loop playsInline preload="auto" aria-label={`Bildschirmaufnahme: ${s.titel}`}>
                <source src={`/anleitung/${s.video}.mp4`} type="video/mp4" />
                <source src={`/anleitung/${s.video}.webm`} type="video/webm" />
              </video>
            )
            : s.bild === "meinradar" ? <MeinRadarBild /> : <HomescreenBild />}
        </div>
        <h2 id="ef-titel">{s.titel}</h2>
        <p className="ef-text">{s.text}</p>
        <div className="ef-punkte" role="tablist" aria-label="Schritte">
          {SCHRITTE.map((x, k) => (
            <button key={x.id} role="tab" aria-selected={k === i} aria-label={`Schritt ${k + 1}: ${x.titel}`} className={k === i ? "aktiv" : ""} onClick={() => setI(k)} />
          ))}
        </div>
        <div className="ef-knoepfe">
          {i > 0 ? <button className="knopf" onClick={() => setI(i - 1)}>Zurück</button> : <button className="knopf" onClick={schliessen}>Überspringen</button>}
          <button className="primaer" onClick={() => (letzter ? schliessen() : setI(i + 1))}>{letzter ? "Los geht’s" : "Weiter"}</button>
        </div>
      </div>
    </div>
  );
}
