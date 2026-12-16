/**
 * Einladung zur App-Installation. Erscheint nach der Kurzanleitung, bei späteren Starts erneut (bis installiert)
 * und wenn der Standort im Browser nicht klappt – dann zuerst mit Hilfe zur Standortfreigabe.
 * Android/Chrome: „Ja, installieren“ öffnet den Systemdialog. iPhone: Webseiten dürfen nicht selbst installieren –
 * das Fenster zeigt die Handgriffe.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { UiSymbol } from "./symbole.tsx";
import { HomescreenBild } from "./Einfuehrung.tsx";
import {
  abonnieren, alsInstalliertMerken, browser, direktInstallierbar, installieren, laeuftAlsApp, plattform, sitzungGefragtMerken, spaeterMerken,
  vermutlichInstalliert, type Anlass,
} from "./appInstallation.ts";

export type GpsFehler = "verweigert" | "nicht-verfuegbar" | null;

export function useInstallStand() {
  const direkt = useSyncExternalStore(abonnieren, direktInstallierbar);
  const installiert = useSyncExternalStore(abonnieren, vermutlichInstalliert);
  return { direkt, installiert, alsApp: laeuftAlsApp(), plattform: plattform() };
}

function StandortHilfe({ fehler, ios, alsApp }: { fehler: Exclude<GpsFehler, null>; ios: boolean; alsApp: boolean }) {
  if (fehler === "nicht-verfuegbar") {
    return (
      <ol className="ai-schritte">
        <li>Ortung am Handy einschalten ({ios ? "Einstellungen → Datenschutz & Sicherheit → Ortungsdienste" : "Schnelleinstellungen → Standort"}).</li>
        <li>Kurz warten, im Freien klappt es schneller – dann „Nochmal versuchen“.</li>
      </ol>
    );
  }
  return ios ? (
    <ol className="ai-schritte">
      <li>Einstellungen → Datenschutz & Sicherheit → Ortungsdienste: <b>an</b>.</li>
      <li>Darunter „Safari-Websites“ → <b>Beim Verwenden der App</b>.</li>
      {alsApp ? <>
        <li>Einstellungen → Apps → Safari → Standort: <b>Erlauben</b> (bei „Fragen“ zeigt iOS in der App oft keinen Dialog).</li>
        <li>Radar schließen und neu öffnen.</li>
      </> : <li>In Safari links in der Adresszeile ⓘ/„aA“ → Website-Einstellungen → Standort: <b>Erlauben</b>.</li>}
    </ol>
  ) : (
    <ol className="ai-schritte">
      <li>{alsApp ? "Radar-Symbol lange drücken → App-Info → Berechtigungen → Standort" : "Links neben der Adresse auf das Einstellungs-Symbol tippen → Berechtigungen → Standort"}: <b>Zulassen</b>.</li>
      <li>Am Handy muss „Standort“ in den Schnelleinstellungen an sein.</li>
    </ol>
  );
}

export function AppInstallieren({ anlass, gpsFehler, gpsWartet, onSchliessen, onNochmal }: {
  anlass: Anlass | null; gpsFehler?: GpsFehler; gpsWartet?: boolean; onSchliessen: () => void; onNochmal?: () => void;
}) {
  const st = useInstallStand();
  const [antwort, setAntwort] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const offen = anlass !== null;
  useEffect(() => { if (offen) { setAntwort(null); sitzungGefragtMerken(); setTimeout(() => dialog.current?.focus(), 50); } }, [offen, anlass]);
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => { if (e.key === "Escape") spaeter(); };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [offen]);
  if (!offen) return null;
  function spaeter() { if (!laeuftAlsApp()) spaeterMerken(); onSchliessen(); }
  const ios = st.plattform === "ios";
  // Ortung läuft noch ohne Rückmeldung: Hilfe zur Freigabe zeigen, aber nicht als Ablehnung benennen
  const hilfe: Exclude<GpsFehler, null> | null = anlass !== "gps" ? null : gpsFehler ?? (gpsWartet ? "verweigert" : null);
  const gps = hilfe !== null;
  const installTeil = !st.alsApp;
  const titel = gps ? (gpsFehler === "verweigert" ? "Standort nicht freigegeben" : gpsFehler ? "Standort nicht gefunden" : "Noch kein Standort") : "Radar als App installieren?";

  async function ja() {
    const r = await installieren();
    if (r === "installiert") setAntwort("Fertig! Das Radar liegt jetzt auf deinem Startbildschirm – am besten ab jetzt von dort öffnen.");
    else if (r === "abgelehnt") setAntwort("Kein Problem – du findest das jederzeit unter Einstellungen → „Als App installieren“.");
    else setAntwort("Der Browser bietet das gerade nicht an. Im Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.");
  }

  return (
    <div className="ef-hintergrund" onClick={(e) => { if (e.target === e.currentTarget) spaeter(); }}>
      <div className="ef-fenster ai-fenster" role="dialog" aria-modal="true" aria-labelledby="ai-titel" tabIndex={-1} ref={dialog} data-nicht-neuladen>
        <div className="ef-kopf">
          <span className="ef-zaehler">{gps ? "Standort" : "Tipp für den Start"}</span>
          <button className="ef-zu" onClick={spaeter} aria-label="Schließen"><UiSymbol name="schliessen" groesse={20} /></button>
        </div>
        <h2 id="ai-titel">{titel}</h2>

        {gps && <>
          <p className="ef-text">Ohne Standort tippst du einfach auf die Karte – das Radar funktioniert trotzdem. Für „In der Nähe“ und die Begleitung so freigeben:</p>
          <StandortHilfe fehler={hilfe!} ios={ios} alsApp={st.alsApp} />
          <p className="klein">Freigabe gerade geändert? Dann Radar neu laden – manche Browser (z. B. Safari auf dem iPhone) fragen erst danach wieder.{ios && st.alsApp ? " Hilft das nicht: Radar ganz schließen und neu öffnen." : ""}</p>
        </>}

        {installTeil && antwort === null && <>
          {gps && <h3 className="ai-zwischen">{st.installiert ? "Schon installiert? Dann von dort öffnen" : "Noch besser: als App"}</h3>}
          {!gps && (
            <p className="ef-text">{st.plattform === "desktop"
              ? "Als App startet das Radar im eigenen Fenster aus Startmenü, Taskleiste oder Dock – ohne Browserleiste, mit Erinnerungen zum Losgehen."
              : "Vom Startbildschirm startet das Radar wie eine normale App – ohne Browserleiste, mit Erinnerungen zum Losgehen auch bei gesperrtem Bildschirm, und es fragt sauber nach dem Standort."}</p>
          )}
          {st.direkt ? null : ios ? (
            <>
              <div className="ai-bild"><HomescreenBild /></div>
              <ol className="ai-schritte">
                <li>In Safari unten auf <b>Teilen</b> <span className="ai-symbol" aria-hidden>⬆︎</span> tippen (neueres iOS: erst auf „…“).</li>
                <li><b>„Zum Home-Bildschirm“</b> wählen, dann <b>„Hinzufügen“</b>.</li>
                <li>Radar vom Home-Bildschirm öffnen – falls nötig dort einmal anmelden (das iPhone trennt App und Safari).</li>
              </ol>
              <p className="klein">Link in WhatsApp, Instagram o. Ä. geöffnet? Erst „In Safari öffnen“.</p>
            </>
          ) : st.plattform === "android" ? (
            <ol className="ai-schritte">
              <li>Oben rechts im Browser auf das Menü <b>⋮</b> tippen.</li>
              <li><b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b> wählen.</li>
            </ol>
          ) : browser() === "safari" ? (
            <ol className="ai-schritte"><li>In der Menüleiste <b>Ablage → „Zum Dock hinzufügen“</b> wählen.</li><li>Radar startet dann aus dem Dock wie ein Programm.</li></ol>
          ) : browser() === "edge" ? (
            <ol className="ai-schritte"><li>Rechts in der Adressleiste auf das Symbol <b>„App verfügbar“</b> klicken</li><li>oder Menü <b>⋯ → Apps → „Diese Website als App installieren“</b>.</li></ol>
          ) : browser() === "chrome" ? (
            <ol className="ai-schritte"><li>Rechts in der Adressleiste auf das Symbol <b>„Installieren“</b> (Bildschirm mit Pfeil) klicken</li><li>oder Menü <b>⋮ → „Streamen, speichern und teilen“ → „Seite als App installieren“</b>.</li></ol>
          ) : (
            <p className="klein">Im Browsermenü „Installieren“ bzw. „Zum Startbildschirm hinzufügen“ wählen.</p>
          )}
        </>}
        {antwort && <p className="hinweis info" role="status">{antwort}</p>}

        <div className="ai-knoepfe">
          {gps && <button className="knopf" onClick={() => location.reload()}>Neu laden</button>}
          {gps && onNochmal && !gpsWartet && <button className="knopf" onClick={() => { onSchliessen(); onNochmal(); }}>Nochmal versuchen</button>}
          {installTeil && antwort === null && st.direkt && <button className="primaer" onClick={() => void ja()}>Ja, installieren</button>}
          {installTeil && antwort === null && !st.direkt && !st.installiert && (
            <button className="knopf" onClick={() => { alsInstalliertMerken(); onSchliessen(); }}>Habe ich schon</button>
          )}
          <button className={antwort || !installTeil ? "primaer" : "knopf"} onClick={antwort ? onSchliessen : spaeter}>{antwort ? "OK" : installTeil ? "Später" : "OK"}</button>
        </div>
      </div>
    </div>
  );
}
