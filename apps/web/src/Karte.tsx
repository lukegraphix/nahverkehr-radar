import { useEffect, useRef, useState } from "react";
import { LngLatBounds, Map as MlMap, Marker, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent, type MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 lädt seinen Worker als eigenes Modul; Vite bündelt ihn samt Abhängigkeiten in eine Datei.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { Feature, FeatureCollection, LineString } from "geojson";
import { ALLE_VERKEHRSMITTEL, type FahrtDetail, type Halt, type Reise, type Verkehrsmittel } from "@radar/contracts";
import { fahrzeuge as ladeFahrzeuge } from "./api.ts";
import { abschnitteFortschreiben, vorbereiten, type VorbereiteterAbschnitt } from "./fahrzeuge.ts";
import { FahrzeugEbene } from "./fahrzeugEbene.ts";
import { kartenstil } from "./kartenstil.ts";
import { einstellungen, istDunkel } from "./einstellungen.ts";
import type { Fokus } from "./kartenfokus.ts";
import { ueberwegSvg } from "./fahrzeugbilder.ts";
import { bereinigen, figurErzeugen, type FigurSteuerung, type Zustand } from "./figur.ts";
import { heimatAktivSetzen, useHeimat } from "./heimat.ts";
import { kiezListe } from "./kieze.ts";
import { kiezAktivSetzen, useSpiel } from "./spiel.ts";

/** Gebiet des Deutschland-Fahrplans (wie die API-Prüfung); die Karte lässt etwas Rand zum Umsehen. */
export const DE_GEBIET = { latMin: 47, latMax: 55.5, lonMin: 5.5, lonMax: 15.5 };
export const inDeutschland = (lat: number, lon: number) => lat >= DE_GEBIET.latMin && lat <= DE_GEBIET.latMax && lon >= DE_GEBIET.lonMin && lon <= DE_GEBIET.lonMax;
import { dekodiere } from "./polyline.ts";
import { kartenbildSvg, VM_FARBE } from "./symbole.tsx";
import { zaehlen } from "./messung.ts";
import { HaltOberEbene } from "./haltEbene.ts";
import { fuehren, meterJePixel, type FuehrungsHalt } from "./kameraFuehrung.ts";

setWorkerUrl(workerUrl);

interface Props {
  punkt: { lat: number; lon: number; quelle?: "gps" | "karte" } | null;
  radiusM: number | null;
  halte: Halt[];
  fahrt: FahrtDetail | null;
  reise: Reise | null;
  gewaehlterHalt: string | null;
  fahrzeugeAn: boolean;
  onPunkt: (lat: number, lon: number) => void;
  onHalt: (id: string) => void;
  onFahrt: (id: string) => void;
  onFahrzeugStatus?: (s: { anzahl: number; hinweis: string | null }) => void;
  /** Nur lokal gezeichnet (Begleitung), wird nie übertragen. */
  /** Begleitung: Messung für den Genauigkeitskreis; anzeige = Figur (im Fahrzeug auf der Linie); gehZiel = gestrichelte Gehlinie. */
  eigenePosition?: { lat: number; lon: number; genauigkeitM: number; anzeige?: { lat: number; lon: number }; imFahrzeug?: boolean; gehZiel?: { lat: number; lon: number; name: string } | null; gehLinie?: [number, number][] | null; fussErsetzt?: number | null; amHalt?: boolean } | null;
  /** Kamera-Befehl der Kartenknöpfe; n zählt hoch, damit derselbe Befehl erneut ausgelöst werden kann. */
  kamera?: { art: "strecke" | "ich" | "fahrzeug"; n: number } | null;
  /** Zustand der eigenen Figur in der Begleitung (laufen/warten/fahrt/ankunft) und Fahrzeugfarbe. */
  ichZustand?: { zustand: Zustand; farbe?: string } | null;
  /** Freunde mit beidseitiger Standortfreigabe */
  freunde?: { id: string; spitzname: string; figur: unknown; lat: number; lon: number; partner: boolean }[];
  /** Freunde in derselben Fahrt – sitzen im Wagen zu zweit statt als eigene Figur daneben */
  mitfahrer?: { id: string; partner: boolean; figur: unknown }[];
  /** Zählt jedes Tippen auf „Standort“: Karte zentriert den Suchpunkt immer, auch an gleicher Stelle. */
  zentrieren?: number;
  /** Haltestelle/Bereich aus einer Liste zeigen (kartenfokus.ts). */
  fokus?: Fokus | null;
  /** Meldet, ob die Karte der eigenen Position folgt (endet, sobald der Nutzer die Karte verschiebt). */
  onFolgen?: (folgt: boolean) => void;
  /** Kamera folgt dem Fahrzeug der geöffneten Fahrt. */
  onFahrzeugFolgen?: (folgt: boolean) => void;
  /** Dunkles Kartenthema (Einstellungen). */
  dunkel?: boolean;
}

const LEER: FeatureCollection = { type: "FeatureCollection", features: [] };
const RANG: Verkehrsmittel[] = ["fernzug", "regionalzug", "s_bahn", "u_bahn", "tram", "bus", "faehre", "seilbahn", "sonstiges"];

/** Kartenrand so wählen, dass Panel und Navigation nichts verdecken. */
/** Ankerpunkt für + / −: eigene Position bzw. GPS-Suchpunkt, wenn sichtbar, sonst Mitte der freien Fläche. */
let zoomPosition: { lat: number; lon: number } | null = null;
function zoomAnker(m: MlMap): [number, number] {
  const r = kartenRand();
  const c = m.getCanvas().getBoundingClientRect();
  const frei = { x0: r.left, y0: r.top, x1: c.width - r.right, y1: c.height - r.bottom };
  if (zoomPosition) {
    const p = m.project([zoomPosition.lon, zoomPosition.lat]);
    if (p.x >= frei.x0 && p.x <= frei.x1 && p.y >= frei.y0 && p.y <= frei.y1) return [zoomPosition.lon, zoomPosition.lat];
  }
  const mitte = m.unproject([(frei.x0 + frei.x1) / 2, (frei.y0 + frei.y1) / 2]);
  return [mitte.lng, mitte.lat];
}

/** So lange nach dem Zentrieren auf den Standort holt die Karte ihn zurück, falls das Panel noch wächst. */
const NACHFUEHREN_MS = 3_000;

function kartenRand(): { top: number; bottom: number; left: number; right: number } {
  const r = { top: 40, bottom: 40, left: 40, right: 40 };
  const oben = document.querySelector(".oben")?.getBoundingClientRect();
  // Suchleiste, Chips und Live-Leiste liegen über der Karte – auch auf Tablet/Desktop freihalten
  if (oben && oben.height > 0) r.top = Math.max(40, Math.min(innerHeight * 0.45, oben.bottom + 12));
  const panel = document.querySelector(".panel")?.getBoundingClientRect();
  if (!panel || panel.height === 0) return r;
  if (innerWidth < 768) r.bottom = Math.max(40, innerHeight - panel.top + 16);
  else r.left = Math.max(40, panel.right + 16);
  // Mindestens 160 px freie Kartenfläche lassen – sonst verwirft MapLibre fitBounds still
  // („Map cannot fit within canvas“) und „Gesamte Strecke“ bewirkt nichts (großes Panel in der Begleitung).
  const MIN = 160;
  const zuViel = r.top + r.bottom + MIN - innerHeight;
  if (zuViel > 0) { const bAnteil = Math.min(zuViel, r.bottom - 20); r.bottom -= bAnteil; r.top = Math.max(10, r.top - (zuViel - bAnteil)); }
  const zuBreit = r.left + r.right + MIN - innerWidth;
  if (zuBreit > 0) r.left = Math.max(10, r.left - zuBreit);
  return r;
}

/**
 * fitBounds ohne Doppelrand: easeTo(…, padding) hinterlässt den Rand dauerhaft in der Karte, fitBounds rechnet seinen
 * eigenen dazu – dann passt nichts mehr und MapLibre verwirft den Aufruf still („Gesamte Strecke“ tat nichts).
 */
function einpassen(m: MlMap, b: Parameters<MlMap["fitBounds"]>[0], o: Parameters<MlMap["fitBounds"]>[1]) {
  m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  m.fitBounds(b, { bearing: 0, ...o }); // Standard ist die eingenordete Ansicht
}

/** Zoom nach Tipp auf einen Halt: aktueller Zoom, begrenzt auf [15, 17.5] (ab 15 Haltnamen, Symbole gut erkennbar). */
export const HALT_ZOOM_MIN = 15, HALT_ZOOM_MAX = 17.5;
export function haltZoom(aktuell: number): number {
  return Math.min(Math.max(aktuell, HALT_ZOOM_MIN), HALT_ZOOM_MAX);
}

function kreis(lat: number, lon: number, r: number): Feature {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const w = (i / 64) * 2 * Math.PI;
    pts.push([lon + (r / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(w), lat + (r / 110_540) * Math.sin(w)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [pts] } };
}

function hauptVm(vm: Verkehrsmittel[]): Verkehrsmittel {
  return RANG.find((r) => vm.includes(r)) ?? "sonstiges";
}

/** Lage einer Fahrt aus dem Verlauf (linear zwischen zwei Halten, am Halt stehend), falls die Fahrzeug-Ebene sie nicht kennt. */
export function lageAusVerlauf(f: FahrtDetail, t: number): [number, number] | null {
  const z = (w: { geplant: string; erwartet: string | null } | null) => (w ? Date.parse(w.erwartet ?? w.geplant) : NaN);
  const h = f.halte;
  if (!h.length) return null;
  for (let i = 0; i < h.length; i++) {
    const an = z(h[i]!.ankunft), ab = z(h[i]!.abfahrt);
    if (i === 0 && t <= (ab || an)) return [h[0]!.halt.lon, h[0]!.halt.lat];
    if ((!isNaN(an) ? an : ab) <= t && t <= (!isNaN(ab) ? ab : an)) return [h[i]!.halt.lon, h[i]!.halt.lat];
    const n = h[i + 1];
    if (n && !isNaN(ab)) {
      const an2 = z(n.ankunft) || z(n.abfahrt);
      if (t > ab && t < an2) { const q = (t - ab) / (an2 - ab); return [h[i]!.halt.lon + (n.halt.lon - h[i]!.halt.lon) * q, h[i]!.halt.lat + (n.halt.lat - h[i]!.halt.lat) * q]; }
    }
  }
  const l = h.at(-1)!; return [l.halt.lon, l.halt.lat];
}

/** Geladene Kartenbilder (auch für die Haltsymbole über Fahrzeugen und Figuren). */
const BILDER = new Map<string, HTMLImageElement>();
async function bilderLaden(m: MlMap) {
  const laden = (name: string, svg: string, px: number) => new Promise<void>((ok) => {
    const img = new Image(px, px);
    img.onload = () => { BILDER.set(name, img); if (!m.hasImage(name)) m.addImage(name, img, { pixelRatio: 2 }); ok(); };
    img.onerror = () => ok();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  await Promise.all([
    ...ALLE_VERKEHRSMITTEL.map((vm) => laden(`halt-${vm}`, kartenbildSvg(vm, "kreis", 64), 64)),
    // Fahrzeuge als Seitenansicht je Typ (ICE, IC, RE, RB, S, U, Tram, Bus, SEV, Fähre …)
    ...(["ampel", "zebra", "markiert", "ungeregelt", "bahn"] as const).map((a) => laden(`uw-${a}`, ueberwegSvg(a), 56)),
  ]);
}

/** WebGL2 vorhanden? (MapLibre 5+ braucht es; ohne würde der Kartenaufbau die ganze App abbrechen.) */
function webgl2Verfuegbar(): boolean {
  try { return Boolean(document.createElement("canvas").getContext("webgl2")); } catch { return false; }
}

export function Karte(p: Props) {
  zoomPosition = p.eigenePosition ?? p.punkt ?? null;
  const div = useRef<HTMLDivElement>(null);
  const karte = useRef<MlMap | null>(null);
  const bereit = useRef(false);
  const warteschlange = useRef<(() => void)[]>([]);
  const fz = useRef<VorbereiteterAbschnitt[]>([]);
  const rueck = useRef(p);
  const folgen = useRef(false);
  const nachfuehrenBis = useRef(0);
  /** Fahrt, die per Tipp auf ein Fahrzeug geöffnet wurde (Kamera nach Einstellung). */
  const fahrzeugTipp = useRef<string | null>(null);
  const ebene = useRef<FahrzeugEbene | null>(null);
  const haltOben = useRef<HaltOberEbene | null>(null);
  rueck.current = p;
  const wennBereit = (f: () => void) => { if (bereit.current) f(); else warteschlange.current.push(f); };

  // Ohne WebGL2 (ältere Geräte, abgeschaltete Grafikbeschleunigung) kann MapLibre keine Karte zeichnen.
  // Dann bleibt nur die Kartenfläche leer mit Hinweis – Suche, Abfahrten, Routen und Einstellungen laufen weiter.
  const [ohneKarte, setOhneKarte] = useState<string | null>(null);
  useEffect(() => {
    const dunkel = istDunkel();
    if (!webgl2Verfuegbar()) { setOhneKarte("webgl2"); return; }
    let m: MlMap;
    try {
      m = new MlMap({ container: div.current!, style: kartenstil(dunkel), center: [10.45, 51.16], zoom: 5.3, maxZoom: 19, minZoom: 4.6,
        // Nur Deutschland plus Rand: kein Verschieben in Gebiete ohne Fahrplan/Kartendaten
        maxBounds: [[3.2, 45.6], [17.8, 56.6]], attributionControl: { compact: true } });
    } catch { setOhneKarte("fehler"); return; }
    if (new URLSearchParams(location.search).has("debug")) (window as unknown as { __radarKarte: MlMap }).__radarKarte = m;
    m.addControl(new NavigationControl({ showCompass: true, visualizePitch: false }), "top-right");
    // Kompass = „zurück auf Norden“, nur sichtbar, wenn die Karte gedreht ist; danach folgt die Kamera eingenordet
    m.getContainer().querySelector(".maplibregl-ctrl-compass")?.addEventListener("click", () => { drehen.current = false; });
    // + / − zoomen um die eigene Position (Figur/GPS) statt um die Bildschirmmitte hinter dem Panel.
    // Liegt die Position außerhalb des sichtbaren Bereichs: um die Mitte der freien Kartenfläche.
    m.getContainer().addEventListener("click", (ev) => {
      const knopf = (ev.target as HTMLElement).closest(".maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out");
      if (!knopf) return;
      ev.stopPropagation(); ev.preventDefault();
      m.easeTo({ zoom: m.getZoom() + (knopf.classList.contains("maplibregl-ctrl-zoom-in") ? 1 : -1), around: zoomAnker(m), duration: 300 });
    }, true);
    m.on("load", async () => {
      await bilderLaden(m);
      for (const q of ["radius", "reise", "fahrt", "fahrthalte", "halte", "steige", "ich", "fokus", "reisehalte", "reisezwischen", "reisesteige", "ueberwege", "gehlinie"]) m.addSource(q, { type: "geojson", data: LEER });
      m.addLayer({ id: "radius", type: "fill", source: "radius", paint: { "fill-color": "#2563eb", "fill-opacity": 0.07 } });
      m.addLayer({ id: "radius-rand", type: "line", source: "radius", paint: { "line-color": "#2563eb", "line-opacity": 0.55, "line-width": 2, "line-dasharray": [3, 2] } });
      // Reise: Fahrten farbig nach Verkehrsmittel, Fußwege gepunktet
      m.addLayer({ id: "reise-hg", type: "line", source: "reise", layout: { "line-cap": "round", "line-join": "round" }, filter: ["==", ["get", "art"], "fahrt"], paint: { "line-color": "#ffffff", "line-width": 9 } });
      m.addLayer({ id: "reise", type: "line", source: "reise", layout: { "line-cap": "round", "line-join": "round" }, filter: ["==", ["get", "art"], "fahrt"], paint: { "line-color": ["get", "farbe"], "line-width": 5.5 } });
      m.addLayer({ id: "reise-fuss-hg", type: "line", source: "reise", layout: { "line-cap": "round", "line-join": "round" }, filter: ["==", ["get", "art"], "fuss"], paint: { "line-color": "#ffffff", "line-width": 8, "line-opacity": 0.9 } });
      m.addLayer({ id: "gehlinie-hg", type: "line", source: "gehlinie", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 8, "line-opacity": 0.9 } });
      m.addLayer({ id: "gehlinie", type: "line", source: "gehlinie", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2563eb", "line-width": 5, "line-dasharray": [0.01, 1.8] } });
      m.addLayer({ id: "reise-fuss", type: "line", source: "reise", layout: { "line-cap": "round", "line-join": "round" }, filter: ["==", ["get", "art"], "fuss"], paint: { "line-color": "#2563eb", "line-width": 5, "line-dasharray": [0.01, 1.8] } });
      m.addLayer({ id: "fahrt-hg", type: "line", source: "fahrt", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9 } });
      m.addLayer({
        id: "fahrt", type: "line", source: "fahrt", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "farbe"], "line-width": 5.5, "line-dasharray": ["case", ["get", "schematisch"], ["literal", [1, 1.5]], ["literal", [1, 0]]] },
      });
      m.addLayer({ id: "fahrthalte", type: "circle", source: "fahrthalte", paint: { "circle-radius": 5, "circle-color": "#fff", "circle-stroke-color": ["get", "farbe"], "circle-stroke-width": 3 } });
      m.addLayer({
        id: "halte", type: "symbol", source: "halte",
        layout: {
          "icon-image": ["concat", "halt-", ["get", "vm"]], "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.45, 15, 0.7, 18, 0.9],
          "icon-allow-overlap": true, "symbol-sort-key": ["get", "rang"],
          "text-field": ["step", ["zoom"], "", 15, ["get", "name"]], "text-font": ["Noto Sans Bold"], "text-size": 12,
          "text-offset": [0, 1.6], "text-anchor": "top", "text-optional": true, "text-max-width": 9,
        },
        paint: { "text-color": "#1e293b", "text-halo-color": "#ffffff", "text-halo-width": 2 },
      });
      m.addLayer({
        id: "halte-wahl", type: "circle", source: "halte", filter: ["get", "gewaehlt"],
        paint: { "circle-radius": 20, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#0f172a", "circle-stroke-width": 3 },
      });
      // Gleis- und Steignummern ab Zoom 16
      m.addLayer({
        id: "steige", type: "symbol", source: "steige", minzoom: 16,
        layout: { "text-field": ["get", "text"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-padding": 1 },
        paint: { "text-color": "#ffffff", "text-halo-color": "#1e3a8a", "text-halo-width": 4 },
      });
      // Fahrzeuge auf Fahrplanposition: eigene Zeichenebene über der Karte (Fahrzeuge V2)
      ebene.current = new FahrzeugEbene(m);
      // Haltsymbole über Fahrzeugen und Figuren zeichnen; Tipp auf eine Figur nahe der Haltmitte (≤ 14 px) gilt dem Halt
      haltOben.current = new HaltOberEbene(m, BILDER);
      const haltBei = (x: number, y: number) => m.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ["halte"] })
        .map((f) => ({ f, d: f.geometry.type === "Point" ? (() => { const q = m.project(f.geometry.coordinates as [number, number]); return Math.hypot(q.x - x, q.y - y); })() : Infinity }))
        .filter((x) => x.d <= 14).sort((a, b) => a.d - b.d)[0]?.f;
      m.getContainer().addEventListener("click", (ev) => {
        const ziel = ev.target as Element | null;
        if (!ziel?.closest?.(".maplibregl-marker")) return;
        const r = m.getCanvas().getBoundingClientRect();
        const id = haltBei(ev.clientX - r.left, ev.clientY - r.top)?.properties?.id as string | undefined;
        if (!id) return;
        ev.stopPropagation(); ev.preventDefault(); rueck.current.onHalt(id);
      }, true);
      m.addLayer({
        id: "ich-genauigkeit", type: "circle", source: "ich",
        paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 10, ["/", ["get", "genauigkeit"], 150], 20, ["*", ["get", "genauigkeit"], 6]], "circle-color": "#2563eb", "circle-opacity": 0.12 },
      });
      // Zwischenhalte der Fahrten einer Reise (Route/Begleitung): Punkt in Linienfarbe, Name ab Zoom 14
      m.addLayer({ id: "reisezwischen", type: "circle", source: "reisezwischen", minzoom: 11,
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 3, 16, 6], "circle-color": "#ffffff", "circle-stroke-color": ["get", "farbe"], "circle-stroke-width": 2.5 } });
      m.addLayer({ id: "reisezwischen-name", type: "symbol", source: "reisezwischen", minzoom: 14,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-offset": [0, 1.1], "text-anchor": "top", "text-max-width": 9, "text-optional": true },
        paint: { "text-color": "#1e293b", "text-halo-color": "#ffffff", "text-halo-width": 2 } });
      // Überwege (Ampel/Zebrastreifen) entlang der Fußwege einer Reise, ab Zoom 15
      m.addLayer({
        id: "ueberwege", type: "symbol", source: "ueberwege", minzoom: 15,
        layout: {
          "icon-image": ["concat", "uw-", ["get", "art"]], "icon-allow-overlap": true, "symbol-sort-key": ["-", 1, ["get", "empfohlen"]],
          "icon-size": ["interpolate", ["linear"], ["zoom"], 15, ["case", ["==", ["get", "empfohlen"], 1], 0.8, 0.55], 18, ["case", ["==", ["get", "empfohlen"], 1], 1.2, 0.9]],
          "text-field": ["case", ["==", ["get", "empfohlen"], 1], "hier überqueren", ""], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true,
          "text-offset": [0, -1.6], "text-anchor": "bottom", "text-optional": true,
        },
        paint: { "text-color": "#1d4ed8", "text-halo-color": "#ffffff", "text-halo-width": 2 },
      });
      // Steig neben der Haltestellenmitte: gepunktete Verbindung + kleiner Punkt mit „Steig 1“ – das Haltestellenzeichen bleibt wie im Radar an der Mitte
      m.addLayer({ id: "reisesteige-weg", type: "line", source: "reisesteige", filter: ["==", ["geometry-type"], "LineString"], minzoom: 14,
        paint: { "line-color": ["get", "farbe"], "line-width": 2, "line-dasharray": [0.5, 2], "line-opacity": 0.8 }, layout: { "line-cap": "round" } });
      m.addLayer({ id: "reisesteige", type: "circle", source: "reisesteige", filter: ["==", ["geometry-type"], "Point"], minzoom: 13,
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 3, 17, 6], "circle-color": ["get", "farbe"], "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
      m.addLayer({ id: "reisesteige-name", type: "symbol", source: "reisesteige", filter: ["==", ["geometry-type"], "Point"], minzoom: 15,
        layout: { "text-field": ["get", "kurz"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, -1.1], "text-anchor": "bottom", "text-optional": true },
        paint: { "text-color": ["get", "farbe"], "text-halo-color": "#ffffff", "text-halo-width": 2 } });
      // Ein-, Um- und Ausstiege der Reise an der Haltestellenmitte (wie im Radar): Symbol + Name + Steig/Richtung, immer sichtbar
      m.addLayer({
        id: "reisehalte", type: "symbol", source: "reisehalte",
        layout: {
          "icon-image": ["concat", "halt-", ["get", "vm"]], "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.55, 15, 0.85, 18, 1],
          "icon-allow-overlap": true, "text-allow-overlap": false, "symbol-sort-key": ["get", "rang"],
          "text-field": ["step", ["zoom"], ["get", "kurz"], 14, ["format", ["get", "name"], { "font-scale": 1 }, "\n", {}, ["get", "zusatz"], { "font-scale": 0.85 }]],
          "text-font": ["Noto Sans Bold"], "text-size": 13, "text-offset": [0, 1.5], "text-anchor": "top", "text-max-width": 12,
        },
        paint: { "text-color": ["get", "farbe"], "text-halo-color": "#ffffff", "text-halo-width": 2.5 },
      });
      // Gewählte Haltestelle: großer Ring + Name, bis etwas anderes gewählt wird
      m.addLayer({ id: "fokus-ring", type: "circle", source: "fokus", paint: { "circle-radius": 18, "circle-color": "#f59e0b", "circle-opacity": 0.25, "circle-stroke-color": "#f59e0b", "circle-stroke-width": 3 } });
      m.addLayer({ id: "fokus-name", type: "symbol", source: "fokus", layout: { "text-field": ["get", "name"], "text-size": 14, "text-offset": [0, -1.9], "text-anchor": "bottom", "text-font": ["Noto Sans Bold"], "text-allow-overlap": true }, paint: { "text-color": "#92400e", "text-halo-color": "#ffffff", "text-halo-width": 2 } });
      m.addLayer({ id: "ich", type: "circle", source: "ich", paint: { "circle-radius": 3, "circle-color": "#2563eb", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } });
      m.on("click", "halte", (e: MapLayerMouseEvent) => {
        // Stehende Fahrzeuge verdecken oft das Haltsymbol: Tipp nahe der Haltmitte (≤ 14 px) gilt dem Halt, sonst dem Fahrzeug
        const f0 = e.features?.[0];
        if (ebene.current?.trifft(e.point.x, e.point.y) && f0?.geometry.type === "Point") {
          const q = m.project(f0.geometry.coordinates as [number, number]);
          if (Math.hypot(q.x - e.point.x, q.y - e.point.y) > 14) return;
        }
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) { e.preventDefault(); rueck.current.onHalt(id); }
      });
      // Fahrzeuge: Treffer prüft die Zeichenebene; Zeiger nur über einem Fahrzeug
      let zeigerFz = false;
      m.on("mousemove", (e: MapMouseEvent) => {
        const ueber = Boolean(ebene.current?.trifft(e.point.x, e.point.y));
        if (ueber !== zeigerFz) { zeigerFz = ueber; m.getCanvas().style.cursor = ueber ? "pointer" : ""; }
      });
      // Halte der eigenen Route/Begleitung: kleines Schild mit Name und Rolle (Einstieg, Umstieg, Zwischenhalt)
      let routenSchild: Popup | null = null;
      for (const l of ["reisehalte", "reisezwischen"]) {
        m.on("click", l, (e: MapLayerMouseEvent) => {
          const f = e.features?.[0]; if (!f) return;
          e.preventDefault();
          const pr = f.properties as { name?: string; zusatz?: string };
          const el = document.createElement("div"); el.className = "routen-schild";
          const t = document.createElement("strong"); t.textContent = pr.name ?? "Halt"; el.append(t);
          const z = document.createElement("span"); z.textContent = pr.zusatz ?? "Zwischenhalt deiner Route"; el.append(z);
          routenSchild?.remove();
          routenSchild = new Popup({ closeButton: false, offset: 14, className: "routen-popup" }).setLngLat(e.lngLat).setDOMContent(el).addTo(m);
        });
        m.on("mouseenter", l, () => { m.getCanvas().style.cursor = "pointer"; });
        m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; });
      }
      m.on("click", (e: MapMouseEvent) => {
        if (e.defaultPrevented) return;
        // Tipp auf ein eigenes Kartenzeichen (Haus, Figur, Punkt) ist kein Tipp auf die Karte
        const ziel = e.originalEvent?.target as Element | null;
        if (ziel?.closest?.(".maplibregl-marker")) return;
        // Tipp nahe einer Haltmitte gehört dem Halt (eigener Handler), auch wenn ein stehendes Fahrzeug darüber liegt
        const nahHalt = m.queryRenderedFeatures([[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]], { layers: ["halte"] })
          .some((f) => f.geometry.type === "Point" && (() => { const q = m.project(f.geometry.coordinates as [number, number]); return Math.hypot(q.x - e.point.x, q.y - e.point.y) <= 14; })());
        if (nahHalt) return;
        const fahrt = ebene.current?.trifft(e.point.x, e.point.y);
        if (fahrt) { fahrzeugTipp.current = fahrt; rueck.current.onFahrt(fahrt); return; }
        rueck.current.onPunkt(e.lngLat.lat, e.lngLat.lng);
      });
      for (const l of ["halte"]) {
        m.on("mouseenter", l, () => { m.getCanvas().style.cursor = "pointer"; });
        m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; });
      }
      // Eigenes Verschieben beendet „Position folgen“
      let gedreht = false;
      m.on("rotate", () => { const g = Math.abs(((m.getBearing() % 360) + 360) % 360) > 0.5 && Math.abs(((m.getBearing() % 360) + 360) % 360 - 360) > 0.5; if (g !== gedreht) { gedreht = g; m.getContainer().classList.toggle("karte-gedreht", g); } });
      m.on("dragstart", () => { if (folgen.current) { folgen.current = false; rueck.current.onFolgen?.(false); } fahrzeugFolgenStop(); });
      bereit.current = true;
      warteschlange.current.splice(0).forEach((f) => f());
    });
    karte.current = m;
    return () => { haltOben.current?.entfernen(); haltOben.current = null; ebene.current?.entfernen(); ebene.current = null; m.remove(); karte.current = null; bereit.current = false; };
  }, []);

  // Suchpunkt und Radius. Erster Punkt oder neuer Radius: Umkreis einpassen. Neuer Punkt (Tipp auf die Karte, GPS):
  // nur dorthin schwenken und den Zoom behalten (begrenzt wie beim Halt), damit man nicht jedes Mal herausspringt.
  const letzterRadius = useRef<number | null>(null);
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    wennBereit(() => {
      const { punkt, radiusM } = rueck.current;
      (m.getSource("radius") as GeoJSONSource).setData(punkt && radiusM ? { type: "FeatureCollection", features: [kreis(punkt.lat, punkt.lon, radiusM)] } : LEER);
      const neuerRadius = letzterRadius.current !== (radiusM ?? null);
      letzterRadius.current = radiusM ?? null;
      if (punkt && radiusM && !rueck.current.reise && !rueck.current.fahrt) {
        nachfuehrenBis.current = Date.now() + NACHFUEHREN_MS;
        if (neuerRadius) {
          const d = radiusM / 111_000;
          einpassen(m, [[punkt.lon - d * 1.6, punkt.lat - d], [punkt.lon + d * 1.6, punkt.lat + d]], { padding: kartenRand(), animate: false });
        } else {
          m.easeTo({ center: [punkt.lon, punkt.lat], zoom: haltZoom(m.getZoom()), padding: kartenRand(), duration: 500 });
        }
      }
    });
  }, [p.punkt?.lat, p.punkt?.lon, p.radiusM]);

  // „Standort“ getippt: auf die eigene Position schwenken, Zoom behalten (begrenzt wie beim Halt), auch nach Fahrt/Reise
  useEffect(() => {
    const m = karte.current;
    if (!m || !p.zentrieren) return;
    wennBereit(() => {
      const { punkt } = rueck.current;
      if (!punkt) return;
      folgen.current = false;
      fahrzeugFolgenStop();
      nachfuehrenBis.current = Date.now() + NACHFUEHREN_MS;
      m.easeTo({ center: [punkt.lon, punkt.lat], zoom: haltZoom(m.getZoom()), bearing: 0, padding: kartenRand(), duration: 700 });
    });
  }, [p.zentrieren]);

  // Nach dem Zentrieren wächst das Panel oft noch (Abfahrten laden, Panel öffnet sich) und schiebt sich über den
  // Standort. Kurz danach bei jeder Größenänderung prüfen und den Punkt wieder in die freie Kartenfläche holen –
  // außer der Nutzer bewegt die Karte inzwischen selbst.
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const pruefen = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const { punkt, reise, fahrt } = rueck.current;
        if (!punkt || reise || fahrt || Date.now() > nachfuehrenBis.current) return;
        const r = kartenRand();
        const xy = m.project([punkt.lon, punkt.lat]);
        const c = m.getContainer();
        const frei = xy.x >= r.left && xy.x <= c.clientWidth - r.right && xy.y >= r.top && xy.y <= c.clientHeight - r.bottom;
        if (!frei) m.easeTo({ center: [punkt.lon, punkt.lat], padding: r, duration: 300 });
      }, 120);
    };
    const nutzer = (e: { originalEvent?: unknown }) => { if (e.originalEvent) nachfuehrenBis.current = 0; };
    window.addEventListener("radar:panel-groesse", pruefen);
    m.on("dragstart", nutzer); m.on("zoomstart", nutzer); m.on("rotatestart", nutzer);
    return () => { clearTimeout(t); window.removeEventListener("radar:panel-groesse", pruefen); m.off("dragstart", nutzer); m.off("zoomstart", nutzer); m.off("rotatestart", nutzer); };
  }, []);

  // ---------- Figur auf der GPS-Position ----------
  // Die Figur steht immer mittig auf der gemessenen Position, ohne Ausweichen. anchor "center" + Element = Grafik (46 × 59).
  // Abgleich gegen die Karte: In der installierten iPhone-App lagen DOM-Marker konstant ~58 px (Höhe der
  // Statusleiste) unter dem, was die Karte zeichnet (Kreis, Punkt, Linien). Daher nach jeder Bewegung, Größenänderung und
  // Positionsänderung: Abstand Elementmitte <-> Kartenpunkt auf dem Bildschirm messen und als Versatz ausgleichen.
  // Gemessen wird das Element (fest 46 × 59), nicht die SVG-Grafik (deren Rahmen liefert WebKit anders).
  type FigurMarker = { m: Marker; f: FigurSteuerung };
  const HEIMAT_VERSATZ: [number, number] = [0, -16];
  const AUSWEICHEN = [0, 34, -34, 68, -68, 102, -102]; // „Mein Kiez“ als Fähnchen über dem Stationssymbol
  /**
   * Marker gegen das Kartenbild ausrichten: Bezugspunkt des Elements (Mitte bzw. unten Mitte) plus
   * gewünschter Versatz soll genau auf dem Kartenpunkt liegen. Gilt für Figuren, „Mein Kiez“, Freunde und Stecknadel.
   */
  const ausrichten = (mk: Marker | null | undefined, anker: "center" | "bottom", soll: [number, number] = [0, 0], bezug?: Element | null) => {
    const map = karte.current; if (!map || !mk) return;
    const e = (bezug ?? mk.getElement()).getBoundingClientRect(); if (!e.height) return;
    const cr = map.getCanvas().getBoundingClientRect();
    const pt = map.project(mk.getLngLat());
    const ist = [e.left + e.width / 2, anker === "center" ? e.top + e.height / 2 : e.bottom];
    const dx = cr.left + pt.x + soll[0] - ist[0]!, dy = cr.top + pt.y + soll[1] - ist[1]!;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    const o = mk.getOffset();
    mk.setOffset([Math.round(o.x + dx), Math.round(o.y + dy)]);
  };
  const figurenAbgleichen = () => requestAnimationFrame(() => {
    const pm = punktMarker.current;
    const map0 = karte.current;
    const ich0 = ichMarker.current?.m ?? (pm && pm.art === "mensch" ? pm.m : null);
    // Steht ein Freund/Partner (oder der Testpartner) praktisch an deinem Platz, stehen beide Figuren direkt
    // nebeneinander, gemeinsam mittig auf dem GPS-Punkt (du links, er rechts, gleiche Höhe).
    const q0 = map0 && ich0 ? map0.project(ich0.getLngLat()) : null;
    const nachbar = q0 ? [...freundMarker.current.values()].find((x) => !x.el.hidden && Math.hypot(map0!.project(x.m.getLngLat()).x - q0.x, map0!.project(x.m.getLngLat()).y - q0.y) < 18) : undefined;
    const halb = 15;
    ausrichten(ichMarker.current?.m, "center", nachbar && ichMarker.current ? [-halb, 0] : [0, 0]);
    if (pm) ausrichten(pm.m, pm.art === "mensch" || pm.art === "punkt" ? "center" : "bottom", nachbar && !ichMarker.current && pm.art === "mensch" ? [-halb, 0] : [0, 0]);
    heimatMarker.current.forEach((x) => ausrichten(x, "bottom", HEIMAT_VERSATZ));
    // Freunde nebeneinander statt übereinander. Die eigene Figur bleibt genau auf dem GPS-Punkt, nur Freunde
    // weichen auf dem Bildschirm seitlich aus, wenn sie näher als 18 px an einer schon stehenden Figur wären.
    const map = karte.current;
    const belegt: { x: number; y: number }[] = [];
    const ich = ichMarker.current?.m ?? (pm && pm.art !== "pin" ? pm.m : null);
    if (map && ich) { const q = map.project(ich.getLngLat()); belegt.push({ x: q.x - (nachbar ? halb : 0), y: q.y }); }
    for (const x of freundMarker.current.values()) {
      if (x === nachbar) { ausrichten(x.m, "center", [halb, 0], x.f.el); belegt.push({ x: q0!.x + halb, y: q0!.y }); continue; }
      if (!map || x.el.hidden) { ausrichten(x.m, "bottom"); continue; }
      const q = map.project(x.m.getLngLat());
      const dx = AUSWEICHEN.find((v) => belegt.every((b) => Math.hypot(b.x - (q.x + v), b.y - q.y) >= 18)) ?? 0;
      belegt.push({ x: q.x + dx, y: q.y });
      ausrichten(x.m, "bottom", [dx, 0]);
    }
  });
  // Marker für den Suchpunkt: eigene Figur bei GPS, Stecknadel bei frei gewähltem Punkt
  const punktMarker = useRef<(FigurMarker & { art: string }) | null>(null);
  useEffect(() => {
    const m = karte.current;
    const pt = p.punkt;
    // Während einer Begleitung zeigt nur die Figur der Begleitung die Position; der Suchpunkt ist dann ein kleiner Punkt
    const art = pt ? (pt.quelle === "gps" ? (p.eigenePosition ? "punkt" : "mensch") : "pin") : null;
    if (punktMarker.current && (!pt || punktMarker.current.art !== art)) { punktMarker.current.f.stoppen(); punktMarker.current.m.remove(); punktMarker.current = null; }
    if (!m || !pt || !art) return;
    if (!punktMarker.current && art === "punkt") {
      const el = document.createElement("div"); el.className = "suchpunkt-klein"; el.setAttribute("aria-label", "Standort für „In der Nähe“");
      punktMarker.current = { m: new Marker({ element: el }).setLngLat([pt.lon, pt.lat]).addTo(m), f: { el, stoppen: () => {}, zustand: () => {}, aktion: () => {}, blick: () => {}, pausieren: () => {} }, art };
    } else if (!punktMarker.current) {
      const f = figurErzeugen(art as "mensch" | "pin", art === "mensch" ? "Dein Standort" : "Gewählter Punkt");
      punktMarker.current = { m: new Marker({ element: f.el, anchor: art === "mensch" ? "center" : "bottom" }).setLngLat([pt.lon, pt.lat]).addTo(m), f, art };
    } else punktMarker.current.m.setLngLat([pt.lon, pt.lat]);
    figurenAbgleichen();
  }, [p.punkt?.lat, p.punkt?.lon, p.punkt?.quelle, Boolean(p.eigenePosition)]);
  useEffect(() => () => { punktMarker.current?.f.stoppen(); punktMarker.current?.m.remove(); }, []);

  // Eigene Position in der Begleitung: ebenfalls die Figur (Genauigkeitskreis bleibt als Ebene)
  const ichMarker = useRef<FigurMarker | null>(null);
  /** Mitfahrer in den eigenen Wagen setzen und deren eigene Figur ausblenden (auch nach Neuaufbau der Figur). */
  const mitfahrerAnwenden = () => {
    const q = rueck.current, imWagen = q.ichZustand?.zustand === "fahrt";
    const erster = imWagen ? q.mitfahrer?.[0] : undefined;
    ichMarker.current?.f.mitfahrer?.(erster ? { aussehen: bereinigen(erster.figur), partner: erster.partner } : null);
    const ids = new Set(imWagen ? (q.mitfahrer ?? []).map((x) => x.id) : []);
    for (const [id, x] of freundMarker.current) x.el.hidden = ids.has(id);
  };
  useEffect(() => {
    const m = karte.current;
    const e = p.eigenePosition;
    if (!e) { ichMarker.current?.f.stoppen(); ichMarker.current?.m.remove(); ichMarker.current = null; return; }
    if (!m) return;
    const a = e.anzeige ?? e;
    if (!ichMarker.current) {
      const f = figurErzeugen("mensch", "Deine Position");
      ichMarker.current = { m: new Marker({ element: f.el, anchor: "center" }).setLngLat([a.lon, a.lat]).addTo(m), f };
      if (rueck.current.ichZustand) f.zustand(rueck.current.ichZustand.zustand, rueck.current.ichZustand.farbe);
      mitfahrerAnwenden();
    } else ichMarker.current.m.setLngLat([a.lon, a.lat]);
    figurenAbgleichen();
  }, [p.eigenePosition?.anzeige?.lat, p.eigenePosition?.anzeige?.lon, p.eigenePosition?.lat, p.eigenePosition?.lon, p.eigenePosition?.imFahrzeug, p.eigenePosition?.amHalt, p.ichZustand?.zustand]);
  // Nach Bewegung/Zoom/Größenänderung (Panel, Drehen, Statusleiste) erneut abgleichen
  useEffect(() => {
    const m = karte.current; if (!m) return;
    m.on("moveend", figurenAbgleichen); m.on("resize", figurenAbgleichen);
    // sofort abgleichen bei allem, was die Lage der Marker zum Kartenbild ändern kann: Größe des Kartenbereichs
    // (Live-Leiste, Panel), Fenster/Viewport (Statusleiste, Drehen, Tastatur) und Rückkehr in die App. Der 2-s-Takt bleibt
    // als Netz für Verschiebungen ohne Ereignis (WebKit), läuft aber nur, solange die App sichtbar ist.
    let takt: ReturnType<typeof setInterval> | null = null;
    const wieder = () => {
      if (takt) { clearInterval(takt); takt = null; }
      if (document.visibilityState === "hidden") return;
      figurenAbgleichen(); takt = setInterval(figurenAbgleichen, 2000);
    };
    wieder();
    const vv = window.visualViewport;
    const ro = new ResizeObserver(() => figurenAbgleichen()); ro.observe(m.getContainer());
    addEventListener("resize", figurenAbgleichen); addEventListener("orientationchange", figurenAbgleichen); addEventListener("pageshow", figurenAbgleichen);
    vv?.addEventListener("resize", figurenAbgleichen); vv?.addEventListener("scroll", figurenAbgleichen);
    document.addEventListener("visibilitychange", wieder);
    return () => {
      m.off("moveend", figurenAbgleichen); m.off("resize", figurenAbgleichen); ro.disconnect(); if (takt) clearInterval(takt);
      removeEventListener("resize", figurenAbgleichen); removeEventListener("orientationchange", figurenAbgleichen); removeEventListener("pageshow", figurenAbgleichen);
      vv?.removeEventListener("resize", figurenAbgleichen); vv?.removeEventListener("scroll", figurenAbgleichen);
      document.removeEventListener("visibilitychange", wieder);
    };
  }, [Boolean(karte.current)]);
  // Gestrichelte Gehlinie vom Standort zum nächsten Einstieg
  useEffect(() => {
    const m = karte.current; if (!m) return;
    wennBereit(() => {
      const e = rueck.current.eigenePosition;
      const z = e?.gehZiel;
      // Nur der echte Fußweg – keine Luftlinie. Der ersetzte geplante Fußweg wird ausgeblendet, damit es eine Linie bleibt.
      const l = e?.gehLinie;
      (m.getSource("gehlinie") as GeoJSONSource | undefined)?.setData(e && z && l && l.length > 1 ? { type: "Feature", properties: { name: z.name }, geometry: { type: "LineString", coordinates: [[e.lon, e.lat], ...l] } } : LEER);
      const weg = e?.fussErsetzt ?? -1;
      for (const id of ["reise-fuss", "reise-fuss-hg"]) if (m.getLayer(id)) m.setFilter(id, ["all", ["==", ["get", "art"], "fuss"], ["!=", ["get", "i"], weg]]);
    });
  }, [p.eigenePosition?.lat, p.eigenePosition?.lon, p.eigenePosition?.gehZiel?.lat, p.eigenePosition?.gehZiel?.lon, p.eigenePosition?.gehLinie, p.eigenePosition?.fussErsetzt]);
  useEffect(() => { if (p.ichZustand) ichMarker.current?.f.zustand(p.ichZustand.zustand, p.ichZustand.farbe); }, [p.ichZustand?.zustand, p.ichZustand?.farbe]);
  // Angekommen: Konfetti regnet über dem Kopf der Figur – sofort und noch zweimal
  useEffect(() => {
    if (p.ichZustand?.zustand !== "ankunft") return;
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const farben = ["#f43f5e", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#facc15"];
    const regnen = () => {
      const el = ichMarker.current?.f.el; if (!el) return;
      const k = document.createElement("div"); k.className = "konfetti"; k.setAttribute("aria-hidden", "true");
      k.innerHTML = Array.from({ length: 22 }, (_, i) => `<i style="--x:${(Math.random() * 90 - 45).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--d:${(i * 0.04).toFixed(2)}s;--f:${farben[i % farben.length]};--w:${(4 + Math.random() * 3).toFixed(1)}px"></i>`).join("");
      el.appendChild(k);
      setTimeout(() => k.remove(), 2600);
    };
    regnen();
    const t1 = setTimeout(regnen, 3200), t2 = setTimeout(regnen, 6400);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [p.ichZustand?.zustand]);
  useEffect(() => () => { ichMarker.current?.f.stoppen(); ichMarker.current?.m.remove(); }, []);

  // Freunde auf der Karte: ihre Figur mit Spitzname – nur bei beidseitiger Freigabe vom Server geliefert
  const freundMarker = useRef(new Map<string, { m: Marker; f: FigurSteuerung; el: HTMLDivElement }>());
  const freundSchluessel = (p.freunde ?? []).map((f) => `${f.id}@${f.lat.toFixed(5)},${f.lon.toFixed(5)}`).join("|");
  useEffect(() => {
    const m = karte.current; if (!m) return;
    const da = new Set<string>();
    for (const f of p.freunde ?? []) {
      da.add(f.id);
      const alt = freundMarker.current.get(f.id);
      if (alt) { alt.m.setLngLat([f.lon, f.lat]); continue; }
      const fig = figurErzeugen("mensch", `${f.spitzname} (Freund)`, { aussehen: bereinigen(f.figur), zuhause: () => [] });
      fig.pausieren(true);
      const el = document.createElement("div");
      el.className = `freund-marker${f.partner ? " partner" : ""}`;
      el.appendChild(fig.el);
      const name = document.createElement("span"); name.className = "fm-name"; name.textContent = `${f.partner ? "❤️ " : ""}${f.spitzname}`; el.appendChild(name);
      freundMarker.current.set(f.id, { m: new Marker({ element: el, anchor: "bottom" }).setLngLat([f.lon, f.lat]).addTo(m), f: fig, el });
    }
    figurenAbgleichen();
    for (const [id, x] of freundMarker.current) if (!da.has(id)) { x.f.stoppen(); x.m.remove(); freundMarker.current.delete(id); }
  }, [freundSchluessel]);
  useEffect(() => () => { for (const x of freundMarker.current.values()) { x.f.stoppen(); x.m.remove(); } freundMarker.current.clear(); }, []);
  // Gemeinsame Fahrt – Freund sitzt mit im Wagen (breiteres Fahrzeug); seine eigene Figur ist solange ausgeblendet
  const mitSchluessel = `${p.ichZustand?.zustand}|${(p.mitfahrer ?? []).map((x) => x.id).join(",")}|${freundSchluessel}`;
  useEffect(() => { mitfahrerAnwenden(); figurenAbgleichen(); }, [mitSchluessel]);

  // Heimathalte: kleines Haus (lokal gezeichnet, mit Konto-Sicherung auf allen Geräten); Tipp zeigt den Namen
  const heimat = useHeimat();
  const spielKieze = useSpiel();
  const kiezSchluessel = JSON.stringify(spielKieze.kieze ?? {});
  const heimatMarker = useRef<Marker[]>([]);
  useEffect(() => {
    const setzen = () => {
      const m = karte.current; if (!m) return;
      heimatMarker.current.forEach((x) => x.remove());
      // nur vorhandene Kieze (Kiez 1, gegründete weitere, Urlaubskieze auch nach Ablauf des Urlaubshalts)
      heimatMarker.current = kiezListe(spielKieze, heimat).map(({ id, platz, halt, urlaub, name }) => {
        const el = document.createElement("button");
        el.className = "heimat-marker";
        el.innerHTML = `<span class="hm-symbol">${urlaub ? "🧳" : "🏠"}</span><span class="hm-text">Mein Kiez</span>`;
        el.setAttribute("aria-label", `Kiez ${name} öffnen`);
        el.title = `Mein Kiez ${name} · ${halt.name}`;
        el.addEventListener("click", (ev) => { ev.stopPropagation(); kiezAktivSetzen(id); if (platz) heimatAktivSetzen(platz); window.dispatchEvent(new CustomEvent("radar:kiez-oeffnen")); });
        // oben rechts neben das Stationssymbol, damit es nicht verdeckt wird
        // Als Fähnchen über der Station: klar getrennt vom Stationssymbol (Tipp auf Station = Abfahrten, auf Fähnchen = Kiez)
        return new Marker({ element: el, anchor: "bottom", offset: HEIMAT_VERSATZ }).setLngLat([halt.lon, halt.lat]).addTo(m);
      });
      figurenAbgleichen();
    };
    wennBereit(setzen);
  }, [heimat, kiezSchluessel]);
  useEffect(() => () => { heimatMarker.current.forEach((x) => x.remove()); }, []);

  // Halte und Steige
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    wennBereit(() => {
      (m.getSource("halte") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: p.halte.map((h) => {
          const vm = hauptVm(h.verkehrsmittel);
          return { type: "Feature", properties: { id: h.id, name: h.name, vm, rang: RANG.indexOf(vm), gewaehlt: h.id === p.gewaehlterHalt }, geometry: { type: "Point", coordinates: [h.lon, h.lat] } };
        }),
      });
      const bahn = (h: Halt) => h.verkehrsmittel.some((v) => v === "fernzug" || v === "regionalzug" || v === "s_bahn");
      (m.getSource("steige") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: p.halte.flatMap((h) => (h.steige ?? []).map((s) => ({
          type: "Feature" as const, properties: { text: `${bahn(h) && /^\d/.test(s.bezeichnung) ? "Gl. " : ""}${s.bezeichnung}` },
          geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
        }))),
      });
    });
  }, [p.halte, p.gewaehlterHalt]);

  // Fahrtverlauf
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    wennBereit(() => {
      const f = rueck.current.fahrt;
      if (!f) { (m.getSource("fahrt") as GeoJSONSource).setData(LEER); (m.getSource("fahrthalte") as GeoJSONSource).setData(LEER); return; }
      const farbe = VM_FARBE[f.verkehrsmittel];
      const linie = f.verlauf.herkunft === "geroutet" ? dekodiere(f.verlauf.polyline, f.verlauf.praezision) : f.halte.map((h) => [h.halt.lon, h.halt.lat] as [number, number]);
      (m.getSource("fahrt") as GeoJSONSource).setData({ type: "Feature", properties: { schematisch: f.verlauf.herkunft !== "geroutet", farbe }, geometry: { type: "LineString", coordinates: linie } });
      (m.getSource("fahrthalte") as GeoJSONSource).setData({
        type: "FeatureCollection", features: f.halte.map((h) => ({ type: "Feature", properties: { farbe }, geometry: { type: "Point", coordinates: h.halt.mitte ? [h.halt.mitte.lon, h.halt.mitte.lat] : [h.halt.lon, h.halt.lat] } })),
      });
      // Tipp auf ein Fahrzeug: Kamera nach Einstellung; aus Listen geöffnete Fahrten zeigen immer die ganze Linie
      const vomFahrzeug = fahrzeugTipp.current === f.fahrtId;
      fahrzeugTipp.current = null;
      const modus = vomFahrzeug ? einstellungen().fahrzeugKamera : "linie";
      if (modus === "kein_zoom") return;
      if (modus === "folgen") { folgen.current = false; fahrzeugFolgenStart(f); return; }
      const b = new LngLatBounds();
      linie.forEach((pt) => b.extend(pt));
      if (!b.isEmpty()) einpassen(m, b, { padding: kartenRand(), duration: 500, maxZoom: 15 });
    });
  }, [p.fahrt]);

  // Reise
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    wennBereit(() => {
      const r = rueck.current.reise;
      if (!r) { for (const q of ["reise", "reisehalte", "reisezwischen", "reisesteige", "ueberwege"]) (m.getSource(q) as GeoJSONSource).setData(LEER); return; }
      const b = new LngLatBounds();
      const features: Feature<LineString>[] = r.abschnitte.map((a) => {
        const pts = a.verlauf.polyline ? dekodiere(a.verlauf.polyline, a.verlauf.praezision) : [];
        const ersatz: [number, number][] = a.art === "fuss" ? [[a.von.lon, a.von.lat], [a.nach.lon, a.nach.lat]] : [[a.einstieg.lon, a.einstieg.lat], [a.ausstieg.lon, a.ausstieg.lat]];
        const coords = pts.length > 1 ? pts : ersatz;
        coords.forEach((c) => b.extend(c));
        return { type: "Feature", properties: { art: a.art, i: r.abschnitte.indexOf(a), farbe: a.art === "fahrt" ? VM_FARBE[a.verkehrsmittel] : "#475569" }, geometry: { type: "LineString", coordinates: coords } };
      });
      (m.getSource("reise") as GeoJSONSource).setData({ type: "FeatureCollection", features });
      // Steige: Einstieg der ersten Fahrt, jeder Umstieg, Ausstieg der letzten Fahrt
      const fahrten = r.abschnitte.filter((a) => a.art === "fahrt");
      const haltPunkte: Feature[] = [];
      const steigPunkte: Feature[] = [];
      // Haltestellenzeichen an der Mitte; weicht der Steig ab, eigener Punkt + Verbindung
      const mitte = (h: { lat: number; lon: number; mitte?: { lat: number; lon: number } }): [number, number] => (h.mitte ? [h.mitte.lon, h.mitte.lat] : [h.lon, h.lat]);
      const steigPunkt = (h: { lat: number; lon: number; mitte?: { lat: number; lon: number }; steig: string | null }, farbe: string, bez: string | null) => {
        if (!h.mitte) return;
        steigPunkte.push({ type: "Feature", geometry: { type: "LineString", coordinates: [[h.mitte.lon, h.mitte.lat], [h.lon, h.lat]] }, properties: { farbe } });
        steigPunkte.push({ type: "Feature", geometry: { type: "Point", coordinates: [h.lon, h.lat] }, properties: { farbe, kurz: bez ?? "Steig" } });
      };
      fahrten.forEach((a, i) => {
        const steig = (s: string | null) => (s ? `${/^\d/.test(s) && ["fernzug", "regionalzug", "s_bahn"].includes(a.verkehrsmittel) ? "Gleis" : "Steig"} ${s}` : null);
        steigPunkt(a.einstieg, VM_FARBE[a.verkehrsmittel], steig(a.einstieg.steig));
        haltPunkte.push({ type: "Feature", geometry: { type: "Point", coordinates: mitte(a.einstieg) }, properties: {
          vm: a.verkehrsmittel, farbe: VM_FARBE[a.verkehrsmittel], rang: 0, name: a.einstieg.name,
          kurz: steig(a.einstieg.steig) ?? (i === 0 ? "Einstieg" : "Umstieg"),
          zusatz: [i === 0 ? "Einstieg" : "Umstieg", `${a.linie} → ${a.richtung}`, steig(a.einstieg.steig)].filter(Boolean).join(" · "),
        } });
        const naechste = fahrten[i + 1];
        const gleicherHalt = naechste && Math.abs(naechste.einstieg.lat - a.ausstieg.lat) < 1e-5 && Math.abs(naechste.einstieg.lon - a.ausstieg.lon) < 1e-5;
        if (!gleicherHalt) steigPunkt(a.ausstieg, VM_FARBE[a.verkehrsmittel], steig(a.ausstieg.steig));
        if (!gleicherHalt) haltPunkte.push({ type: "Feature", geometry: { type: "Point", coordinates: mitte(a.ausstieg) }, properties: {
          vm: a.verkehrsmittel, farbe: VM_FARBE[a.verkehrsmittel], rang: 1, name: a.ausstieg.name,
          kurz: naechste ? "Umstieg" : "Ausstieg",
          zusatz: [naechste ? "Ausstieg, Umstieg" : "Ausstieg", `${a.linie}`, steig(a.ausstieg.steig)].filter(Boolean).join(" · "),
        } });
      });
      (m.getSource("reisehalte") as GeoJSONSource).setData({ type: "FeatureCollection", features: haltPunkte });
      (m.getSource("reisesteige") as GeoJSONSource).setData({ type: "FeatureCollection", features: steigPunkte });
      (m.getSource("reisezwischen") as GeoJSONSource).setData({ type: "FeatureCollection", features: fahrten.flatMap((a) => a.zwischenhalte.map((z) => ({
        type: "Feature" as const, geometry: { type: "Point" as const, coordinates: mitte(z) }, properties: { name: z.name, farbe: VM_FARBE[a.verkehrsmittel] },
      }))) });
      const empfohlen = new Set(r.abschnitte.flatMap((a) => (a.art === "fuss" && a.steigHinweis?.ueberweg ? [`${a.steigHinweis.ueberweg.lat},${a.steigHinweis.ueberweg.lon}`] : [])));
      const uw: Feature[] = r.abschnitte.flatMap((a) => (a.art === "fuss" ? a.ueberwege ?? [] : []).map((u) => ({
        type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [u.lon, u.lat] },
        properties: { art: u.art, empfohlen: empfohlen.has(`${u.lat},${u.lon}`) ? 1 : 0 },
      })));
      (m.getSource("ueberwege") as GeoJSONSource).setData({ type: "FeatureCollection", features: uw });
      // Eigene Position mit einpassen (Begleitung: man sieht sich und den Weg zum Einstieg)
      const eig = rueck.current.eigenePosition;
      if (eig) b.extend([eig.lon, eig.lat]);
      if (!b.isEmpty()) einpassen(m, b, { padding: kartenRand(), duration: 500, maxZoom: 16 });
    });
  }, [p.reise]);

  // Eigene Position (Begleitung)
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    wennBereit(() => {
      const e = rueck.current.eigenePosition;
      (m.getSource("ich") as GeoJSONSource).setData(e ? { type: "Feature", properties: { genauigkeit: e.genauigkeitM }, geometry: { type: "Point", coordinates: [e.lon, e.lat] } } : LEER);
    });
  }, [p.eigenePosition?.lat, p.eigenePosition?.lon, p.eigenePosition?.genauigkeitM]);

  // Farbschema wechseln, ohne eigene Quellen/Ebenen zu verlieren: Farben der Grundebenen neu setzen
  useEffect(() => {
    const m = karte.current;
    if (!m || p.dunkel === undefined) return;
    wennBereit(() => {
      for (const l of kartenstil(p.dunkel!).layers) {
        if (!m.getLayer(l.id)) continue;
        for (const [k, v] of Object.entries((l as { paint?: Record<string, unknown> }).paint ?? {})) m.setPaintProperty(l.id, k as Parameters<typeof m.setPaintProperty>[1], v as Parameters<typeof m.setPaintProperty>[2]);
      }
      const haloHg = p.dunkel ? "#111827" : "#ffffff";
      const textHg = p.dunkel ? "#e5e7eb" : "#1e293b";
      if (m.getLayer("halte")) { m.setPaintProperty("halte", "text-color", textHg); m.setPaintProperty("halte", "text-halo-color", haloHg); }
      if (m.getLayer("reisehalte")) m.setPaintProperty("reisehalte", "text-halo-color", haloHg);
      if (m.getLayer("reisezwischen-name")) { m.setPaintProperty("reisezwischen-name", "text-color", textHg); m.setPaintProperty("reisezwischen-name", "text-halo-color", haloHg); }
      if (m.getLayer("ueberwege")) { m.setPaintProperty("ueberwege", "text-halo-color", haloHg); m.setPaintProperty("ueberwege", "text-color", p.dunkel ? "#93c5fd" : "#1d4ed8"); }
    });
  }, [p.dunkel]);

  // Kartenknöpfe: gesamte Strecke bzw. eigene Position (mit Folgen)
  // Fahrzeug folgen – jede Sekunde weich zur aktuellen Lage (Fahrzeug-Ebene, sonst aus dem Fahrtverlauf geschätzt).
  // Endet bei eigenem Verschieben, anderer Kamera, anderer/geschlossener Fahrt; bei verborgener App ruht der Takt.
  const fzFolgen = useRef<{ id: string; takt: ReturnType<typeof setInterval> } | null>(null);
  function fahrzeugFolgenStop() {
    if (!fzFolgen.current) return;
    clearInterval(fzFolgen.current.takt); fzFolgen.current = null; rueck.current.onFahrzeugFolgen?.(false);
  }
  // Kinokamera – Befehle aus kameraFuehrung.ts ausführen (nur Schwünge, sonst steht die Kamera)
  const drehen = useRef(true);
  function fuehrenUndFahren(ich: [number, number], linie: [number, number][], halte: FuehrungsHalt[]) {
    const m = karte.current; if (!m || m.isMoving()) return;
    const rand = kartenRand(), c = m.getCanvas(), mpp = meterJePixel(ich[1], m.getZoom());
    const sicht = { breiteM: Math.max(100, c.clientWidth - rand.left - rand.right) * mpp, hoeheM: Math.max(100, c.clientHeight - rand.top - rand.bottom) * mpp };
    const b = fuehren({ ich, linie, halte, jetzt: Date.now(), kamera: { center: m.getCenter().toArray() as [number, number], bearing: m.getBearing() }, sicht, drehen: drehen.current });
    if (!b) return;
    zaehlen("kameraFahrt");
    m.easeTo({ center: b.center, bearing: b.bearing, padding: rand, duration: b.dauerMs });
  }
  const zeitVon = (w: { geplant: string; erwartet: string | null } | null) => (w ? Date.parse(w.erwartet ?? w.geplant) : null);
  function fahrzeugFolgenStart(f: FahrtDetail) {
    const m = karte.current; if (!m) return;
    fahrzeugFolgenStop();
    drehen.current = true;
    const linie = f.verlauf.polyline ? dekodiere(f.verlauf.polyline, f.verlauf.praezision) : f.halte.map((h) => [h.halt.lon, h.halt.lat] as [number, number]);
    const halte: FuehrungsHalt[] = f.halte.map((h) => ({ pos: [h.halt.lon, h.halt.lat], an: zeitVon(h.ankunft), ab: zeitVon(h.abfahrt) }));
    let erste = true;
    const schritt = () => {
      if (document.visibilityState === "hidden") return;
      const pos = ebene.current?.wo(f.fahrtId) ?? lageAusVerlauf(f, Date.now());
      if (!pos) return;
      if (erste) { erste = false; m.easeTo({ center: pos, zoom: 14, padding: kartenRand(), duration: 800 }); return; }
      fuehrenUndFahren(pos, linie, halte);
    };
    fzFolgen.current = { id: f.fahrtId, takt: setInterval(schritt, 1000) };
    rueck.current.onFahrzeugFolgen?.(true);
    schritt();
  }
  useEffect(() => { if (fzFolgen.current && fzFolgen.current.id !== p.fahrt?.fahrtId) fahrzeugFolgenStop(); }, [p.fahrt?.fahrtId]);
  useEffect(() => () => fahrzeugFolgenStop(), []);

  // Tipp auf einen Halt: auf den Halt zentrieren, ohne weit herauszuzoomen. Der aktuelle Zoom bleibt, liegt aber zwischen
  // HALT_ZOOM_MIN (Namen und Symbole lesbar) und HALT_ZOOM_MAX – so wechselt man bequem zwischen benachbarten Halten.
  const letzterHalt = useRef<string | null>(null);
  useEffect(() => {
    const m = karte.current, id = p.gewaehlterHalt;
    if (!m || !id || id === letzterHalt.current) { letzterHalt.current = id; return; }
    letzterHalt.current = id;
    const h = p.halte.find((x) => x.id === id);
    if (!h) return;
    wennBereit(() => {
      folgen.current = false; fahrzeugFolgenStop();
      m.easeTo({ center: [h.lon, h.lat], zoom: haltZoom(m.getZoom()), bearing: 0, padding: kartenRand(), duration: 600 });
    });
  }, [p.gewaehlterHalt]);

  useEffect(() => {
    const m = karte.current;
    const k = p.kamera;
    if (!m || !k) return;
    wennBereit(() => {
      if (k.art === "fahrzeug") {
        const f = rueck.current.fahrt;
        if (!f) return;
        folgen.current = false; rueck.current.onFolgen?.(false);
        fahrzeugFolgenStart(f);
        return;
      }
      fahrzeugFolgenStop();
      if (k.art === "ich") {
        const e = rueck.current.eigenePosition;
        if (!e) return;
        folgen.current = true;
        drehen.current = true;
        rueck.current.onFolgen?.(true);
        m.easeTo({ center: [e.lon, e.lat], zoom: Math.max(m.getZoom(), 16), padding: kartenRand(), duration: 600 });
        return;
      }
      folgen.current = false;
      rueck.current.onFolgen?.(false);
      (m.getSource("fokus") as GeoJSONSource | undefined)?.setData(LEER);
      const b = new LngLatBounds();
      const r = rueck.current.reise, f = rueck.current.fahrt;
      if (r) r.abschnitte.forEach((a) => {
        const pts = a.verlauf.polyline ? dekodiere(a.verlauf.polyline, a.verlauf.praezision) : [];
        pts.forEach((q) => b.extend(q));
        if (a.art === "fahrt") { b.extend([a.einstieg.lon, a.einstieg.lat]); b.extend([a.ausstieg.lon, a.ausstieg.lat]); }
      });
      else if (f) f.halte.forEach((h) => b.extend([h.halt.lon, h.halt.lat]));
      const e = rueck.current.eigenePosition;
      if (e) b.extend([e.lon, e.lat]);
      if (!b.isEmpty()) einpassen(m, b, { padding: kartenRand(), duration: 600, maxZoom: 16 });
    });
  }, [p.kamera?.n]);

  // „Auf der Karte zeigen“: Haltestelle anfliegen bzw. Bereich (Fußweg) einpassen, Ring + Name setzen
  useEffect(() => {
    const m = karte.current;
    const f = p.fokus;
    if (!m || !f) return;
    wennBereit(() => {
      folgen.current = false;
      rueck.current.onFolgen?.(false);
      fahrzeugFolgenStop(); // Halt/Ort aus der Liste zeigen beendet auch „Fahrzeug folgen“ – die Kamera bleibt dort
      const src = m.getSource("fokus") as GeoJSONSource | undefined;
      if (f.art === "punkt") {
        src?.setData({ type: "FeatureCollection", features: [{ type: "Feature", properties: { name: f.name }, geometry: { type: "Point", coordinates: [f.lon, f.lat] } }] });
        m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
        m.easeTo({ center: [f.lon, f.lat], zoom: Math.max(m.getZoom(), 16), padding: kartenRand(), duration: 700 });
      } else {
        src?.setData(LEER);
        const b = new LngLatBounds();
        f.punkte.forEach((q) => b.extend(q));
        einpassen(m, b, { padding: kartenRand(), duration: 700, maxZoom: 18 });
      }
    });
  }, [p.fokus?.n]);
  // Ring entfernen, wenn eine andere Fahrt/Reise angezeigt wird
  useEffect(() => { wennBereit(() => (karte.current?.getSource("fokus") as GeoJSONSource | undefined)?.setData(LEER)); }, [p.fahrt?.fahrtId, p.reise?.id]);

  // Position folgen (Begleitung): Kinokamera statt jeder Position eine Kamerafahrt
  useEffect(() => {
    const m = karte.current;
    const e = p.eigenePosition;
    if (!m || !e || !folgen.current || !bereit.current) return;
    const r = rueck.current.reise, t = Date.now();
    let linie: [number, number][] = [];
    const halte: FuehrungsHalt[] = [];
    if (r) {
      const zeiten = r.abschnitte.map((a) => a.art === "fuss" ? [Date.parse(a.start), Date.parse(a.ende)] : [zeitVon(a.einstieg.zeit)!, zeitVon(a.ausstieg.zeit)!]);
      let i = zeiten.findIndex(([s0, s1]) => t >= s0! - 60_000 && t <= s1! + 60_000);
      if (i < 0) i = Math.max(0, zeiten.findIndex(([s0]) => t < s0!));
      const a = r.abschnitte[i];
      if (a) linie = a.verlauf.polyline ? dekodiere(a.verlauf.polyline, a.verlauf.praezision) : [];
      for (const x of r.abschnitte) if (x.art === "fahrt") {
        halte.push({ pos: [x.einstieg.lon, x.einstieg.lat], an: null, ab: zeitVon(x.einstieg.zeit) });
        halte.push({ pos: [x.ausstieg.lon, x.ausstieg.lat], an: zeitVon(x.ausstieg.zeit), ab: null });
      }
    }
    fuehrenUndFahren([e.lon, e.lat], linie, halte);
  }, [p.eigenePosition?.lat, p.eigenePosition?.lon]);


  // Fahrzeuge (akkuschonend):
  // - Positionen nur jede Sekunde neu, solange wirklich Fahrzeuge fahren; sonst schläft der Takt bis zum nächsten Abfahrtsbeginn.
  // - Abruf nur, wenn der sichtbare Ausschnitt nicht mehr von frischen Daten abgedeckt ist (Bereich, Zoomstufe, 60 s).
  // - Nichts bei ausgeblendeter App oder ausgeschalteter Ebene; Status an React nur bei echter Änderung.
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    const an = p.fahrzeugeAn;
    let ac: AbortController | null = null;
    let laufNr = 0;                                   // jüngste Anfrage; ältere Antworten werden verworfen
    let versorgt: { s: number; w: number; n: number; o: number; zoom: number; um: number } | null = null;
    let laeuft: { s: number; w: number; n: number; o: number; zoom: number } | null = null;
    let bewegTimer: ReturnType<typeof setTimeout> | null = null;
    let frische: ReturnType<typeof setInterval> | null = null;
    let letzterStatus: { anzahl: number; hinweis: string | null } | null = null;
    let fehlerHinweis: string | null = null;          // bleibt sichtbar bis zum nächsten erfolgreichen Abruf
    let gueltigBis = 0;                                // Ende des Datenfensters der letzten Antwort (Server: 3 min)
    const sichtbar = () => document.visibilityState !== "hidden";
    const status = (anzahl: number, hinweis: string | null) => {
      if (letzterStatus && letzterStatus.anzahl === anzahl && letzterStatus.hinweis === hinweis) return;
      letzterStatus = { anzahl, hinweis };
      zaehlen("fahrzeugStatus");
      rueck.current.onFahrzeugStatus?.({ anzahl, hinweis });
    };
    const stopTakt = () => ebene.current?.stop();
    /** Benötigter Ausschnitt: sichtbar, auf großen Bildschirmen auf das Server-Limit um die Mitte gekürzt. */
    const bedarf = () => {
      const b = m.getBounds(), c = m.getCenter();
      const hl = Math.min((b.getNorth() - b.getSouth()) / 2, 0.19), ho = Math.min((b.getEast() - b.getWest()) / 2, 0.29);
      return { c, hl, ho, s: c.lat - hl, n: c.lat + hl, w: c.lng - ho, o: c.lng + ho, zoom: Math.floor(m.getZoom()) };
    };
    const deckt = (v: { s: number; w: number; n: number; o: number; zoom: number }, x: ReturnType<typeof bedarf>) =>
      v.zoom === x.zoom && v.s <= x.s && v.n >= x.n && v.w <= x.w && v.o >= x.o;

    /** Zeichnen übernimmt die Fahrzeug-Ebene (eigener Takt nach Bewegung, Ruhe bei stehenden Fahrzeugen). */
    const zeichnen = () => {
      const e = ebene.current;
      if (!bereit.current || !sichtbar() || !e) return;
      e.onAnzahl = (n) => status(n, m.getZoom() < 11 ? "Zum Anzeigen von Fahrzeugen hineinzoomen" : fehlerHinweis);
      e.setzen(fz.current);
    };

    /** Abruf nur bei Bedarf; „erzwingen“ nach Ablauf der Datenfrische (Fenster des Servers: 3 min ab der vollen Minute). */
    const laden = (erzwingen = false) => {
      if (!rueck.current.fahrzeugeAn || !bereit.current || !sichtbar()) return;
      if (m.getZoom() < 11) { fz.current = []; versorgt = null; zeichnen(); return; }
      const x = bedarf();
      if (!erzwingen && versorgt && Date.now() - versorgt.um < 60_000 && deckt(versorgt, x)) {
        // Zurück im versorgten Gebiet: eine noch laufende Anfrage für ein anderes Gebiet wird nicht mehr gebraucht
        if (laeuft && !deckt(laeuft, x)) { ac?.abort(); laufNr++; laeuft = null; }
        return;
      }
      if (!erzwingen && laeuft && deckt(laeuft, x)) return;  // dieselbe Anfrage läuft schon
      // Etwas mehr als sichtbar anfordern (im Server-Limit), damit kleine Bewegungen beim Folgen keinen neuen Abruf brauchen
      const hl = Math.min(x.hl * 1.6, 0.19), ho = Math.min(x.ho * 1.6, 0.29);
      const ziel = { s: x.c.lat - hl, n: x.c.lat + hl, w: x.c.lng - ho, o: x.c.lng + ho, zoom: x.zoom };
      ac?.abort();
      ac = new AbortController();
      const nr = ++laufNr;
      laeuft = ziel;
      ladeFahrzeuge([ziel.s, ziel.w, ziel.n, ziel.o], m.getZoom(), ac.signal)
        .then((d) => {
          if (nr !== laufNr || !rueck.current.fahrzeugeAn) return;   // veraltet oder inzwischen ausgeschaltet
          fz.current = abschnitteFortschreiben(fz.current, d.abschnitte.map(vorbereiten), Date.now());
          versorgt = { ...ziel, um: Date.now() };
          gueltigBis = Date.parse(d.bis) || Date.now() + 180_000;
          fehlerHinweis = null;
          zeichnen();
        })
        .catch((e) => {
          if (nr !== laufNr || (e as Error).name === "AbortError") return;
          versorgt = null; // nächste Bewegung oder der Frische-Takt versucht es erneut
          fehlerHinweis = (e as { status?: number }).status === 429 ? (e as Error).message : "Fahrzeuge derzeit nicht verfügbar";
          // Abgelaufene Daten nicht weiterzeigen: ohne neue Abschnitte „stünden“ sonst alle Fahrzeuge an ihrem
          // nächsten Halt und würden dort zu „+n“-Stapeln zusammengefasst
          if (Date.now() > gueltigBis) { fz.current = []; zeichnen(); }
          status(letzterStatus?.anzahl ?? 0, fehlerHinweis);
        })
        .finally(() => { if (nr === laufNr) laeuft = null; });
    };
    const frischePlanen = () => { if (frische) clearInterval(frische); frische = setInterval(() => laden(true), 60_000); };
    const bewegt = () => { if (bewegTimer) clearTimeout(bewegTimer); bewegTimer = setTimeout(() => { laden(); zeichnen(); }, 350); };
    const sicht = () => {
      if (!sichtbar()) { stopTakt(); if (frische) clearInterval(frische); frische = null; ac?.abort(); laufNr++; laeuft = null; return; }
      // Zurück: sofort zur aktuellen Zeit zeichnen, Daten nur nachladen, wenn sie veraltet sind oder nicht passen
      zeichnen(); laden(); frischePlanen();
    };

    if (!an) {
      // Ausgeschaltet: einmal leeren, danach keine Berechnung, kein Schreiben, kein Abruf
      wennBereit(() => { ebene.current?.aus(); status(0, null); });
      fz.current = [];
      return;
    }
    wennBereit(() => { m.on("moveend", bewegt); laden(true); });
    frischePlanen();
    document.addEventListener("visibilitychange", sicht);
    return () => {
      m.off("moveend", bewegt);
      document.removeEventListener("visibilitychange", sicht);
      stopTakt(); if (frische) clearInterval(frische); if (bewegTimer) clearTimeout(bewegTimer);
      laufNr++; ac?.abort();
    };
  }, [p.fahrzeugeAn]);

  if (ohneKarte) return (
    <div className="karte karte-ohne" role="region" aria-label="Karte nicht verfügbar">
      <p><strong>Die Karte kann auf diesem Gerät nicht angezeigt werden.</strong><br />
        {ohneKarte === "webgl2" ? "Der Browser unterstützt kein WebGL2 oder die Grafikbeschleunigung ist ausgeschaltet." : "Beim Start der Karte ist ein Fehler aufgetreten."}
        {" "}Suche, Abfahrten, Routen und Einstellungen funktionieren trotzdem.</p>
    </div>
  );
  return <div ref={div} className="karte" role="region" aria-label="Karte. Tippen setzt den Suchpunkt; Haltestellen und Fahrzeuge sind antippbar." />;
}
