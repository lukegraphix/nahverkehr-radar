import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Component, type ReactNode } from "react";
import { App } from "./App.tsx";
import "./styles.css";
import { themaAnwenden } from "./einstellungen.ts";
import { syncStarten } from "./fahrtenSync.ts";
import { spielSyncStarten } from "./spielSync.ts";
import { geoUmhuellen, saisonSimulationAnwenden } from "./testmodus.ts";
import { saisonSimulieren, type SaisonId } from "./wirtschaft.ts";
import { spielAbonnieren, spielstand } from "./spiel.ts";
import { fundStufe } from "./kiez.ts";
import { auraSetzen } from "./figur.ts";
import { kiezBesuchStarten } from "./kiezBesuch.ts";

themaAnwenden();
saisonSimulationAnwenden((s) => saisonSimulieren(s as SaisonId[] | null));
syncStarten();
spielSyncStarten();
geoUmhuellen();
// Lichtschein um den Hut = Stufe der Funkenantenne
auraSetzen(fundStufe(spielstand().gekauft));
spielAbonnieren(() => auraSetzen(fundStufe(spielstand().gekauft)));
kiezBesuchStarten();

/** Letzte Sicherung (0050): ein Fehler beim Zeichnen zeigt eine verständliche Seite statt einer leeren Fläche. */
class Fehlerfaenger extends Component<{ children: ReactNode }, { fehler: Error | null }> {
  override state = { fehler: null as Error | null };
  static getDerivedStateFromError(fehler: Error) { return { fehler }; }
  override render() {
    if (!this.state.fehler) return this.props.children;
    return (
      <div className="anmelde-seite"><div className="anmelde-box">
        <h1>Nahverkehr-Radar</h1>
        <p className="hinweis fehler">Beim Anzeigen ist ein Fehler aufgetreten. Bitte neu laden – hilft das nicht, melde ihn gern über „Fehler melden“ in den Einstellungen.</p>
        <p className="klein">{this.state.fehler.message.slice(0, 200)}</p>
        <button className="primaer" onClick={() => location.reload()}>Neu laden</button>
      </div></div>
    );
  }
}
createRoot(document.getElementById("root")!).render(<StrictMode><Fehlerfaenger><App /></Fehlerfaenger></StrictMode>);

// Service Worker nur für die App-Shell; API-Antworten, Kacheln und Standortdaten werden nicht gecacht.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => { void navigator.serviceWorker.register("/sw.js"); });
  // Neue Version übernommen -> einmal neu laden, damit Logo und App sofort aktuell sind
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!neuGeladen && navigator.serviceWorker.controller) { neuGeladen = true; location.reload(); } });
}
