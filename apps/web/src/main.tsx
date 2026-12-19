import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Component, type ReactNode } from "react";
import { App } from "./App.tsx";
import { begleitungLaeuft } from "./version.ts";
import "./styles.css";
import { themaAnwenden } from "./einstellungen.ts";
import { syncStarten } from "./fahrtenSync.ts";
import { spielSyncStarten } from "./spielSync.ts";
import { geoUmhuellen, saisonSimulationAnwenden } from "./testmodus.ts";
import { saisonSimulieren, type SaisonId } from "./wirtschaft.ts";
import { spielAbonnieren, spielstand } from "./spiel.ts";
import { fundPunkte } from "./kieze.ts";
import { auraSetzen } from "./figur.ts";
import { kiezBesuchStarten } from "./kiezBesuch.ts";
import { kontoBindungStarten } from "./kontoBindung.ts";
import { extrasStarten } from "./extras.ts";
import { kollektionenStarten } from "./kollektionenSpiel.ts";
import { spitznameStarten } from "./spitzname.ts";
import { installationBeobachten } from "./appInstallation.ts";

/** Jeden Startschritt einzeln absichern: ein defekter lokaler Datensatz darf den Start nicht verhindern. */
const sicher = (name: string, f: () => void) => { try { f(); } catch (e) { console.error(`Start: ${name} fehlgeschlagen`, e); } };
sicher("thema", themaAnwenden);
// beforeinstallprompt kommt nur einmal und früh – sofort abfangen
sicher("installation", installationBeobachten);
// Vor den Sicherungen: Kontowechsel auf demselben Gerät erkennen (Sicherheitsprüfung 2026-12-09)
sicher("kontobindung", kontoBindungStarten);
sicher("saison", () => saisonSimulationAnwenden((s) => saisonSimulieren(s as SaisonId[] | null)));
sicher("fahrtenSync", syncStarten);
sicher("spielSync", spielSyncStarten);
sicher("geo", geoUmhuellen);
// Lichtschein um den Hut = Stufe der Funkenantenne
// Rucksack mit Antenne: kommt einmalig mit dem ersten Turm, die Antenne wächst mit der Fundstärke aller Türme
sicher("aura", () => { const st = () => Math.floor(fundPunkte(spielstand().gekauft)); auraSetzen(st()); spielAbonnieren(() => auraSetzen(st())); });
sicher("kiezBesuch", kiezBesuchStarten);
sicher("extras", extrasStarten);
sicher("kollektionen", kollektionenStarten);
sicher("spitzname", spitznameStarten);

/** Letzte Sicherung: ein Fehler beim Zeichnen zeigt eine verständliche Seite statt einer leeren Fläche. */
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
(window as unknown as { __radarGestartet?: boolean }).__radarGestartet = true; // Startwächter (public/startwaechter.js) still

// Service Worker nur für die App-Shell; API-Antworten, Kacheln und Standortdaten werden nicht gecacht.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then((r) => {
      // Offline-Shell mit den aktuell geladenen Bundles füllen (der Service Worker lädt online nichts selbst)
      const dateien = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src], link[rel=stylesheet][href], link[rel=modulepreload][href]")]
        .map((e) => new URL((e as HTMLScriptElement).src || (e as HTMLLinkElement).href, location.href)).filter((u) => u.origin === location.origin).map((u) => u.pathname);
      // „neu“: diese Seite läuft mit der aktiven Shell – ältere Shells dürfen jetzt weg (nicht während einer Begleitung)
      r.active?.postMessage({ art: "shell", dateien, neu: !begleitungLaeuft() });
    }).catch(() => { /* ohne Service Worker läuft die App normal, nur nicht offline */ });
  });
  // Neue Version übernommen -> einmal neu laden, damit Logo und App sofort aktuell sind
  let neuGeladen = false;
  // – nie während einer Begleitung; dann lädt die App nach der Fahrt (version.ts)
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!neuGeladen && navigator.serviceWorker.controller && !begleitungLaeuft()) { neuGeladen = true; location.reload(); } });
}
