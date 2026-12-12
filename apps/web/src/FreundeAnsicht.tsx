/**
 * „Freunde“ in Mein Radar (0039): hinzufügen per Einmal-Code, Partner, Standort teilen (nur beidseitig sichtbar),
 * gemeinsam fahren (geteilte Verbindungen). Datenschutz in einfachen Worten direkt in der Ansicht.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Reise } from "@radar/contracts";
import {
  freundCode, freundEinloesen, freundEntfernen, freundKiez, freundProfilSetzen, geteilteFahrtAntwort, partnerBeenden, partnerVorschlagen, standortFreigeben,
  type Freigabe, type FreundEintrag,
} from "./api.ts";
import { bereinigen, figurSvg, useAussehen } from "./figur.ts";
import { beidseitig, freundeAktualisieren, useFreunde } from "./freunde.ts";
import { merken as fahrtMerken } from "./fahrten.ts";
import { kartenZeigen } from "./kartenfokus.ts";
import { uhrzeit } from "./format.ts";
import { useKonto } from "./konto.ts";
import { UiSymbol } from "./symbole.tsx";
import { MehrListe } from "./MehrAnzeigen.tsx";
import { SOZIAL } from "./spiel.ts";
import { szeneAusTeilen } from "./kiez.ts";
import { saisonsAm } from "./wirtschaft.ts";

const FREIGABEN: { id: Freigabe; name: string }[] = [
  { id: "aus", name: "Nicht teilen" }, { id: "1h", name: "1 Stunde" }, { id: "3h", name: "3 Stunden" }, { id: "heute", name: "Bis heute Abend" }, { id: "dauerhaft", name: "Bis ich es beende" },
];

function FreundKopf({ figur }: { figur: unknown }) {
  const svg = figurSvg({ ...bereinigen(figur), begleiter: null, umhang: null }, 40, "vorne", 0)
    .replace(/^<svg[^>]*>/, '<svg viewBox="7 -3 34 34" width="40" height="40" aria-hidden="true">')
    .replace(/id="([^"]+)"/g, 'id="$1-fr"').replace(/url\(#([^)]+)\)/g, "url(#$1-fr)");
  return <span className="fr-kopf" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Profil eines Freundes (0068): Figur mit Drehknöpfen, Kiez nur lesend. Einkaufen gibt es weiter nur vor Ort. */
const DREHUNG = ["vorne", "rechts", "hinten", "links"] as const;
function FreundProfil({ f, onZu }: { f: FreundEintrag; onZu: () => void }) {
  const [dreh, setDreh] = useState(0);
  const [kiez, setKiez] = useState<{ szene: string; halt: string } | null>(null);
  const [lade, setLade] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const blick = DREHUNG[dreh]!;
  const ansicht = blick === "vorne" ? "vorne" : blick === "hinten" ? "hinten" : "seite";
  const svg = figurSvg(bereinigen(f.figur), 120, ansicht, 0).replace(/id="([^"]+)"/g, 'id="$1-fp"').replace(/url\(#([^)]+)\)/g, "url(#$1-fp)");
  const kiezLaden = async () => {
    setLade(true); setFehler(null);
    try {
      const r = await freundKiez(f.id);
      const std = new Date().getHours();
      setKiez({ szene: szeneAusTeilen(r.teile, std >= 18 || std < 7, saisonsAm(new Date())), halt: r.haltName });
    } catch (e) { setFehler((e as Error).message); } finally { setLade(false); }
  };
  return createPortal(
    <div className="modal-hg" role="dialog" aria-modal="true" aria-labelledby="fp-titel" onClick={onZu}>
      <div className="modal fr-profil" onClick={(e) => e.stopPropagation()}>
        <div className="kb-kopf"><strong id="fp-titel">{f.spitzname}{f.beziehung === "partner" ? " ❤️" : ""}</strong>
          <button className="knopf" onClick={onZu} aria-label="Schließen">✕</button></div>
        <div className="fp-figur">
          <button className="knopf" aria-label="Nach links drehen" onClick={() => setDreh((dreh + 3) % 4)}><UiSymbol name="links" groesse={18} /></button>
          <span className={`fp-bild${blick === "links" ? " gespiegelt" : ""}`} role="img" aria-label={`Figur von ${f.spitzname}, Ansicht ${blick}`} dangerouslySetInnerHTML={{ __html: svg }} />
          <button className="knopf" aria-label="Nach rechts drehen" onClick={() => setDreh((dreh + 1) % 4)}><UiSymbol name="rechts" groesse={18} /></button>
        </div>
        {kiez ? <>
          <div className="kiez-buehne" dangerouslySetInnerHTML={{ __html: kiez.szene }} />
          <p className="klein">Kiez am {kiez.halt}. Einkaufen kannst du dort, wenn du vorbeifährst.</p>
        </> : <button className="primaer" disabled={lade} onClick={kiezLaden}>{lade ? "Lädt …" : "Kiez ansehen"}</button>}
        {fehler && <p className="klein warn" role="status">{fehler}</p>}
      </div>
    </div>, document.body);
}

const bisText = (bis: string | null) => (!bis ? null : bis === "dauerhaft" ? "bis du es beendest" : `bis ${uhrzeit(bis)}`);
/** Für Freunde zählt der erste Einstieg (der Startpunkt des Einladenden, z. B. „Mein Standort“, sagt ihnen nichts). */
const startName = (r: Reise) => { const f = r.abschnitte.find((a) => a.art === "fahrt"); return f && f.art === "fahrt" ? `ab ${f.einstieg.name} (${f.linie})` : "Start"; };
const zielName = (r: Reise) => { const a = r.abschnitte.at(-1); return a ? (a.art === "fuss" ? a.nach.name : a.ausstieg.name) : "Ziel"; };

export function FreundeAnsicht({ onZurueck, onFigur }: { onZurueck: () => void; onFigur: () => void }) {
  const { stand: konto } = useKonto();
  const fr = useFreunde();
  const a = useAussehen();
  const [code, setCode] = useState<{ code: string; ablauf: string } | null>(null);
  const [eingabe, setEingabe] = useState("");
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  const [frage, setFrage] = useState<string | null>(null);
  const [profil, setProfil] = useState<FreundEintrag | null>(null);
  const melden = (text: string, gut = false) => setMeldung({ text, gut });
  const versuche = async (f: () => Promise<unknown>, ok?: string) => {
    try { await f(); if (ok) melden(ok, true); await freundeAktualisieren(); } catch (e) { melden((e as Error).message); }
  };

  // Profil (Spitzname + Figur) für Freunde aktuell halten – nur wenn ein Spitzname gesetzt ist
  useEffect(() => {
    if (!konto?.angemeldet || !a.spitzname || !fr.geladen) return;
    if (fr.profil?.spitzname === a.spitzname && JSON.stringify(fr.profil.figur) === JSON.stringify(a)) return;
    void freundProfilSetzen(a.spitzname, a).then(() => freundeAktualisieren()).catch((e: Error) => melden(e.message));
  }, [konto?.angemeldet, a, fr.geladen, fr.profil?.spitzname]);

  if (!konto?.angemeldet) return (
    <section className="freunde">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <p className="hinweis">Für Freunde brauchst du ein Konto (Einstellungen → Konto).</p>
    </section>
  );

  const anfragen = fr.freunde.filter((f) => f.partnerAnfrage === "freund");
  const offeneFahrten = fr.fahrten.filter((f) => !f.angenommen);
  return (
    <section className="freunde" aria-label="Freunde">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      {!a.spitzname ? (
        <p className="hinweis">Lege zuerst einen Spitznamen fest – nur den sehen deine Freunde (nie deine E-Mail). <button className="knopf" onClick={onFigur}>Figur gestalten</button></p>
      ) : <p className="klein">Deine Freunde sehen dich als <strong>{a.spitzname}</strong> mit deiner Figur.</p>}
      {meldung && <p className={`klein ${meldung.gut ? "fr-gut" : "warn"}`} role="status">{meldung.text}</p>}

      {anfragen.map((f) => (
        <div key={`a-${f.id}`} className="fr-karte fr-anfrage">
          <FreundKopf figur={f.figur} /><span><strong>{f.spitzname}</strong> möchte euch als Partner eintragen ❤️</span>
          <span className="fr-knoepfe"><button className="primaer" onClick={() => versuche(() => partnerVorschlagen(f.id), "Ihr seid jetzt als Partner eingetragen ❤️")}>Bestätigen</button>
            <button className="knopf" onClick={() => versuche(() => partnerBeenden(f.id), "Abgelehnt")}>Ablehnen</button></span>
        </div>
      ))}

      {offeneFahrten.length > 0 && <>
        <h3 className="pr-titel">Gemeinsam fahren</h3>
        {offeneFahrten.map((g) => {
          const r = g.reise as Reise;
          return (
            <div key={g.id} className="fr-karte">
              <span className="fr-symbol" aria-hidden>🚋</span>
              <span><strong>{g.spitzname}</strong> lädt dich ein: {startName(r)} → {zielName(r)}<span className="klein"> · {uhrzeit(r.start)}–{uhrzeit(r.ende)}</span></span>
              <span className="fr-knoepfe">
                <button className="primaer" onClick={() => versuche(async () => { fahrtMerken(r, null); await geteilteFahrtAntwort(g.id, true); await standortFreigeben(g.von, "bis", r.ende); }, "Steht in „Meine Fahrten“ – dein Standort ist bis Fahrtende für deinen Freund freigegeben.")}>Mitfahren + Standort teilen</button>
                <button className="knopf" onClick={() => versuche(async () => { fahrtMerken(r, null); await geteilteFahrtAntwort(g.id, true); }, "Steht jetzt in „Meine Fahrten“ – dort kannst du sie begleiten.")}>Nur mitfahren</button>
                <button className="knopf" onClick={() => versuche(() => geteilteFahrtAntwort(g.id, false))}>Nein danke</button>
              </span>
            </div>
          );
        })}
      </>}

      <h3 className="pr-titel">Freund hinzufügen</h3>
      <div className="fr-hinzu">
        <div className="fr-feld">
          <span className="klein">Gib deinen Code an jemanden, den du kennst – er gilt 24 Stunden und nur einmal.</span>
          {code ? (
            <div className="fr-code"><strong aria-label={`Code ${code.code.split("").join(" ")}`}>{code.code.slice(0, 4)} {code.code.slice(4)}</strong>
              <span className="klein">gültig bis {uhrzeit(code.ablauf)}</span>
              {"share" in navigator && <button className="knopf" onClick={() => navigator.share({ text: `Füge mich im Nahverkehr-Radar als Freund hinzu: ${code.code} (Mein Radar → Freunde → Code eingeben, 24 h gültig)` }).catch(() => {})}>Teilen</button>}
            </div>
          ) : <button className="knopf" disabled={!a.spitzname} onClick={() => versuche(async () => setCode(await freundCode()))}>Meinen Code erzeugen</button>}
        </div>
        <form className="fr-feld" onSubmit={(e) => { e.preventDefault(); void versuche(async () => { const r = await freundEinloesen(eingabe); setEingabe(""); melden(`${r.spitzname} ist jetzt dein Freund 🎉`, true); }); }}>
          <label className="klein" htmlFor="fr-code">Code von einem Freund</label>
          <span className="fr-zeile"><input id="fr-code" value={eingabe} maxLength={12} autoCapitalize="characters" autoComplete="off" placeholder="z. B. K7QM 2PXA" onChange={(e) => setEingabe(e.target.value.toUpperCase())} />
            <button className="primaer" disabled={!a.spitzname || eingabe.replace(/[^A-Z0-9]/gi, "").length < 8}>Hinzufügen</button></span>
        </form>
      </div>

      <h3 className="pr-titel">Deine Freunde{fr.freunde.length ? ` (${fr.freunde.length})` : ""}</h3>
      {!fr.geladen && <p className="klein">Lädt …</p>}
      {fr.geladen && !fr.freunde.length && <p className="leer">Noch keine Freunde. Tausche Codes aus, wenn ihr euch seht oder schreibt.</p>}
      <MehrListe className="fr-liste" eintraege={fr.freunde} grenze={6}>
        {(f: FreundEintrag) => (
          <li key={f.id} className={`fr-karte${f.beziehung === "partner" ? " partner" : ""}`}>
            <button className="fr-profil-knopf" aria-label={`Profil von ${f.spitzname}`} onClick={() => setProfil(f)}><FreundKopf figur={f.figur} /></button>
            <span className="fr-text">
              <button className="fr-name-knopf" onClick={() => setProfil(f)}><strong>{f.spitzname}</strong></button> {f.beziehung === "partner" ? <span className="fr-marke partner">❤️ Partner</span> : <span className="fr-marke">Freund</span>}
              <span className="klein">
                {beidseitig(f) ? (f.standort ? `📍 Ihr teilt beide – auf der Karte sichtbar (${uhrzeit(f.standort.um)})` : "📍 Ihr teilt beide – Position kommt, sobald die App offen ist")
                  : f.freundTeiltBis ? `${f.spitzname} teilt ${bisText(f.freundTeiltBis)} – sichtbar, wenn du auch teilst`
                  : f.ichTeileBis ? `Du teilst ${bisText(f.ichTeileBis)} – sichtbar erst, wenn ${f.spitzname} auch teilt` : "Standort wird nicht geteilt"}
                {f.partnerAnfrage === "ich" ? " · Partner-Vorschlag wartet auf Bestätigung" : ""}
              </span>
            </span>
            <span className="fr-knoepfe">
              <label className="fr-teilen"><span className="klein">Mein Standort</span>
                <select aria-label={`Standort mit ${f.spitzname} teilen`} value={f.ichTeileBis ? (f.ichTeileBis === "dauerhaft" ? "dauerhaft" : "aktiv") : "aus"}
                  onChange={(e) => { if (e.target.value !== "aktiv") void versuche(() => standortFreigeben(f.id, e.target.value as Freigabe)); }}>
                  {f.ichTeileBis && f.ichTeileBis !== "dauerhaft" && <option value="aktiv">{bisText(f.ichTeileBis)}</option>}
                  {FREIGABEN.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </label>
              {f.standort && <button className="knopf" onClick={() => kartenZeigen(f.standort!.lat, f.standort!.lon, f.spitzname)}>Auf der Karte</button>}
              {f.beziehung === "partner" || f.partnerAnfrage === "ich"
                ? <button className="knopf" onClick={() => versuche(() => partnerBeenden(f.id), f.beziehung === "partner" ? "Partnerschaft beendet" : "Vorschlag zurückgezogen")}>{f.beziehung === "partner" ? "Partner beenden" : "Vorschlag zurückziehen"}</button>
                : !f.partnerAnfrage && <button className="knopf" onClick={() => versuche(() => partnerVorschlagen(f.id), `Vorschlag an ${f.spitzname} geschickt`)}>Als Partner ❤️</button>}
              {frage === f.id
                ? <span className="fk-frage"><button className="knopf warn" onClick={() => { setFrage(null); void versuche(() => freundEntfernen(f.id), `${f.spitzname} entfernt`); }}>Ja, entfernen</button><button className="knopf" onClick={() => setFrage(null)}>Nein</button></span>
                : <button className="knopf warn" onClick={() => setFrage(f.id)}>Entfernen</button>}
            </span>
          </li>
        )}
      </MehrListe>
      {profil && <FreundProfil f={profil} onZu={() => setProfil(null)} />}
      {fr.freunde.length > 0 && <p className="klein">🤝 Fahrt ihr dieselbe Fahrt (Einstieg per GPS erkannt), bekommt ihr beide {SOZIAL.gemeinsam} ✦ – je Freund einmal am Tag, höchstens {SOZIAL.gemeinsamJeTag}× am Tag. Der erste Einkauf im Kiez eines Freundes bringt einmalig {SOZIAL.freundKiez} ✦. Nach 10 gemeinsamen Fahrten gibt es den Reisebuddy-Hut, nach 30 Tagen als Partner den Herzballon.</p>}
      <p className="klein einst-hinweis">Datenschutz: Freunde sehen nur Spitzname und Figur. Dein Standort ist nur sichtbar, wenn ihr <strong>beide</strong> teilt; gespeichert wird nur die letzte Position (höchstens 15 Minuten, kein Verlauf) und nur, solange die App offen ist. Jeder kann das Teilen oder die Freundschaft jederzeit allein beenden. Kommentare zu deinen Meldungen sehen nur deine Freunde und die Moderation.</p>
    </section>
  );
}
