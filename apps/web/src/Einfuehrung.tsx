/**
 * Kurzanleitung für neue Nutzer (0020): dezentes Fenster mit kurzen Schritten und echten Bildschirmaufnahmen der App.
 * Erscheint einmal beim ersten Start (nach der Anmeldung), danach jederzeit unter Einstellungen → Kurzanleitung.
 * Videos: stumm, Schleife, playsInline (iOS), nur der sichtbare Schritt lädt.
 */
import { useEffect, useRef, useState } from "react";
import { UiSymbol } from "./symbole.tsx";

const SCHLUESSEL = "radar.einfuehrung";
const VERSION = "1";

interface Schritt { id: string; titel: string; text: string; video?: string; bild?: "homescreen" }

export const SCHRITTE: Schritt[] = [
  { id: "start", titel: "Willkommen beim Radar", text: "In der Nähe zeigt alle Abfahrten um dich herum. Tippe auf „Standort“ oder irgendwo auf die Karte – und auf eine Abfahrt, um die ganze Fahrt zu sehen.", video: "naehe" },
  { id: "route", titel: "Route planen", text: "Oben auf „Wohin?“ tippen, Ziel eingeben, Verbindung wählen. Mit „Merken“ landet sie unter Fahrten, mit „Begleiten“ führt dich die App hin.", video: "route" },
  { id: "nehmen", titel: "Einfach einsteigen", text: "Steht die Bahn schon da? Abfahrt antippen, „Diese Fahrt nehmen“ – dann nur noch das Ziel. Den Rest plant die App.", video: "nehmen" },
  { id: "begleiten", titel: "Begleitung & Karte", text: "Während der Begleitung: Knöpfe rechts für ganze Strecke oder deine Position. Haltestellen in Listen antippen – die Karte springt hin, mit Steig und Ampel zum Queren.", video: "begleiten" },
  { id: "melden", titel: "Verspätung melden", text: "Kommt nichts oder ist es voll? In der Fahrt „Beobachtung melden“ – Kategorie wählen, Minuten mit +/–, senden. Andere sehen es sofort.", video: "melden" },
  { id: "bewerten", titel: "Meldungen bewerten", text: "Gelbe Karten sind Beobachtungen anderer Fahrgäste. Mit „Stimmt“ oder „Stimmt nicht“ hilfst du allen – blaue Hinweise kommen offiziell von der Bahn.", video: "bewerten" },
  { id: "konto", titel: "Anmelden ohne Passwort", text: "Einstellungen → Konto: E-Mail eingeben, 6-stelligen Code aus der Mail eintippen. Dort kannst du auch deine Fahrten mit dem Konto sichern.", video: "anmelden" },
  { id: "app", titel: "Als App & mit Erinnerung", text: "Safari: Teilen → „Zum Home-Bildschirm“. Nur so kommen Erinnerungen zum Losgehen auch bei gesperrtem Bildschirm. Updates spielt die App selbst ein.", bild: "homescreen" },
];

export function einfuehrungGesehen(): boolean {
  try { return localStorage.getItem(SCHLUESSEL) === VERSION; } catch { return true; }
}
function merkenGesehen() { try { localStorage.setItem(SCHLUESSEL, VERSION); } catch { /* privat */ } }

function HomescreenBild() {
  // Schematische Darstellung (kein Video möglich: Safari-Bedienoberfläche)
  return (
    <svg viewBox="0 0 240 200" className="ef-bild" role="img" aria-label="In Safari auf Teilen tippen, dann Zum Home-Bildschirm">
      <rect x="20" y="10" width="200" height="180" rx="18" fill="var(--hg2)" stroke="var(--linie)" strokeWidth="2" />
      <rect x="36" y="140" width="168" height="34" rx="10" fill="var(--hg)" />
      <g transform="translate(108 145)" stroke="var(--akzent)" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2v14M7 7l5-5 5 5" /><path d="M4 12v9h16v-9" />
      </g>
      <rect x="44" y="36" width="152" height="40" rx="10" fill="var(--hg)" />
      <rect x="54" y="46" width="20" height="20" rx="5" fill="var(--akzent)" />
      <text x="84" y="61" fontSize="13" fontWeight="700" fill="var(--text)">Zum Home-Bildschirm</text>
      <rect x="44" y="84" width="152" height="40" rx="10" fill="var(--hg)" opacity="0.6" />
      <text x="84" y="109" fontSize="13" fill="var(--leise)">Lesezeichen hinzufügen</text>
      <circle cx="120" cy="157" r="16" fill="none" stroke="var(--akzent)" strokeWidth="2" className="ef-puls" />
    </svg>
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
            : <HomescreenBild />}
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
