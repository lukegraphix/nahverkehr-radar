/**
 * Neues Gerät (0043): Nach dem Anmelden einmal fragen, ob Fahrten und Fortschritt aus dem Konto übernommen werden.
 * Die beiden Sicherungen bleiben Opt-in je Gerät – die Frage spart nur den Weg in die Einstellungen.
 * Erscheint nur, wenn im Konto wirklich etwas liegt und auf diesem Gerät noch eine Sicherung aus ist.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { kontoFahrten, kontoSpiel } from "./api.ts";
import { einstellungen, setzen as einstellungSetzen } from "./einstellungen.ts";
import { abgleichen } from "./fahrtenSync.ts";
import { useKonto } from "./konto.ts";
import { spielAbgleichen } from "./spielSync.ts";
import { testFlag } from "./testmodus.ts";

const GEFRAGT = "radar.kontoUebernehmen.gefragt";
const schonGefragt = (id: string) => { try { return localStorage.getItem(GEFRAGT) === id; } catch { return true; } };
const merken = (id: string) => { try { localStorage.setItem(GEFRAGT, id); } catch { /* privat */ } };

export function KontoUebernehmen() {
  const { stand } = useKonto();
  const kontoId = stand?.angemeldet ? stand.konto?.email ?? null : null; // nur als Merker auf diesem Gerät
  const [frage, setFrage] = useState<{ fahrten: boolean; spiel: boolean } | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    if (!kontoId || testFlag() || schonGefragt(kontoId)) return;
    const e = einstellungen();
    if (e.fahrtenSync && e.spielSync) return;
    let weg = false;
    void (async () => {
      const [f, s] = await Promise.all([
        e.fahrtenSync ? Promise.resolve(false) : kontoFahrten().then((r) => r.fahrten.length > 0).catch(() => false),
        e.spielSync ? Promise.resolve(false) : kontoSpiel().then((r) => r.daten !== null).catch(() => false),
      ]);
      if (!weg && (f || s)) setFrage({ fahrten: f, spiel: s });
    })();
    return () => { weg = true; };
  }, [kontoId]);

  if (!frage || !kontoId) return null;
  const was = [frage.fahrten && "Meine Fahrten", frage.spiel && "Funken, Kiez, Figur und Heimathalte"].filter(Boolean).join(" sowie ");
  const schliessen = () => { merken(kontoId); setFrage(null); };
  const uebernehmen = async () => {
    setLaeuft(true);
    if (frage.fahrten) { einstellungSetzen({ fahrtenSync: true }); await abgleichen(); }
    if (frage.spiel) { einstellungSetzen({ spielSync: true }); await spielAbgleichen(); }
    setLaeuft(false); schliessen();
  };
  return createPortal(
    <div className="modal-hg" role="dialog" aria-modal="true" aria-labelledby="ku-titel" data-nicht-neuladen>
      <div className="modal">
        <strong id="ku-titel">Daten aus deinem Konto übernehmen?</strong>
        <p>In deinem Konto ist gesichert: {was}. Übernehmen schaltet auf diesem Gerät die Konto-Sicherung ein; Änderungen gleichen sich dann zwischen deinen Geräten ab. Heimathalte zu übernehmen zählt nicht als Änderung.</p>
        <p className="klein">Jederzeit änderbar unter Einstellungen → Konto.</p>
        <div className="ku-knoepfe">
          <button className="knopf haupt" onClick={() => void uebernehmen()} disabled={laeuft}>{laeuft ? "Wird übernommen …" : "Übernehmen"}</button>
          <button className="knopf" onClick={schliessen} disabled={laeuft}>Nicht jetzt</button>
        </div>
      </div>
    </div>, document.body);
}
