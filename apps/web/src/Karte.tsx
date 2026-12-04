import { useEffect, useRef } from "react";
import { LngLatBounds, Map as MlMap, NavigationControl, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent, type MapMouseEvent } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 lädt seinen Worker als eigenes Modul; Vite bündelt ihn samt Abhängigkeiten in eine Datei.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

setWorkerUrl(workerUrl);
import type { FahrtDetail, Halt } from "@radar/contracts";
import { kartenstil } from "./kartenstil.ts";
import { dekodiere } from "./polyline.ts";

interface Props {
  punkt: { lat: number; lon: number } | null;
  radiusM: number;
  halte: Halt[];
  fahrt: FahrtDetail | null;
  gewaehlterHalt: string | null;
  onPunkt: (lat: number, lon: number) => void;
  onHalt: (id: string) => void;
}

/** Auf dem iPhone liegt die Liste über der unteren Kartenhälfte; der Ausschnitt muss darüber passen. */
function kartenRand() {
  return innerWidth < 768 ? { top: 24, left: 24, right: 24, bottom: Math.round(innerHeight * 0.5) } : 40;
}

const LEER: FeatureCollection = { type: "FeatureCollection", features: [] };

function kreis(lat: number, lon: number, r: number): Feature {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const w = (i / 64) * 2 * Math.PI;
    pts.push([lon + (r / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(w), lat + (r / 110_540) * Math.sin(w)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [pts] } };
}

export function Karte({ punkt, radiusM, halte, fahrt, gewaehlterHalt, onPunkt, onHalt }: Props) {
  const div = useRef<HTMLDivElement>(null);
  const karte = useRef<MlMap | null>(null);
  const bereit = useRef(false);
  const warteschlange = useRef<(() => void)[]>([]);
  /** Führt f aus, sobald Stil und eigene Quellen geladen sind. */
  const wennBereit = (f: () => void) => { if (bereit.current) f(); else warteschlange.current.push(f); };
  const rueckruf = useRef({ onPunkt, onHalt });
  rueckruf.current = { onPunkt, onHalt };

  useEffect(() => {
    const dunkel = matchMedia("(prefers-color-scheme: dark)").matches;
    const m = new MlMap({
      container: div.current!, style: kartenstil(dunkel), center: [10.45, 51.16], zoom: 5.3, maxZoom: 19,
      attributionControl: { compact: true }, cooperativeGestures: false,
    });
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      m.addSource("radius", { type: "geojson", data: LEER });
      m.addSource("halte", { type: "geojson", data: LEER });
      m.addSource("fahrt", { type: "geojson", data: LEER });
      m.addSource("fahrthalte", { type: "geojson", data: LEER });
      m.addLayer({ id: "radius", type: "fill", source: "radius", paint: { "fill-color": "#2563eb", "fill-opacity": 0.06 } });
      m.addLayer({ id: "radius-rand", type: "line", source: "radius", paint: { "line-color": "#2563eb", "line-opacity": 0.5, "line-width": 1.5, "line-dasharray": [3, 2] } });
      m.addLayer({
        id: "fahrt", type: "line", source: "fahrt", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#dc2626", "line-width": 5, "line-dasharray": ["case", ["==", ["get", "schematisch"], true], ["literal", [1, 1.5]], ["literal", [1, 0]]] },
      });
      m.addLayer({ id: "fahrthalte", type: "circle", source: "fahrthalte", paint: { "circle-radius": 5, "circle-color": "#fff", "circle-stroke-color": "#dc2626", "circle-stroke-width": 2.5 } });
      m.addLayer({
        id: "halte", type: "circle", source: "halte",
        paint: {
          "circle-radius": ["case", ["get", "gewaehlt"], 9, 6], "circle-color": ["case", ["get", "gewaehlt"], "#2563eb", "#ffffff"],
          "circle-stroke-color": "#2563eb", "circle-stroke-width": 2.5,
        },
      });
      m.addLayer({
        id: "halte-name", type: "symbol", source: "halte", minzoom: 15,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-offset": [0, 1.3], "text-anchor": "top", "text-optional": true },
        paint: { "text-color": "#1e3a8a", "text-halo-color": "#fff", "text-halo-width": 1.5 },
      });
      m.on("click", "halte", (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) { e.preventDefault(); rueckruf.current.onHalt(id); }
      });
      m.on("click", (e: MapMouseEvent) => { if (!e.defaultPrevented) rueckruf.current.onPunkt(e.lngLat.lat, e.lngLat.lng); });
      m.on("mouseenter", "halte", () => { m.getCanvas().style.cursor = "pointer"; });
      m.on("mouseleave", "halte", () => { m.getCanvas().style.cursor = ""; });
      bereit.current = true;
      warteschlange.current.splice(0).forEach((f) => f());
    });
    karte.current = m;
    if (new URLSearchParams(location.search).has("debug")) (window as unknown as { __radarKarte: MlMap }).__radarKarte = m;
    return () => { m.remove(); karte.current = null; bereit.current = false; };
  }, []);

  // Radius und Kartenausschnitt
  useEffect(() => {
    const m = karte.current;
    if (!m || !punkt) return;
    const aktualisieren = () => {
      (m.getSource("radius") as GeoJSONSource).setData({ type: "FeatureCollection", features: [kreis(punkt.lat, punkt.lon, radiusM)] });
      const d = radiusM / 111_000;
      m.fitBounds([[punkt.lon - d * 1.6, punkt.lat - d], [punkt.lon + d * 1.6, punkt.lat + d]], { padding: kartenRand(), animate: false });
    };
    wennBereit(aktualisieren);
  }, [punkt?.lat, punkt?.lon, radiusM]);

  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    const setzen = () => (m.getSource("halte") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: halte.map((h) => ({ type: "Feature", properties: { id: h.id, name: h.name, gewaehlt: h.id === gewaehlterHalt }, geometry: { type: "Point", coordinates: [h.lon, h.lat] } })),
    });
    wennBereit(setzen);
  }, [halte, gewaehlterHalt]);

  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    const setzen = () => {
      if (!fahrt) {
        (m.getSource("fahrt") as GeoJSONSource).setData(LEER);
        (m.getSource("fahrthalte") as GeoJSONSource).setData(LEER);
        return;
      }
      const linie = fahrt.verlauf.herkunft === "geroutet"
        ? dekodiere(fahrt.verlauf.polyline, fahrt.verlauf.praezision)
        : fahrt.halte.map((h) => [h.halt.lon, h.halt.lat] as [number, number]);
      (m.getSource("fahrt") as GeoJSONSource).setData({ type: "Feature", properties: { schematisch: fahrt.verlauf.herkunft !== "geroutet" }, geometry: { type: "LineString", coordinates: linie } });
      (m.getSource("fahrthalte") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: fahrt.halte.map((h) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [h.halt.lon, h.halt.lat] } })),
      });
      const b = new LngLatBounds();
      linie.forEach((p) => b.extend(p));
      if (!b.isEmpty()) m.fitBounds(b, { padding: kartenRand(), duration: 500, maxZoom: 15 });
    };
    wennBereit(setzen);
  }, [fahrt]);

  return <div ref={div} className="karte" role="region" aria-label="Karte. Tippen setzt den Suchpunkt, Haltestellen sind antippbar." />;
}
