import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ALLE_VERKEHRSMITTEL, type BoardAntwort, type Ereignis, type FahrtDetail, type Halt, type NearbyAntwort, type Verkehrsmittel } from "@radar/contracts";
import { ApiFehler, board, fahrt as ladeFahrt, nearby } from "./api.ts";
import { ereignisText, herkunft, minutenBis, statusHinweise, uhrzeit, verspaetungMin, VM_KURZ, VM_NAME } from "./format.ts";
import { Karte } from "./Karte.tsx";

type Auswahl = { art: "fahrt"; id: string } | { art: "halt"; id: string } | null;
type Punkt = { lat: number; lon: number; quelle: "gps" | "karte" };

const RADIEN = [500, 1000, 2000];
const FENSTER = [15, 30, 60];
const AKTUALISIERUNG_MS = 30_000;

function useJetzt(intervall = 15_000): number {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), intervall); return () => clearInterval(i); }, [intervall]);
  return t;
}

function Zeit({ e, jetzt }: { e: Ereignis; jetzt: number }) {
  const v = verspaetungMin(e.zeit);
  const min = minutenBis(e.zeit, jetzt);
  return (
    <div className="zeit">
      <span className={e.ausfall ? "geplant gestrichen" : "geplant"}>{uhrzeit(e.zeit.geplant)}</span>
      {v !== null && !e.ausfall && <span className={v > 0 ? "abw spaet" : "abw puenktlich"}>{v > 0 ? `+${v}` : v === 0 ? "±0" : v}</span>}
      {!e.ausfall && <span className="bis">{min <= 0 ? "jetzt" : `${min} min`}</span>}
    </div>
  );
}

function EreignisZeile({ e, jetzt, onWahl, aktiv }: { e: Ereignis; jetzt: number; onWahl: () => void; aktiv: boolean }) {
  return (
    <li>
      <button className={`zeile${aktiv ? " aktiv" : ""}${e.ausfall ? " ausfall" : ""}`} onClick={onWahl} aria-label={ereignisText(e, jetzt)}>
        <span className={`linie vm-${e.verkehrsmittel}`} title={VM_NAME[e.verkehrsmittel]}>{e.linie || VM_KURZ[e.verkehrsmittel]}</span>
        <span className="mitte">
          <span className="richtung">{e.richtung}</span>
          <span className="ort">
            {e.halt.name}
            {e.halt.steig && <> · Steig {e.halt.steig}{e.halt.steigGeplant && e.halt.steigGeplant !== e.halt.steig && <strong className="wechsel"> (statt {e.halt.steigGeplant})</strong>}</>}
          </span>
          <span className="quelle">
            {e.ausfall && <strong className="warn">Fällt aus · </strong>}
            {e.haltEntfaellt && <strong className="warn">Halt entfällt · </strong>}
            {herkunft(e.zeit, jetzt)}
          </span>
        </span>
        <Zeit e={e} jetzt={jetzt} />
      </button>
    </li>
  );
}

function FahrtAnsicht({ f, onZurueck, jetzt }: { f: FahrtDetail; onZurueck: () => void; jetzt: number }) {
  return (
    <section aria-label={`Fahrtverlauf ${f.linie}`}>
      <button className="zurueck" onClick={onZurueck}>← Zurück zur Liste</button>
      <h2><span className={`linie vm-${f.verkehrsmittel}`}>{f.linie}</span> nach {f.richtung}</h2>
      <p className="klein">{VM_NAME[f.verkehrsmittel]} · {f.betreiber}{f.ausfall && <strong className="warn"> · Fahrt fällt aus</strong>}
        {f.verlauf.herkunft === "schematisch" && " · Verlauf schematisch (gestrichelt)"}</p>
      <ol className="verlauf">
        {f.halte.map((h, i) => {
          const z = h.abfahrt ?? h.ankunft;
          const vorbei = z ? Date.parse(z.erwartet ?? z.geplant) < jetzt : false;
          return (
            <li key={`${h.halt.id}-${i}`} className={`${vorbei ? "vorbei" : ""}${h.haltEntfaellt ? " entfaellt" : ""}`}>
              <span className="punkt" aria-hidden />
              <span className="hname">{h.halt.name}{h.halt.steig && <span className="klein"> · Steig {h.halt.steig}</span>}
                {h.haltEntfaellt && <strong className="warn"> · Halt entfällt</strong>}</span>
              <span className="hzeit">{h.ankunft && <>an {uhrzeit(h.ankunft.geplant)}<br /></>}{h.abfahrt && <>ab {uhrzeit(h.abfahrt.geplant)}</>}</span>
            </li>
          );
        })}
      </ol>
      <p className="klein">Zeiten: {f.halte[0]?.abfahrt ? herkunft(f.halte[0].abfahrt, jetzt) : "Fahrplan"} · Datenstand {f.datenstand}</p>
    </section>
  );
}

export function App() {
  const [punkt, setPunkt] = useState<Punkt | null>(null);
  const [radius, setRadius] = useState(1000);
  const [minuten, setMinuten] = useState(30);
  const [vm, setVm] = useState<Verkehrsmittel[]>([]);
  const [daten, setDaten] = useState<NearbyAntwort | null>(null);
  const [tafel, setTafel] = useState<BoardAntwort | null>(null);
  const [fahrtDetail, setFahrtDetail] = useState<FahrtDetail | null>(null);
  const [auswahl, setAuswahl] = useState<Auswahl>(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [gpsHinweis, setGpsHinweis] = useState<string | null>(null);
  const [offen, setOffen] = useState(true);
  const [geladenUm, setGeladenUm] = useState<number | null>(null);
  const jetzt = useJetzt();
  const abbruch = useRef<AbortController | null>(null);

  const laden = useCallback(async () => {
    if (!punkt) return;
    abbruch.current?.abort();
    const ac = new AbortController();
    abbruch.current = ac;
    setLaedt(true);
    try {
      const d = await nearby(punkt.lat, punkt.lon, radius, minuten, vm, ac.signal);
      setDaten(d); setFehler(null); setGeladenUm(Date.now());
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setFehler(e instanceof ApiFehler ? e.message : "Unbekannter Fehler");
    } finally {
      if (!ac.signal.aborted) setLaedt(false);
    }
  }, [punkt, radius, minuten, vm]);

  useEffect(() => { void laden(); }, [laden]);
  useEffect(() => {
    if (!punkt) return;
    const i = setInterval(() => { if (document.visibilityState === "visible") void laden(); }, AKTUALISIERUNG_MS);
    return () => clearInterval(i);
  }, [laden, punkt]);

  useEffect(() => {
    if (auswahl?.art !== "fahrt") { setFahrtDetail(null); return; }
    const ac = new AbortController();
    ladeFahrt(auswahl.id, ac.signal).then(setFahrtDetail).catch((e) => { if ((e as Error).name !== "AbortError") setFehler((e as Error).message); });
    return () => ac.abort();
  }, [auswahl]);

  useEffect(() => {
    if (auswahl?.art !== "halt") { setTafel(null); return; }
    const ac = new AbortController();
    board(auswahl.id, ac.signal).then(setTafel).catch((e) => { if ((e as Error).name !== "AbortError") setFehler((e as Error).message); });
    return () => ac.abort();
  }, [auswahl]);

  function standort() {
    if (!("geolocation" in navigator)) { setGpsHinweis("Dieses Gerät bietet keine Standortbestimmung. Tippe auf die Karte."); return; }
    setGpsHinweis("Standort wird bestimmt …");
    navigator.geolocation.getCurrentPosition(
      (p) => { setGpsHinweis(p.coords.accuracy > 200 ? `Standort ungenau (±${Math.round(p.coords.accuracy)} m)` : null); setPunkt({ lat: p.coords.latitude, lon: p.coords.longitude, quelle: "gps" }); setAuswahl(null); },
      (e) => setGpsHinweis(e.code === e.PERMISSION_DENIED ? "Standort nicht freigegeben. Tippe stattdessen auf die Karte." : "Standort nicht verfügbar. Tippe auf die Karte."),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }

  const hinweise = useMemo(() => statusHinweise((tafel ?? daten)?.quellen ?? []), [daten, tafel]);
  const ereignisse = auswahl?.art === "halt" ? tafel?.ereignisse ?? [] : daten?.ereignisse ?? [];
  const haltName = auswahl?.art === "halt" ? (tafel?.halt.name ?? daten?.halte.find((h) => h.id === auswahl.id)?.name) : null;
  const halte: Halt[] = daten?.halte ?? [];
  const alterSek = geladenUm ? Math.max(0, Math.round((jetzt - geladenUm) / 1000)) : null;

  return (
    <div className={`app${offen ? " offen" : ""}`}>
      <Karte
        punkt={punkt} radiusM={radius} halte={halte} fahrt={fahrtDetail}
        gewaehlterHalt={auswahl?.art === "halt" ? auswahl.id : null}
        onPunkt={(lat, lon) => { setPunkt({ lat, lon, quelle: "karte" }); setAuswahl(null); setGpsHinweis(null); }}
        onHalt={(id) => { setAuswahl({ art: "halt", id }); setOffen(true); }}
      />
      <aside className="panel" aria-label="Abfahrten">
        <button className="griff" onClick={() => setOffen(!offen)} aria-expanded={offen} aria-label={offen ? "Liste verkleinern" : "Liste aufziehen"}><span /></button>
        <header>
          <h1>Nahverkehr-Radar</h1>
          <button className="primaer" onClick={standort}>📍 Meinen Standort verwenden</button>
          <p className="klein erkl">Der Standort wird nur auf etwa 100 m gerundet an den Server geschickt. Ohne Freigabe: Punkt auf der Karte antippen.</p>
          {gpsHinweis && <p className="hinweis info" role="status">{gpsHinweis}</p>}
        </header>

        {punkt && !fahrtDetail && (
          <div className="filter" role="group" aria-label="Filter">
            <label>Umkreis
              <select value={radius} onChange={(e) => setRadius(Number(e.target.value))}>{RADIEN.map((r) => <option key={r} value={r}>{r >= 1000 ? `${r / 1000} km` : `${r} m`}</option>)}</select>
            </label>
            <label>Zeitraum
              <select value={minuten} onChange={(e) => setMinuten(Number(e.target.value))}>{FENSTER.map((m) => <option key={m} value={m}>{m} min</option>)}</select>
            </label>
            <div className="chips" role="group" aria-label="Verkehrsmittel">
              {ALLE_VERKEHRSMITTEL.filter((v) => v !== "sonstiges" && v !== "seilbahn").map((v) => (
                <button key={v} aria-pressed={vm.includes(v)} className={`chip vm-${v}`} onClick={() => setVm(vm.includes(v) ? vm.filter((x) => x !== v) : [...vm, v])}>{VM_NAME[v]}</button>
              ))}
            </div>
          </div>
        )}

        {hinweise.map((h, i) => <p key={i} className={`hinweis ${h.schwere}`} role={h.schwere === "fehler" ? "alert" : "status"}>{h.text}</p>)}
        {fehler && <p className="hinweis fehler" role="alert">{fehler} <button onClick={() => void laden()}>Erneut versuchen</button></p>}

        {fahrtDetail ? (
          <FahrtAnsicht f={fahrtDetail} jetzt={jetzt} onZurueck={() => setAuswahl(null)} />
        ) : !punkt ? (
          <p className="leer">Standort freigeben oder einen Punkt auf der Karte antippen, um Abfahrten in der Nähe zu sehen.</p>
        ) : (
          <section aria-label="Abfahrtsliste">
            <div className="kopf">
              {haltName ? <><button className="zurueck" onClick={() => setAuswahl(null)}>← Alle Halte</button><h2>{haltName}</h2></>
                : <h2>{halte.length} Halte · nächste {minuten} min</h2>}
              <span className="klein" aria-live="polite">{laedt ? "lädt …" : alterSek !== null ? `aktualisiert vor ${alterSek} s` : ""}</span>
            </div>
            {ereignisse.length === 0 && !laedt && <p className="leer">Keine Abfahrten im gewählten Zeitraum.</p>}
            <ul className="liste">
              {ereignisse.map((e) => (
                <EreignisZeile key={`${e.fahrtId}|${e.halt.id}`} e={e} jetzt={jetzt} aktiv={false}
                  onWahl={() => setAuswahl({ art: "fahrt", id: e.fahrtId })} />
              ))}
            </ul>
          </section>
        )}
        <footer className="klein">Fahrplan {daten?.datenstand ?? "–"} · <a href="/quellen.html">Quellen & Lizenzen</a></footer>
      </aside>
    </div>
  );
}
