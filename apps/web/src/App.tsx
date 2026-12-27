import { createPortal } from "react-dom";
import { heimatAnKontoMelden } from "./heimat.ts";
import { KontoUebernehmen } from "./KontoUebernehmen.tsx";
import { beidseitig, useFreunde } from "./freunde.ts";
import type { KartenPosition } from "./Begleitung.tsx";
import { positionMerken } from "./standort.ts";
import { abschluesseNachpruefen, gefeiertMerken, offenUndBestaetigt, ungefeiert } from "./abschluss.ts";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { simulation, simulationAbonnieren, simUhrzeit, testFlag, TESTPARTNER, useTestmodus, useTestpartner } from "./testmodus.ts";
import { SAISONS, saisonSimuliert } from "./wirtschaft.ts";
import type { BoardAntwort, FahrtDetail, LiveSchritt, NearbyAntwort, Reise, Verkehrsmittel } from "@radar/contracts";
import { aktion } from "./kollektionenSpiel.ts";
import { favoritVmAuffrischen } from "./favoriten.ts";
import { ApiFehler, board, FAVORIT_PREFIX, fahrt as ladeFahrt, nearby } from "./api.ts";
import { statusHinweise, uhrzeit, VM_NAME } from "./format.ts";
import { inDeutschland, Karte } from "./Karte.tsx";
import { FahrtAnsicht, LinienMarke, RadarAnsicht } from "./RadarAnsicht.tsx";
import { BahnhofAnsicht } from "./BahnhofAnsicht.tsx";
import { RouteAnsicht } from "./RouteAnsicht.tsx";
import { Begleitung } from "./Begleitung.tsx";
import { Logo } from "./Logo.tsx";
import { FahrtenAnsicht } from "./FahrtenAnsicht.tsx";
import { EinladungDialog } from "./Einladungen.tsx";
import { EinstellungenAnsicht } from "./EinstellungenAnsicht.tsx";
import { setzen as einstellungSetzen, useDunkel, useEinstellungen } from "./einstellungen.ts";
import { useRadarHinweise } from "./hinweise.ts";
import { abonnieren as fahrtenAbonnieren, abgelaufeneBegleitungenBeenden, altbestandUebernehmen, begleitungBeenden, fahrt as gespeicherteFahrt, merken as fahrtMerken, type FahrtSuche } from "./fahrten.ts";
import { kartenbildSvg, UiSymbol, VmSymbol } from "./symbole.tsx";
import { AnmeldeSeite, KontoBereich, ModerationAnsicht } from "./KontoBereich.tsx";
import { BetriebAnsicht } from "./BetriebAnsicht.tsx";
import { kontoAktualisieren, kontoStand, linkParameterAuswerten, useKonto } from "./konto.ts";
import { useKartenFokus } from "./kartenfokus.ts";
import { useGewinne } from "./spiel.ts";
import { gemeinsamPruefen, geschenkePruefen, useMitfahrer } from "./sozial.ts";
import { KopfBild, ProfilAnsicht } from "./ProfilAnsicht.tsx";
import type { Zustand } from "./figur.ts";
import { begleitungEnde, nachUpdate, neuLaden, useAutoUpdate } from "./version.ts";
import { Einfuehrung, einfuehrungGesehen } from "./Einfuehrung.tsx";
import { AppInstallieren, type GpsFehler } from "./AppInstallieren.tsx";
import { abonnieren, aktuelleLage, direktInstallierbar, laeuftAlsApp, sollFragen, type Anlass } from "./appInstallation.ts";
import { zaehlen } from "./messung.ts";
import { useJetzt } from "./uhr.ts";
import { KofiDank } from "./KofiDank.tsx";
import type { Sprungziel } from "./sprung.ts";

type Tab = "radar" | "route" | "fahrten" | "meinradar" | "einstellungen";
/** Panel: zu (nur Kopf) · auf (~60 %) · gross (~88 %). Wechsel nur per Knopf (Bedienkonzept v2). */
type Panel = "zu" | "auf" | "gross";
type Punkt = { lat: number; lon: number; quelle: "gps" | "karte"; genauigkeitM?: number };

const AKTUALISIERUNG_MS = 30_000;
const GPS_WARTEN_MS = 5_000;
const GPS_LAEUFT = "Standort wird bestimmt …";
const GPS_WARTET = "Der Browser hat noch keinen Standort geliefert. Du kannst eine Haltestelle suchen oder einen Punkt auf der Karte wählen.";
const TABS: { id: Tab; name: string; symbol: string }[] = [
  { id: "radar", name: "In der Nähe", symbol: "radar" },
  { id: "route", name: "Route", symbol: "route" },
  { id: "fahrten", name: "Fahrten", symbol: "liste" },
  { id: "meinradar", name: "Mein Radar", symbol: "figur" },
  { id: "einstellungen", name: "Einstellungen", symbol: "zahnrad" },
];

/** Stabile leere Liste: ein neues [] je Render ließ die Karte Halte- und Steigebene bei jedem Render neu schreiben. */
const KEINE_HALTE: ComponentProps<typeof Karte>["halte"] = [];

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

export interface LiveStatus { schritt: LiveSchritt | null; erinnerungUm: string | null; erinnerungStatus: string | null }

function LiveLeiste({ live, jetzt, onOeffnen }: { live: LiveStatus; jetzt: number; onOeffnen: () => void }) {
  const s = live.schritt;
  if (!s) return null;
  const min = Math.round((Date.parse(s.bis ?? s.zeit) - jetzt) / 60_000);
  return (
    <button className="live-leiste" onClick={onOeffnen} aria-label={`Live: ${s.titel}, ${s.text}, ${min > 0 ? `in ${min} Minuten` : "jetzt"}. Begleitung öffnen`}>
      <span className="live-punkt" aria-hidden />
      <span className="live-inhalt">
        <span className="live-titel">{s.linie && s.verkehrsmittel ? <LinienMarke vm={s.verkehrsmittel} linie={s.linie} /> : null} {s.titel}</span>
        <span className="live-text">{s.text}</span>
      </span>
      <span className="live-zeit"><strong>{min > 0 ? min : "jetzt"}</strong>{min > 0 && <span>min</span>}</span>
    </button>
  );
}

/** Testmodus: simulierte Uhrzeit der Begleit-Simulation (nur Admins sehen den Testmodus). */
function SimUhr() {
  const [, neu] = useState(0);
  // Nur ticken, solange wirklich simuliert wird (sonst 2 Renderings je Sekunde ohne Inhalt)
  const aktiv = Boolean(simUhrzeit() || simulation());
  useEffect(() => {
    // Start/Sprung/Stopp der Simulation melden sich selbst – kein 5-s-Nachsehen
    if (!aktiv) return simulationAbonnieren(() => neu((n) => n + 1));
    const i = setInterval(() => neu((n) => n + 1), 500); return () => clearInterval(i);
  }, [aktiv]);
  const u = simUhrzeit();
  if (!u && !simulation()) return null;
  const t = new Date(u ? u.ms : Date.now());
  return <span className="sim-uhr" aria-label="Simulierte Uhrzeit"> · 🕒 {t.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}{u && u.faktor > 1 ? ` · ${u.faktor}×` : ""}</span>;
}

/** Start, solange der Kontostatus fehlt: Ladebild, nach Fehlschlag ein klarer Hinweis mit „Erneut versuchen“. */
function StartBildschirm({ fehler }: { fehler: boolean }) {
  const [versucht, setVersucht] = useState(false);
  return (
    <div className="anmelde-seite start-laden" role="status" aria-live="polite">
      <div className="anmelde-box">
        <Logo groesse={72} />
        <h1>Nahverkehr-Radar</h1>
        {!fehler ? <p className="anmelde-unter">Verbinde mit dem Server …</p> : (
          <>
            <p className="hinweis fehler">Der Server ist gerade nicht erreichbar. Prüfe die Internetverbindung. Manche Browser-Schutzfunktionen (z. B. Tracker- oder Werbeblocker) blockieren die Verbindung – dann diese Seite dort als vertrauenswürdig markieren.</p>
            <button className="primaer" disabled={versucht} onClick={async () => { setVersucht(true); await kontoAktualisieren(); setVersucht(false); }}>{versucht ? "Verbinde …" : "Erneut versuchen"}</button>
          </>
        )}
      </div>
    </div>
  );
}

export function App() {
  zaehlen("appRender");
  const breit = useBreit();
  const [nachUpd] = useState(() => nachUpdate<{ tab: Tab }>());
  const [tab, setTab] = useState<Tab>(() => nachUpd?.tab ?? "radar");
  const [updateHinweis, setUpdateHinweis] = useState(Boolean(nachUpd));
  useEffect(() => { if (updateHinweis) { const t = setTimeout(() => setUpdateHinweis(false), 3500); return () => clearTimeout(t); } }, [updateHinweis]);
  const [navOffen, setNavOffen] = useState(() => lesen("radar.nav", true));
  const [panel, setPanel] = useState<Panel>("auf");
  const einst = useEinstellungen();
  const dunkel = useDunkel();
  const fahrzeugeAn = einst.fahrzeuge;
  const setFahrzeugeAn = (b: boolean) => einstellungSetzen({ fahrzeuge: b });
  const [fzStatus, setFzStatus] = useState<{ anzahl: number; hinweis: string | null }>({ anzahl: 0, hinweis: null });

  const [punkt, setPunkt] = useState<Punkt | null>(null);
  const [radius, setRadius] = useState(1000);
  const [minuten, setMinuten] = useState(30);
  const [vm, setVm] = useState<Verkehrsmittel[]>([]);
  const [daten, setDaten] = useState<NearbyAntwort | null>(null);
  const [tafel, setTafel] = useState<BoardAntwort | null>(null);
  const [haltAuswahl, setHaltAuswahl] = useState<string | null>(null);
  const [einstStart, setEinstStart] = useState<{ seite: "konto"; n: number } | null>(null);
  /** Bahnhofsansicht (eigenes Fenster über der Karte) */
  const [bahnhof, setBahnhof] = useState<string | null>(null);
  const [fahrtId, setFahrtId] = useState<string | null>(null);
  const [fahrtEinstieg, setFahrtEinstieg] = useState<string | null>(null);
  const [fahrtDetail, setFahrtDetail] = useState<FahrtDetail | null>(null);
  const [reise, setReise] = useState<Reise | null>(null);
  const [eigenePos, setEigenePos] = useState<KartenPosition | null>(null);
  // Getrennt nach Live- und Testmodus; nur wiederherstellen, wenn die Fahrt noch als begleitet in „Meine Fahrten“ steht
  const BEGL_KEY = testFlag() ? "radar.test.begleitung" : "radar.begleitung";
  useState(() => { abgelaufeneBegleitungenBeenden(); return 0; });
  const [begleitung, setBegleitung] = useState<Reise | null>(() => {
    const r = lesen<Reise | null>(BEGL_KEY, null);
    // Ende inkl. Verspätung: eine verspätete Begleitung kommt nach Neustart/Update vollständig zurück
    return r && begleitungEnde(r) > Date.now() - 30 * 60_000 && gespeicherteFahrt(r.id)?.begleitet ? r : null;
  });
  const [begleitungSicht, setBegleitungSicht] = useState(false);
  const [kartenHinweis, setKartenHinweis] = useState<{ lat: number; lon: number; text: string } | null>(null);
  useEffect(() => { if (!kartenHinweis) return; const t = setTimeout(() => setKartenHinweis(null), 7000); return () => clearTimeout(t); }, [kartenHinweis]);
  const [live, setLive] = useState<LiveStatus>({ schritt: null, erinnerungUm: null, erinnerungStatus: null });
  const [routeFokus, setRouteFokus] = useState(0);
  const [vorlage, setVorlage] = useState<FahrtSuche | null>(null);
  const [kamera, setKamera] = useState<{ art: "strecke" | "ich" | "fahrzeug"; n: number } | null>(null);
  const [fzFolgt, setFzFolgt] = useState(false);
  const [zentrieren, setZentrieren] = useState(0);
  const [ichZustand, setIchZustand] = useState<{ zustand: Zustand; farbe?: string } | null>(null);
  const fokus = useKartenFokus();
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const neueVersion = useAutoUpdate(() => ({ tab: tabRef.current }));
  // „Auf der Karte zeigen“: großes Panel auf mittlere Höhe, damit die Karte sichtbar ist (Folge eines Tipps, kein Automatismus)
  useEffect(() => { if (fokus) setPanel((p) => (p === "gross" ? "auf" : p)); }, [fokus?.n]);
  const [folgt, setFolgt] = useState(false);
  useEffect(() => { altbestandUebernehmen(begleitung); }, []);
  const konto = useKonto();
  // Kurzanleitung: einmal beim ersten Start (nach Anmeldung bzw. im offenen Modus), sonst über Einstellungen
  const [anleitung, setAnleitung] = useState(false);
  useEffect(() => { if (konto.stand && (konto.stand.zugang === "offen" || konto.stand.angemeldet) && !einfuehrungGesehen()) setAnleitung(true); }, [konto.stand?.angemeldet, konto.stand?.zugang]);
  // zur Installation einladen – nach der Kurzanleitung, bei späteren Starts wieder (bis installiert), bei Standortproblemen
  const [installAnlass, setInstallAnlass] = useState<Anlass | null>(null);
  const [gpsFehler, setGpsFehler] = useState<GpsFehler>(null);
  const installFragen = (a: Anlass) => { if (sollFragen(a, aktuelleLage())) setInstallAnlass(a); };
  useEffect(() => {
    if (!konto.stand || !(konto.stand.zugang === "offen" || konto.stand.angemeldet) || !einfuehrungGesehen()) return;
    const t = setTimeout(() => installFragen("start"), 4000);
    // Chrome/Edge melden „installierbar“ teils erst später – dann noch einmal prüfen (direkt mit einem Klick)
    const ab = abonnieren(() => { if (direktInstallierbar()) installFragen("start"); });
    return () => { clearTimeout(t); ab(); };
  }, [konto.stand?.angemeldet, konto.stand?.zugang]);
  // Heimathalte einmalig beim Server nachtragen (Monatsregel gilt geräteübergreifend)
  useEffect(() => { if (konto.stand?.angemeldet) void heimatAnKontoMelden(); }, [konto.stand?.angemeldet]);
  // Geschenke abholen und nachträglich gemeinsame Fahrten finden – beim Anmelden und wenn die App wieder sichtbar wird
  useEffect(() => {
    if (!konto.stand?.angemeldet) return;
    const pruefen = () => { if (document.visibilityState === "visible") { void geschenkePruefen(); void gemeinsamPruefen(null); } };
    pruefen();
    document.addEventListener("visibilitychange", pruefen);
    return () => document.removeEventListener("visibilitychange", pruefen);
  }, [konto.stand?.angemeldet]);
  // Offene Reiseabschlüsse beim Öffnen nachprüfen: eine einzelne Standortabfrage, nur sichtbar, nur mit erteilter
  // Freigabe (kein Dialog), nur wenn eine bestätigte Reise noch auf ihre Zielnähe wartet. Jubel einmalig nachholen.
  const begleitungId = begleitung?.id ?? null;
  useEffect(() => {
    let zu = false; let jubel: ReturnType<typeof setTimeout> | undefined;
    const feiern = () => {
      const f = ungefeiert().find((x) => x.reiseId !== begleitungId);
      if (!f) return;
      gefeiertMerken(f.reiseId);
      setIchZustand({ zustand: "ankunft" });
      jubel = setTimeout(() => { if (!zu) setIchZustand(null); }, 8000);
    };
    const pruefen = async () => {
      if (document.visibilityState !== "visible") return;
      abschluesseNachpruefen(null);
      const offen = offenUndBestaetigt().filter((x) => x.reiseId !== begleitungId);
      if (offen.length && "geolocation" in navigator) {
        const frei = await navigator.permissions?.query({ name: "geolocation" }).then((r) => r.state === "granted").catch(() => false);
        if (frei && !zu) await new Promise<void>((fertig) => navigator.geolocation.getCurrentPosition((p) => {
          positionMerken(p);
          abschluesseNachpruefen({ lon: p.coords.longitude, lat: p.coords.latitude, genauigkeitM: p.coords.accuracy, zeit: p.timestamp });
          fertig();
        }, () => fertig(), { enableHighAccuracy: true, maximumAge: 60_000, timeout: 15_000 }));
      }
      if (!zu) feiern();
    };
    void pruefen();
    document.addEventListener("visibilitychange", pruefen);
    return () => { zu = true; if (jubel) clearTimeout(jubel); document.removeEventListener("visibilitychange", pruefen); };
  }, [begleitungId]);
  const [moderation, setModeration] = useState(false);
  const [betriebSicht, setBetriebSicht] = useState(false);
  const [kiezStart, setKiezStart] = useState(0);
  const [freundeStart, setFreundeStart] = useState(0);
  // Tipp auf „Mein Radar“ im Menü führt immer zur Übersicht zurück, auch aus Kiez/Freunde/Figur
  const [profilNeu, setProfilNeu] = useState(0);
  const [kiezZuletzt, setKiezZuletzt] = useState(true);
  // Sprung an eine bestimmte Stelle in Mein Radar (Editor, Laden-Reiter, Erfolge …) oder zum Konto
  const [sprung, setSprung] = useState<(Sprungziel & { n: number }) | null>(null);
  useEffect(() => {
    const auf = (e: Event) => {
      const z = (e as CustomEvent<Sprungziel>).detail;
      setFahrtId(null); setModeration(false); setBegleitungSicht(false); setPanel((x) => (x === "zu" ? "auf" : x));
      if (z.ziel === "konto") { setTab("einstellungen"); setEinstStart({ seite: "konto", n: Date.now() }); return; }
      setTab("meinradar"); setKiezStart(0); setFreundeStart(0); setSprung({ ...z, n: Date.now() });
    };
    window.addEventListener("radar:oeffnen", auf);
    return () => window.removeEventListener("radar:oeffnen", auf);
  }, []);
  useEffect(() => {
    const oeffnen = (kiez: boolean) => { setTab("meinradar"); setFahrtId(null); setModeration(false); setBegleitungSicht(false); setKiezZuletzt(kiez); setSprung(null); if (kiez) setKiezStart((n) => n + 1); else setFreundeStart((n) => n + 1); setPanel((x) => (x === "zu" ? "auf" : x)); };
    const kiez = () => oeffnen(true), freunde = () => oeffnen(false);
    window.addEventListener("radar:kiez-oeffnen", kiez);
    window.addEventListener("radar:freunde-oeffnen", freunde);
    return () => { window.removeEventListener("radar:kiez-oeffnen", kiez); window.removeEventListener("radar:freunde-oeffnen", freunde); };
  }, []);
  const [kontoMeldung, setKontoMeldung] = useState<{ art: "angemeldet" | "einladung" | "fehler"; text: string } | null>(null);
  // Anmelde-/Einladungslink aus der E-Mail auswerten, sonst nur Status holen
  useEffect(() => {
    void (async () => {
      const m = await linkParameterAuswerten();
      if (!m) { await kontoAktualisieren(); return; }
      setKontoMeldung(m); setTab("einstellungen");
      if (m.art === "angemeldet") setTimeout(() => setKontoMeldung(null), 8000);
      if (!kontoStand()) await kontoAktualisieren(); // Einladungslink: Status trotzdem holen (sonst bliebe das Ladebild)
    })();
  }, []);
  /** Neue Begleitung starten: eine laufende wird vorher sauber beendet (Erinnerung und Live-Updates stoppen). */
  const begleiten = (r: Reise) => {
    if (begleitung && begleitung.id !== r.id) void begleitungBeenden(begleitung.id);
    fahrtMerken(r, null, true); // sofort in „Meine Fahrten“ führen, damit Löschen dort die Begleitung beendet
    setBegleitung(r); setReise(r); setFahrtId(null);
  };
  // Begleitung endet, wenn ihre Fahrt in „Meine Fahrten“ gelöscht oder dort beendet wird – auch über die Konto-Sicherung
  // von einem anderen Gerät. Server-seitig stoppen loeschen()/begleitungBeenden() bereits Erinnerung und Live-Updates.
  useEffect(() => {
    if (!begleitung) return;
    // Neue Begleitungen stehen ab begleiten() in „Meine Fahrten“; fehlt die Fahrt (gelöscht, auch schon vor dem Start
    // dieser Version) oder ist sie dort nicht mehr begleitet, ist die Begleitung beendet.
    const pruefen = () => {
      if (gespeicherteFahrt(begleitung.id)?.begleitet) return;
      setBegleitung(null); setBegleitungSicht(false); setEigenePos(null);
    };
    pruefen();
    return fahrtenAbonnieren(pruefen);
  }, [begleitung?.id]);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [gpsHinweis, setGpsHinweis] = useState<string | null>(null);
  // Laufende Ortung (höchstens eine). „abgeloest“: inzwischen manuell gewählt – ein spätes Ergebnis ändert dann nichts.
  const ortung = useRef<{ abgeloest: boolean } | null>(null);
  const [ortungLaeuft, setOrtungLaeuft] = useState<"laeuft" | "wartet" | null>(null);
  const manuellGewaehlt = () => { if (ortung.current) ortung.current.abgeloest = true; };
  const [geladenUm, setGeladenUm] = useState<number | null>(null);
  const jetzt = useJetzt(5_000);
  // Panel ist nur so hoch wie sein Inhalt – Kartenknöpfe und Standortknopf folgen der echten Höhe (--panel-h)
  // Callback-Ref: das Panel entsteht erst nach dem Startbildschirm
  const panelBeobachter = useRef<ResizeObserver | null>(null);
  const panelRef = useCallback((el: HTMLElement | null) => {
    panelBeobachter.current?.disconnect(); panelBeobachter.current = null;
    if (!el) return;
    const setzen = () => { document.documentElement.style.setProperty("--panel-h", `${Math.round(el.getBoundingClientRect().height)}px`); window.dispatchEvent(new Event("radar:panel-groesse")); };
    panelBeobachter.current = new ResizeObserver(setzen); panelBeobachter.current.observe(el); setzen();
  }, []);
  const abbruch = useRef<AbortController | null>(null);

  useEffect(() => merken("radar.nav", navOffen), [navOffen]);
  useEffect(() => {
    merken(BEGL_KEY, begleitung);
    if (begleitung) { setTab("route"); setBegleitungSicht(true); } else setLive({ schritt: null, erinnerungUm: null, erinnerungStatus: null });
  }, [begleitung]);
  // Link aus der Mail „Neue Zugangsanfrage“ öffnet die Moderation
  useEffect(() => { const q = new URLSearchParams(location.search); if (q.has("moderation")) { setTab("einstellungen"); setModeration(true); } if (q.has("betrieb")) { setTab("einstellungen"); setBetriebSicht(true); } if (q.get("fahrten") === "einladungen") setTab("fahrten"); }, []);
  // Tipp auf eine Mitteilung öffnet die Begleitung
  useEffect(() => { if (new URLSearchParams(location.search).has("begleitung") && begleitung) { setBegleitungSicht(true); setTab("route"); } }, []);

  const laden = useCallback(async () => {
    if (!punkt) return;
    abbruch.current?.abort();
    const ac = new AbortController();
    abbruch.current = ac;
    setLaedt(true);
    try {
      const d = await nearby(punkt.lat, punkt.lon, radius, minuten, vm, ac.signal);
      for (const h of d.halte) if (h.schluessel) favoritVmAuffrischen(h.schluessel, h.verkehrsmittel); // gleichnamige Favoriten unterscheidbar machen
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
    board(haltAuswahl, ac.signal).then((t) => { setTafel(t); aktion.tafel(); favoritVmAuffrischen(t.halt.schluessel, t.halt.verkehrsmittel); }).catch((e) => { if ((e as Error).name !== "AbortError") setFehler((e as Error).message); });
    return () => ac.abort();
  }, [haltAuswahl]);

  function standort() {
    if (!("geolocation" in navigator)) { setGpsHinweis("Keine Standortbestimmung verfügbar. Tippe auf die Karte."); return; }
    // Keine zweite Anfrage, solange eine läuft – erneutes Tippen übernimmt die laufende wieder.
    if (ortung.current) { ortung.current.abgeloest = false; setGpsHinweis(ortungLaeuft === "wartet" ? GPS_WARTET : GPS_LAEUFT); return; }
    const lauf = { abgeloest: false };
    ortung.current = lauf;
    setOrtungLaeuft("laeuft");
    setGpsHinweis(GPS_LAEUFT);
    // Der Timeout der Ortung zählt erst nach der Freigabe; wartet der Browser auf eine Antwort (oder zeigt
    // keinen Dialog), kommt lange nichts. Dann neutral auf Suche und Karte hinweisen – keine Ablehnung.
    const warten = setTimeout(() => {
      if (ortung.current !== lauf) return;
      setOrtungLaeuft("wartet");
      if (lauf.abgeloest) return;
      setGpsHinweis(GPS_WARTET);
      setPanel((x) => (x === "zu" ? "auf" : x));
    }, GPS_WARTEN_MS);
    const ende = () => {
      clearTimeout(warten);
      ortung.current = null;
      setOrtungLaeuft(null);
      setGpsHinweis((h) => (h === GPS_LAEUFT || h === GPS_WARTET ? null : h));
    };
    navigator.geolocation.getCurrentPosition(
      (p) => {
        ende();
        positionMerken(p);
        if (lauf.abgeloest) return;
        if (!inDeutschland(p.coords.latitude, p.coords.longitude)) { setGpsHinweis("Du bist gerade außerhalb Deutschlands – das Radar kennt nur den deutschen Fahrplan. Tippe auf einen Ort in Deutschland."); return; }
        setGpsFehler(null);
        setGpsHinweis(p.coords.accuracy > 200 ? `Standort ungenau (±${Math.round(p.coords.accuracy)} m)` : null);
        setPunkt({ lat: p.coords.latitude, lon: p.coords.longitude, quelle: "gps", genauigkeitM: p.coords.accuracy });
        setZentrieren((n) => n + 1);
        setHaltAuswahl(null); setFahrtId(null); setTab("radar");
        if (panel === "zu") setPanel("auf");
      },
      (e) => {
        ende();
        const art: GpsFehler = e.code === e.PERMISSION_DENIED ? "verweigert" : "nicht-verfuegbar";
        setGpsFehler(art);
        if (lauf.abgeloest) return;
        setGpsHinweis(art === "verweigert" ? "Standort nicht freigegeben. Tippe stattdessen auf die Karte." : "Standort nicht verfügbar. Tippe auf die Karte.");
        if (panel === "zu") setPanel("auf");
        installFragen("gps");
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }

  const oeffnen = () => setPanel((p) => (p === "zu" ? "auf" : p));
  const quellen = (tafel ?? daten)?.quellen ?? [];
  const hinweise = useMemo(() => statusHinweise(quellen).filter((h) => h.schwere !== "info"), [quellen]);
  const echtzeitAus = quellen.find((q) => q.id === "echtzeit")?.zustand !== "ok";
  const routerAus = quellen.find((q) => q.id === "router")?.zustand === "ausgefallen";
  const wartung = quellen.find((q) => q.id === "router")?.zustand === "wartung";
  const alterSek = geladenUm ? Math.max(0, Math.round((jetzt - geladenUm) / 1000)) : null;
  const zeigeBegleitung = Boolean(begleitung && begleitungSicht && !fahrtDetail);

  // Panelkopf: wo bin ich, was sehe ich
  const kopf = zeigeBegleitung ? { titel: "Begleitung", info: live.schritt ? live.schritt.titel : "läuft" }
    : fahrtDetail ? { titel: `${fahrtDetail.linie} → ${fahrtDetail.richtung}`, info: VM_NAME[fahrtDetail.verkehrsmittel] }
    : tab === "radar" ? (haltAuswahl ? { titel: tafel?.halt.name ?? "Haltestelle", info: `${tafel?.ereignisse.length ?? 0} Abfahrten` }
      : { titel: "In der Nähe", info: punkt ? `${daten?.halte.length ?? 0} Halte · ${minuten} min${alterSek !== null ? ` · vor ${alterSek} s` : ""}` : "Standort wählen" })
    : tab === "route" ? { titel: "Route planen", info: reise ? `${uhrzeit(reise.start)} – ${uhrzeit(reise.ende)} · ${reise.dauerMin} min` : "Wohin möchtest du?" }
    : tab === "fahrten" ? { titel: "Meine Fahrten", info: "Gemerkte und begleitete Verbindungen" }
    : moderation ? { titel: "Moderation", info: "Fahrgastmeldungen prüfen" }
    : tab === "meinradar" ? { titel: "Mein Radar", info: "Figur, Kiez, Funken, Ziele, Sammelbuch" }
    : { titel: "Einstellungen", info: konto.stand?.konto ? `Angemeldet · ${konto.stand.konto.email}` : "Konto, Benachrichtigungen, Datenschutz, Hilfe" };

  // Die Begleitung bleibt montiert, auch wenn ein anderer Reiter offen ist: GPS, Einstieg, Funde und die
  // Test-Simulation laufen weiter; sichtbar ist sie nur in der Begleitungsansicht.
  const begleitungsAnsicht = begleitung ? (
    <div>
      <Begleitung key={begleitung.id} reise={begleitung} onBeenden={() => { setBegleitung(null); setBegleitungSicht(false); setEigenePos(null); }} onPosition={setEigenePos} onLive={setLive} onZeigen={() => { setBegleitungSicht(true); setTab("route"); setFahrtId(null); if (panel === "zu") setPanel("auf"); }} onFigur={setIchZustand} onReiseAendern={(r) => { fahrtMerken(r, null, true); setBegleitung(r); setReise(r); }}
        onAlternative={(pos) => { setBegleitung(null); setPunkt({ ...pos, quelle: "gps" }); setTab("route"); }} />
    </div>
  ) : null;
  const begleitungsLeiste = begleitung && !zeigeBegleitung ? (
    <button className="begleitung-leiste" onClick={() => { setBegleitungSicht(true); setTab("route"); setFahrtId(null); if (panel === "zu") setPanel("auf"); }}>
      <span className="bl-punkt" aria-hidden />
      <span className="bl-text"><strong>Begleitung läuft im Hintergrund</strong><span className="klein">{live.schritt ? live.schritt.titel : "GPS und Erinnerung bleiben aktiv"} – antippen zum Öffnen</span></span>
      <UiSymbol name="rechts" groesse={18} />
    </button>
  ) : null;
  const inhalt = zeigeBegleitung ? null : fahrtDetail ? (
    <FahrtAnsicht f={fahrtDetail} jetzt={jetzt} onZurueck={() => { setFahrtId(null); setReise(null); }} einstiegHaltId={fahrtEinstieg} standort={punkt}
      onReise={setReise} onBegleiten={begleiten} />
  ) : tab === "radar" ? (
    <RadarAnsicht punkt={punkt} radius={radius} setRadius={setRadius} minuten={minuten} setMinuten={setMinuten} vm={vm} setVm={setVm}
      daten={daten} tafel={tafel} haltAuswahl={haltAuswahl} laedt={laedt} alterSek={alterSek} jetzt={jetzt} gpsHinweis={gpsHinweis} onGpsHilfe={gpsFehler || ortungLaeuft ? () => setInstallAnlass("gps") : undefined}
      onStandort={standort} onHaltZurueck={() => setHaltAuswahl(null)} onBahnhof={setBahnhof} onFahrt={(id, halt) => { setFahrtEinstieg(halt ?? null); setFahrtId(id); }}
      onFavorit={(f) => { manuellGewaehlt(); setFahrtId(null); setTab("radar"); setPunkt({ lat: f.lat, lon: f.lon, quelle: "karte" }); setHaltAuswahl(FAVORIT_PREFIX + f.schluessel); setGpsHinweis(null); }} />
  ) : tab === "route" ? (
    <RouteAnsicht key={routeFokus} autoFokus={routeFokus > 0 && !vorlage} vorlage={vorlage} standort={punkt?.quelle === "gps" ? punkt : null} bias={punkt} jetzt={jetzt} onReise={setReise} onFahrt={(id) => setFahrtId(id)}
      onBegleiten={begleiten} />
  ) : tab === "fahrten" ? (
    <FahrtenAnsicht aktiveId={begleitung?.id ?? null}
      onBegleiten={(r) => { begleiten(r); setTab("route"); setBegleitungSicht(true); }}
      onOeffnen={() => { setTab("route"); setBegleitungSicht(true); }}
      onAnpassen={(sv) => { setVorlage(sv); setTab("route"); setBegleitungSicht(false); setRouteFokus((n) => n + 1); }}
      onNeu={() => { setVorlage(null); setTab("route"); setRouteFokus((n) => n + 1); }} />
  ) : betriebSicht && tab === "einstellungen" ? (
    <BetriebAnsicht onZurueck={() => setBetriebSicht(false)} />
  ) : moderation ? (
    <ModerationAnsicht onZurueck={() => setModeration(false)} />
  ) : tab === "meinradar" ? (
    <ProfilAnsicht key={`${kiezStart}|${freundeStart}|${profilNeu}|${sprung?.n ?? 0}`} kiezAuf={kiezStart > 0 && kiezZuletzt} freundeAuf={freundeStart > 0 && !kiezZuletzt} sprung={sprung} />
  ) : (
    <EinstellungenAnsicht key={einstStart?.n ?? 0} start={einstStart?.seite} onAnleitung={() => setAnleitung(true)} onInstallieren={laeuftAlsApp() ? undefined : () => setInstallAnlass("einstellungen")} konto={<>
      {kontoMeldung && <p className={`hinweis ${kontoMeldung.art === "fehler" ? "fehler" : "info"}`} role="status">{kontoMeldung.text}</p>}
      <KontoBereich onModeration={() => setModeration(true)} onBetrieb={() => setBetriebSicht(true)} />
    </>} verwaltung={<KontoBereich teil="verwaltung" onModeration={() => setModeration(true)} onBetrieb={() => setBetriebSicht(true)} />} />
  );

  const tabWahl = (t: Tab) => { setTab(t); setFahrtId(null); setModeration(false); setBetriebSicht(false); if (t === "meinradar") { setKiezStart(0); setFreundeStart(0); setSprung(null); setProfilNeu((n) => n + 1); } setBegleitungSicht(false); if (t === "route") setVorlage(null); if (panel === "zu") setPanel("auf"); };

  // Einladungsmodus: ohne Anmeldung nur die Anmeldeseite (Daten-APIs antworten dann ohnehin 401)
  const radarHinweise = useRadarHinweise();
  const freundeStandLokal = useFreunde();
  const testpartner = useTestpartner();
  const mitfahrer = useMitfahrer();
  // Testpartner steht im Testmodus genau auf deiner Position – so zeigt sich das Nebeneinander ohne zweites Handy
  const partnerOrt = eigenePos ?? (punkt?.quelle === "gps" ? punkt : null);
  const freundeAufKarte = [
    ...freundeStandLokal.freunde.filter((f) => f.standort).map((f) => ({ id: f.id, spitzname: f.spitzname, figur: f.figur, lat: f.standort!.lat, lon: f.standort!.lon, partner: f.beziehung === "partner" })),
    ...(testpartner && partnerOrt ? [{ id: TESTPARTNER.id, spitzname: TESTPARTNER.spitzname, figur: TESTPARTNER.figur, lat: partnerOrt.lat, lon: partnerOrt.lon, partner: true }] : []),
  ];
  const teileMit = freundeStandLokal.freunde.filter(beidseitig);
  // Alle Hooks vor dem frühen Return: sonst stürzt React ab, sobald der Kontostatus „nicht angemeldet“ eintrifft (leere Seite)
  const test = useTestmodus();
  // Erst wenn der Server antwortet, wissen wir, ob Einladung nötig ist – bis dahin Ladebild statt leerer Karte
  if (!konto.stand) return <StartBildschirm fehler={konto.fehler} />;
  if (konto.stand.zugang === "invite" && !konto.stand.angemeldet) return <AnmeldeSeite meldung={kontoMeldung} />;

  return (
    <>
    <KontoUebernehmen />
    <div className={`app ${breit ? "breit" : "schmal"} ${navOffen ? "nav-offen" : "nav-zu"} panel-${panel}${zeigeBegleitung ? " modus-begleitung" : tab === "route" ? " modus-planen" : ""}`}>
      {kartenHinweis && (
        <div className="karten-hinweis" role="status">
          <span>{kartenHinweis.text}</span>
          <button className="knopf" onClick={() => { const h = kartenHinweis; setKartenHinweis(null); manuellGewaehlt(); setBegleitungSicht(false); setFahrtId(null); setTab("radar"); setPunkt({ lat: h.lat, lon: h.lon, quelle: "karte" }); setHaltAuswahl(null); if (panel === "zu") setPanel("auf"); }}>Zu „In der Nähe“</button>
          <button className="knopf" aria-label="Hinweis schließen" onClick={() => setKartenHinweis(null)}>✕</button>
        </div>
      )}
      {bahnhof && <BahnhofAnsicht haltId={bahnhof} onZu={() => setBahnhof(null)} onFahrt={(id, halt) => { setFahrtEinstieg(halt ?? null); setFahrtId(id); }} />}
      {test && <div className="test-banner" role="status">🧪 Testmodus – eigener Spielstand{saisonSimuliert() ? ` · Saison: ${saisonSimuliert()!.map((x) => SAISONS[x].name).join(" + ")}` : ""}<SimUhr /></div>}
      <Karte
        punkt={tab === "radar" ? punkt : null} radiusM={tab === "radar" && punkt ? radius : null}
        halte={tab === "radar" ? daten?.halte ?? KEINE_HALTE : KEINE_HALTE} fahrt={fahrtDetail} reise={zeigeBegleitung ? begleitung : tab === "route" && !fahrtDetail ? reise : null}
        gewaehlterHalt={tafel?.halt.id ?? haltAuswahl} fahrzeugeAn={fahrzeugeAn} onFahrzeugStatus={setFzStatus} eigenePosition={eigenePos} kamera={kamera} zentrieren={zentrieren} ichZustand={ichZustand} freunde={freundeAufKarte} mitfahrer={mitfahrer} fokus={fokus} onFolgen={setFolgt} onFahrzeugFolgen={setFzFolgt} dunkel={dunkel}
        onPunkt={(lat, lon) => {
          if (tab !== "radar" || zeigeBegleitung) {
            setKartenHinweis({ lat, lon, text: zeigeBegleitung ? "Während der Begleitung ändert ein Tipp auf die Karte nichts. Abfahrten an diesem Ort ansehen?" : "Ein Ort auf der Karte wählt den Standort für „In der Nähe“. Dorthin wechseln?" });
            return;
          }
          if (!inDeutschland(lat, lon)) { setGpsHinweis("Das Radar funktioniert nur innerhalb Deutschlands – tippe auf einen Ort in Deutschland."); if (panel === "zu") setPanel("auf"); return; }
          manuellGewaehlt(); setPunkt({ lat, lon, quelle: "karte" }); setHaltAuswahl(null); setFahrtId(null); setGpsHinweis(null);
        }}
        onHalt={(id) => { manuellGewaehlt(); setTab("radar"); setHaltAuswahl(id); setFahrtId(null); setBegleitungSicht(false); setBahnhof((b) => (b ? id : b)); oeffnen(); }}
        onFahrt={(id) => { setFahrtEinstieg(null); setFahrtId(id); oeffnen(); }}
      />

      {/* Kopfbereich: Suche, Status-Chips, Live-Leiste */}
      <div className="oben">
        <div className="suchzeile">
          {!breit && <span className="suche-logo"><Logo groesse={34} /></span>}
          <button className="suchfeld" onClick={() => { manuellGewaehlt(); setTab("route"); setBegleitungSicht(false); setFahrtId(null); setRouteFokus((n) => n + 1); if (panel === "zu") setPanel("auf"); }}>
            <UiSymbol name="suche" groesse={20} /><span>Wohin?</span>
          </button>
        </div>
        <div className="chips-oben" role="toolbar" aria-label="Status und Schnellfunktionen">
          <button className={`status-chip ${routerAus ? "rot" : wartung ? "blau" : echtzeitAus ? "neutral" : "gruen"}`} onClick={() => tabWahl("einstellungen")}
            title={routerAus ? "Fahrplanauskunft gestört" : wartung ? "Fahrplan wird aktualisiert" : echtzeitAus ? "Planzeiten; Verspätungen nur an Bahnhöfen mit Bahnhofstafel" : "Echtzeit aktiv"}>
            <span className="chip-punkt" />{routerAus ? "Störung" : wartung ? "Update läuft" : echtzeitAus ? "Planzeiten" : "Echtzeit"}
          </button>
          {teileMit.length > 0 && (
            <button className="status-chip chip-teilen" onClick={() => window.dispatchEvent(new CustomEvent("radar:freunde-oeffnen"))} title="Du teilst gerade deinen Standort">
              📍 Teilst mit {teileMit.length === 1 ? teileMit[0]!.spitzname : `${teileMit.length} Freunden`}
            </button>
          )}
          <button className={`status-chip ${fahrzeugeAn ? "aktiv lila" : ""}`} aria-pressed={fahrzeugeAn} onClick={() => setFahrzeugeAn(!fahrzeugeAn)}
            title={fzStatus.hinweis ?? "Fahrzeuge nach Fahrplan"}>
            <VmSymbol vm="bus" groesse={16} />{fahrzeugeAn ? (fzStatus.anzahl ? `${fzStatus.anzahl}` : "an") : "aus"}
          </button>
          {begleitung && (
            <button className="status-chip aktiv gruen-voll" onClick={() => { setBegleitungSicht(true); setTab("route"); if (panel === "zu") setPanel("auf"); }}>
              <UiSymbol name="route" groesse={16} />Begleitung
            </button>
          )}
          {live.erinnerungUm && (
            <button className="status-chip aktiv" onClick={() => { setBegleitungSicht(true); setTab("route"); if (panel === "zu") setPanel("auf"); }}
              title={`Erinnerung ${live.erinnerungStatus ?? ""}`}>
              <UiSymbol name="glocke" groesse={16} />{live.erinnerungStatus === "versendet" ? "✓" : uhrzeit(live.erinnerungUm)}
            </button>
          )}
        </div>
        {updateHinweis && <p className="update-toast" role="status">App aktualisiert ✓</p>}
        <Einblendungen />
        <KofiDank />
        {neueVersion === "fahrt" && <p className="klein update-fahrt" role="status">Update nach deiner Fahrt</p>}
        {neueVersion === "knopf" && (
          <button className="update-leiste" onClick={() => neuLaden({ tab })}>
            <UiSymbol name="hoch" groesse={18} /><span><strong>Neue Version verfügbar</strong><span className="klein"> – jetzt laden</span></span>
          </button>
        )}
        {begleitung && <LiveLeiste live={live} jetzt={jetzt} onOeffnen={() => { setBegleitungSicht(true); setTab("route"); setFahrtId(null); if (panel === "zu") setPanel("auf"); }} />}
      </div>

      {(reise || begleitung || fahrtDetail) && (tab === "route" || fahrtDetail) && (
        <div className="karten-knoepfe" role="group" aria-label="Kartenausschnitt">
          <button onClick={() => setKamera((k) => ({ art: "strecke", n: (k?.n ?? 0) + 1 }))} aria-label="Gesamte Strecke zeigen" title="Gesamte Strecke">
            <UiSymbol name="strecke" groesse={22} />
          </button>
          {/* In der Fahrtansicht dem Fahrzeug folgen (Fahrzeugkamera), unter „Gesamte Strecke“ */}
          {fahrtDetail && (
            <button className={`knopf-folgen knopf-fahrzeug${fzFolgt ? " aktiv" : ""}`} aria-pressed={fzFolgt} onClick={() => setKamera((k) => ({ art: "fahrzeug", n: (k?.n ?? 0) + 1 }))}
              aria-label={`Dem Fahrzeug folgen (${fahrtDetail.linie})`} title="Fahrzeug folgen">
              <VmSymbol vm={fahrtDetail.verkehrsmittel} groesse={24} /><span className="kf-pfeil" aria-hidden>➤</span>
            </button>
          )}
          {eigenePos && (
            <button className={`knopf-folgen${folgt ? " aktiv" : ""}`} aria-pressed={folgt} onClick={() => setKamera((k) => ({ art: "ich", n: (k?.n ?? 0) + 1 }))} aria-label="Meiner Figur in der Begleitung folgen" title="Meiner Figur folgen (Begleitung)">
              <KopfBild groesse={30} /><span className="kf-pfeil" aria-hidden>➤</span>
            </button>
          )}
        </div>
      )}

      {/* Standort als runder Kartenknopf rechts – auf allen Geräten an derselben Stelle (vorher auf dem Handy als Chip oben) */}
      <button className={`standort-fab${punkt?.quelle === "gps" ? " aktiv" : ""}${punkt?.quelle === "gps" && punkt.genauigkeitM && punkt.genauigkeitM > 100 ? " ungenau" : ""}`} onClick={standort}
        aria-label={punkt?.quelle === "gps" && punkt.genauigkeitM && punkt.genauigkeitM > 100 ? `Meinen Standort verwenden (ungenau, ±${Math.round(punkt.genauigkeitM)} m)` : "Meinen Standort verwenden"} title="Mein Standort">
        <UiSymbol name="standort" groesse={24} />
      </button>

      <nav className="navigation" aria-label="Hauptnavigation">
        {breit && (
          <button className="nav-schalter" onClick={() => setNavOffen(!navOffen)} aria-label={navOffen ? "Navigation einklappen" : "Navigation ausklappen"} aria-expanded={navOffen}>
            <UiSymbol name={navOffen ? "links" : "rechts"} />
          </button>
        )}
        {breit && <div className="marke"><Logo groesse={36} />{navOffen && <span>Nahverkehr-Radar</span>}</div>}
        {begleitung && (
          <button className={`nav-tab nav-begleitung${zeigeBegleitung ? " aktiv" : ""}`} aria-label="Begleitung" aria-current={zeigeBegleitung ? "page" : undefined}
            onClick={() => { setBegleitungSicht(true); setFahrtId(null); setTab("route"); if (panel === "zu") setPanel("auf"); }}>
            <span className="nav-begl-symbol" aria-hidden><span className="bl-punkt" /></span><span className="nav-text">Begleitung</span>
          </button>
        )}
        {TABS.map((t) => (
          <button key={t.id} className={`nav-tab${tab === t.id && !zeigeBegleitung ? " aktiv" : ""}${t.id === "meinradar" ? " nav-figur" : ""}`} aria-label={t.name} aria-current={tab === t.id && !zeigeBegleitung ? "page" : undefined} onClick={() => tabWahl(t.id)}>
            {t.id === "meinradar" ? <KopfBild /> : <UiSymbol name={t.symbol} />}<span className="nav-text">{t.name}</span>
            {t.id === "meinradar" && radarHinweise.length > 0 && <span className="nav-marke" aria-label={`${radarHinweise.length} Hinweise`}>{radarHinweise.length}</span>}
          </button>
        ))}
      </nav>

      <aside className="panel" ref={panelRef} aria-label={kopf.titel}>
        <div className="panel-kopf">
          <button className="panel-kopf-text" onClick={() => setPanel(panel === "zu" ? "auf" : "zu")} aria-expanded={panel !== "zu"} aria-controls="panel-inhalt">
            <span className="panel-titel">{kopf.titel}</span>
            <span className="panel-info">{kopf.info}</span>
          </button>
          {panel !== "zu" && (
            <button className="panel-knopf" onClick={() => setPanel(panel === "gross" ? "auf" : "gross")} aria-label={panel === "gross" ? "Bereich verkleinern" : "Bereich vergrößern"}>
              <UiSymbol name={panel === "gross" ? "verkleinern" : "vergroessern"} groesse={18} />
            </button>
          )}
          <button className="panel-knopf haupt" onClick={() => setPanel(panel === "zu" ? "auf" : "zu")} aria-expanded={panel !== "zu"}
            aria-label={panel === "zu" ? (breit ? "Bereich ausklappen" : "Liste anzeigen") : (breit ? "Bereich einklappen" : "Karte anzeigen")}>
            <UiSymbol name={panel === "zu" ? (breit ? "rechts" : "hoch") : (breit ? "links" : "runter")} groesse={20} />
          </button>
        </div>
        {/* Begleitung in eigenem, dauerhaftem Bereich: der Inhalt darunter wird je Reiter neu aufgebaut (Scroll nach oben),
            die Begleitung soll dabei weiterlaufen (GPS, Funde, Simulation). */}
        {begleitung && <div className="panel-inhalt" hidden={panel === "zu" || !zeigeBegleitung}>{begleitungsAnsicht}</div>}
        <div className="panel-inhalt" id="panel-inhalt" hidden={panel === "zu" || zeigeBegleitung} key={`${kopf.titel}|${tab}|${fahrtId ?? ""}`}>
          {hinweise.map((h, i) => <p key={i} className={`hinweis ${h.schwere}`} role={h.schwere === "fehler" ? "alert" : "status"}>{h.text}</p>)}
          {fehler && <p className="hinweis fehler" role="alert">{fehler} <button className="link" onClick={() => { setFehler(null); void laden(); }}>Erneut versuchen</button></p>}
          {begleitungsLeiste}
          {inhalt}
        </div>
        <div id="panel-aktionen" className="panel-aktionen" hidden={panel === "zu"} />
      </aside>
      <Einfuehrung offen={anleitung} onSchliessen={() => { setAnleitung(false); installFragen("einfuehrung"); }} />
      <AppInstallieren anlass={installAnlass} gpsFehler={installAnlass === "gps" ? gpsFehler : null} gpsWartet={ortungLaeuft !== null} onSchliessen={() => setInstallAnlass(null)} onNochmal={standort} />
      {konto.stand?.angemeldet && <EinladungDialog begleitung={begleitung} onZuFahrten={() => { setTab("fahrten"); setFahrtId(null); setBegleitungSicht(false); setModeration(false); if (panel === "zu") setPanel("auf"); }} />}
    </div>
    </>
  );
}

/**
 * Einblendungen (Funken, „Lecker!“, Auszeichnungen) liegen immer ganz oben: eigene, feste Ebene am Ende von
 * <body>, über allen Fenstern (Rucksack, Laden, Kiez …). Für echte Dialoge (<dialog> im Top-Layer) wird die Leiste als
 * Popover bei jeder neuen Meldung neu nach oben geholt.
 */
function Einblendungen() {
  const gewinne = useGewinne();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el?.showPopover || !gewinne.length) return;
    try { if (el.matches(":popover-open")) el.hidePopover?.(); el.showPopover(); } catch { /* ohne Popover-Unterstützung genügt z-index */ }
  }, [gewinne]);
  if (!gewinne.length) return null;
  return createPortal(
    <div ref={ref} className="funken-toasts" role="status" aria-live="polite" {...{ popover: "manual" }}>
      {gewinne.slice(-2).map((g) => <span key={g.id} className={`funken-toast${g.plus ? "" : " auszeichnung"}`}>{g.plus ? <strong>+{g.plus} ✦</strong> : null} {g.grund}</span>)}
    </div>, document.body);
}
