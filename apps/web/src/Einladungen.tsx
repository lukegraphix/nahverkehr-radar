/**
 * Einladungen zu gemeinsamen Fahrten: Dialog beim Öffnen der App, Karten unter „Fahrten“ und „Freunde“,
 * Hinweis bei gleicher selbst angelegter Fahrt und Meldung „begleitet gerade“ an den Freund.
 * Die Fahrt landet erst in „Meine Fahrten“, wenn sie angenommen wird.
 */
import { useEffect, useRef, useState } from "react";
import type { Reise } from "@radar/contracts";
import { einladungPushAn, einladungPushAus, geteilteFahrtAktiv, geteilteFahrtAntwort, standortFreigeben, type GeteilteFahrt } from "./api.ts";
import { pushAboHolen, pushMoeglich } from "./push.ts";
import { fahrten, abonnieren as fahrtenAbonnieren, merken as fahrtMerken } from "./fahrten.ts";
import { freundeAktualisieren, useFreunde } from "./freunde.ts";
import { uhrzeit } from "./format.ts";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { UiSymbol } from "./symbole.tsx";

/** Gleiche Fahrt = gleiche Fahrzeuge (fahrtId) mit gleichem Ein- und Ausstieg, in gleicher Reihenfolge. */
export function reiseSchluessel(r: Reise): string {
  return r.abschnitte.flatMap((a) => (a.art === "fahrt" ? [`${a.fahrtId}|${a.einstieg.haltId}|${a.ausstieg.haltId}`] : [])).join(">");
}
const gleich = (a: Reise, b: Reise) => { const k = reiseSchluessel(a); return k !== "" && k === reiseSchluessel(b); };

export const startName = (r: Reise) => { const a = r.abschnitte[0]; return a ? (a.art === "fuss" ? a.von.name : a.einstieg.name) : "Start"; };
export const zielName = (r: Reise) => { const a = r.abschnitte.at(-1); return a ? (a.art === "fuss" ? a.nach.name : a.ausstieg.name) : "Ziel"; };

/** Geteilte Fahrten zu einer Reise (beide Richtungen) – für „Geteilt mit …“ an der Fahrt. */
export function geteiltZu(alle: GeteilteFahrt[], r: Reise): GeteilteFahrt[] {
  return alle.filter((g) => gleich(g.reise as Reise, r));
}
/** Offene Einladungen an mich (noch nicht angenommen, Fahrt nicht vorbei). */
export const offeneEinladungen = (alle: GeteilteFahrt[]) => alle.filter((g) => g.richtung === "an_mich" && !g.angenommen && Date.parse(g.ende) > Date.now());

/** Kurzer Status einer geteilten Fahrt, z. B. „Geteilt mit Mia · begleitet gerade“. */
export function GeteiltHinweis({ eintraege }: { eintraege: GeteilteFahrt[] }) {
  if (!eintraege.length) return null;
  return <>{eintraege.map((g) => (
    <span key={g.id} className={`fk-badge ${g.freundAktiv ? "gruen" : "blau"}`}>
      👥 {g.richtung === "an_mich" ? (g.angenommen ? `Von ${g.spitzname}` : `Einladung von ${g.spitzname} offen`) : `Geteilt mit ${g.spitzname}`}
      {g.richtung === "von_mir" && !g.angenommen ? " · Einladung offen" : g.freundAktiv ? ` · ${g.spitzname} begleitet gerade` : ` · ${g.spitzname} begleitet noch nicht`}
    </span>
  ))}</>;
}

function Kette({ r }: { r: Reise }) {
  return <span className="reise-kette">{r.abschnitte.map((a, i) => a.art === "fahrt" ? <LinienMarke key={i} vm={a.verkehrsmittel} linie={a.linie} /> : null)}</span>;
}

// ---------- Mitteilungen für Einladungen: eigene Einwilligung je Gerät ----------
const PUSH = "radar.einladungen.push";
export const einladungPushAktiv = () => { try { return localStorage.getItem(PUSH) === "1"; } catch { return false; } };
/** Aus: nur die Eintragung beim Konto löschen – das Push-Abo selbst bleibt (Losgeh-Erinnerungen nutzen es auch). */
export async function einladungPushGeraetAus(): Promise<void> {
  if (!einladungPushAktiv()) return;
  try { localStorage.removeItem(PUSH); } catch { /* privat */ }
  const abo = pushMoeglich() ? await (await navigator.serviceWorker.ready).pushManager.getSubscription() : null;
  if (abo) await einladungPushAus(abo.endpoint);
}
/** Beim Start: Abo neu eintragen, falls der Push-Dienst das Ziel geändert hat (iOS tut das gelegentlich). */
async function einladungPushAuffrischen() {
  if (!einladungPushAktiv()) return;
  const abo = await pushAboHolen(false).catch(() => null);
  if (abo && !("grund" in abo)) await einladungPushAn(abo).catch(() => {});
}

export function EinladungPushSchalter() {
  const [an, setAn] = useState(einladungPushAktiv);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const umschalten = async (neu: boolean) => {
    setLaeuft(true); setHinweis(null);
    try {
      if (neu) {
        const abo = await pushAboHolen(true);
        if ("grund" in abo) { setHinweis(abo.grund); return; }
        await einladungPushAn(abo);
        try { localStorage.setItem(PUSH, "1"); } catch { /* privat */ }
        setAn(true);
      } else { await einladungPushGeraetAus(); setAn(false); }
    } catch (e) { setHinweis((e as Error).message); } finally { setLaeuft(false); }
  };
  return (
    <div className="einladung-push">
      <label className="klein"><input type="checkbox" checked={an} disabled={laeuft} onChange={(e) => void umschalten(e.target.checked)} /> Mitteilung bei neuen Einladungen auf diesem Gerät – auch wenn die App geschlossen ist</label>
      <span className="klein ep-info">Der Sperrbildschirm zeigt nur „Du hast eine Einladung zu einer gemeinsamen Fahrt“ – ohne Namen, Linie oder Ziel. Unabhängig von Standortfreigabe und Erinnerungen.</span>
      {hinweis && <span className="klein warn" role="status">{hinweis}</span>}
    </div>
  );
}

const GESEHEN = "radar.einladungen.gesehen";
const gesehen = (): string[] => { try { return JSON.parse(localStorage.getItem(GESEHEN) ?? "[]") as string[]; } catch { return []; } };
const alsGesehen = (id: string) => { try { localStorage.setItem(GESEHEN, JSON.stringify([...gesehen().filter((x) => x !== id), id].slice(-50))); } catch { /* privat */ } };

/** Einladung mit Annehmen/Ablehnen. Liegt die gleiche Fahrt schon in „Meine Fahrten“, wird sie nicht doppelt angelegt. */
export function EinladungKarte({ g, onMeldung }: { g: GeteilteFahrt; onMeldung?: (text: string, gut: boolean) => void }) {
  const r = g.reise as Reise;
  const [laeuft, setLaeuft] = useState(false);
  const schon = fahrten().some((f) => gleich(f.reise, r));
  const tun = async (annehmen: boolean, teilen = false) => {
    setLaeuft(true);
    try {
      alsGesehen(g.id); alsGesehen(`${g.id}:gleich`); // kein Hinweis „gleiche Fahrt“ durch das eigene Annehmen
      if (annehmen && !schon) fahrtMerken(r, null);
      await geteilteFahrtAntwort(g.id, annehmen);
      if (teilen) await standortFreigeben(g.von, "bis", r.ende);
      onMeldung?.(annehmen ? `Angenommen – die Fahrt steht in „Meine Fahrten“${teilen ? ", dein Standort ist bis Fahrtende freigegeben" : ""}. Dort kannst du sie begleiten.` : "Einladung abgelehnt.", true);
      await freundeAktualisieren();
    } catch (e) { onMeldung?.((e as Error).message, false); } finally { setLaeuft(false); }
  };
  return (
    <div className="fr-karte einladung-karte">
      <span className="fr-symbol" aria-hidden>👥</span>
      <span>
        <strong>{g.spitzname}</strong> lädt dich ein: {startName(r)} → {zielName(r)}
        <span className="klein"> · {uhrzeit(r.start)}–{uhrzeit(r.ende)}</span> <Kette r={r} />
        <span className="klein ek-status">{g.freundAktiv ? `${g.spitzname} begleitet die Fahrt gerade.` : `${g.spitzname} begleitet sie noch nicht.`}{schon ? " Die gleiche Fahrt steht schon in deinen Fahrten." : ""}</span>
      </span>
      <span className="fr-knoepfe">
        <button className="primaer" disabled={laeuft} onClick={() => void tun(true, true)}>Mitfahren + Standort teilen</button>
        <button className="knopf" disabled={laeuft} onClick={() => void tun(true)}>Nur mitfahren</button>
        <button className="knopf" disabled={laeuft} onClick={() => void tun(false)}>Nein danke</button>
      </span>
    </div>
  );
}

/**
 * Global in der App: zeigt neue Einladungen als Dialog (einmal je Einladung) bzw. den Hinweis, dass ein Freund die
 * gerade selbst angelegte Fahrt schon geteilt hat. Meldet außerdem „begleite gerade“ für geteilte Fahrten.
 */
export function EinladungDialog({ begleitung, onZuFahrten }: { begleitung: Reise | null; onZuFahrten: () => void }) {
  const fr = useFreunde();
  const [eigene, setEigene] = useState(fahrten);
  useEffect(() => fahrtenAbonnieren(() => setEigene(fahrten())), []);
  const [zu, setZu] = useState(0);
  useEffect(() => { void einladungPushAuffrischen(); }, []);
  const offen = offeneEinladungen(fr.fahrten);
  const gs = gesehen();
  // Gleiche Fahrt schon selbst angelegt -> eigener Hinweis; sonst normale Einladung
  const doppelt = offen.find((g) => !gs.includes(`${g.id}:gleich`) && eigene.some((f) => gleich(f.reise, g.reise as Reise)));
  const neu = doppelt ?? offen.find((g) => !gs.includes(g.id));
  void zu;

  // „Begleite gerade“ an geteilten Fahrten (eigene oder angenommene) – beim Start setzen, beim Ende zurücknehmen
  const gemeldet = useRef(new Set<string>());
  useEffect(() => {
    const soll = new Set(begleitung ? geteiltZu(fr.fahrten, begleitung).filter((g) => g.richtung === "von_mir" || g.angenommen).map((g) => g.id) : []);
    for (const id of soll) if (!gemeldet.current.has(id)) { gemeldet.current.add(id); void geteilteFahrtAktiv(id, true).catch(() => gemeldet.current.delete(id)); }
    for (const id of [...gemeldet.current]) if (!soll.has(id)) { gemeldet.current.delete(id); void geteilteFahrtAktiv(id, false).catch(() => {}); }
  }, [begleitung?.id, fr.fahrten]);

  if (!neu) return null;
  const r = neu.reise as Reise;
  const schliessen = (fahrtenZeigen: boolean) => { alsGesehen(neu.id); if (doppelt) alsGesehen(`${neu.id}:gleich`); setZu((n) => n + 1); if (fahrtenZeigen) onZuFahrten(); };
  return (
    <div className="ef-hintergrund" onClick={(e) => { if (e.target === e.currentTarget) schliessen(false); }}>
      <div className="ef-fenster einladung-fenster" role="dialog" aria-modal="true" aria-labelledby="ek-titel">
        <div className="ef-kopf">
          <span className="ef-zaehler">Gemeinsam fahren</span>
          <button className="ef-zu" onClick={() => schliessen(false)} aria-label="Schließen"><UiSymbol name="schliessen" groesse={20} /></button>
        </div>
        <h2 id="ek-titel">{doppelt ? `${neu.spitzname} hat die gleiche Fahrt schon angelegt` : `${neu.spitzname} lädt dich zu einer Fahrt ein`}</h2>
        <p className="ef-text">
          {doppelt ? <>{neu.spitzname} hat genau diese Fahrt bereits angelegt und dir eine Einladung geschickt. Du findest sie unter <strong>Fahrten</strong> und kannst sie dort annehmen.</>
            : <>Du kannst die Einladung unter <strong>Fahrten</strong> annehmen. Erst dann wird die Fahrt bei dir angelegt.</>}
        </p>
        <p className="ef-text"><strong>{startName(r)} → {zielName(r)}</strong><br /><span className="klein">{uhrzeit(r.start)}–{uhrzeit(r.ende)} </span><Kette r={r} /></p>
        <p className="klein">{neu.freundAktiv ? `${neu.spitzname} begleitet die Fahrt gerade.` : `${neu.spitzname} begleitet die Fahrt noch nicht.`}</p>
        {!einladungPushAktiv() && pushMoeglich() && <EinladungPushSchalter />}
        <button className="primaer" onClick={() => schliessen(true)}>Zu Fahrten</button>
        <button className="knopf" onClick={() => schliessen(false)}>Später</button>
      </div>
    </div>
  );
}
