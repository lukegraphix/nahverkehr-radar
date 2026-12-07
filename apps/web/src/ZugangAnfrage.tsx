/**
 * Zugang anfragen (0049): Formular auf der Anmeldeseite (ohne Konto) und Liste für die Verwaltung.
 * Die Antwort ist immer gleich – die Seite verrät nicht, ob eine Adresse schon bekannt ist.
 */
import { useEffect, useState } from "react";
import { textPruefen } from "@radar/contracts";
import { zugangAnfragen, zugangEntscheiden, zugangsAnfragenListe, type ZugangsAnfrage } from "./api.ts";
import { useInstanz } from "./instanz.tsx";
import { uhrzeit } from "./format.ts";

export const ZWECK_NAME: Record<string, string> = {
  ausprobieren: "Ausprobieren / Demo ansehen", pendeln: "Für meine täglichen Wege", selbst_hosten: "Will es selbst betreiben",
  entwicklung: "Mitentwickeln / Feedback", presse: "Presse / Blog", sonstiges: "Sonstiges",
};

export function ZugangAnfrageFormular({ offenStart = false, emailStart = "" }: { offenStart?: boolean; emailStart?: string } = {}) {
  const i = useInstanz();
  const [offen, setOffen] = useState(offenStart);
  const [email, setEmail] = useState(emailStart);
  const [name, setName] = useState("");
  const [zweck, setZweck] = useState("");
  const [text, setText] = useState("");
  const [ok, setOk] = useState(false);
  const [webseite, setWebseite] = useState(""); // Honigtopf
  const [sendet, setSendet] = useState(false);
  const [antwort, setAntwort] = useState<{ text: string; gut: boolean } | null>(null);
  const wort = textPruefen(name) ?? textPruefen(text);
  if (!offen) return <button className="knopf zugang-oeffnen" onClick={() => setOffen(true)}>Zugang anfragen</button>;
  if (antwort?.gut) return <p className="hinweis info" role="status">{antwort.text}</p>;
  return (
    <form className="zugang-form" onSubmit={async (e) => {
      e.preventDefault(); setSendet(true); setAntwort(null);
      try { const r = await zugangAnfragen({ email: email.trim(), name: name.trim() || undefined, zweck, text: text.trim() || undefined, einverstanden: true, ...(webseite ? { webseite } : {}) }); setAntwort({ text: r.hinweis, gut: true }); }
      catch (e2) { setAntwort({ text: (e2 as Error).message, gut: false }); }
      finally { setSendet(false); }
    }}>
      <strong>Zugang anfragen</strong>
      <span className="klein">Neue Konten gibt es gerade nur mit Einladung. Schreib kurz, wofür du sie nutzen möchtest – du bekommst eine E-Mail, sobald entschieden ist.</span>
      <label>E-Mail für die Einladung<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Name oder Spitzname (optional)<input maxLength={40} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>Wofür möchtest du die App nutzen?
        <select required value={zweck} onChange={(e) => setZweck(e.target.value)}>
          <option value="" disabled>Bitte wählen</option>
          {Object.entries(ZWECK_NAME).map(([id, t]) => <option key={id} value={id}>{t}</option>)}
        </select>
      </label>
      <label>Ein Satz dazu (optional)<textarea maxLength={300} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. „Ich pendle täglich mit der S1 nach Leipzig.“" /></label>
      <span className="klein">{wort ?? `${300 - text.length} Zeichen übrig`}</span>
      <input className="honigtopf" tabIndex={-1} autoComplete="off" aria-hidden="true" name="webseite" value={webseite} onChange={(e) => setWebseite(e.target.value)} />
      <label className="zugang-ok"><input type="checkbox" required checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>Ich bin einverstanden, dass E-Mail, Zweck und Text zur Bearbeitung gespeichert werden (gelöscht spätestens 30 Tage nach der Entscheidung).{i.datenschutz ? <> <a href={i.datenschutz} target="_blank" rel="noopener">Datenschutz</a></> : null}</span></label>
      {antwort && !antwort.gut && <p className="hinweis fehler" role="alert">{antwort.text}</p>}
      <button className="primaer" disabled={sendet || !ok || !zweck || Boolean(wort)}>{sendet ? "Sende …" : "Anfrage senden"}</button>
    </form>
  );
}

/** Verwaltung: offene Anfragen annehmen (Einladung per Mail) oder mit Grund ablehnen. */
export function ZugangsAnfragenListe() {
  const [liste, setListe] = useState<ZugangsAnfrage[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [ablehnen, setAblehnen] = useState<string | null>(null);
  const [grund, setGrund] = useState("");
  const [meldung, setMeldung] = useState<string | null>(null);
  const laden = () => zugangsAnfragenListe().then((r) => setListe(r.anfragen)).catch((e: Error) => setFehler(e.message));
  useEffect(() => { void laden(); }, []);
  const entscheiden = async (a: ZugangsAnfrage, annehmen: boolean) => {
    setMeldung(null);
    try {
      const r = await zugangEntscheiden(a.id, annehmen, annehmen ? null : grund.trim() || null);
      setMeldung(`${a.email}: ${annehmen ? "angenommen – Einladung" : "abgelehnt – Nachricht"} ${r.mailGesendet ? "per E-Mail verschickt" : "konnte nicht gemailt werden"}.`);
      setAblehnen(null); setGrund(""); void laden();
    } catch (e) { setMeldung((e as Error).message); }
  };
  const offen = liste?.filter((a) => a.status === "offen") ?? [];
  const erledigt = liste?.filter((a) => a.status !== "offen") ?? [];
  return (
    <section className="zugang-liste" aria-label="Zugangsanfragen">
      <h2>Zugangsanfragen{offen.length ? ` (${offen.length} offen)` : ""}</h2>
      {fehler && <p className="hinweis fehler">{fehler}</p>}
      {meldung && <p className="klein" role="status">{meldung}</p>}
      {liste && !offen.length && <p className="leer">Keine offenen Anfragen.</p>}
      <ul className="mod-liste">
        {offen.map((a) => (
          <li key={a.id}>
            <div><strong>{a.name ? `${a.name} · ` : ""}{a.email}</strong>
              <span className="klein">{ZWECK_NAME[a.zweck] ?? a.zweck} · {new Date(a.erstelltUm).toLocaleDateString("de-DE")} {uhrzeit(a.erstelltUm)}</span>
              {a.text && <span className="mod-grund">„{a.text}“</span>}</div>
            <span className="mod-knoepfe">
              <button className="knopf kl-kaufen" onClick={() => void entscheiden(a, true)}>Annehmen</button>
              <button className="knopf warn" aria-expanded={ablehnen === a.id} onClick={() => { setAblehnen(ablehnen === a.id ? null : a.id); setGrund(""); }}>Ablehnen …</button>
            </span>
            {ablehnen === a.id && (
              <div className="zugang-ablehnen">
                <label className="klein">Grund (wird mitgeschickt, optional)<input maxLength={300} value={grund} onChange={(e) => setGrund(e.target.value)} placeholder="z. B. Gerade nur für Familie und Freunde" /></label>
                <button className="knopf warn" onClick={() => void entscheiden(a, false)}>Ablehnen und benachrichtigen</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {erledigt.length > 0 && (
        <details className="zugang-erledigt"><summary className="klein">Entschieden ({erledigt.length}, wird nach 30 Tagen gelöscht)</summary>
          <ul className="mod-liste">{erledigt.map((a) => <li key={a.id} className="ausgeblendet"><div><strong>{a.email}</strong><span className="klein">{a.status === "angenommen" ? "✓ angenommen" : `✕ abgelehnt${a.grund ? ` – ${a.grund}` : ""}`}</span></div></li>)}</ul>
        </details>
      )}
    </section>
  );
}
