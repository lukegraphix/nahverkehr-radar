import { useEffect, useRef } from "react";
import { LngLatBounds, Map as MlMap, Marker, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent, type MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 lädt seinen Worker als eigenes Modul; Vite bündelt ihn samt Abhängigkeiten in eine Datei.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { Feature, FeatureCollection, LineString } from "geojson";
import { ALLE_VERKEHRSMITTEL, type FahrtDetail, type Halt, type Reise, type Verkehrsmittel } from "@radar/contracts";
import { fahrzeuge as ladeFahrzeuge } from "./api.ts";
import { aktuellePositionen, vorbereiten, type VorbereiteterAbschnitt } from "./fahrzeuge.ts";
import { kartenstil } from "./kartenstil.ts";
import { istDunkel } from "./einstellungen.ts";
import type { Fokus } from "./kartenfokus.ts";
import { ALLE_FAHRZEUGTYPEN, fahrzeugSvg, fahrzeugTyp, ueberwegSvg } from "./fahrzeugbilder.ts";
import { bereinigen, figurErzeugen, type FigurSteuerung, type Zustand } from "./figur.ts";
import { heimatListe, kiezAmHeimatOeffnen, useHeimat } from "./heimat.ts";

/** Gebiet des Deutschland-Fahrplans (wie die API-Prüfung); die Karte lässt etwas Rand zum Umsehen. */
export const DE_GEBIET = { latMin: 47, latMax: 55.5, lonMin: 5.5, lonMax: 15.5 };
export const inDeutschland = (lat: number, lon: number) => lat >= DE_GEBIET.latMin && lat <= DE_GEBIET.latMax && lon >= DE_GEBIET.lonMin && lon <= DE_GEBIET.lonMax;
import { dekodiere } from "./polyline.ts";
import { kartenbildSvg, VM_FARBE } from "./symbole.tsx";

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
  /** Begleitung (0039): Messung für den Genauigkeitskreis; anzeige = Figur (im Fahrzeug auf der Linie); gehZiel = gestrichelte Gehlinie. */
  eigenePosition?: { lat: number; lon: number; genauigkeitM: number; anzeige?: { lat: number; lon: number }; imFahrzeug?: boolean; gehZiel?: { lat: number; lon: number; name: string } | null; gehLinie?: [number, number][] | null; fussErsetzt?: number | null; amHalt?: boolean } | null;
  /** Kamera-Befehl der Kartenknöpfe; n zählt hoch, damit derselbe Befehl erneut ausgelöst werden kann. */
  kamera?: { art: "strecke" | "ich"; n: number } | null;
  /** Zustand der eigenen Figur in der Begleitung (laufen/warten/fahrt/ankunft) und Fahrzeugfarbe (0022). */
  ichZustand?: { zustand: Zustand; farbe?: string } | null;
  /** Freunde mit beidseitiger Standortfreigabe (0039) */
  freunde?: { id: string; spitzname: string; figur: unknown; lat: number; lon: number; partner: boolean }[];
  /** Zählt jedes Tippen auf „Standort“: Karte zentriert den Suchpunkt immer, auch an gleicher Stelle (0022). */
  zentrieren?: number;
  /** Haltestelle/Bereich aus einer Liste zeigen (kartenfokus.ts). */
  fokus?: Fokus | null;
  /** Meldet, ob die Karte der eigenen Position folgt (endet, sobald der Nutzer die Karte verschiebt). */
  onFolgen?: (folgt: boolean) => void;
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

function kartenRand(): { top: number; bottom: number; left: number; right: number } {
  const r = { top: 40, bottom: 40, left: 40, right: 40 };
  const oben = document.querySelector(".oben")?.getBoundingClientRect();
  // Suchleiste, Chips und Live-Leiste liegen über der Karte – auch auf Tablet/Desktop freihalten (0039)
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
  m.fitBounds(b, o);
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

async function bilderLaden(m: MlMap) {
  const laden = (name: string, svg: string, px: number) => new Promise<void>((ok) => {
    const img = new Image(px, px);
    img.onload = () => { if (!m.hasImage(name)) m.addImage(name, img, { pixelRatio: 2 }); ok(); };
    img.onerror = () => ok();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  const laden2 = (name: string, svg: string, b: number, h: number) => new Promise<void>((ok) => {
    const img = new Image(b, h);
    img.onload = () => { if (!m.hasImage(name)) m.addImage(name, img, { pixelRatio: 2 }); ok(); };
    img.onerror = () => ok();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  await Promise.all([
    ...ALLE_VERKEHRSMITTEL.map((vm) => laden(`halt-${vm}`, kartenbildSvg(vm, "kreis", 64), 64)),
    // Fahrzeuge als Seitenansicht je Typ (ICE, IC, RE, RB, S, U, Tram, Bus, SEV, Fähre …)
    ...(["ampel", "zebra", "markiert", "ungeregelt", "bahn"] as const).map((a) => laden(`uw-${a}`, ueberwegSvg(a), 56)),
    ...ALLE_FAHRZEUGTYPEN.flatMap((t) => [laden2(`fz-${t}`, fahrzeugSvg(t, 160), 160, 80), laden2(`fz-${t}-w`, fahrzeugSvg(t, 160, true), 160, 80)]),
  ]);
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
  const richtung = useRef(new Map<string, boolean>());
  rueck.current = p;
  const wennBereit = (f: () => void) => { if (bereit.current) f(); else warteschlange.current.push(f); };

  useEffect(() => {
    const dunkel = istDunkel();
    const m = new MlMap({ container: div.current!, style: kartenstil(dunkel), center: [10.45, 51.16], zoom: 5.3, maxZoom: 19, minZoom: 4.6,
      // Nur Deutschland plus Rand: kein Verschieben in Gebiete ohne Fahrplan/Kartendaten (0021)
      maxBounds: [[3.2, 45.6], [17.8, 56.6]], attributionControl: { compact: true } });
    if (new URLSearchParams(location.search).has("debug")) (window as unknown as { __radarKarte: MlMap }).__radarKarte = m;
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    // + / − zoomen um die eigene Position (Figur/GPS) statt um die Bildschirmmitte hinter dem Panel (0024).
    // Liegt die Position außerhalb des sichtbaren Bereichs: um die Mitte der freien Kartenfläche.
    m.getContainer().addEventListener("click", (ev) => {
      const knopf = (ev.target as HTMLElement).closest(".maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out");
      if (!knopf) return;
      ev.stopPropagation(); ev.preventDefault();
      m.easeTo({ zoom: m.getZoom() + (knopf.classList.contains("maplibregl-ctrl-zoom-in") ? 1 : -1), around: zoomAnker(m), duration: 300 });
    }, true);
    m.on("load", async () => {
      await bilderLaden(m);
      for (const q of ["radius", "reise", "fahrt", "fahrthalte", "halte", "steige", "fahrzeuge", "ich", "fokus", "reisehalte", "reisezwischen", "reisesteige", "ueberwege", "gehlinie"]) m.addSource(q, { type: "geojson", data: LEER });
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
      // Fahrzeuge auf Fahrplanposition
      m.addLayer({
        id: "fahrzeuge", type: "symbol", source: "fahrzeuge", minzoom: 11,
        layout: {
          "icon-image": ["concat", "fz-", ["get", "typ"]], "icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 15, 0.75, 17, 0.95],
          "icon-allow-overlap": true, "text-field": ["get", "linie"], "text-font": ["Noto Sans Bold"], "text-size": 11,
          "text-offset": ["interpolate", ["linear"], ["zoom"], 12, ["literal", [0, 1.1]], 17, ["literal", [0, 1.9]]], "text-anchor": "top", "text-optional": true,
        },
        paint: { "text-color": ["get", "farbe"], "text-halo-color": "#ffffff", "text-halo-width": 2, "icon-opacity": 0.95 },
      });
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
          "text-field": ["case", ["==", ["get", "empfohlen"], 1], "hier queren", ""], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true,
          "text-offset": [0, -1.6], "text-anchor": "bottom", "text-optional": true,
        },
        paint: { "text-color": "#1d4ed8", "text-halo-color": "#ffffff", "text-halo-width": 2 },
      });
      // Steig neben der Haltestellenmitte (0052): gepunktete Verbindung + kleiner Punkt mit „Steig 1“ – das Haltestellenzeichen bleibt wie im Radar an der Mitte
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
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) { e.preventDefault(); rueck.current.onHalt(id); }
      });
      m.on("click", "fahrzeuge", (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties?.fahrtId as string | undefined;
        if (id) { e.preventDefault(); rueck.current.onFahrt(id); }
      });
      // Halte der eigenen Route/Begleitung: kleines Schild mit Name und Rolle (Einstieg, Umstieg, Zwischenhalt) – 0038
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
        // Tipp auf ein eigenes Kartenzeichen (Haus, Figur, Punkt) ist kein Tipp auf die Karte (0038)
        const ziel = e.originalEvent?.target as Element | null;
        if (ziel?.closest?.(".maplibregl-marker")) return;
        rueck.current.onPunkt(e.lngLat.lat, e.lngLat.lng);
      });
      for (const l of ["halte", "fahrzeuge"]) {
        m.on("mouseenter", l, () => { m.getCanvas().style.cursor = "pointer"; });
        m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; });
      }
      // Eigenes Verschieben beendet „Position folgen“
      m.on("dragstart", () => { if (folgen.current) { folgen.current = false; rueck.current.onFolgen?.(false); } });
      bereit.current = true;
      warteschlange.current.splice(0).forEach((f) => f());
    });
    karte.current = m;
    return () => { m.remove(); karte.current = null; bereit.current = false; };
  }, []);

  // Suchpunkt und Radius
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    wennBereit(() => {
      const { punkt, radiusM } = rueck.current;
      (m.getSource("radius") as GeoJSONSource).setData(punkt && radiusM ? { type: "FeatureCollection", features: [kreis(punkt.lat, punkt.lon, radiusM)] } : LEER);
      if (punkt && radiusM && !rueck.current.reise && !rueck.current.fahrt) {
        const d = radiusM / 111_000;
        einpassen(m, [[punkt.lon - d * 1.6, punkt.lat - d], [punkt.lon + d * 1.6, punkt.lat + d]], { padding: kartenRand(), animate: false });
      }
    });
  }, [p.punkt?.lat, p.punkt?.lon, p.radiusM]);

  // „Standort“ getippt: immer auf den Punkt mit Umkreis zoomen (auch wenn vorher Fahrt/Reise gezeigt wurde)
  useEffect(() => {
    const m = karte.current;
    if (!m || !p.zentrieren) return;
    wennBereit(() => {
      const { punkt, radiusM } = rueck.current;
      if (!punkt) return;
      const d = (radiusM ?? 1000) / 111_000;
      folgen.current = false;
      einpassen(m, [[punkt.lon - d * 1.6, punkt.lat - d], [punkt.lon + d * 1.6, punkt.lat + d]], { padding: kartenRand(), duration: 700 });
    });
  }, [p.zentrieren]);

  // ---------- Figur auf der GPS-Position (0042) ----------
  // Die Figur steht MITTIG auf der echten Position (gemessen, nicht geschätzt). Liegen dort Haltestellen-Symbole,
  // rückt sie zur Seite und ein kleiner Punkt markiert die echte Position. Im Fahrzeug sitzt die Fahrzeugmitte auf der Linie.
  type FigurMarker = { m: Marker; f: FigurSteuerung; punkt?: Marker | null };
  // Versatz, der die Grafikmitte auf den Ankerpunkt legt – aus Marker-Element und Grafik im selben Moment gemessen,
  // also unabhängig von Kartenbewegungen (0055: vorher einmal gegen die Karte gemessen und gemerkt; fiel die Messung in
  // ein Zoomen/Einpassen, stand die Figur danach dauerhaft daneben).
  const mitteMessen = (mk: FigurMarker, fahrzeug: boolean): [number, number] | null => {
    const g = mk.f.el.querySelector<SVGElement>(fahrzeug ? ".f-fahrzeug-svg" : ".f-svg");
    const r = g?.getBoundingClientRect(), e = mk.m.getElement().getBoundingClientRect();
    if (!r || !r.height || !e.height) return null;
    // anchor "bottom": ohne Versatz liegt der Ankerpunkt unten mittig am Element; Grafik und Element verschieben sich gemeinsam
    return [Math.round(e.left + e.width / 2 - (r.left + r.width / 2)), Math.round(e.bottom - (r.top + r.height / 2))];
  };
  const platzieren = (mk: FigurMarker, fahrzeug: boolean, ausweichenErlaubt = true) => {
    const map = karte.current; if (!map) return;
    const anwenden = (basis: [number, number]) => {
      const pt = map.project(mk.m.getLngLat());
      const ebenen = ["halte", "reisehalte", "reisezwischen", "fahrthalte"].filter((x) => map.getLayer(x));
      // Nur nah herangezoomt zur Seite rücken (Haltestelle wirklich unter der Figur); weiter draußen bleibt sie auf der Position
      const nah = !fahrzeug && ausweichenErlaubt && map.getZoom() >= 15 && ebenen.length > 0
        && map.queryRenderedFeatures([[pt.x - 16, pt.y - 16], [pt.x + 16, pt.y + 16]], { layers: ebenen }).length > 0;
      mk.m.setOffset(nah ? [basis[0] + 30, basis[1]] : basis);
      if (nah) {
        if (!mk.punkt) { const el = document.createElement("div"); el.className = "suchpunkt-klein gps-punkt"; el.setAttribute("aria-hidden", "true"); mk.punkt = new Marker({ element: el }).setLngLat(mk.m.getLngLat()).addTo(map); }
        else mk.punkt.setLngLat(mk.m.getLngLat());
      } else if (mk.punkt) { mk.punkt.remove(); mk.punkt = null; }
    };
    const b = mitteMessen(mk, fahrzeug);
    if (b) { anwenden(b); return; }
    requestAnimationFrame(() => { const b2 = mitteMessen(mk, fahrzeug); if (b2) anwenden(b2); });
  };

  // Marker für den Suchpunkt: eigene Figur bei GPS, Stecknadel bei frei gewähltem Punkt
  const punktMarker = useRef<(FigurMarker & { art: string }) | null>(null);
  useEffect(() => {
    const m = karte.current;
    const pt = p.punkt;
    // Während einer Begleitung zeigt nur die Figur der Begleitung die Position; der Suchpunkt ist dann ein kleiner Punkt (0037)
    const art = pt ? (pt.quelle === "gps" ? (p.eigenePosition ? "punkt" : "mensch") : "pin") : null;
    if (punktMarker.current && (!pt || punktMarker.current.art !== art)) { punktMarker.current.f.stoppen(); punktMarker.current.m.remove(); punktMarker.current.punkt?.remove(); punktMarker.current = null; }
    if (!m || !pt || !art) return;
    if (!punktMarker.current && art === "punkt") {
      const el = document.createElement("div"); el.className = "suchpunkt-klein"; el.setAttribute("aria-label", "Standort für „In der Nähe“");
      punktMarker.current = { m: new Marker({ element: el }).setLngLat([pt.lon, pt.lat]).addTo(m), f: { el, stoppen: () => {}, zustand: () => {}, aktion: () => {}, blick: () => {}, pausieren: () => {} }, art };
    } else if (!punktMarker.current) {
      const f = figurErzeugen(art as "mensch" | "pin", art === "mensch" ? "Dein Standort" : "Gewählter Punkt");
      punktMarker.current = { m: new Marker({ element: f.el, anchor: "bottom" }).setLngLat([pt.lon, pt.lat]).addTo(m), f, art };
    } else punktMarker.current.m.setLngLat([pt.lon, pt.lat]);
    if (art === "mensch") platzieren(punktMarker.current, false);
  }, [p.punkt?.lat, p.punkt?.lon, p.punkt?.quelle, Boolean(p.eigenePosition)]);
  useEffect(() => () => { punktMarker.current?.f.stoppen(); punktMarker.current?.m.remove(); punktMarker.current?.punkt?.remove(); }, []);

  // Eigene Position in der Begleitung: ebenfalls die Figur (Genauigkeitskreis bleibt als Ebene)
  const ichMarker = useRef<FigurMarker | null>(null);
  useEffect(() => {
    const m = karte.current;
    const e = p.eigenePosition;
    if (!e) { ichMarker.current?.f.stoppen(); ichMarker.current?.m.remove(); ichMarker.current?.punkt?.remove(); ichMarker.current = null; return; }
    if (!m) return;
    const a = e.anzeige ?? e;
    if (!ichMarker.current) {
      const f = figurErzeugen("mensch", "Deine Position");
      ichMarker.current = { m: new Marker({ element: f.el, anchor: "bottom" }).setLngLat([a.lon, a.lat]).addTo(m), f };
      if (rueck.current.ichZustand) f.zustand(rueck.current.ichZustand.zustand, rueck.current.ichZustand.farbe);
    } else ichMarker.current.m.setLngLat([a.lon, a.lat]);
    // Figur mittig auf der Position, im Fahrzeug die Fahrzeugmitte auf der Linie; an Haltestellen daneben mit Punkt (0042)
    platzieren(ichMarker.current, Boolean(e.imFahrzeug));
  }, [p.eigenePosition?.anzeige?.lat, p.eigenePosition?.anzeige?.lon, p.eigenePosition?.lat, p.eigenePosition?.lon, p.eigenePosition?.imFahrzeug, p.eigenePosition?.amHalt, p.ichZustand?.zustand]);
  // Beim Zoomen neu prüfen, ob Symbole unter der Figur liegen
  useEffect(() => {
    const m = karte.current; if (!m) return;
    const neu = () => {
      if (ichMarker.current) platzieren(ichMarker.current, Boolean(rueck.current.eigenePosition?.imFahrzeug));
      if (punktMarker.current?.art === "mensch") platzieren(punktMarker.current, false);
    };
    m.on("zoomend", neu); m.on("moveend", neu);
    return () => { m.off("zoomend", neu); m.off("moveend", neu); };
  }, [Boolean(karte.current)]);
  // Gestrichelte Gehlinie vom Standort zum nächsten Einstieg (0039)
  useEffect(() => {
    const m = karte.current; if (!m) return;
    wennBereit(() => {
      const e = rueck.current.eigenePosition;
      const z = e?.gehZiel;
      // Nur der echte Fußweg (0040) – keine Luftlinie. Der ersetzte geplante Fußweg wird ausgeblendet, damit es eine Linie bleibt.
      const l = e?.gehLinie;
      (m.getSource("gehlinie") as GeoJSONSource | undefined)?.setData(e && z && l && l.length > 1 ? { type: "Feature", properties: { name: z.name }, geometry: { type: "LineString", coordinates: [[e.lon, e.lat], ...l] } } : LEER);
      const weg = e?.fussErsetzt ?? -1;
      for (const id of ["reise-fuss", "reise-fuss-hg"]) if (m.getLayer(id)) m.setFilter(id, ["all", ["==", ["get", "art"], "fuss"], ["!=", ["get", "i"], weg]]);
    });
  }, [p.eigenePosition?.lat, p.eigenePosition?.lon, p.eigenePosition?.gehZiel?.lat, p.eigenePosition?.gehZiel?.lon, p.eigenePosition?.gehLinie, p.eigenePosition?.fussErsetzt]);
  useEffect(() => { if (p.ichZustand) ichMarker.current?.f.zustand(p.ichZustand.zustand, p.ichZustand.farbe); }, [p.ichZustand?.zustand, p.ichZustand?.farbe]);
  // Angekommen (0041): Konfetti regnet über dem Kopf der Figur – sofort und noch zweimal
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
  useEffect(() => () => { ichMarker.current?.f.stoppen(); ichMarker.current?.m.remove(); ichMarker.current?.punkt?.remove(); }, []);

  // Freunde auf der Karte (0039): ihre Figur mit Spitzname – nur bei beidseitiger Freigabe vom Server geliefert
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
    for (const [id, x] of freundMarker.current) if (!da.has(id)) { x.f.stoppen(); x.m.remove(); freundMarker.current.delete(id); }
  }, [freundSchluessel]);
  useEffect(() => () => { for (const x of freundMarker.current.values()) { x.f.stoppen(); x.m.remove(); } freundMarker.current.clear(); }, []);

  // Heimathalte (0023): kleines Haus (lokal gezeichnet, mit Konto-Sicherung auf allen Geräten, 0043); Tipp zeigt den Namen
  const heimat = useHeimat();
  const heimatMarker = useRef<Marker[]>([]);
  useEffect(() => {
    const setzen = () => {
      const m = karte.current; if (!m) return;
      heimatMarker.current.forEach((x) => x.remove());
      heimatMarker.current = heimatListe(heimat).map(({ platz, halt }) => {
        const el = document.createElement("button");
        el.className = "heimat-marker";
        el.innerHTML = `<span class="hm-symbol">${platz === "temp" ? "🧳" : "🏠"}</span><span class="hm-text">Mein Kiez</span>`;
        el.setAttribute("aria-label", `Kiez am Heimathalt ${halt.name} öffnen`);
        el.title = `Mein Kiez · ${halt.name}`;
        el.addEventListener("click", (ev) => { ev.stopPropagation(); kiezAmHeimatOeffnen(platz); });
        // oben rechts neben das Stationssymbol, damit es nicht verdeckt wird
        // Als Fähnchen über der Station: klar getrennt vom Stationssymbol (Tipp auf Station = Abfahrten, auf Fähnchen = Kiez)
        return new Marker({ element: el, anchor: "bottom", offset: [0, -16] }).setLngLat([halt.lon, halt.lat]).addTo(m);
      });
    };
    wennBereit(setzen);
  }, [heimat]);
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
      // Haltestellenzeichen an der Mitte; weicht der Steig ab, eigener Punkt + Verbindung (0052)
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
  useEffect(() => {
    const m = karte.current;
    const k = p.kamera;
    if (!m || !k) return;
    wennBereit(() => {
      if (k.art === "ich") {
        const e = rueck.current.eigenePosition;
        if (!e) return;
        folgen.current = true;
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

  // Position folgen
  useEffect(() => {
    const m = karte.current;
    const e = p.eigenePosition;
    if (!m || !e || !folgen.current || !bereit.current) return;
    m.easeTo({ center: [e.lon, e.lat], padding: kartenRand(), duration: 800 });
  }, [p.eigenePosition?.lat, p.eigenePosition?.lon]);

  // Fahrzeuge: laden bei Bewegung (ab Zoom 12) und jede Minute, Position jede Sekunde neu berechnen
  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    let ac: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const laden = () => {
      if (!rueck.current.fahrzeugeAn || !bereit.current) return;
      if (m.getZoom() < 11) { fz.current = []; return; }
      // Großer Bildschirm (iPad quer/Desktop): Ausschnitt auf das Server-Limit um die Mitte kürzen, statt gar nichts zu laden
      const b = m.getBounds(), c = m.getCenter();
      const halbLat = Math.min((b.getNorth() - b.getSouth()) / 2, 0.19), halbLon = Math.min((b.getEast() - b.getWest()) / 2, 0.29);
      ac?.abort();
      ac = new AbortController();
      ladeFahrzeuge([c.lat - halbLat, c.lng - halbLon, c.lat + halbLat, c.lng + halbLon], m.getZoom(), ac.signal)
        .then((d) => { fz.current = d.abschnitte.map(vorbereiten); })
        .catch((e) => { if ((e as Error).name !== "AbortError") rueck.current.onFahrzeugStatus?.({ anzahl: 0, hinweis: (e as { status?: number }).status === 429 ? (e as Error).message : "Fahrzeuge derzeit nicht verfügbar" }); });
    };
    const verzoegert = () => { if (timer) clearTimeout(timer); timer = setTimeout(laden, 350); };
    wennBereit(() => { m.on("moveend", verzoegert); laden(); });
    const minute = setInterval(laden, 60_000);
    const sekunde = setInterval(() => {
      if (!bereit.current) return;
      const src = m.getSource("fahrzeuge") as GeoJSONSource | undefined;
      if (!src) return;
      if (!rueck.current.fahrzeugeAn) { src.setData(LEER); return; }
      const jetzt = aktuellePositionen(fz.current, Date.now());
      // Blickrichtung je Fahrt merken: Nord/Süd-Abschnitte behalten die letzte Richtung
      if (richtung.current.size > 5000) richtung.current.clear();
      for (const { v, ost } of jetzt) if (ost !== null) richtung.current.set(v.a.fahrtId, ost);
      src.setData({
        type: "FeatureCollection",
        features: jetzt.map(({ v, pos }) => ({
          type: "Feature", properties: { fahrtId: v.a.fahrtId, linie: v.a.linie, vm: v.a.verkehrsmittel, typ: `${fahrzeugTyp(v.a.verkehrsmittel, v.a.linie)}${richtung.current.get(v.a.fahrtId) === false ? "-w" : ""}`, farbe: VM_FARBE[v.a.verkehrsmittel] },
          geometry: { type: "Point", coordinates: pos },
        })),
      });
      rueck.current.onFahrzeugStatus?.({ anzahl: jetzt.length, hinweis: m.getZoom() < 11 ? "Zum Anzeigen von Fahrzeugen hineinzoomen" : null });
    }, 1000);
    return () => { m.off("moveend", verzoegert); clearInterval(minute); clearInterval(sekunde); ac?.abort(); if (timer) clearTimeout(timer); };
  }, [p.fahrzeugeAn]);

  return <div ref={div} className="karte" role="region" aria-label="Karte. Tippen setzt den Suchpunkt; Haltestellen und Fahrzeuge sind antippbar." />;
}
