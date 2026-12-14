import type { StyleSpecification } from "maplibre-gl";

/**
 * Eigener, ruhiger Kartenstil für die MOTIS-Vektorkacheln (Layer laut Kacheldekodierung 04.12.2026:
 * land, water_polygons, water_lines, streets, buildings, place_labels, public_transport …).
 * Kacheln und Schriften kommen vom eigenen Server (Datenmodell: nichts von Drittanbietern).
 */
export const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a> (ODbL) · Fahrplan: <a href="/quellen.html" target="_blank" rel="noopener">DELFI e.V. (CC BY 4.0), bearbeitet</a>';

export function kartenstil(dunkel: boolean): StyleSpecification {
  const f = dunkel
    ? { hg: "#1b1d21", land: "#20242a", wald: "#1f2b24", wasser: "#1d2d3d", strasse: "#3a3f47", haupt: "#4b5260", gebaeude: "#2a2e35", text: "#c9ced6", halo: "#1b1d21", bahn: "#6b7280" }
    : { hg: "#f4f3ef", land: "#eceae4", wald: "#dbe8d4", wasser: "#c6dcec", strasse: "#ffffff", haupt: "#fbe3b3", gebaeude: "#e2ded6", text: "#3d4047", halo: "#f4f3ef", bahn: "#8d929b" };
  const breite = (basis: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 10, basis * 0.4, 14, basis * 2, 18, basis * 14] as unknown as number;
  return {
    version: 8,
    glyphs: `${location.origin}/glyphs/{fontstack}/{range}.pbf`,
    sources: {
      osm: { type: "vector", tiles: [`${location.origin}/tiles/{z}/{x}/{y}.mvt`], maxzoom: 20, attribution: ATTRIBUTION },
    },
    layers: [
      { id: "hg", type: "background", paint: { "background-color": f.hg } },
      { id: "land", type: "fill", source: "osm", "source-layer": "land", paint: { "fill-color": f.land } },
      {
        id: "gruen", type: "fill", source: "osm", "source-layer": "land",
        filter: ["in", ["get", "kind"], ["literal", ["forest", "wood", "park", "grass", "meadow", "garden", "recreation_ground", "cemetery", "scrub", "heath"]]],
        paint: { "fill-color": f.wald },
      },
      { id: "wasser", type: "fill", source: "osm", "source-layer": "water_polygons", paint: { "fill-color": f.wasser } },
      { id: "fluss", type: "line", source: "osm", "source-layer": "water_lines", paint: { "line-color": f.wasser, "line-width": breite(1) } },
      { id: "gebaeude", type: "fill", source: "osm", "source-layer": "buildings", minzoom: 14, paint: { "fill-color": f.gebaeude } },
      {
        id: "wege", type: "line", source: "osm", "source-layer": "streets", minzoom: 14,
        filter: ["in", ["get", "kind"], ["literal", ["footway", "path", "pedestrian", "cycleway", "steps", "track"]]],
        paint: { "line-color": f.strasse, "line-width": breite(0.5), "line-dasharray": [2, 1] },
      },
      {
        id: "strassen", type: "line", source: "osm", "source-layer": "streets",
        filter: ["all", ["!=", ["get", "rail"], true], ["in", ["get", "kind"], ["literal", ["residential", "living_street", "unclassified", "service", "tertiary"]]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": f.strasse, "line-width": breite(1) },
      },
      {
        id: "hauptstrassen", type: "line", source: "osm", "source-layer": "streets",
        filter: ["in", ["get", "kind"], ["literal", ["motorway", "trunk", "primary", "secondary"]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": f.haupt, "line-width": breite(1.6) },
      },
      {
        id: "gleise", type: "line", source: "osm", "source-layer": "streets",
        filter: ["any", ["==", ["get", "rail"], true], ["in", ["get", "kind"], ["literal", ["rail", "light_rail", "subway", "tram", "narrow_gauge"]]]],
        paint: { "line-color": f.bahn, "line-width": breite(0.6) },
      },
      {
        id: "strassennamen", type: "symbol", source: "osm", "source-layer": "streets", minzoom: 15,
        filter: ["has", "name"],
        layout: { "symbol-placement": "line", "text-field": ["coalesce", ["get", "name_de"], ["get", "name"]], "text-font": ["Noto Sans Regular"], "text-size": 11 },
        paint: { "text-color": f.text, "text-halo-color": f.halo, "text-halo-width": 1.5 },
      },
      {
        id: "orte", type: "symbol", source: "osm", "source-layer": "place_labels",
        layout: {
          "text-field": ["coalesce", ["get", "name_de"], ["get", "name"]], "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 6, 11, 12, 15],
        },
        paint: { "text-color": f.text, "text-halo-color": f.halo, "text-halo-width": 2 },
      },
    ],
  };
}
