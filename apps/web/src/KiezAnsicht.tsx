/**
 * „Mein Kiez“ (G2, 0023): Heimathalte wählen, Kiez mit Funken ausbauen, Figur macht zu Hause Sport.
 * Bedienung nur über Knöpfe (kein Ziehen). Funken gibt es nur fürs Mitfahren, nie für Geld.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Ort } from "@radar/contracts";
import { orte } from "./api.ts";
import { KIEZ, kiezSzene, sportArten } from "./kiez.ts";
import { aktiv, heimatAendern, istAenderung, naechsteAenderung, PLAETZE, PLATZ_NAME, TEMP_MAX_TAGE, useHeimat, type Platz } from "./heimat.ts";
import { spielKaufen, spielstand, useSpiel } from "./spiel.ts";
import { LebendeFigur } from "./ProfilAnsicht.tsx";
import { kartenZeigen } from "./kartenfokus.ts";
import { UiSymbol } from "./symbole.tsx";

/** Vorschau eines Teils: Ausschnitt auf das Teil selbst zuschneiden. */
function Vorschau({ svg }: { svg: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    try { const b = (el.firstElementChild as SVGGElement).getBBox(); const p = 4; el.setAttribute("viewBox", `${b.x - p} ${b.y - p} ${b.width + 2 * p} ${b.height + 2 * p}`); } catch { /* jsdom */ }
  }, [svg]);
  return <svg ref={ref} viewBox="0 0 360 200" className="kl-vorschau" aria-hidden dangerouslySetInnerHTML={{ __html: `<g>${svg}</g>` }} />;
}

const tagIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function HaltWahl({ platz, onFertig }: { platz: Platz; onFertig: () => void }) {
  const [text, setText] = useState("");
  const [liste, setListe] = useState<Ort[]>([]);
  const [bis, setBis] = useState(() => tagIso(new Date(Date.now() + 7 * 86_400_000)));
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    if (text.trim().length < 2) { setListe([]); return; }
    const ac = new AbortController();
    const t = setTimeout(() => { orte(text.trim(), null, ac.signal).then((d) => setListe(d.orte.filter((o) => o.typ === "halt").slice(0, 6))).catch(() => {}); }, 250);
    return () => { clearTimeout(t); ac.abort(); };
  }, [text]);
  return (
    <div className="hw-wahl">
      <label className="klein" htmlFor={`hw-${platz}`}>Haltestelle suchen (keine Adresse – aus Datenschutzgründen)</label>
      <input id={`hw-${platz}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Hauptbahnhof" autoComplete="off" autoFocus />
      {platz === "temp" && (
        <label className="hw-bis klein">Gilt bis
          <input type="date" value={bis} min={tagIso(new Date())} max={tagIso(new Date(Date.now() + TEMP_MAX_TAGE * 86_400_000))} onChange={(e) => setBis(e.target.value)} />
        </label>
      )}
      {fehler && <p className="klein warn" role="alert">{fehler}</p>}
      <ul className="hw-liste">
        {liste.map((o, i) => (
          <li key={`${o.name}-${i}`}><button className="knopf" onClick={() => {
            const f = heimatAendern(platz, { name: o.name, zusatz: o.zusatz, lat: o.lat, lon: o.lon, ...(platz === "temp" ? { bis } : {}) });
            if (f) setFehler(f); else onFertig();
          }}>{o.name}{o.zusatz && <span className="klein"> · {o.zusatz}</span>}</button></li>
        ))}
      </ul>
      <button className="link" onClick={onFertig}>Abbrechen</button>
    </div>
  );
}

function Heimathalte() {
  const h = useHeimat();
  const jetzt = new Date();
  const a = aktiv(h, jetzt);
  const ab = naechsteAenderung(h, jetzt);
  const [wahl, setWahl] = useState<Platz | null>(null);
  const [frage, setFrage] = useState<Platz | null>(null);
  return (
    <>
      <h3 className="pr-titel">Heimathalte</h3>
      <p className="klein">Bis zu 2 feste und 1 für unterwegs (z. B. Urlaub). Sie erscheinen als Schnellwahl bei Start und Ziel. Ändern geht einmal pro Woche{ab ? ` – wieder ab ${ab.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })}` : ""}. Sie bleiben nur auf diesem Gerät.</p>
      <ul className="hw-plaetze">
        {PLAETZE.map((p) => {
          const halt = a[p];
          const gesperrt = istAenderung(h, p) && Boolean(ab);
          return (
            <li key={p} className="hw-platz">
              <span className="hw-symbol" aria-hidden>{p === "temp" ? "🧳" : "🏠"}</span>
              <div className="hw-text">
                <span className="klein">{PLATZ_NAME[p]}</span>
                {halt ? <button className="link hw-name" onClick={() => kartenZeigen(halt.lat, halt.lon, halt.name)}>{halt.name}{halt.bis ? <span className="klein"> · bis {new Date(`${halt.bis}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}</span> : null}</button>
                  : <span className="leise">frei</span>}
              </div>
              <div className="hw-knoepfe">
                <button className="knopf" disabled={gesperrt} onClick={() => setWahl(p)} title={gesperrt ? "Diese Woche schon geändert" : undefined}>{halt ? "Ändern" : "Wählen"}</button>
                {halt && <button className="knopf" aria-label={`${PLATZ_NAME[p]} entfernen`} onClick={() => setFrage(p)}>✕</button>}
              </div>
              {frage === p && (
                <p className="fk-frage hw-frage">Entfernen? {istAenderung(h, p) ? "Neu wählen zählt dann als Änderung der Woche." : ""}
                  <button className="knopf warn" onClick={() => { heimatAendern(p, null); setFrage(null); }}>Entfernen</button>
                  <button className="knopf" onClick={() => setFrage(null)}>Behalten</button></p>
              )}
              {wahl === p && <HaltWahl platz={p} onFertig={() => setWahl(null)} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function KiezAnsicht({ onZurueck }: { onZurueck: () => void }) {
  const sp = useSpiel();
  const h = useHeimat();
  const heim = aktiv(h, new Date()).fest1 ?? aktiv(h, new Date()).fest2 ?? aktiv(h, new Date()).temp;
  const [meldung, setMeldung] = useState<string | null>(null);
  const stunde = new Date().getHours();
  const nacht = stunde >= 20 || stunde < 6;
  const gebaut = KIEZ.filter((w) => sp.gekauft[w.id] || w.preis === 0).length;
  return (
    <section className="kiez" aria-label="Mein Kiez">
      <button className="zurueck" onClick={onZurueck}><UiSymbol name="links" groesse={18} /> Mein Radar</button>
      <div className="kiez-kopf">
        <span><strong>{heim ? `Kiez am ${heim.name}` : "Mein Kiez"}</strong><span className="klein"> · {gebaut}/{KIEZ.length} gebaut</span></span>
        <span className="pr-funken"><strong>{sp.funken}</strong> ✦</span>
      </div>
      <div className="kiez-buehne">
        <div dangerouslySetInnerHTML={{ __html: kiezSzene(sp.gekauft, nacht) }} />
        <div className="kiez-figur"><LebendeFigur groesse={1.25} zuhause={() => sportArten(spielstand().gekauft)} /></div>
      </div>
      <p className="klein">Deine Figur macht hier Sport – mit Springseil, Ball oder Yogamatte kommen neue Übungen dazu.</p>
      {meldung && <p className="klein warn" role="status">{meldung}</p>}
      <h3 className="pr-titel">Bauen</h3>
      <ul className="kiez-laden">
        {KIEZ.filter((w) => w.preis !== null && w.preis > 0).map((w) => {
          const hat = Boolean(sp.gekauft[w.id]);
          const fehlt = (w.preis ?? 0) - sp.funken;
          return (
            <li key={w.id} className={hat ? "gebaut" : ""}>
              <Vorschau svg={w.svg} />
              <div className="kl-text"><strong>{w.name}</strong><span className="klein">{w.text}</span></div>
              {hat ? <span className="kl-fertig">✓ Gebaut</span>
                : <button className="knopf kl-kaufen" disabled={fehlt > 0} aria-label={`${w.name} für ${w.preis} Funken bauen`}
                    onClick={() => { const f = spielKaufen(w.id, w.preis!); setMeldung(f); }}>
                    {fehlt > 0 ? `noch ${fehlt} ✦` : `Bauen · ${w.preis} ✦`}</button>}
            </li>
          );
        })}
      </ul>
      <Heimathalte />
      <p className="klein einst-hinweis">Funken verdienst du nur mit begleiteten Fahrten und ehrlichen Antworten – man kann sie nicht kaufen. Besondere Stücke gibt es später nur als Auszeichnung.</p>
    </section>
  );
}
