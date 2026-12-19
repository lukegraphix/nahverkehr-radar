/**
 * Bahnhofsansicht: eigenes, verschiebbares Fenster über der Karte – Gleise/Steige nebeneinander.
 * Je Gleis/Steig: was jetzt dort steht (Abfahrt in höchstens 2 min), Fahrzeug in Ausfahrtrichtung, danach die nächsten
 * Abfahrten mit Linie, Ziel, Himmelsrichtung (Bahnhof → Ziel der Fahrt) und Verspätung aus der eigenen DB-Fahrinfo.
 * Drei Größen: minimiert (Leiste), normal (Karte am Rand, Karte bleibt bedienbar), groß. Lädt nur offen und sichtbar
 * alle 30 s neu; minimiert nichts. Daten: /api/board (Fahrplan, Steige aus DELFI/zHV, DBF-Abgleich).
 */
import { useEffect, useState } from "react";
import type { BoardAntwort, Ereignis } from "@radar/contracts";
import { board } from "./api.ts";
import { fahrzeugSvg, fahrzeugTyp } from "./fahrzeugbilder.ts";
import { LinienMarke } from "./RadarAnsicht.tsx";
import { uhrzeit } from "./format.ts";
import { FavoritStern } from "./Favoriten.tsx";

type Groesse = "mini" | "normal" | "gross";
const JETZT_MS = 2 * 60_000, BIS_MS = 30 * 60_000, JE_STEIG = 3;
const RICHTUNGEN = ["Nord", "Nordost", "Ost", "Südost", "Süd", "Südwest", "West", "Nordwest"];
const PFEILE = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];

/** Himmelsrichtung vom Bahnhof zum Ziel der Fahrt; null bei zu kurzer Entfernung. */
export function himmelsrichtung(von: { lat: number; lon: number }, nach: { lat: number; lon: number } | undefined): { name: string; pfeil: string; grad: number } | null {
  if (!nach) return null;
  const dx = (nach.lon - von.lon) * Math.cos((von.lat * Math.PI) / 180), dy = nach.lat - von.lat;
  if (Math.hypot(dx, dy) * 111_000 < 400) return null;
  const grad = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  const i = Math.round(grad / 45) % 8;
  return { name: RICHTUNGEN[i]!, pfeil: PFEILE[i]!, grad };
}

/** Gleise/Steige natürlich sortiert (2 vor 10, Zahlen vor Buchstaben); ohne Angabe zuletzt. */
export function steigOrdnung(a: string, b: string): number {
  if (a === b) return 0;
  if (a === "") return 1;
  if (b === "") return -1;
  const na = parseInt(a, 10), nb = parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  if (Number.isNaN(na) !== Number.isNaN(nb)) return Number.isNaN(na) ? 1 : -1;
  return a.localeCompare(b, "de");
}

export function gleiseAus(t: BoardAntwort, jetzt: number): { steig: string; jetzt: Ereignis | null; naechste: Ereignis[] }[] {
  const zeitVon = (e: Ereignis) => Date.parse(e.zeit.erwartet ?? e.zeit.geplant);
  const nach = new Map<string, Ereignis[]>();
  for (const e of t.ereignisse) {
    const z = zeitVon(e);
    if (z < jetzt - 60_000 || z > jetzt + BIS_MS || e.art !== "abfahrt") continue;
    const s = e.halt.steig ?? "";
    (nach.get(s) ?? nach.set(s, []).get(s)!).push(e);
  }
  return [...nach.entries()].sort(([a], [b]) => steigOrdnung(a, b)).map(([steig, l]) => {
    l.sort((a, b) => zeitVon(a) - zeitVon(b));
    const steht = l[0] && zeitVon(l[0]) - jetzt <= JETZT_MS && !l[0].ausfall ? l[0] : null;
    return { steig, jetzt: steht, naechste: l.filter((e) => e !== steht).slice(0, JE_STEIG) };
  });
}

function verspaetung(e: Ereignis): number | null {
  if (!e.zeit.erwartet) return null;
  const m = Math.round((Date.parse(e.zeit.erwartet) - Date.parse(e.zeit.geplant)) / 60_000);
  return m;
}

export function BahnhofAnsicht({ haltId, onZu, onFahrt }: { haltId: string; onZu: () => void; onFahrt: (fahrtId: string, haltId: string) => void }) {
  const [groesse, setGroesse] = useState<Groesse>("normal");
  // Tafel samt Halt-ID: wechselt der Halt (Tipp auf der Karte), zeigt das Fenster bis zur neuen Antwort „Lädt …“ statt der alten Tafel
  const [geladen, setGeladen] = useState<{ haltId: string; t: BoardAntwort } | null>(null);
  const t = geladen?.haltId === haltId ? geladen.t : null;
  const [fehler, setFehler] = useState<string | null>(null);
  const [jetzt, setJetzt] = useState(Date.now());
  useEffect(() => {
    if (groesse === "mini") return;
    let ac = new AbortController();
    const laden = () => {
      if (document.visibilityState === "hidden") return;
      ac.abort(); ac = new AbortController();
      board(haltId, ac.signal).then((d) => { setGeladen({ haltId, t: d }); setFehler(null); setJetzt(Date.now()); })
        .catch((e) => { if ((e as Error).name !== "AbortError") setFehler((e as Error).message); });
    };
    laden();
    const takt = setInterval(laden, 30_000);
    const sicht = () => { if (document.visibilityState === "visible") laden(); };
    document.addEventListener("visibilitychange", sicht);
    return () => { clearInterval(takt); document.removeEventListener("visibilitychange", sicht); ac.abort(); };
  }, [haltId, groesse]);

  const name = t?.halt.name ?? "Bahnhof";
  if (groesse === "mini") return (
    <div className="bahnhof-fenster mini" role="dialog" aria-label={`Bahnhofsansicht ${name} (minimiert)`}>
      <button className="bf-leiste" onClick={() => setGroesse("normal")}>🚉 {name}</button>
      <button className="bf-knopf" aria-label="Bahnhofsansicht schließen" onClick={onZu}>×</button>
    </div>
  );
  const gleise = t ? gleiseAus(t, jetzt) : [];
  const bahn = gleise.some((g) => [...(g.jetzt ? [g.jetzt] : []), ...g.naechste].some((e) => ["fernzug", "regionalzug", "s_bahn"].includes(e.verkehrsmittel)));
  return (
    <div className={`bahnhof-fenster ${groesse}`} role="dialog" aria-label={`Bahnhofsansicht ${name}`}>
      <div className="bf-kopf">
        <strong>🚉 {name}</strong>
        {t?.halt.schluessel && <FavoritStern halt={t.halt} />}
        <span className="bf-knoepfe">
          <button className="bf-knopf" aria-label="Bahnhofsansicht minimieren" title="Minimieren" onClick={() => setGroesse("mini")}>–</button>
          <button className="bf-knopf" aria-label={groesse === "gross" ? "Bahnhofsansicht verkleinern" : "Bahnhofsansicht vergrößern"} title={groesse === "gross" ? "Verkleinern" : "Vergrößern"} onClick={() => setGroesse(groesse === "gross" ? "normal" : "gross")}>{groesse === "gross" ? "⤡" : "⤢"}</button>
          <button className="bf-knopf" aria-label="Bahnhofsansicht schließen" title="Schließen" onClick={onZu}>×</button>
        </span>
      </div>
      {fehler && <p className="klein warn">{fehler}</p>}
      {!t && !fehler && <p className="klein">Lädt …</p>}
      {t && !gleise.length && <p className="leer">In den nächsten 30 Minuten keine Abfahrten.</p>}
      <ul className="bf-gleise">
        {gleise.map((g) => (
          <li key={g.steig || "ohne"} className={`bf-gleis${g.jetzt ? " belegt" : ""}`}>
            <span className={`bf-nr${g.steig.length > 3 ? " lang" : ""}`} aria-label={`${bahn && /^\d/.test(g.steig) ? "Gleis" : "Steig"} ${g.steig || "ohne Angabe"}`}>{g.steig || "–"}</span>
            <span className="bf-inhalt">
              {g.jetzt ? <Zug e={g.jetzt} halt={t!.halt} jetzt={jetzt} onFahrt={onFahrt} /> : <span className="bf-frei klein">frei</span>}
              {g.naechste.length > 0 && (
                <span className="bf-naechste">
                  {g.naechste.map((e) => {
                    const v = verspaetung(e), r = himmelsrichtung(t!.halt, e.zielPunkt);
                    return (
                      <button key={e.fahrtId} className="bf-folgt" onClick={() => onFahrt(e.fahrtId, e.halt.id)}>
                        <span className="bf-zeit">{uhrzeit(e.zeit.geplant)}{v ? <span className={v > 0 ? "warn" : ""}> {v > 0 ? "+" : ""}{v}</span> : null}</span>
                        <LinienMarke vm={e.verkehrsmittel} linie={e.linie} />
                        <span className="bf-ziel">{e.richtung}{r ? <span className="klein"> · {r.name}</span> : null}{e.ausfall ? <strong className="warn"> fällt aus</strong> : null}</span>
                      </button>
                    );
                  })}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="klein bf-fuss">Fahrplan{t?.quellen.some((q) => q.id === "dbf" && q.zustand === "ok") ? " und DB-Fahrinfo" : ""} · Richtung = Himmelsrichtung zum Ziel der Fahrt · aktualisiert {uhrzeit(new Date(jetzt).toISOString())}</p>
    </div>
  );
}

function Zug({ e, halt, jetzt, onFahrt }: { e: Ereignis; halt: { lat: number; lon: number }; jetzt: number; onFahrt: (f: string, h: string) => void }) {
  const r = himmelsrichtung(halt, e.zielPunkt);
  const west = r ? r.grad > 180 : false;
  const bild = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fahrzeugSvg(fahrzeugTyp(e.verkehrsmittel, e.linie), 96, west))}`;
  const min = Math.max(0, Math.round((Date.parse(e.zeit.erwartet ?? e.zeit.geplant) - jetzt) / 60_000));
  const v = verspaetung(e);
  return (
    <button className={`bf-zug${west ? " west" : ""}`} onClick={() => onFahrt(e.fahrtId, e.halt.id)} aria-label={`${e.linie} nach ${e.richtung}, Abfahrt ${min ? `in ${min} min` : "jetzt"}`}>
      <img src={bild} alt="" width={64} height={32} />
      {r && <span className="bf-pfeil" aria-hidden title={`Richtung ${r.name}`}>{r.pfeil}</span>}
      <span className="bf-zuginfo">
        <span><LinienMarke vm={e.verkehrsmittel} linie={e.linie} /> <strong>{e.richtung}</strong></span>
        <span className="klein">{min ? `ab in ${min} min` : "fährt jetzt ab"} ({uhrzeit(e.zeit.geplant)}{v && e.zeit.erwartet ? <> <span className={v > 0 ? "erw-zeit spaet" : "erw-zeit frueh"}>{uhrzeit(e.zeit.erwartet)} {v > 0 ? "+" : ""}{v}</span></> : ""}){r ? ` · Ausfahrt Richtung ${r.name}` : ""}</span>
      </span>
    </button>
  );
}
