/** Spitzname: Festlegen (Profil/Mein Kiez) und Ändern (Einstellungen → Konto & Sicherung), jeweils mit Rückfrage. */
import { useEffect, useState } from "react";
import { textPruefen } from "@radar/contracts";
import { SPITZNAME, useAussehen } from "./figur.ts";
import { useKonto } from "./konto.ts";
import { springe } from "./sprung.ts";
import { spitznameFrei, spitznameLaden, spitznameSpeichern, useSpitzname, useSpitznameKonflikt } from "./spitzname.ts";

export const REGEL = "Du kannst deinen Spitznamen dreimal ohne Wartezeit ändern, danach höchstens einmal im Monat.";
const datum = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long" });

/** Eingabe mit Formatprüfung und (mit Konto) Verfügbarkeitsprüfung. */
function useNamePruefung(text: string, angemeldet: boolean, eigener: string | null | undefined) {
  const [frei, setFrei] = useState<{ ok: boolean; text: string } | null>(null);
  const t = text.trim();
  const format = !t ? null : !SPITZNAME.test(t) ? "2–20 Zeichen: Buchstaben, Ziffern, Leerzeichen, . - _" : textPruefen(t);
  useEffect(() => {
    setFrei(null);
    if (!t || format || !angemeldet || t === eigener) return;
    const z = setTimeout(() => { spitznameFrei(t).then((r) => setFrei({ ok: r.frei, text: r.frei ? "✓ frei" : r.grund ?? "Diesen Spitznamen gibt es schon" })).catch(() => {}); }, 400);
    return () => clearTimeout(z);
  }, [t, angemeldet]);
  return { t, fehler: format ?? (frei && !frei.ok ? frei.text : null), hinweis: frei?.ok ? frei.text : null, bereit: Boolean(t) && !format && (!angemeldet || frei?.ok === true) };
}

/** Profil / Mein Kiez: erstmals festlegen; danach Tipp auf den Namen → Ändern in den Einstellungen. */
export function SpitznameProfil() {
  const a = useAussehen();
  const angemeldet = Boolean(useKonto().stand?.angemeldet);
  const konflikt = useSpitznameKonflikt();
  const [text, setText] = useState("");
  const [frage, setFrage] = useState<"festlegen" | "aendern" | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const p = useNamePruefung(text, angemeldet, a.spitzname);
  if (a.spitzname && !konflikt) return (
    <div className="ed-zeile spitzname-zeile">
      <span className="ed-label">Spitzname</span>
      {frage !== "aendern"
        ? <button className="spitzname-knopf" onClick={() => setFrage("aendern")} aria-label={`Spitzname ${a.spitzname} – ändern?`}>{a.spitzname} <span aria-hidden>✏️</span></button>
        : <span className="fk-frage" role="group" aria-label="Spitzname ändern?"><span className="klein">Spitzname ändern?</span>
            <button className="knopf" onClick={() => { setFrage(null); springe({ ziel: "konto", seite: "spitzname" }); }}>Ja</button>
            <button className="knopf" onClick={() => setFrage(null)}>Nein</button></span>}
      <span className="klein">Sichtbar für Freunde und Besucher – nicht dein echter Name.</span>
    </div>
  );
  return (
    <div className="ed-zeile">
      <label className="ed-label" htmlFor="ed-spitzname">Spitzname</label>
      {konflikt && <p className="klein warn" role="status">„{a.spitzname}“ ist schon vergeben ({konflikt}). Bitte wähle einen anderen.</p>}
      <input id="ed-spitzname" className="ed-text" value={text} maxLength={20} autoComplete="nickname" placeholder="z. B. Tram-Fan" onChange={(e) => { setText(e.target.value); setFrage(null); setMeldung(null); }} />
      <span className={`klein${p.fehler ? " warn" : ""}`} role="status">{p.fehler ?? p.hinweis ?? (angemeldet ? "Eindeutig – wird für dich reserviert." : "Ohne Konto nur auf diesem Gerät.")}</span>
      {frage !== "festlegen"
        ? <button className="knopf" disabled={!p.bereit} onClick={() => setFrage("festlegen")}>Festlegen</button>
        : <div className="spitzname-frage" role="group" aria-label="Spitzname festlegen?">
            <p className="klein">„{p.t}“ festlegen? {REGEL}</p>
            <button className="knopf primaer" onClick={async () => { try { await spitznameSpeichern(p.t); setText(""); setFrage(null); } catch (e) { setMeldung((e as Error).message); setFrage(null); } }}>Ja, festlegen</button>
            <button className="knopf" onClick={() => setFrage(null)}>Abbrechen</button>
          </div>}
      {meldung && <p className="klein warn" role="status">{meldung}</p>}
    </div>
  );
}

/** Einstellungen → Konto & Sicherung: Spitzname ändern (Regeln sichtbar, Verfügbarkeit, Rückfrage). */
export function SpitznameEinstellung() {
  const a = useAussehen();
  const angemeldet = Boolean(useKonto().stand?.angemeldet);
  const st = useSpitzname();
  const [text, setText] = useState("");
  const [frage, setFrage] = useState(false);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  useEffect(() => { void spitznameLaden().catch(() => {}); }, [angemeldet]);
  const p = useNamePruefung(text, angemeldet, st?.spitzname ?? a.spitzname);
  const gesperrt = Boolean(st?.naechsteAb);
  return (
    <div className="einst-spitzname">
      <div className="einst-zeile"><div className="einst-text"><span>Spitzname</span><span className="klein">{a.spitzname || "noch keiner"}</span></div></div>
      <p className="klein einst-hinweis">{REGEL}{st ? (st.naechsteAb ? ` Nächste Änderung ab ${datum(st.naechsteAb)}.` : st.spitzname ? ` Noch ${st.freiOhneWarten}× ohne Wartezeit.` : "") : ""}</p>
      {!gesperrt && <>
        <input className="ed-text" aria-label="Neuer Spitzname" value={text} maxLength={20} placeholder={a.spitzname || "z. B. Tram-Fan"} onChange={(e) => { setText(e.target.value); setFrage(false); setMeldung(null); }} />
        <span className={`klein${p.fehler ? " warn" : ""}`} role="status">{p.fehler ?? p.hinweis ?? ""}</span>
        {!frage
          ? <button className="knopf" disabled={!p.bereit || p.t === a.spitzname} onClick={() => setFrage(true)}>{a.spitzname ? "Ändern" : "Festlegen"}</button>
          : <div className="spitzname-frage" role="group" aria-label="Wirklich ändern?">
              <p className="klein">Wirklich {a.spitzname ? `von „${a.spitzname}“ in` : "auf"} „{p.t}“ {a.spitzname ? "ändern" : "festlegen"}?</p>
              <button className="knopf primaer" onClick={async () => { try { await spitznameSpeichern(p.t); setText(""); setFrage(false); setMeldung({ text: "Gespeichert.", gut: true }); } catch (e) { setMeldung({ text: (e as Error).message, gut: false }); setFrage(false); } }}>Ja</button>
              <button className="knopf" onClick={() => setFrage(false)}>Nein</button>
            </div>}
      </>}
      {meldung && <p className={`klein${meldung.gut ? "" : " warn"}`} role="status">{meldung.text}</p>}
    </div>
  );
}

/** Namensschild unter der Figurvorschau: Tipp → „Spitzname ändern?“ → Einstellungen. */
export function SpitznameSchild({ name }: { name: string }) {
  const [frage, setFrage] = useState(false);
  if (!frage) return <button type="button" className="ed-name ed-name-knopf" onClick={() => setFrage(true)} aria-label={`Spitzname ${name} – ändern?`}>{name}</button>;
  return <span className="fk-frage ed-name-frage" role="group" aria-label="Spitzname ändern?"><span className="klein">Spitzname ändern?</span>
    <button type="button" className="knopf ed-klein" onClick={() => { setFrage(false); springe({ ziel: "konto", seite: "spitzname" }); }}>Ja</button>
    <button type="button" className="knopf ed-klein" onClick={() => setFrage(false)}>Nein</button></span>;
}
