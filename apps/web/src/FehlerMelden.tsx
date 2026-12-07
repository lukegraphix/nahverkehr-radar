/**
 * Fehler melden (0050): Formular in den Einstellungen und Liste für die Verwaltung.
 * Schutz serverseitig (1×/Stunde, Bot-Prüfung, Sperren); hier nur Honigtopf und Ausfüllzeit mitsenden.
 */
import { useEffect, useRef, useState } from "react";
import { textPruefen } from "@radar/contracts";
import { fehlerAktion, fehlerListe, fehlerMelden, type Fehlerbericht } from "./api.ts";
import { uhrzeit } from "./format.ts";

const version = () => (document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute("src") ?? "dev").replace(/^.*\/assets\/index-?/, "").replace(/\.js$/, "").slice(0, 12);
const geraet = () => {
  const ua = navigator.userAgent;
  const sys = /iPhone|iPad/.test(ua) ? (/iPad/.test(ua) ? "iPad" : "iPhone") : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "Gerät";
  const br = /DuckDuckGo|Ddg/.test(ua) ? "DuckDuckGo" : /Edg\//.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /CriOS|Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser";
  const app = matchMedia("(display-mode: standalone)").matches ? " · App" : "";
  return `${sys} · ${br}${app}`;
};

export function FehlerMeldenFormular({ seite }: { seite?: string }) {
  const [offen, setOffen] = useState(false);
  const [text, setText] = useState("");
  const [webseite, setWebseite] = useState("");
  const [sendet, setSendet] = useState(false);
  const [antwort, setAntwort] = useState<{ text: string; gut: boolean } | null>(null);
  const start = useRef(0);
  const wort = textPruefen(text);
  if (!offen) return <button className="einst-link" onClick={() => { setOffen(true); start.current = Date.now(); setAntwort(null); }}>🐞 Fehler melden</button>;
  if (antwort?.gut) return <p className="hinweis info" role="status">{antwort.text}</p>;
  return (
    <form className="fehler-form" onSubmit={async (e) => {
      e.preventDefault(); setSendet(true); setAntwort(null);
      try {
        const r = await fehlerMelden({ text: text.trim(), kontext: { seite: seite?.slice(0, 60), geraet: geraet(), version: version(), fenster: `${innerWidth}×${innerHeight}` }, dauerMs: Date.now() - start.current, ...(webseite ? { webseite } : {}) });
        setAntwort({ text: r.hinweis, gut: true }); setText("");
      } catch (e2) { setAntwort({ text: (e2 as Error).message, gut: false }); }
      finally { setSendet(false); }
    }}>
      <label className="klein" htmlFor="fehler-text">Was ist passiert? Was hast du erwartet?</label>
      <textarea id="fehler-text" rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. „Nach dem Antippen von Begleiten bleibt die Karte leer.“" />
      <input className="honigtopf" tabIndex={-1} autoComplete="off" aria-hidden="true" name="webseite" value={webseite} onChange={(e) => setWebseite(e.target.value)} />
      <span className={`klein${wort ? " warn" : ""}`}>{wort ?? `Gerät, Browser und App-Version werden automatisch angehängt. Einmal pro Stunde möglich. ${2000 - text.length} Zeichen übrig.`}</span>
      {antwort && !antwort.gut && <p className="hinweis fehler" role="alert">{antwort.text}</p>}
      <span className="fr-knoepfe">
        <button className="primaer" disabled={sendet || text.trim().length < 10 || Boolean(wort)}>{sendet ? "Sende …" : "Bericht senden"}</button>
        <button type="button" className="knopf" onClick={() => setOffen(false)}>Abbrechen</button>
      </span>
    </form>
  );
}

export function FehlerberichteListe() {
  const [liste, setListe] = useState<Fehlerbericht[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = () => fehlerListe().then((r) => setListe(r.berichte)).catch((e: Error) => setFehler(e.message));
  useEffect(() => { void laden(); }, []);
  const tu = async (id: string, aktion: Parameters<typeof fehlerAktion>[1]) => { await fehlerAktion(id, aktion).catch((e: Error) => setFehler(e.message)); void laden(); };
  const offen = liste?.filter((b) => b.status === "offen") ?? [];
  return (
    <section className="fehler-liste" aria-label="Fehlerberichte">
      <h2>Fehlerberichte{offen.length ? ` (${offen.length} offen)` : ""}</h2>
      {fehler && <p className="hinweis fehler">{fehler}</p>}
      {liste && !liste.length && <p className="leer">Keine Fehlerberichte.</p>}
      <ul className="mod-liste">
        {liste?.map((b) => {
          const k = (b.kontext ?? {}) as { seite?: string; geraet?: string; version?: string; fenster?: string };
          return (
            <li key={b.id} className={b.status === "erledigt" ? "ausgeblendet" : ""}>
              <div><strong>{b.konto ?? "nicht angemeldet"}</strong>
                <span className="klein">{new Date(b.erstelltUm).toLocaleDateString("de-DE")} {uhrzeit(b.erstelltUm)} · {[k.seite, k.geraet, k.fenster, k.version && `v ${k.version}`].filter(Boolean).join(" · ")}</span>
                <span className="mod-grund fehler-text">{b.text}</span></div>
              <span className="mod-knoepfe">
                {b.status === "offen" && <button className="knopf" onClick={() => void tu(b.id, "erledigt")}>Erledigt</button>}
                {b.konto && <button className={`knopf${b.kontoGesperrt ? "" : " warn"}`} onClick={() => void tu(b.id, b.kontoGesperrt ? "konto_frei" : "konto_sperren")}>{b.kontoGesperrt ? "Konto entsperren" : "Konto sperren"}</button>}
                <button className={`knopf${b.ipGesperrt ? "" : " warn"}`} onClick={() => void tu(b.id, b.ipGesperrt ? "ip_frei" : "ip_sperren")}>{b.ipGesperrt ? "IP entsperren" : "IP sperren"}</button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
