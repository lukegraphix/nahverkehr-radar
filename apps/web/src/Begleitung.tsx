/**
 * Reisebegleitung im Vordergrund: Phase, nächste Aktion, Losgehzeit, Richtungsprüfung und Push.
 * Die genaue Position bleibt auf dem Gerät; nur für die Gehzeit geht sie kurz (im Body) an den eigenen Router.
 */
import { kartenZeigen } from "./kartenfokus.ts";
import { fahrtMitFreund, gehwegHolen, mitFahrt, reiseLive, standortFreigeben } from "./api.ts";
import { LiveLage } from "./LiveLage.tsx";
import { freundeAktualisieren, useFreunde } from "./freunde.ts";
import { positionMerken } from "./standort.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { EINSTIEG, RICHTUNG, abschnittZeiten, einstiegPruefen, kursPruefen, liveSchritte, losgehzeit, phase as phaseVon, projektion, unterwegsPruefen, type Kurs, type LiveSchritt, type LonLat, type Messung, type OffiziellerHinweis, type Reise } from "@radar/contracts";
import { board, melden, fusswege, pushSchluessel, wacheAnlegen, wacheGehzeit, wacheLesen, wacheLive, wacheLoeschen, type WacheAntwort } from "./api.ts";
import { uhrzeit } from "./format.ts";
import { einstellungen } from "./einstellungen.ts";
import { aendern as fahrtAendern, begleitungBeenden, erinnerungStoppen, fahrt as gespeicherteFahrt, merken as fahrtMerken } from "./fahrten.ts";
import { dekodiere } from "./polyline.ts";
import { ErwZeit, LinienMarke } from "./RadarAnsicht.tsx";
import { UiSymbol, VmSymbol } from "./symbole.tsx";
import { MeldenBereich } from "./Meldungen.tsx";
import { HinweisBox } from "./Hinweise.tsx";
import { aussehen, figurSvg, type Zustand } from "./figur.ts";
import { aktion } from "./kollektionenSpiel.ts";
import { FUNKEN, geraetId, haltKey, hinweisZeigen, spielEreignis, spielstand, tagKey } from "./spiel.ts";
import { gemeinsamPruefen, mitfahrerBekannt, mitfahrerEnde } from "./sozial.ts";
import { abstandM, ANTENNE, fundOrte, fundePruefen, fundWert } from "./wirtschaft.ts";
import { kiezeAmHalt, type OeffentlicherKiez } from "./api.ts";
import { bahnhofsKiezeFuer, testKiezeErzeugen, vorbeigefahren } from "./kiezBesuch.ts";
import { KiezBesuchDialog } from "./KiezBesuchAnsicht.tsx";
import { simFaktor, simSpringen, simulationStarten, simulationStoppen, testFlag, testmodusAktiv, useSimulation, useTestmodus } from "./testmodus.ts";
import { fundPunkte } from "./kieze.ts";
import { createPortal } from "react-dom";
import { checkinFaellig } from "./checkin.ts";
import { abschluss, abschlussAbonnieren, abschlussMerken, abschluesseNachpruefen, abschnittAusgestempelt, abschnittBestaetigen, einstiegMerken, gefeiertMerken, gefragtMerken, mitBeleg, startBelegPruefen } from "./abschluss.ts";
import { kontoStand } from "./konto.ts";
import { VM_FARBE } from "./symbole.tsx";
import { OrtKnopf, SteigHinweisBox } from "./RouteAnsicht.tsx";
import { gpsSitzungStarten } from "./gpsSitzung.ts";
import { base64UrlZuBytes, istInstalliert, istIos } from "./push.ts";

type Fahrt = Extract<Reise["abschnitte"][number], { art: "fahrt" }>;

function lesen<T>(k: string): T | null { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } }
function merken(k: string, v: unknown) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* privat */ } }

const losgehzeitSchluessel = (r: Reise, g: number | null, z: number, res: number) => `${r.id}|${g}|${z}|${res}`;


const PHASE_TEXT = { fussweg: "Fußweg zum Einstieg", warten: "Warten am Halt", fahrt: "Unterwegs", umstieg: "Umstieg", beendet: "Angekommen" } as const;

export interface LiveMeldung { schritt: LiveSchritt | null; erinnerungUm: string | null; erinnerungStatus: string | null }

/** Was die Karte zeigt: echte Messung (Genauigkeitskreis), Figur-Position (im Fahrzeug auf die Linie gezogen) und Gehziel. */
export interface KartenPosition { lat: number; lon: number; genauigkeitM: number; anzeige: { lat: number; lon: number }; imFahrzeug: boolean; gehZiel: { lat: number; lon: number; name: string } | null;
  /** echter Fußweg ab der Position und welcher geplante Fußweg dafür ausgeblendet wird */ gehLinie?: [number, number][] | null; fussErsetzt?: number | null;
  /** zu Fuß an einer Haltestelle: Figur steht neben dem Symbol */ amHalt?: boolean }
/** Nächster Punkt auf einer Linie (für die Anzeige im Fahrzeug). */
function aufLinie(linie: LonLat[], p: LonLat): { punkt: LonLat; abstandM: number } {
  let best = { punkt: p, abstandM: Infinity };
  for (let i = 0; i < linie.length - 1; i++) {
    const a = linie[i]!, b = linie[i + 1]!;
    const k = Math.cos(a[1] * (Math.PI / 180));
    const bx = (b[0] - a[0]) * 111_320 * k, by = (b[1] - a[1]) * 110_540;
    const px = (p[0] - a[0]) * 111_320 * k, py = (p[1] - a[1]) * 110_540;
    const l2 = bx * bx + by * by;
    const t = l2 > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / l2)) : 0;
    const d = Math.hypot(px - t * bx, py - t * by);
    if (d < best.abstandM) best = { punkt: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], abstandM: d };
  }
  return best;
}

export function Begleitung({ reise, onBeenden, onAlternative, onPosition, onLive, onFigur, onReiseAendern, onZeigen }: {
  /** Begleitungsansicht nach vorn holen (z. B. Meldeformular nach „Problem …“). */
  onZeigen?: () => void;
  reise: Reise; onBeenden: () => void; onAlternative: (von: { lat: number; lon: number }) => void;
  onPosition?: (p: KartenPosition | null) => void;
  onLive?: (l: LiveMeldung) => void;
  /** Zustand der Positionsfigur auf der Karte. */
  onFigur?: (z: { zustand: Zustand; farbe?: string }) => void;
  /** Einstieg gewechselt: neue Reise mit gleicher ID */
  onReiseAendern?: (r: Reise) => void;
}) {
  const [jetzt, setJetzt] = useState(Date.now());
  const [messungen, setMessungen] = useState<Messung[]>([]);
  const [gpsStatus, setGpsStatus] = useState<"aus" | "aktiv" | "verweigert" | "pausiert">("aus");
  const [pausiert, setPausiert] = useState(false);
  const [kurs, setKurs] = useState<Kurs>("sammelt");
  const [gehMin, setGehMin] = useState<number | null>(null);
  const [zugangMin, setZugangMin] = useState(() => einstellungen().zugangMin);
  const [reserveMin, setReserveMin] = useState(() => einstellungen().reserveMin);
  const [frageBis, setFrageBis] = useState(0);
  const [meldenOffen, setMeldenOffen] = useState(false);
  /** Zählt jedes Zurückholen der App – löst sofortige Abfragen (Tafel, Erinnerung) aus. */
  const [wach, setWach] = useState(0);
  // Gemerkter Einstieg (vor Neuladen/Update) gilt als bestätigt – keine erneute Einstiegsfrage
  const [einstiegManuell, setEinstiegManuell] = useState<"drin" | "verpasst" | null>(() => (abschluss(reise.id)?.eingestiegen ? "drin" : null));
  /** Aktuelles Gleis/Prognose des Einstiegs von der Bahnhofstafel (DBF), kurz vor der Abfahrt nachgeladen. */
  const [tafelInfo, setTafelInfo] = useState<{ steig: string | null; steigGeplant: string | null; erwartet: string | null; quelle: string; um: number; hinweise?: OffiziellerHinweis[] } | null>(null);
  const [wache, setWache] = useState<{ id: string; token: string; daten: WacheAntwort } | null>(() => {
    const alt = lesen<{ id: string; token: string; daten: WacheAntwort }>(`radar.wache.${reise.id}`);
    if (alt) return alt;
    const g = gespeicherteFahrt(reise.id)?.wache;
    return g ? { id: g.id, token: g.token, daten: { id: g.id, status: g.status as WacheAntwort["status"], alarmUm: g.alarmUm, sofort: false, versendetUm: null, fehler: null, abfahrt: reise.start, gehMin: 0 } } : null;
  });
  const [pushHinweis, setPushHinweis] = useState<string | null>(null);
  const [liveAn, setLiveAn] = useState<boolean>(() => gespeicherteFahrt(reise.id)?.liveAn ?? lesen<boolean>(`radar.live.${reise.id}`) ?? einstellungen().liveStandard);
  // Begleitete Fahrt steht ab begleiten() in „Meine Fahrten“. Hier NICHT erneut eintragen: sonst kam eine
  // gelöschte Fahrt beim nächsten Öffnen zurück, weil diese Ansicht vor der Prüfung in App montiert wurde.
  void fahrtMerken;
  const [zuletztGesehen, setZuletztGesehen] = useState<number | null>(null);
  const letzteGehAbfrage = useRef<{ zeit: number; pos: LonLat } | null>(null);
  const frageRef = useRef<HTMLDivElement>(null);
  const meldenRef = useRef<HTMLDivElement>(null);

  const fahrten = reise.abschnitte.filter((a): a is Fahrt => a.art === "fahrt");
  const erste = fahrten[0];
  // Strecke + Planzeiten (Einstieg, Zwischenhalte, Ausstieg) für die Einstiegserkennung – auch wenn der Bildschirm
  // beim Losfahren gesperrt war, lässt sich die Verspätung aus Ort/Zeit in der Bahn schätzen
  const ersteStrecke = useMemo(() => (erste ? dekodiere(erste.verlauf.polyline, erste.verlauf.praezision) : []), [erste]);
  const ersterFahrplan = useMemo(() => {
    if (!erste || ersteStrecke.length < 2) return undefined;
    const punkte = [
      { lon: erste.einstieg.lon, lat: erste.einstieg.lat, zeit: erste.einstieg.zeit.geplant },
      ...erste.zwischenhalte.map((z) => ({ lon: z.lon, lat: z.lat, zeit: z.zeit })),
      { lon: erste.ausstieg.lon, lat: erste.ausstieg.lat, zeit: erste.ausstieg.zeit.geplant },
    ];
    return punkte.filter((x): x is typeof x & { zeit: string } => Boolean(x.zeit))
      .map((x) => ({ fortschrittM: projektion(ersteStrecke, [x.lon, x.lat]).fortschrittM, zeit: Date.parse(x.zeit) }));
  }, [erste, ersteStrecke]);
  // Fußwege nach einer verspäteten Fahrt rücken mit – sonst gälte die Reise zur Planzeit schon als beendet
  const abschnitteZeit = useMemo(() => abschnittZeiten(reise), [reise]);
  // Abschluss lokal vorhalten (Bestätigungen, offene Ankunft) – übersteht Hintergrund und Neustart
  const zielFahrt = fahrten.at(-1);
  useEffect(() => { abschlussMerken(reise, zielFahrt ? VM_FARBE[zielFahrt.verkehrsmittel] : "#888"); }, [reise]);
  const [abschlussStand, setAbschlussStand] = useState(() => abschluss(reise.id));
  useEffect(() => { setAbschlussStand(abschluss(reise.id)); return abschlussAbonnieren(() => setAbschlussStand(abschluss(reise.id))); }, [reise.id]);

  useEffect(() => { const i = setInterval(() => setJetzt(Date.now()), 5000); return () => clearInterval(i); }, []);


  // Abweichungsfrage nur beim Erscheinen in den Blick holen, nicht bei jeder Aktualisierung
  const frageSichtbar = kurs === "abweichung";
  useEffect(() => { if (frageSichtbar) frageRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [frageSichtbar]);

  // Ganze Reise jede Minute mit den DB-Prognosen nachführen (nur sichtbar, bis zur Ankunft). Übernommen wird nur,
  // was sich wirklich ändert (Zeiten, Gleise, Ausfälle, Hinweise, Umstiege) – die Reise bleibt dieselbe.
  const reiseAktuell = useRef(reise); reiseAktuell.current = reise;
  const [liveStand, setLiveStand] = useState<string | null>(null);
  useEffect(() => {
    const kern = (r: Reise) => JSON.stringify([r.abschnitte.map((a) => (a.art === "fahrt"
      ? [a.einstieg.zeit.erwartet, a.einstieg.steig, a.ausstieg.zeit.erwartet, a.ausfall, a.ausstiegEntfaellt, a.hinweise?.map((h) => h.text), a.ersatz]
      : [a.start, a.ende])), r.umstiegsbewertung, r.bewertung]);
    let aus = false;
    const holen = () => {
      const r = reiseAktuell.current;
      if (document.visibilityState !== "visible" || Date.parse(r.ende) < Date.now() - 5 * 60_000) return;
      reiseLive(r).then((x) => {
        if (aus || !x.aktualisiert) return;
        setLiveStand(x.reise.liveStand ?? null);
        if (kern(x.reise) !== kern(reiseAktuell.current)) onReiseAendern?.({ ...x.reise, liveStand: undefined });
      }).catch(() => {});
    };
    holen();
    const i = setInterval(holen, 60_000);
    const sicht = () => { if (document.visibilityState === "visible") holen(); };
    document.addEventListener("visibilitychange", sicht);
    return () => { aus = true; clearInterval(i); document.removeEventListener("visibilitychange", sicht); };
  }, [reise.id]);

  // Ab 60 min vor Abfahrt alle 2 min die Tafel des Einstiegs abfragen: Gleis (auch Gleiswechsel) und Prognose
  useEffect(() => {
    const f = reise.abschnitte.find((a) => a.art === "fahrt");
    if (!f || f.art !== "fahrt" || !["fernzug", "regionalzug", "s_bahn"].includes(f.verkehrsmittel)) return;
    const ab = Date.parse(f.einstieg.zeit.erwartet ?? f.einstieg.zeit.geplant);
    const holen = () => {
      const t = Date.now();
      if (t < ab - 60 * 60_000 || t > ab + 10 * 60_000 || document.visibilityState !== "visible") return;
      board(f.einstieg.haltId).then((b) => {
        const e = b.ereignisse.find((x) => x.fahrtId === f.fahrtId);
        if (e && e.quellen.includes("dbf")) setTafelInfo({ steig: e.halt.steig, steigGeplant: e.halt.steigGeplant, erwartet: e.zeit.erwartet, quelle: "Bahnhofstafel", um: Date.now(), hinweise: [...(e.hinweise ?? []), ...(b.hinweise ?? [])] });
      }).catch(() => {});
    };
    holen();
    const i = setInterval(holen, 120_000);
    return () => clearInterval(i);
  }, [reise.id, wach]);

  // Eigene Position nur lokal auf der Karte zeichnen

  useEffect(() => () => onPosition?.(null), []);

  const amEinstieg = useMemo(() => {
    const m = messungen.at(-1);
    if (!m || !erste) return false;
    const d = Math.hypot((m.lon - erste.einstieg.lon) * 69_800, (m.lat - erste.einstieg.lat) * 110_540);
    return d < 60 && m.genauigkeitM < 50;
  }, [messungen, erste]);
  const zeitPhase = phaseVon(abschnitteZeit, jetzt, amEinstieg);
  // Ankunft: nach Fahrplan (mit Verspätung) oder früher per plausibler GPS-Zielnähe nach bestätigter Mitfahrt
  const gpsAngekommen = abschlussStand?.status === "angekommen";
  const { phase, index } = gpsAngekommen ? { phase: "beendet" as const, index: reise.abschnitte.length - 1 } : zeitPhase;
  const abschlussOffen = abschlussStand?.status === "offen" && mitBeleg(abschlussStand);
  // GPS nur bei sichtbarer App und laufender Fahrt. Je Sitzung genau eine Beobachtung; eine
  // Einzelmessung nur als Rückfall, wenn nach 3 s nichts Brauchbares kam (gpsSitzung.ts).
  const fahrtBeendet = phase === "beendet";
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    let stop: (() => void) | null = null;
    const merken = (p: GeolocationPosition) => {
      // iOS liefert nach dem Öffnen oft zuerst eine minutenalte Position – sie würde wie ein Sprung aussehen
      if (Date.now() - p.timestamp > 60_000 && Date.now() - p.timestamp < 86_400_000) return;
      positionMerken(p);
      setGpsStatus("aktiv");
      setMessungen((alt) => [...alt.filter((m) => p.timestamp - m.zeit < 180_000), { lon: p.coords.longitude, lat: p.coords.latitude, genauigkeitM: p.coords.accuracy, zeit: p.timestamp }]);
    };
    const beginnen = () => {
      if (stop) return;
      stop = gpsSitzungStarten({
        geo: navigator.geolocation, maxGenauigkeitM: RICHTUNG.maxGenauigkeitM, onPosition: (p) => merken(p),
        onFehler: (e) => setGpsStatus(e.code === e.PERMISSION_DENIED ? "verweigert" : "aus"),
      });
    };
    const beenden = () => { stop?.(); stop = null; };
    if (pausiert) { setGpsStatus("pausiert"); return; }
    // Nach der Planankunft nur weiter, solange eine bestätigte Reise noch auf ihre Zielnähe wartet (nur sichtbar, bis Autoende)
    if (fahrtBeendet && !abschlussOffen) return;
    const sicht = () => {
      if (document.visibilityState === "hidden") { beenden(); setZuletztGesehen(Date.now()); setGpsStatus("pausiert"); }
      else { setMessungen([]); setJetzt(Date.now()); setGpsStatus("aus"); beginnen(); setWach((n) => n + 1); }
    };
    // Auch beim ersten Start: im Hintergrund geöffnet -> erst beim Sichtbarwerden beginnen
    if (document.visibilityState === "hidden") setGpsStatus("pausiert"); else beginnen();
    document.addEventListener("visibilitychange", sicht);
    return () => { document.removeEventListener("visibilitychange", sicht); beenden(); };
  }, [pausiert, fahrtBeendet, abschlussOffen]);
  // Zielnähe mit jeder Messung prüfen (keine zusätzliche Abfrage)
  useEffect(() => {
    const m = messungen.at(-1); if (!m) return;
    startBelegPruefen(reise.id, m); // am Einstiegshalt zur Abfahrt: Beleg für gesperrtes Display während der Fahrt
    if (abschlussOffen) abschluesseNachpruefen(m, Date.now(), reise.id);
  }, [messungen, abschlussOffen]);

  // Teilweg für die Richtungsprüfung: aktueller Fußweg oder aktuelle Fahrt
  const teilweg: LonLat[] = useMemo(() => {
    const a = reise.abschnitte[phase === "fussweg" || phase === "umstieg" ? Math.max(0, index - 1) : index];
    if (!a || phase === "warten" || phase === "beendet") return [];
    if (a.art === "fuss" && (phase === "fussweg" || phase === "umstieg")) return dekodiere(a.verlauf.polyline, a.verlauf.praezision);
    if (a.art === "fahrt" && phase === "fahrt") return dekodiere(a.verlauf.polyline, a.verlauf.praezision);
    return [];
  }, [reise, phase, index]);
  useEffect(() => { setKurs((vorher) => (teilweg.length > 1 ? kursPruefen(teilweg, messungen, vorher).kurs : "sammelt")); }, [messungen, teilweg]);

  // ---------- Gamification G1 ----------
  const aktFahrt = reise.abschnitte[index]?.art === "fahrt" ? (reise.abschnitte[index] as Fahrt) : null;
  // Wo bin ich wirklich? Laut Fahrplan „in der Bahn“, aber weit weg von ihrer Strecke -> noch zu Fuß unterwegs.
  const fahrtLinie = useMemo((): LonLat[] => {
    if (!aktFahrt) return [];
    const l = aktFahrt.verlauf.polyline ? dekodiere(aktFahrt.verlauf.polyline, aktFahrt.verlauf.praezision) : [];
    // ohne gerouteten Verlauf: Halte als Ersatzlinie
    return l.length > 1 ? l : [[aktFahrt.einstieg.lon, aktFahrt.einstieg.lat], ...aktFahrt.zwischenhalte.map((z) => [z.lon, z.lat] as LonLat), [aktFahrt.ausstieg.lon, aktFahrt.ausstieg.lat]];
  }, [aktFahrt]);
  const letzteM = messungen.at(-1);
  const aufStrecke = letzteM && fahrtLinie.length > 1 ? aufLinie(fahrtLinie, [letzteM.lon, letzteM.lat]) : null;
  // Erste Fahrt: Laut Plan abgefahren heißt nicht eingestiegen. Ohne erkannten oder bestätigten Einstieg bleibt man
  // zu Fuß (Gehweg zum Einstieg, später zusteigen) bzw. wartet am Halt – auch wenn die Linie nah am eigenen Standort vorbeiführt.
  const ersteIndex = erste ? reise.abschnitte.indexOf(erste) : -1;
  // Mitfahrt auch aus wenigen Messungen nach dem Öffnen (iPhone: kein GPS bei gesperrtem Display)
  const einstiegBelegt = index === ersteIndex ? Boolean(abschlussStand?.startBeleg || abschlussStand?.eingestiegen) : Boolean(abschlussStand?.bestaetigt.some((i) => i < index));
  const unterwegs = useMemo(() => phase === "fahrt" && aktFahrt !== null
    && unterwegsPruefen(fahrtLinie, [aktFahrt.einstieg.lon, aktFahrt.einstieg.lat], messungen, einstiegBelegt), [phase, aktFahrt, fahrtLinie, messungen, einstiegBelegt]);
  const mitfahrt = phase === "fahrt" && (kurs === "auf_kurs" || unterwegs);
  const einstiegFrueh = erste ? einstiegPruefen(ersteStrecke, [erste.einstieg.lon, erste.einstieg.lat], Date.parse(erste.einstieg.zeit.erwartet ?? erste.einstieg.zeit.geplant), messungen, jetzt, ersterFahrplan) : null;
  // Nach Neuladen/Update/Neustart gilt ein schon erkannter oder bestätigter Einstieg weiter (lokal gemerkt)
  const einstiegGemerkt = Boolean(abschlussStand?.eingestiegen || (ersteIndex >= 0 && abschlussStand?.bestaetigt.includes(ersteIndex)));
  const eingestiegen = einstiegFrueh?.status === "erkannt" || (unterwegs && index === ersteIndex) || einstiegManuell === "drin" || einstiegGemerkt;
  const einstiegJetzt = einstiegFrueh?.status === "erkannt" || (unterwegs && index === ersteIndex) || einstiegManuell === "drin";
  useEffect(() => { if (einstiegJetzt && !einstiegGemerkt) einstiegMerken(reise.id); }, [einstiegJetzt, einstiegGemerkt]);
  const abstandEinstieg = erste && letzteM ? Math.hypot((letzteM.lon - erste.einstieg.lon) * 69_800, (letzteM.lat - erste.einstieg.lat) * 110_540) : null;
  const nochNichtDrin = phase === "fahrt" && index === ersteIndex && !eingestiegen && Boolean(letzteM && letzteM.genauigkeitM < 150);
  const amEinstiegWartend = nochNichtDrin && abstandEinstieg !== null && abstandEinstieg <= EINSTIEG.amHaltM;
  const nichtImFahrzeug = phase === "fahrt" && (nochNichtDrin || Boolean(aufStrecke && letzteM && letzteM.genauigkeitM < 150 && aufStrecke.abstandM > 250));
  const imFahrzeug = phase === "fahrt" && !nichtImFahrzeug;
  // Figur folgt der Phase: laufen, warten (Bank), fahrt (Fenster in Linienfarbe), ankunft (jubelt)
  useEffect(() => {
    const z: Zustand = imFahrzeug ? "fahrt" : amEinstiegWartend ? "warten" : nichtImFahrzeug ? "laufen" : phase === "warten" ? "warten" : phase === "beendet" ? "ankunft" : "laufen";
    onFigur?.({ zustand: z, farbe: aktFahrt ? VM_FARBE[aktFahrt.verkehrsmittel] : undefined });
  }, [phase, index, imFahrzeug, nichtImFahrzeug, amEinstiegWartend]);
  // ---------- Weg zum Einstieg: echter Fußweg statt Luftlinie, nur eine Gehlinie, besserer Einstieg ----------
  const naechsteFahrt = ((phase === "fahrt" ? aktFahrt : (reise.abschnitte.slice(index).find((a) => a.art === "fahrt") as Fahrt | undefined)) ?? null);
  const kFahrt = naechsteFahrt ? reise.abschnitte.indexOf(naechsteFahrt) : -1;
  const geplanterFuss = kFahrt > 0 && reise.abschnitte[kFahrt - 1]?.art === "fuss" ? kFahrt - 1 : -1;
  const zuFuss = phase === "fussweg" || phase === "warten" || phase === "umstieg" || nichtImFahrzeug;
  const zielEin = zuFuss && naechsteFahrt ? naechsteFahrt.einstieg : null;
  const nahAmZiel = zielEin && letzteM ? Math.hypot((letzteM.lon - zielEin.lon) * 69_800, (letzteM.lat - zielEin.lat) * 110_540) < 25 : true;
  // Auf dem geplanten Fußweg? Dann bleibt er die einzige Linie; sonst echter Weg ab der eigenen Position
  const planFussLinie = useMemo(() => { const a = geplanterFuss >= 0 ? reise.abschnitte[geplanterFuss] : null; return a && a.art === "fuss" ? dekodiere(a.verlauf.polyline, a.verlauf.praezision) : []; }, [reise, geplanterFuss]);
  const abseits = Boolean(zielEin && letzteM && !nahAmZiel && (planFussLinie.length < 2 || aufLinie(planFussLinie, [letzteM.lon, letzteM.lat]).abstandM > 35 || nichtImFahrzeug));
  // Später zusteigen: Halte derselben Fahrt, deren Abfahrt noch erreichbar ist (bis 2 km Luftlinie)
  const kandidaten = useMemo(() => {
    if (!naechsteFahrt || !letzteM) return [];
    const ab = (z: { abfahrt?: string | null; zeit: string | null }) => z.abfahrt ?? z.zeit;
    return naechsteFahrt.zwischenhalte.filter((z) => z.haltId && ab(z) && Date.parse(ab(z)!) > Date.now() + 2 * 60_000
      && Math.hypot((letzteM.lon - z.lon) * 69_800, (letzteM.lat - z.lat) * 110_540) < 2000).slice(0, 8);
  }, [naechsteFahrt, Boolean(letzteM), Math.round((letzteM?.lat ?? 0) * 500), Math.round((letzteM?.lon ?? 0) * 500)]);
  const [gehweg, setGehweg] = useState<{ ziel: string; pos: [number, number]; zeit: number; linie: LonLat[]; gehMin: number; vergleich: (number | null)[]; kand: typeof kandidaten } | null>(null);
  useEffect(() => {
    if (!zielEin || !letzteM || nahAmZiel || (!abseits && !kandidaten.length) || letzteM.genauigkeitM > 150) return;
    const zielKey = `${zielEin.lat},${zielEin.lon}`;
    const g = gehweg;
    const bewegt = g ? Math.hypot((letzteM.lon - g.pos[0]) * 69_800, (letzteM.lat - g.pos[1]) * 110_540) : Infinity;
    if (g && g.ziel === zielKey && bewegt < 30 && Date.now() - g.zeit < 90_000) return;
    const ac = new AbortController();
    const pos: [number, number] = [letzteM.lon, letzteM.lat];
    gehwegHolen({ lat: letzteM.lat, lon: letzteM.lon }, { lat: zielEin.lat, lon: zielEin.lon }, kandidaten.map((k) => ({ lat: k.lat, lon: k.lon })), ac.signal)
      .then((r) => setGehweg({ ziel: zielKey, pos, zeit: Date.now(), linie: r.weg ? dekodiere(r.weg.polyline, r.weg.praezision) : [], gehMin: r.weg?.gehMin ?? gehMin ?? 0, vergleich: r.vergleich, kand: kandidaten }))
      .catch(() => {});
    return () => ac.abort();
  }, [letzteM, zielEin?.lat, zielEin?.lon, abseits, kandidaten.length, nahAmZiel]);
  // Nach einem Einstiegswechsel (neue Reise) gilt das alte Fußweg-Ergebnis nicht mehr
  const reiseSchluessel = reise.abschnitte.map((a) => (a.art === "fahrt" ? `${a.fahrtId}@${a.einstieg.haltId}` : "f")).join("|");
  useEffect(() => { setGehweg(null); }, [reiseSchluessel]);
  // Besserer Einstieg: kürzerer Fußweg (≥ 2 min) oder der geplante ist nicht mehr zu schaffen
  const besser = useMemo(() => {
    if (!gehweg || !naechsteFahrt || !gehweg.kand.length || gehweg.ziel !== `${naechsteFahrt.einstieg.lat},${naechsteFahrt.einstieg.lon}`) return null;
    const jetztMs = Date.now();
    const abPlan = Date.parse(naechsteFahrt.einstieg.zeit.erwartet ?? naechsteFahrt.einstieg.zeit.geplant);
    const puffer0 = (abPlan - jetztMs) / 60_000 - gehweg.gehMin - zugangMin;
    let best: { k: (typeof gehweg.kand)[number]; geh: number; puffer: number } | null = null;
    gehweg.kand.forEach((k, i) => {
      const geh = gehweg.vergleich[i]; if (geh === null || geh === undefined || k.haltId === naechsteFahrt.einstieg.haltId) return;
      const puffer = (Date.parse((k.abfahrt ?? k.zeit)!) - jetztMs) / 60_000 - geh - zugangMin;
      if (puffer < 1) return;
      if (!(geh <= gehweg.gehMin - 2 || puffer0 < 0)) return;
      if (!best || geh < best.geh) best = { k, geh, puffer };
    });
    return best as { k: (typeof gehweg.kand)[number]; geh: number; puffer: number } | null;
  }, [gehweg, naechsteFahrt, zugangMin, Math.floor(jetzt / 30_000)]);
  const [wechselt, setWechselt] = useState(false);
  const [wechselFehler, setWechselFehler] = useState<string | null>(null);
  async function einstiegWechseln() {
    if (!besser || !naechsteFahrt || !letzteM || kFahrt < 0) return;
    setWechselt(true); setWechselFehler(null);
    try {
      const [mf, gw] = await Promise.all([
        mitFahrt({ fahrtId: naechsteFahrt.fahrtId, einstiegHaltId: besser.k.haltId!, ausstiegHaltId: naechsteFahrt.ausstieg.haltId }),
        gehwegHolen({ lat: letzteM.lat, lon: letzteM.lon }, { lat: besser.k.lat, lon: besser.k.lon }, []),
      ]);
      const neueFahrt = mf.reisen[0]?.abschnitte.find((a) => a.art === "fahrt") as Fahrt | undefined;
      if (!neueFahrt) throw new Error("Diese Fahrt ist dort nicht mehr erreichbar");
      const start = new Date().toISOString();
      const dauer = gw.weg?.gehMin ?? besser.geh;
      const fuss: Reise["abschnitte"][number] = {
        art: "fuss", von: { name: "Mein Standort", lat: letzteM.lat, lon: letzteM.lon }, nach: { name: neueFahrt.einstieg.name, lat: neueFahrt.einstieg.lat, lon: neueFahrt.einstieg.lon },
        start, ende: new Date(Date.now() + dauer * 60_000).toISOString(), dauerMin: dauer, distanzM: gw.weg?.distanzM ?? 0,
        verlauf: { polyline: gw.weg?.polyline ?? "", praezision: gw.weg?.praezision ?? 6 }, anweisungen: [],
      };
      const von = geplanterFuss >= 0 ? geplanterFuss : kFahrt;
      const eingefuegt = geplanterFuss >= 0 ? 0 : 1;
      const abschnitte = [...reise.abschnitte.slice(0, von), fuss, neueFahrt, ...reise.abschnitte.slice(kFahrt + 1)];
      onReiseAendern?.({ ...reise, abschnitte, umstiegsbewertung: reise.umstiegsbewertung.map((u) => (u.nachAbschnitt >= kFahrt ? { ...u, nachAbschnitt: u.nachAbschnitt + eingefuegt } : u)) });
    } catch (e) { setWechselFehler((e as Error).message); }
    finally { setWechselt(false); }
  }

  // Karte: Messung, Anzeige (im Fahrzeug auf der Linie), echter Fußweg zum Einstieg (ersetzt den geplanten, wenn man davon abweicht)
  useEffect(() => {
    if (!letzteM) { onPosition?.(null); return; }
    const anzeige = imFahrzeug && aufStrecke && aufStrecke.abstandM <= 250 ? { lon: aufStrecke.punkt[0], lat: aufStrecke.punkt[1] } : { lat: letzteM.lat, lon: letzteM.lon };
    const linie = abseits && gehweg && gehweg.ziel === (zielEin ? `${zielEin.lat},${zielEin.lon}` : "") && gehweg.linie.length > 1 ? gehweg.linie : null;
    onPosition?.({ lat: letzteM.lat, lon: letzteM.lon, genauigkeitM: letzteM.genauigkeitM, anzeige, imFahrzeug,
      gehZiel: zielEin && !nahAmZiel && abseits ? { lat: zielEin.lat, lon: zielEin.lon, name: zielEin.name } : null,
      gehLinie: linie, fussErsetzt: linie && geplanterFuss >= 0 ? geplanterFuss : null,
      amHalt: !imFahrzeug && (phase === "warten" || phase === "umstieg" || phase === "beendet" || (zielEin !== null && nahAmZiel) || Boolean(zielEin && Math.hypot((letzteM.lon - zielEin.lon) * 69_800, (letzteM.lat - zielEin.lat) * 110_540) < 45)) });
  }, [letzteM, phase, index, imFahrzeug, nichtImFahrzeug, gehweg, abseits, nahAmZiel]);
  useEffect(() => () => { onFigur?.({ zustand: "frei" }); simulationStoppen(); }, []);
  // Angekommen: Simulation endet, Begleitung schließt sich nach 2 Minuten von selbst
  const [autoEnde, setAutoEnde] = useState<number | null>(null);
  // Die 2 Minuten zählen nur, solange die Ansicht sichtbar ist – Jubel und Belohnung sieht man so beim Wiederöffnen
  useEffect(() => {
    if (phase !== "beendet") { setAutoEnde(null); return; }
    simulationStoppen(true);
    if (belohnt.current.size) void gemeinsamPruefen(null);
    let rest = 120_000; let seit = 0; let t: ReturnType<typeof setTimeout> | undefined;
    const sicht = () => {
      if (document.visibilityState === "visible") {
        if (t) return;
        gefeiertMerken(reise.id);
        seit = Date.now(); setAutoEnde(seit + rest);
        t = setTimeout(() => { void begleitungBeenden(reise.id).then(onBeenden); }, rest);
      } else if (t) { clearTimeout(t); t = undefined; rest = Math.max(0, rest - (Date.now() - seit)); }
    };
    sicht();
    document.addEventListener("visibilitychange", sicht);
    return () => { if (t) clearTimeout(t); document.removeEventListener("visibilitychange", sicht); };
  }, [phase]);
  // Funken nur mit GPS-Bestätigung: in der Fahrt und auf Kurs entlang der Strecke
  const belohnt = useRef(new Set<number>(abschluss(reise.id)?.bestaetigt ?? []));
  const ausgestempelt = useRef(new Set<number>(abschluss(reise.id)?.ausgestempelt ?? []));
  useEffect(() => {
    if (!mitfahrt || !aktFahrt || belohnt.current.has(index)) return;
    belohnt.current.add(index);
    abschnittBestaetigen(reise.id, index);
    spielEreignis({
      art: "einstieg", schluessel: `${reise.id}|${index}`,
      halt: { key: haltKey(aktFahrt.einstieg.name, aktFahrt.einstieg.lat, aktFahrt.einstieg.lon), name: aktFahrt.einstieg.name },
      linie: { linie: aktFahrt.linie, vm: aktFahrt.verkehrsmittel, betreiber: aktFahrt.betreiber, farbe: VM_FARBE[aktFahrt.verkehrsmittel] },
      umstieg: fahrten.indexOf(aktFahrt) > 0,
    });
    aktion.einstieg(aktFahrt.einstieg, aktFahrt.linie, aktFahrt.betreiber, aktFahrt.verkehrsmittel, fahrten.indexOf(aktFahrt) > 0);
    // Gemeinsam gefahren – nur mit GPS-bestätigtem Einstieg; später einsteigende Freunde fängt das Nachsehen nach der Fahrt
    void gemeinsamPruefen(aktFahrt.fahrtId);
  }, [mitfahrt, index]);
  // Wagen zu zweit – steigt ein Freund später zu, merkt das ein seltenes Nachsehen (alle 90 s, höchstens 8×, nur sichtbar)
  useEffect(() => {
    if (phase !== "fahrt" || !aktFahrt || !belohnt.current.has(index)) { mitfahrerEnde(); return; }
    const id = aktFahrt.fahrtId;
    let n = 0;
    const t = setInterval(() => { if (document.visibilityState === "visible" && !mitfahrerBekannt(id) && ++n <= 8) void gemeinsamPruefen(id); }, 90_000);
    return () => clearInterval(t);
  }, [phase, mitfahrt, index]);
  useEffect(() => () => mitfahrerEnde(), []);
  const vorherIndex = useRef(index);
  useEffect(() => {
    const alt = vorherIndex.current;
    vorherIndex.current = index;
    // Alle bestätigten Fahrten vor dem aktuellen Abschnitt ausstempeln – auch übersprungene (Display gesperrt)
    const bis = phase === "beendet" ? reise.abschnitte.length : alt !== index ? index : -1;
    for (let ende = 0; ende < bis; ende++) {
      const a = reise.abschnitte[ende];
      if (a?.art !== "fahrt" || !belohnt.current.has(ende) || ausgestempelt.current.has(ende)) continue;
      ausgestempelt.current.add(ende);
      abschnittAusgestempelt(reise.id, ende);
      spielEreignis({ art: "ausstieg", halt: { key: haltKey(a.ausstieg.name, a.ausstieg.lat, a.ausstieg.lon), name: a.ausstieg.name }, farbe: VM_FARBE[a.verkehrsmittel] });
    }
  }, [index, phase]);
  // „Alles gut?“: nach 2, dann je 3 per GPS passierten Halten – nur in der Fahrt, auf Kurs
  const aktStrecke = useMemo(() => (aktFahrt ? dekodiere(aktFahrt.verlauf.polyline, aktFahrt.verlauf.praezision) : []), [aktFahrt]);
  const aktHalte = useMemo(() => (aktFahrt && aktStrecke.length > 1
    ? [...aktFahrt.zwischenhalte, aktFahrt.ausstieg].map((h) => ({ name: h.name, fortschrittM: projektion(aktStrecke, [h.lon, h.lat]).fortschrittM }))
    : []), [aktFahrt, aktStrecke]);
  const letzteMessung = messungen.at(-1);
  const passiert = useMemo(() => {
    if (!letzteMessung || aktStrecke.length < 2) return [] as string[];
    const p = projektion(aktStrecke, [letzteMessung.lon, letzteMessung.lat]).fortschrittM;
    return aktHalte.filter((h) => h.fortschrittM <= p - 20).map((h) => h.name);
  }, [letzteMessung, aktStrecke, aktHalte]);
  // Funkenantenne: feste Fundorte des Tages an den Halten dieser Fahrt; entdeckt im Radius der Stufe
  const fundOrteHeute = useMemo(() => {
    if (!aktFahrt) return [];
    const halte = [aktFahrt.einstieg, ...aktFahrt.zwischenhalte, aktFahrt.ausstieg].map((h) => ({ key: haltKey(h.name, h.lat, h.lon), lat: h.lat, lon: h.lon }));
    return fundOrte(halte, tagKey(new Date()), `${reise.id}|${geraetId}`);
  }, [aktFahrt]);
  useEffect(() => {
    if (!mitfahrt || !letzteMessung || !fundOrteHeute.length) return;
    const st = spielstand();
    const tag = tagKey(new Date());
    const schon = st.funde.tag === tag ? st.funde.keys : [];
    for (const f of fundePruefen(fundOrteHeute, letzteMessung, fundPunkte(st.gekauft), schon))
      spielEreignis({ art: "fund", key: f.key, tag, plus: fundWert(fundPunkte(st.gekauft), f.key), max: ANTENNE.maxFundeJeTag });
  }, [letzteMessung, mitfahrt, fundOrteHeute]);
  // Kiez-Besuche: geöffnete Kieze an den Halten dieser Reise; beim Vorbeifahren (≤ 400 m) besuchbar
  const [kiezeStrecke, setKiezeStrecke] = useState<OeffentlicherKiez[]>([]);
  const [kiezHinweis, setKiezHinweis] = useState<OeffentlicherKiez | null>(null);
  const [kiezBesuch, setKiezBesuch] = useState<OeffentlicherKiez | null>(null);
  const gemeldeteKieze = useRef(new Set<string>());
  useEffect(() => {
    const halte = reise.abschnitte.flatMap((a) => (a.art === "fahrt" ? [a.einstieg, ...a.zwischenhalte, a.ausstieg] : [])).map((h) => ({ lat: h.lat, lon: h.lon })).slice(0, 80);
    const alleHalte = reise.abschnitte.flatMap((a) => (a.art === "fahrt" ? [a.einstieg, ...a.zwischenhalte, a.ausstieg] : []));
    const zugArten = new Set<string>(["fernzug", "regionalzug", "s_bahn"]);
    const bahnhof = bahnhofsKiezeFuer(reise.abschnitte.flatMap((a) => (a.art === "fahrt" ? [{ ...a.einstieg, zug: zugArten.has(a.verkehrsmittel) }, ...a.zwischenhalte.map((z) => ({ ...z, zug: false })), { ...a.ausstieg, zug: zugArten.has(a.verkehrsmittel) }] : []))
      .map((h) => ({ name: h.name, lat: h.lat, lon: h.lon, zug: h.zug })));
    const test = testmodusAktiv() ? testKiezeErzeugen([1, 3, 5].map((i) => alleHalte[Math.min(alleHalte.length - 1, i)]!).filter(Boolean).map((h) => ({ name: h.name, lat: h.lat, lon: h.lon }))) : [];
    // Bahnhofs-Kieze gibt es auch ohne Konto (nur auf dem Gerät); Kieze anderer Fahrgäste nur angemeldet
    if (halte.length && kontoStand()?.angemeldet) kiezeAmHalt(halte).then((r) => setKiezeStrecke([...r.kieze, ...bahnhof, ...test])).catch(() => setKiezeStrecke([...bahnhof, ...test]));
    else setKiezeStrecke([...bahnhof, ...test]);
  }, [reise.id]);
  useEffect(() => {
    if (!letzteMessung || !kiezeStrecke.length) return;
    for (const k of kiezeStrecke) {
      if (gemeldeteKieze.current.has(k.id) || abstandM(k, letzteMessung) > 400) continue;
      gemeldeteKieze.current.add(k.id);
      vorbeigefahren(k);
      setKiezHinweis(k);
    }
  }, [letzteMessung, kiezeStrecke]);
  // „Alles gut?“: gleich nach dem Öffnen während der Fahrt (und bei offener App alle paar Minuten) – die Frage bleibt
  // stehen, bis sie beantwortet ist oder die Fahrt endet; ein gesperrtes Display lässt sie nicht verfallen.
  const [checkin, setCheckin] = useState<{ index: number; fahrtId: string; haltId: string; haltName: string; spaet: boolean } | null>(null);
  const gefragtBeiOeffnung = useRef<number | null>(null);
  useEffect(() => {
    if (checkin && (phase !== "fahrt" || checkin.index !== index)) { setCheckin(null); return; }
    if (checkin || !aktFahrt || phase !== "fahrt" || document.visibilityState !== "visible") return;
    const f = checkinFaellig({ jetzt, abMs: Date.parse(aktFahrt.einstieg.zeit.erwartet ?? aktFahrt.einstieg.zeit.geplant), anMs: Date.parse(aktFahrt.ausstieg.zeit.erwartet ?? aktFahrt.ausstieg.zeit.geplant),
      zuletzt: abschlussStand?.gefragt?.[index] ?? null, neuGeoeffnet: gefragtBeiOeffnung.current !== wach, mitfahrt: !nichtImFahrzeug && (mitfahrt || belohnt.current.has(index) || (index === ersteIndex && eingestiegen)) });
    if (!f) return;
    gefragtBeiOeffnung.current = wach;
    const name = passiert.at(-1);
    const h = name ? aktFahrt.zwischenhalte.find((z) => z.name === name) : undefined;
    setCheckin({ index, fahrtId: aktFahrt.fahrtId, haltId: h?.haltId ?? aktFahrt.einstieg.haltId, haltName: h?.haltId ? h.name : aktFahrt.einstieg.name, spaet: false });
  }, [jetzt, phase, index, mitfahrt, nichtImFahrzeug, eingestiegen, wach, checkin, abschlussStand]);
  function checkinAntwort(art: "puenktlich" | "abweichung" | "ueberfuellung" | "problem" | "spaeter", minuten: number | null = null) {
    if (!checkin || !aktFahrt) return;
    const c = checkin;
    gefragtMerken(reise.id, c.index);
    setCheckin(null);
    if (art === "spaeter") return;
    spielEreignis({ art: "checkin", fahrtId: c.fahrtId });
    if (art === "problem") { setMeldenOffen(true); onZeigen?.(); setTimeout(() => meldenRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 350); return; }
    if (!kontoStand()?.angemeldet) return;
    void melden({ idempotenz: crypto.randomUUID(), fahrtId: c.fahrtId, haltId: c.haltId, haltName: c.haltName, linie: aktFahrt.linie, richtung: aktFahrt.richtung, kategorie: art, minuten })
      .catch(() => hinweisZeigen("Antwort nicht gesendet – keine Verbindung. Deine Funken bleiben."));
  }
  const kursDetail = teilweg.length > 1 ? kursPruefen(teilweg, messungen, kurs) : null;

  // Geroutete Gehzeit zum Einstieg: höchstens jede Minute oder nach 50 m Bewegung
  useEffect(() => {
    const m = messungen.at(-1);
    if (!m || !erste || phase !== "fussweg" || m.genauigkeitM > 100) return;
    const l = letzteGehAbfrage.current;
    const bewegt = l ? Math.hypot((m.lon - l.pos[0]) * 69_800, (m.lat - l.pos[1]) * 110_540) : Infinity;
    if (l && Date.now() - l.zeit < 60_000 && bewegt < 50) return;
    letzteGehAbfrage.current = { zeit: Date.now(), pos: [m.lon, m.lat] };
    fusswege({ lat: m.lat, lon: m.lon }, [erste.einstieg.haltId]).then((d) => { const g = d.wege[0]?.gehMin; if (g !== null && g !== undefined) setGehMin(g); }).catch(() => {});
  }, [messungen, erste, phase]);

  // Gehzeit an eine aktive Erinnerung weitergeben (Server rechnet mit der letzten Gehzeit des Geräts)
  useEffect(() => {
    if (!wache || gehMin === null || wache.daten.status !== "geplant" || wache.daten.gehMin === gehMin) return;
    wacheGehzeit(wache.id, wache.token, gehMin).then((d) => setWache((w) => (w ? { ...w, daten: d } : w))).catch(() => {});
  }, [gehMin, wache?.id]);

  // Status der Erinnerung regelmäßig abfragen (Versand, Fehler)
  useEffect(() => {
    if (!wache) return;
    const lesen = () => { wacheLesen(wache.id, wache.token).then((d) => setWache((w) => (w ? { ...w, daten: d } : w))).catch(() => {}); };
    if (wach > 0) lesen(); // gleich nach dem Zurückholen
    const i = setInterval(lesen, 30_000);
    return () => clearInterval(i);
  }, [wache?.id, wach]);
  useEffect(() => {
    merken(`radar.wache.${reise.id}`, null); // Altbestand aufräumen, Quelle ist jetzt „Meine Fahrten“
    fahrtAendern(reise.id, { wache: wache ? { id: wache.id, token: wache.token, alarmUm: wache.daten.alarmUm, status: wache.daten.status } : null });
  }, [wache, reise.id]);

  // Live-Leiste der App versorgen (nächster Schritt, Erinnerung)
  const liveTextSchluessel = `${losgehzeitSchluessel(reise, gehMin, zugangMin, reserveMin)}|${Math.floor(jetzt / 30_000)}|${wache?.daten.status ?? ""}|${wache?.daten.alarmUm ?? ""}|${nochNichtDrin}|${amEinstiegWartend}|${phase}`;
  useEffect(() => {
    if (!erste) return;
    const ab = erste.einstieg.zeit.erwartet ?? erste.einstieg.zeit.geplant;
    const g = gehMin ?? 0;
    const los = losgehzeit({ abfahrt: ab, gehMin: g, zugangMin, reserveMin });
    // Noch nicht eingestiegen: nicht „Gleich aussteigen“ melden, sondern den Weg zum Einstieg
    const sch = nochNichtDrin
      ? { zeit: ab, art: "einsteigen" as const, titel: amEinstiegWartend ? `Am Halt – kommt die ${erste.linie}?` : "Zum Einstieg", text: `${erste.einstieg.name} · laut Plan ${uhrzeit(ab)}`, linie: erste.linie, verkehrsmittel: erste.verkehrsmittel }
      : (() => {
        const alle = liveSchritte(reise, Date.parse(ab) > Date.now() ? los : null);
        // Vor dem Einstieg nie schon „Gleich aussteigen“ zeigen: der nächste offene, sonst der letzte Schritt bis zum Einstieg
        if (phase === "fussweg" || phase === "warten") {
          const bisEin = alle.filter((x) => x.art === "losgehen" || x.art === "einsteigen");
          return bisEin.find((x) => Date.parse(x.bis ?? x.zeit) > Date.now() - 30_000) ?? bisEin.at(-1) ?? null;
        }
        return alle.find((x) => Date.parse(x.bis ?? x.zeit) > Date.now() - 30_000) ?? null;
      })();
    const inMin = sch ? (Date.parse(("bis" in sch ? sch.bis : undefined) ?? sch.zeit) - Date.now()) / 60_000 : 0;
    // „Gleich …“ erst kurz vorher
    const schritt = sch && sch.art === "aussteigen" && inMin > 3 ? { ...sch, titel: sch.titel === "Gleich umsteigen" ? "Nächster Umstieg" : "Nächster Ausstieg" } : sch;
    onLive?.({ schritt, erinnerungUm: wache?.daten.alarmUm ?? null, erinnerungStatus: wache?.daten.status ?? null });
  }, [liveTextSchluessel]);
  useEffect(() => { merken(`radar.live.${reise.id}`, null); fahrtAendern(reise.id, { liveAn }); }, [liveAn, reise.id]);

  // Einstieg gewechselt: eine aktive Losgeh-Erinnerung zieht automatisch mit – gleiches Push-Abo, neuer Halt/neue Zeit
  const ersteSchluessel = erste ? `${erste.fahrtId}|${erste.einstieg.haltId}|${erste.einstieg.zeit.geplant}` : "";
  const wacheFuer = useRef<string | null>(null);
  const umstellen = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (!wache || !erste) return;
    if (wacheFuer.current === null) { wacheFuer.current = ersteSchluessel; return; }
    if (wacheFuer.current === ersteSchluessel || wache.daten.status !== "geplant") return;
    wacheFuer.current = ersteSchluessel;
    void umstellen.current?.();
  }, [ersteSchluessel, wache?.id]);

  if (!erste) return <p className="leer">Diese Verbindung hat keine Fahrt zum Begleiten.</p>;
  const abfahrt = erste.einstieg.zeit.erwartet ?? erste.einstieg.zeit.geplant;
  const gehAnnahme = gehMin ?? reise.abschnitte.filter((a) => a.art === "fuss" && Date.parse(a.ende) <= Date.parse(abfahrt) + 60_000).reduce((s, a) => s + (a.art === "fuss" ? a.dauerMin : 0), 0);
  const losgehen = losgehzeit({ abfahrt, gehMin: gehAnnahme, zugangMin, reserveMin });
  const losgehMin = Math.round((losgehen.getTime() - jetzt) / 60_000);
  const naechste = reise.abschnitte[index];
  const meldeFahrt = naechste?.art === "fahrt" ? naechste : erste;
  // Fußweg zum nächsten Einstieg (für den Straßenseiten-Hinweis)
  const zumSteig = (() => { const i = reise.abschnitte.findIndex((a, k) => k >= index - 1 && a.art === "fuss" && reise.abschnitte[k + 1]?.art === "fahrt"); const a = reise.abschnitte[i]; return a?.art === "fuss" ? a : null; })();

  async function pushAktivieren() {
    setPushHinweis(null);
    if (istIos() && !istInstalliert()) { setPushHinweis("Auf iPhone/iPad funktionieren Erinnerungen nur aus der installierten App: Teilen → „Zum Home-Bildschirm“, dann von dort öffnen."); return; }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setPushHinweis("Dieser Browser unterstützt keine Push-Erinnerungen. Die Erinnerung erscheint in der App, solange sie geöffnet ist."); return; }
    try {
      const k = await pushSchluessel();
      if (!k.aktiv || !k.schluessel) { setPushHinweis("Erinnerungen sind auf diesem Server noch nicht eingerichtet."); return; }
      const erlaubnis = await Notification.requestPermission();
      if (erlaubnis !== "granted") { setPushHinweis("Mitteilungen nicht erlaubt – du kannst das in den Einstellungen ändern. In der App erinnern wir trotzdem."); return; }
      const reg = await navigator.serviceWorker.ready;
      const abo = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlZuBytes(k.schluessel) as BufferSource });
      const j = abo.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const d = await wacheAnlegen({
        fahrtId: erste!.fahrtId, haltId: erste!.einstieg.haltId, haltName: erste!.einstieg.name, linie: erste!.linie,
        abfahrtGeplant: erste!.einstieg.zeit.geplant, abfahrtErwartet: erste!.einstieg.zeit.erwartet,
        gehMin: gehAnnahme, zugangMin, reserveMin, reiseEnde: reise.ende, abo: { endpoint: j.endpoint, keys: j.keys },
      });
      wacheFuer.current = `${erste!.fahrtId}|${erste!.einstieg.haltId}|${erste!.einstieg.zeit.geplant}`;
      setWache({ id: d.id, token: d.token!, daten: d });
      if (liveAn) {
        const zukunft = schritte.filter((x) => Date.parse(x.zeit) > Date.now());
        await wacheLive(d.id, d.token!, true, zukunft.map(({ zeit, titel, text }) => ({ zeit, titel, text }))).catch(() => {});
      }
    } catch (e) {
      setPushHinweis(`Erinnerung konnte nicht eingerichtet werden: ${(e as Error).message}`);
    }
  }
    const alt = wache;
    umstellen.current = async () => {
      if (!alt) return;
      try {
        const abo = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
        if (!abo) throw new Error("kein Push-Abo");
        const j = abo.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        await wacheLive(alt.id, alt.token, false, []).catch(() => {});
        await wacheLoeschen(alt.id, alt.token).catch(() => {});
        const d = await wacheAnlegen({
          fahrtId: erste.fahrtId, haltId: erste.einstieg.haltId, haltName: erste.einstieg.name, linie: erste.linie,
          abfahrtGeplant: erste.einstieg.zeit.geplant, abfahrtErwartet: erste.einstieg.zeit.erwartet,
          gehMin: gehAnnahme, zugangMin, reserveMin, reiseEnde: reise.ende, abo: { endpoint: j.endpoint, keys: j.keys },
        });
        setWache({ id: d.id, token: d.token!, daten: d });
        if (liveAn) await wacheLive(d.id, d.token!, true, schritte.filter((x) => Date.parse(x.zeit) > Date.now()).map(({ zeit, titel, text }) => ({ zeit, titel, text }))).catch(() => {});
        setPushHinweis(`Erinnerung auf ${erste.einstieg.name} umgestellt.`);
      } catch (e) { setWache(null); setPushHinweis(`Erinnerung konnte nicht umgestellt werden (${(e as Error).message}) – bitte neu aktivieren.`); }
    };
  async function liveUmschalten(an: boolean) {
    setLiveAn(an);
    if (!wache) return;
    const zukunft = schritte.filter((x) => Date.parse(x.zeit) > Date.now());
    await wacheLive(wache.id, wache.token, an, zukunft.map(({ zeit, titel, text }) => ({ zeit, titel, text }))).catch(() => setPushHinweis("Live-Updates konnten nicht geändert werden."));
  }
  async function pushAbbrechen() {
    if (!wache) return;
    await wacheLive(wache.id, wache.token, false, []).catch(() => {});
    await wacheLoeschen(wache.id, wache.token).catch(() => {});
    setWache(null);
  }

  const schritte = liveSchritte(reise, losgehen);
  // Einstieg erkennen: Gerät verlässt den Halt mit Fahrzeugtempo entlang der Strecke
  const einstieg = einstiegPruefen(ersteStrecke, [erste.einstieg.lon, erste.einstieg.lat], Date.parse(abfahrt), messungen, jetzt, ersterFahrplan);
  const naechsterSchritt = schritte.find((x) => Date.parse(x.zeit) > jetzt - 30_000) ?? null;
  const frageOffen = kurs === "abweichung" && jetzt > frageBis && phase !== "beendet";
  const letzte = messungen.at(-1);
  const test = useTestmodus();
  const sim = useSimulation();

  return (
    <section aria-label="Reisebegleitung" className="begleitung">
      <div className="kopf kopf-rechts">
        {test && (sim?.id === reise.id
          ? <span className="test-sim">
              <button className="knopf test-knopf" onClick={() => simSpringen()}>⏩ Warten überspringen</button>
              <button className="knopf test-knopf" onClick={() => simulationStoppen()}>🧪 Stoppen{simFaktor() > 1 ? ` (${simFaktor()}×)` : ""}</button>
            </span>
          : <span className="test-sim">
              <button className="knopf test-knopf" onClick={() => simulationStarten(reise, 1)}>🧪 Echtzeit</button>
              <button className="knopf test-knopf" onClick={() => simulationStarten(reise, 5)}>🧪 5×</button>
              <button className="knopf test-knopf" onClick={() => simulationStarten(reise, 15)}>🧪 15×</button>
            </span>)}
        <span className="begl-modus" aria-hidden>● Begleitung läuft</span>
        <button className="link" onClick={() => { simulationStoppen(); void begleitungBeenden(reise.id).then(onBeenden); }}>Begleitung beenden</button>
      </div>
      {autoEnde && <p className="klein begl-auto" role="status">Angekommen – die Begleitung endet in 2 Minuten automatisch und bleibt in „Meine Fahrten“.</p>}

      {frageOffen && (
        <div className="frage" role="alertdialog" aria-labelledby="frage-titel" ref={frageRef}>
          <strong id="frage-titel">Fährst du noch mit dieser Verbindung?</strong>
          <p className="klein">{kursDetail?.grund ?? "Deine Position passt nicht mehr zum gewählten Weg."} Vielleicht hast du den Einstieg verpasst.</p>
          <div className="frage-knoepfe">
            <button onClick={() => setFrageBis(Date.now() + 3 * 60_000)}>Weiterfahren</button>
            <button onClick={() => { if (!letzte) return; void erinnerungStoppen(reise.id).then(() => { fahrtAendern(reise.id, { begleitet: false }); onAlternative({ lat: letzte.lat, lon: letzte.lon }); }); }}>Alternative suchen</button>
            <button onClick={() => { setFrageBis(Date.now() + 3 * 60_000); setMeldenOffen(true); }}>Beobachtung melden</button>
          </div>
        </div>
      )}

      {besser && naechsteFahrt && (
        <div className="hinweis besser-einstieg" role="status">
          <strong>🚏 {gehweg && besser.geh <= gehweg.gehMin - 2 ? "Kürzer zu Fuß" : "So schaffst du es noch"}: in {besser.k.name} zusteigen</strong>
          <span className="klein">{besser.geh} min zu Fuß{gehweg ? ` statt ${gehweg.gehMin} min` : ""} · die {naechsteFahrt.linie} fährt dort um {uhrzeit((besser.k.abfahrt ?? besser.k.zeit)!)} ab · {Math.floor(besser.puffer)} min Puffer</span>
          <span className="fr-knoepfe"><button className="knopf" disabled={wechselt} onClick={() => void einstiegWechseln()}>{wechselt ? "Wird umgeplant …" : "Dort einsteigen"}</button>
            <button className="knopf" onClick={() => kartenZeigen(besser.k.lat, besser.k.lon, besser.k.name)}>Auf der Karte</button></span>
          {wechselFehler && <span className="klein warn">{wechselFehler}</span>}
        </div>
      )}
      <div className={`phase-karte phase-${phase}`} role="status" aria-live="polite">
        <span className="phase-name">{nochNichtDrin ? (amEinstiegWartend ? "Warten am Halt" : "Weg zum Einstieg") : PHASE_TEXT[phase]}</span>
        {phase === "fussweg" && (
          <strong className="losgehen">{losgehMin > 0 ? `Losgehen um ${uhrzeit(losgehen.toISOString())} (in ${losgehMin} min)` : "Jetzt losgehen!"}</strong>
        )}
        {tafelInfo && phase !== "fahrt" && phase !== "beendet" && (
          <span className="tafel-info">
            <strong>{["fernzug", "regionalzug", "s_bahn"].includes(erste.verkehrsmittel) ? "Gleis" : "Steig"} {tafelInfo.steig ?? "?"}</strong>
            {tafelInfo.steigGeplant && tafelInfo.steig !== tafelInfo.steigGeplant && <strong className="warn"> – Gleiswechsel (statt {tafelInfo.steigGeplant})</strong>}
            {tafelInfo.erwartet && Math.round((Date.parse(tafelInfo.erwartet) - Date.parse(erste.einstieg.zeit.geplant)) / 60_000) > 0 && <strong className="warn"> · +{Math.round((Date.parse(tafelInfo.erwartet) - Date.parse(erste.einstieg.zeit.geplant)) / 60_000)} min</strong>}
            <span className="klein"> · {tafelInfo.quelle}, Stand {uhrzeit(new Date(tafelInfo.um).toISOString())}</span>
          </span>
        )}
        {naechste?.art === "fahrt" && phase !== "beendet" && (
          <span className="naechste">
            <LinienMarke vm={naechste.verkehrsmittel} linie={naechste.linie} /> {phase === "fahrt"
              ? <>bis <OrtKnopf name={naechste.ausstieg.name} lat={naechste.ausstieg.lat} lon={naechste.ausstieg.lon} /> (an {uhrzeit(naechste.ausstieg.zeit.geplant)}<ErwZeit z={naechste.ausstieg.zeit} />)</>
              : <>ab <OrtKnopf name={naechste.einstieg.name} lat={naechste.einstieg.lat} lon={naechste.einstieg.lon} /> um {uhrzeit(naechste.einstieg.zeit.erwartet ?? naechste.einstieg.zeit.geplant)}{naechste.einstieg.steig ? `, Gl./Steig ${naechste.einstieg.steig}` : ""}</>}
          </span>
        )}
        {phase === "fussweg" && zumSteig?.steigHinweis && <SteigHinweisBox h={zumSteig.steigHinweis} />}
        {phase === "fussweg" && <span className="klein">Gehzeit {gehMin !== null ? `${gehMin} min (geroutet ab deinem Standort)` : `${gehAnnahme} min (geplant)`} + {zugangMin} min Zugang + {reserveMin} min Reserve</span>}
      </div>

      {phase !== "beendet" && <LiveLage reise={liveStand ? { ...reise, liveStand } : reise} jetzt={jetzt}
        onAlternative={() => { const m = messungen.at(-1); const ort = m ? { lat: m.lat, lon: m.lon } : { lat: erste.einstieg.lat, lon: erste.einstieg.lon };
          void erinnerungStoppen(reise.id).then(() => { fahrtAendern(reise.id, { begleitet: false }); onAlternative(ort); }); }} />}

      {losgehMin <= 0 && phase === "fussweg" && <p className="hinweis warnung" role="alert">Die Losgehzeit ist erreicht.</p>}

      {(einstieg.status === "erkannt" || einstiegManuell === "drin") && (
        <p className="hinweis ok-hinweis" role="status">
          <LinienMarke vm={erste.verkehrsmittel} linie={erste.linie} />
          {einstiegManuell === "drin" && einstieg.status !== "erkannt" ? " Eingestiegen (von dir bestätigt)" :
            einstieg.abweichungMin === null ? " Eingestiegen (per GPS erkannt)"
              : einstieg.quelle === "position"
                ? ` Eingestiegen – ${einstieg.abweichungMin <= 1 ? "etwa pünktlich unterwegs" : `etwa ${einstieg.abweichungMin} min hinter Plan`} (aus deiner Position geschätzt)`
                : ` Eingestiegen – ${einstieg.abweichungMin <= 1 ? "pünktlich losgefahren" : `${einstieg.abweichungMin} min später losgefahren`} (per GPS gemessen)`}
        </p>
      )}
      {einstieg.status === "noch_am_halt" && !einstiegManuell && (
        <div className="frage" role="alertdialog" aria-label="Einstieg">
          <strong>Hast du die {erste.linie} erwischt?</strong>
          <p className="klein">Laut GPS bist du noch am Halt {erste.einstieg.name}, die Abfahrt war um {uhrzeit(abfahrt)}.</p>
          <div className="frage-knoepfe">
            <button onClick={() => setEinstiegManuell("drin")}>Ja, ich bin drin</button>
            <button onClick={() => { setEinstiegManuell("verpasst"); const m = messungen.at(-1); void erinnerungStoppen(reise.id).then(() => { fahrtAendern(reise.id, { begleitet: false }); if (m) onAlternative({ lat: m.lat, lon: m.lon }); }); }}>Nein – Alternative suchen</button>
            <button onClick={() => setEinstiegManuell("drin")}>Fahrt hat Verspätung</button>
          </div>
        </div>
      )}
      {nochNichtDrin && !amEinstiegWartend && abstandEinstieg !== null && !einstiegManuell && (
        <div className="frage" role="alertdialog" aria-label="Einstieg">
          <strong>Die {erste.linie} ist laut Plan um {uhrzeit(abfahrt)} abgefahren.</strong>
          <p className="klein">Du bist noch {abstandEinstieg < 1000 ? `${Math.round(abstandEinstieg / 10) * 10} m` : `${(abstandEinstieg / 1000).toFixed(1).replace(".", ",")} km`} von {erste.einstieg.name} entfernt. Hat sie Verspätung, zeigt dir die Karte den Weg dorthin{besser ? " – oder steig weiter vorne zu (siehe oben)" : ""}.</p>
          <div className="frage-knoepfe">
            <button onClick={() => setEinstiegManuell("drin")}>Ich bin schon drin</button>
            <button onClick={() => { setEinstiegManuell("verpasst"); const m = messungen.at(-1); void erinnerungStoppen(reise.id).then(() => { fahrtAendern(reise.id, { begleitet: false }); if (m) onAlternative({ lat: m.lat, lon: m.lon }); }); }}>Alternative suchen</button>
          </div>
        </div>
      )}
      {einstieg.status === "unsicher" && !einstiegManuell && phase !== "fussweg" && !nochNichtDrin && (
        <p className="hinweis info klein">Einstieg nicht sicher erkannt (GPS ungenau oder pausiert). <button className="link" onClick={() => setEinstiegManuell("drin")}>Ich bin drin</button></p>
      )}
      {kiezHinweis && (
        <div className="kiez-hinweis" role="status">
          <span aria-hidden>🏠</span>
          <span><strong>Kiez von {kiezHinweis.spitzname}</strong><span className="klein"> am {kiezHinweis.haltName} – schau vorbei (24 h lang auch unter Mein Kiez)</span></span>
          <span className="frage-knoepfe"><button className="knopf kl-kaufen" onClick={() => { setKiezBesuch(kiezHinweis); setKiezHinweis(null); }}>Besuchen</button>
            <button className="knopf" aria-label="Später" onClick={() => setKiezHinweis(null)}>✕</button></span>
        </div>
      )}
      {kiezBesuch && <KiezBesuchDialog kiez={kiezBesuch} onZu={() => setKiezBesuch(null)} />}
      {checkin && aktFahrt && createPortal(
        <div className="checkin-karte" role="dialog" aria-labelledby="ck-titel">
          <div className="ck-kopf">
            <span className="ck-figur" aria-hidden dangerouslySetInnerHTML={{ __html: figurSvg(aussehen(), 40) }} />
            <div><strong id="ck-titel">{checkin.spaet ? "Wie viel später?" : `Alles gut in der ${aktFahrt.linie}?`}</strong>
              <span className="klein">Deine Antwort hilft allen, die noch warten. +{FUNKEN.checkin} ✦</span></div>
          </div>
          {!checkin.spaet ? (
            <div className="ck-knoepfe">
              <button className="knopf ck-gut" onClick={() => checkinAntwort("puenktlich")}>✓ Ja, pünktlich</button>
              <button className="knopf" onClick={() => setCheckin({ ...checkin, spaet: true })}>⏱ Verspätet</button>
              <button className="knopf" onClick={() => checkinAntwort("ueberfuellung")}>👥 Sehr voll</button>
              <button className="knopf" onClick={() => checkinAntwort("problem")}>⚠ Problem …</button>
            </div>
          ) : (
            <div className="ck-knoepfe">{[3, 5, 10, 20].map((n) => <button key={n} className="knopf" onClick={() => checkinAntwort("abweichung", n)}>etwa {n} min</button>)}</div>
          )}
          <button className="link" onClick={() => (checkin.spaet ? setCheckin({ ...checkin, spaet: false }) : checkinAntwort("spaeter"))}>{checkin.spaet ? "Zurück" : "Später"}</button>
        </div>, document.body)}
      {meldeFahrt && phase !== "beendet" && <HinweisBox offiziell={(meldeFahrt === erste ? tafelInfo?.hinweise : undefined) ?? meldeFahrt.hinweise} titel={meldeFahrt.linie} />}
      {meldeFahrt && phase !== "beendet" && (
        <div ref={meldenRef}><MeldenBereich offen={meldenOffen} setOffen={setMeldenOffen} k={{
          fahrtId: meldeFahrt.fahrtId, linie: meldeFahrt.linie, richtung: meldeFahrt.richtung,
          halte: [{ id: meldeFahrt.einstieg.haltId, name: meldeFahrt.einstieg.name }, { id: meldeFahrt.ausstieg.haltId, name: meldeFahrt.ausstieg.name }],
          haltIndex: phase === "fahrt" ? 1 : 0,
        }} /></div>
      )}
      {phase !== "beendet" && <MitFreundFahren reise={reise} />}

      <div className="gps-zeile klein">
        <VmSymbol vm="fuss" groesse={16} />
        {gpsStatus === "aktiv" && letzte ? <>Standort ±{Math.round(letzte.genauigkeitM)} m · {kurs === "auf_kurs" ? "auf dem Weg" : kurs === "sammelt" ? "Richtung wird geprüft …" : kurs === "unsicher" ? "Position unsicher" : "Abweichung"}</> : null}
        {gpsStatus === "verweigert" && <>Standort nicht freigegeben – Begleitung nur nach Fahrplan.</>}
        {gpsStatus === "pausiert" && <>Standort pausiert{zuletztGesehen ? ` seit ${uhrzeit(new Date(zuletztGesehen).toISOString())}` : ""}.</>}
        {gpsStatus === "aus" && !pausiert && <>Standort wird bestimmt …</>}
        <button className="link" onClick={() => setPausiert(!pausiert)}>{pausiert ? "Standort fortsetzen" : "Pausieren"}</button>
      </div>
      {kursDetail?.grund && kurs !== "abweichung" && <p className="klein">{kursDetail.grund}</p>}
      {nichtImFahrzeug && !nochNichtDrin && aktFahrt && aufStrecke && <p className="klein hinweis" role="status">Laut Plan sitzt du schon in der {aktFahrt.linie} – dein Standort ist aber {aufStrecke.abstandM >= 1000 ? `${(aufStrecke.abstandM / 1000).toFixed(1).replace(".", ",")} km` : `${Math.round(aufStrecke.abstandM / 10) * 10} m`} von ihrer Strecke entfernt. Die Figur läuft, bis du einsteigst.</p>}

      <div className="filter">
        <label>Zugangspuffer<select value={zugangMin} onChange={(e) => setZugangMin(Number(e.target.value))}>{[0, 1, 2, 3, 5].map((v) => <option key={v} value={v}>{v} min</option>)}</select></label>
        <label>Reserve<select value={reserveMin} onChange={(e) => setReserveMin(Number(e.target.value))}>{[0, 2, 3, 5, 10].map((v) => <option key={v} value={v}>{v} min</option>)}</select></label>
      </div>

      <div className="push-karte">
        <strong><UiSymbol name="info" groesse={18} /> Losgeh-Erinnerung</strong>
        {!wache ? (
          <>
            <p className="klein">Eine Mitteilung zur Losgehzeit, auch bei gesperrtem Bildschirm. Der Text auf dem Sperrbildschirm ist neutral („Zeit zum Losgehen“). Keine Zustellgarantie; die Erinnerung wird spätestens 24 h nach der Reise gelöscht.</p>
            <button className="primaer" onClick={() => void pushAktivieren()}>Erinnerung aktivieren</button>
          </>
        ) : (
          <>
            <p className="klein">
              {wache.daten.status === "geplant" && `Geplant für ${uhrzeit(wache.daten.alarmUm)} (zuletzt berechnete Losgehzeit, Gehzeit ${wache.daten.gehMin} min).`}
              {wache.daten.status === "versendet" && `Versendet um ${uhrzeit(wache.daten.versendetUm ?? wache.daten.alarmUm)}.`}
              {wache.daten.status === "fehlgeschlagen" && `Versand fehlgeschlagen: ${wache.daten.fehler ?? "unbekannt"}.`}
              {wache.daten.status === "verpasst" && "Nicht versendet – die Abfahrt war bereits vorbei."}
              {wache.daten.status === "abgebrochen" && "Abgebrochen."}
              {wache.daten.sofort && " Die Zeit ist bereits erreicht."}
            </p>
            <button className="link" onClick={() => void pushAbbrechen()}>Erinnerung abbrechen</button>
          </>
        )}
        <label className="schalter live-schalter">
          <input type="checkbox" checked={liveAn} onChange={(e) => void liveUmschalten(e.target.checked)} />
          <span><strong>Live-Updates auf dem Sperrbildschirm</strong><br /><span className="klein">Fortlaufende Mitteilungen (Losgehen, Einsteigen, Umstieg, Aussteigen), jede ersetzt die vorige. Zeigt Linie und Halt auf dem Sperrbildschirm.</span></span>
        </label>
        {pushHinweis && <p className="hinweis info">{pushHinweis}</p>}
      </div>
      <p className="klein">Planzeiten; der Server kann einen geänderten Aufenthaltsort bei gesperrtem Gerät nicht berücksichtigen.</p>
    </section>
  );
}

/** Gemeinsam fahren: Verbindung an Freunde schicken, auf Wunsch Standort bis Fahrtende teilen. */
function MitFreundFahren({ reise }: { reise: Reise }) {
  const fr = useFreunde();
  const [offen, setOffen] = useState(false);
  const [teilen, setTeilen] = useState(true);
  const [meldung, setMeldung] = useState<string | null>(null);
  if (!fr.freunde.length) return null;
  return (
    <div className="mit-freund">
      {!offen ? <button className="knopf" onClick={() => { setOffen(true); setMeldung(null); }}>👥 Mit Freund fahren</button> : (
        <div className="mf-wahl" role="group" aria-label="Mit Freund fahren">
          <span className="klein">Wen lädst du zu dieser Fahrt ein? Er bekommt sie in „Mein Radar → Freunde“ und kann sie selbst begleiten.</span>
          <label className="klein mf-teilen"><input type="checkbox" checked={teilen} onChange={(e) => setTeilen(e.target.checked)} /> Meinen Standort bis Fahrtende ({uhrzeit(reise.ende)}) teilen – sichtbar, wenn er auch teilt</label>
          <span className="mf-knoepfe">
            {fr.freunde.map((f) => (
              <button key={f.id} className="knopf" onClick={async () => {
                try {
                  await fahrtMitFreund(f.id, reise, reise.ende);
                  if (teilen) await standortFreigeben(f.id, "bis", reise.ende);
                  setMeldung(`Einladung an ${f.spitzname} geschickt${teilen ? " – dein Standort ist bis Fahrtende freigegeben" : ""}.`);
                  setOffen(false); void freundeAktualisieren();
                } catch (e) { setMeldung((e as Error).message); }
              }}>{f.beziehung === "partner" ? "❤️ " : ""}{f.spitzname}</button>
            ))}
            <button className="knopf" onClick={() => setOffen(false)}>Abbrechen</button>
          </span>
        </div>
      )}
      {meldung && <p className="klein" role="status">{meldung}</p>}
    </div>
  );
}
