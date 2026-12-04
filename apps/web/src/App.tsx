import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardAntwort, FahrtDetail, NearbyAntwort, Reise, Verkehrsmittel } from "@radar/contracts";
import { ApiFehler, board, fahrt as ladeFahrt, nearby } from "./api.ts";
import { statusHinweise, VM_NAME } from "./format.ts";
import { Karte } from "./Karte.tsx";
import { FahrtAnsicht, RadarAnsicht } from "./RadarAnsicht.tsx";
import { RouteAnsicht } from "./RouteAnsicht.tsx";
import { Begleitung } from "./Begleitung.tsx";
import { UiSymbol, VmSymbol, VM_FARBE } from "./symbole.tsx";

type Tab = "radar" | "route" | "info";
type Stufe = "klein" | "mittel" | "gross";
type Punkt = { lat: number; lon: number; quelle: "gps" | "karte" };

const AKTUALISIERUNG_MS = 30_000;
const TABS: { id: Tab; name: string; symbol: string }[] = [
  { id: "radar", name: "Radar", symbol: "radar" },
  { id: "route", name: "Route", symbol: "route" },
  { id: "info", name: "Info", symbol: "info" },
];

function useJetzt(intervall = 15_000): number {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), intervall); return () => clearInterval(i); }, [intervall]);
  return t;
}
function lesen<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T); } catch { return d; } }
function merken(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privat */ } }

function useBreit(): boolean {
  const [breit, setBreit] = useState(() => matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const mq = matchMedia("(min-width: 768px)");
    const f = () => setBreit(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return breit;
}

/** Handy: Blatt am unteren Rand, ziehbar zwischen drei Stufen. */
function useBlatt(stufe: Stufe, setStufe: (s: Stufe) => void) {
  const start = useRef<{ y: number; h: number } | null>(null);
  const [zug, setZug] = useState<number | null>(null);
  const hoehe: Record<Stufe, number> = { klein: 0.24, mittel: 0.52, gross: 0.9 };
  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, h: hoehe[stufe] * innerHeight };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    setZug(Math.min(innerHeight * 0.92, Math.max(innerHeight * 0.18, start.current.h + (start.current.y - e.clientY))));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (Math.abs(e.clientY - s.y) < 6) { setStufe(stufe === "klein" ? "mittel" : stufe === "mittel" ? "gross" : "klein"); setZug(null); return; }
    const anteil = (zug ?? s.h) / innerHeight;
    const naechste = (Object.entries(hoehe) as [Stufe, number][]).reduce((a, b) => (Math.abs(b[1] - anteil) < Math.abs(a[1] - anteil) ? b : a));
    setStufe(naechste[0]);
    setZug(null);
  };
  const style = { height: zug !== null ? `${zug}px` : `${hoehe[stufe] * 100}dvh` };
  return { griff: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }, style, ziehen: zug !== null };
}

export function App() {
  const breit = useBreit();
  const [tab, setTab] = useState<Tab>("radar");
  const [navOffen, setNavOffen] = useState(() => lesen("radar.nav", true));
  const [panelOffen, setPanelOffen] = useState(true);
  const [stufe, setStufe] = useState<Stufe>("mittel");
  const [fahrzeugeAn, setFahrzeugeAn] = useState(() => lesen("radar.fahrzeuge", true));
  const [fzStatus, setFzStatus] = useState<{ anzahl: number; hinweis: string | null }>({ anzahl: 0, hinweis: null });

  const [punkt, setPunkt] = useState<Punkt | null>(null);
  const [radius, setRadius] = useState(1000);
  const [minuten, setMinuten] = useState(30);
  const [vm, setVm] = useState<Verkehrsmittel[]>([]);
  const [daten, setDaten] = useState<NearbyAntwort | null>(null);
  const [tafel, setTafel] = useState<BoardAntwort | null>(null);
  const [haltAuswahl, setHaltAuswahl] = useState<string | null>(null);
  const [fahrtId, setFahrtId] = useState<string | null>(null);
  const [fahrtDetail, setFahrtDetail] = useState<FahrtDetail | null>(null);
  const [reise, setReise] = useState<Reise | null>(null);
  const [eigenePos, setEigenePos] = useState<{ lat: number; lon: number; genauigkeitM: number } | null>(null);
  // Laufende Begleitung überdauert einen Neustart der App (z. B. Tipp auf die Mitteilung)
  const [begleitung, setBegleitung] = useState<Reise | null>(() => {
    const r = lesen<Reise | null>("radar.begleitung", null);
    return r && Date.parse(r.ende) > Date.now() - 30 * 60_000 ? r : null;
  });
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [gpsHinweis, setGpsHinweis] = useState<string | null>(null);
  const [geladenUm, setGeladenUm] = useState<number | null>(null);
  const jetzt = useJetzt();
  const abbruch = useRef<AbortController | null>(null);
  const blatt = useBlatt(stufe, setStufe);

  useEffect(() => merken("radar.nav", navOffen), [navOffen]);
  useEffect(() => merken("radar.fahrzeuge", fahrzeugeAn), [fahrzeugeAn]);
  useEffect(() => { merken("radar.begleitung", begleitung); if (begleitung) setTab("route"); }, [begleitung]);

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
    if (!fahrtId) { setFahrtDetail(null); return; }
    const ac = new AbortController();
    ladeFahrt(fahrtId, ac.signal).then(setFahrtDetail).catch((e) => { if ((e as Error).name !== "AbortError") setFehler((e as Error).message); });
    return () => ac.abort();
  }, [fahrtId]);

  useEffect(() => {
    if (!haltAuswahl) { setTafel(null); return; }
    const ac = new AbortController();
    board(haltAuswahl, ac.signal).then(setTafel).catch((e) => { if ((e as Error).name !== "AbortError") setFehler((e as Error).message); });
    return () => ac.abort();
  }, [haltAuswahl]);

  function standort() {
    if (!("geolocation" in navigator)) { setGpsHinweis("Keine Standortbestimmung verfügbar. Tippe auf die Karte."); return; }
    setGpsHinweis("Standort wird bestimmt …");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGpsHinweis(p.coords.accuracy > 200 ? `Standort ungenau (±${Math.round(p.coords.accuracy)} m)` : null);
        setPunkt({ lat: p.coords.latitude, lon: p.coords.longitude, quelle: "gps" });
        setHaltAuswahl(null); setFahrtId(null);
      },
      (e) => setGpsHinweis(e.code === e.PERMISSION_DENIED ? "Standort nicht freigegeben. Tippe stattdessen auf die Karte." : "Standort nicht verfügbar. Tippe auf die Karte."),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }

  const zeigePanel = () => { if (breit) setPanelOffen(true); else if (stufe === "klein") setStufe("mittel"); };
  const quellen = (tafel ?? daten)?.quellen ?? [];
  const hinweise = useMemo(() => statusHinweise(quellen), [quellen]);
  const alterSek = geladenUm ? Math.max(0, Math.round((jetzt - geladenUm) / 1000)) : null;

  const inhalt = begleitung && tab === "route" && !fahrtDetail ? (
    <Begleitung reise={begleitung} onBeenden={() => setBegleitung(null)} onPosition={setEigenePos}
      onAlternative={(pos) => { setBegleitung(null); setPunkt({ ...pos, quelle: "gps" }); setTab("route"); }} />
  ) : fahrtDetail ? (
    <FahrtAnsicht f={fahrtDetail} jetzt={jetzt} onZurueck={() => setFahrtId(null)} />
  ) : tab === "radar" ? (
    <RadarAnsicht punkt={punkt} radius={radius} setRadius={setRadius} minuten={minuten} setMinuten={setMinuten} vm={vm} setVm={setVm}
      daten={daten} tafel={tafel} haltAuswahl={haltAuswahl} laedt={laedt} alterSek={alterSek} jetzt={jetzt} gpsHinweis={gpsHinweis}
      onStandort={standort} onHaltZurueck={() => setHaltAuswahl(null)} onFahrt={(id) => setFahrtId(id)} />
  ) : tab === "route" ? (
    <RouteAnsicht standort={punkt?.quelle === "gps" ? punkt : null} bias={punkt} jetzt={jetzt} onReise={setReise} onFahrt={(id) => setFahrtId(id)}
      onBegleiten={(r) => { setBegleitung(r); setReise(r); }} />
  ) : (
    <InfoAnsicht fahrzeugeAn={fahrzeugeAn} setFahrzeugeAn={setFahrzeugeAn} datenstand={daten?.datenstand ?? null} />
  );

  return (
    <div className={`app ${breit ? "breit" : "schmal"} ${navOffen ? "nav-offen" : "nav-zu"} ${panelOffen ? "panel-offen" : "panel-zu"}`}>
      <Karte
        punkt={tab === "radar" ? punkt : null} radiusM={tab === "radar" && punkt ? radius : null}
        halte={tab === "radar" ? daten?.halte ?? [] : []} fahrt={fahrtDetail} reise={tab === "route" ? begleitung ?? reise : null}
        gewaehlterHalt={haltAuswahl} fahrzeugeAn={fahrzeugeAn} onFahrzeugStatus={setFzStatus} eigenePosition={eigenePos}
        onPunkt={(lat, lon) => { if (tab !== "radar") return; setPunkt({ lat, lon, quelle: "karte" }); setHaltAuswahl(null); setFahrtId(null); setGpsHinweis(null); }}
        onHalt={(id) => { setTab("radar"); setHaltAuswahl(id); setFahrtId(null); zeigePanel(); }}
        onFahrt={(id) => { setFahrtId(id); zeigePanel(); }}
      />

      <nav className="navigation" aria-label="Hauptnavigation">
        {breit && (
          <button className="nav-schalter" onClick={() => setNavOffen(!navOffen)} aria-label={navOffen ? "Navigation einklappen" : "Navigation ausklappen"} aria-expanded={navOffen}>
            <UiSymbol name={navOffen ? "links" : "rechts"} />
          </button>
        )}
        {breit && navOffen && <div className="marke"><span className="marke-logo"><UiSymbol name="radar" /></span> Nahverkehr-Radar</div>}
        {TABS.map((t) => (
          <button key={t.id} className={`nav-tab${tab === t.id ? " aktiv" : ""}`} aria-current={tab === t.id ? "page" : undefined}
            onClick={() => { setTab(t.id); setFahrtId(null); if (breit) setPanelOffen(true); else if (stufe === "klein") setStufe("mittel"); }}>
            <UiSymbol name={t.symbol} /><span className="nav-text">{t.name}</span>
          </button>
        ))}
        <button className={`nav-tab fz-schalter${fahrzeugeAn ? " aktiv-an" : ""}`} aria-pressed={fahrzeugeAn} onClick={() => setFahrzeugeAn(!fahrzeugeAn)}
          title="Fahrzeuge nach Fahrplan anzeigen">
          <VmSymbol vm="bus" groesse={22} /><span className="nav-text">Fahrzeuge</span>
        </button>
      </nav>

      <aside className={`panel${blatt.ziehen ? " zieht" : ""}`} aria-label={TABS.find((t) => t.id === tab)?.name} style={breit ? undefined : blatt.style}>
        {!breit && <div className="griff" role="button" tabIndex={0} aria-label="Liste größer oder kleiner" {...blatt.griff}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setStufe(stufe === "klein" ? "mittel" : stufe === "mittel" ? "gross" : "klein"); }}><span /></div>}
        {breit && (
          <button className="panel-schalter" onClick={() => setPanelOffen(!panelOffen)} aria-label={panelOffen ? "Bereich einklappen" : "Bereich ausklappen"} aria-expanded={panelOffen}>
            <UiSymbol name={panelOffen ? "links" : "rechts"} groesse={18} />
          </button>
        )}
        <div className="panel-inhalt">
          {hinweise.map((h, i) => <p key={i} className={`hinweis ${h.schwere}`} role={h.schwere === "fehler" ? "alert" : "status"}>{h.text}</p>)}
          {fehler && <p className="hinweis fehler" role="alert">{fehler} <button className="link" onClick={() => { setFehler(null); void laden(); }}>Erneut versuchen</button></p>}
          {fahrzeugeAn && fzStatus.hinweis && tab === "radar" && <p className="hinweis info klein">{fzStatus.hinweis}</p>}
          {inhalt}
        </div>
      </aside>
    </div>
  );
}

function InfoAnsicht({ fahrzeugeAn, setFahrzeugeAn, datenstand }: { fahrzeugeAn: boolean; setFahrzeugeAn: (b: boolean) => void; datenstand: string | null }) {
  return (
    <section aria-label="Info und Einstellungen">
      <h2>Legende</h2>
      <ul className="legende">
        {(["fernzug", "regionalzug", "s_bahn", "u_bahn", "tram", "bus", "faehre"] as const).map((v) => (
          <li key={v}><span className="legende-symbol" style={{ background: VM_FARBE[v] }}><VmSymbol vm={v} groesse={18} /></span>{VM_NAME[v]}</li>
        ))}
      </ul>
      <h2>Fahrzeuge auf der Karte</h2>
      <label className="schalter"><input type="checkbox" checked={fahrzeugeAn} onChange={(e) => setFahrzeugeAn(e.target.checked)} /> Fahrzeuge anzeigen</label>
      <p className="klein">Die Fahrzeuge stehen dort, wo sie laut Fahrplan gerade sein müssten. Das ist <strong>keine Live-Position</strong>: Verspätungen und Ausfälle sind darin noch nicht enthalten.</p>
      <h2>Daten</h2>
      <p className="klein">Fahrplan {datenstand ?? "–"} · Echtzeit noch nicht freigegeben · Bahnhofstafeln über eigene DBF-Instanz</p>
      <p><a href="/quellen.html">Quellen und Lizenzen</a></p>
    </section>
  );
}
