/**
 * Haltsymbole über Fahrzeugen und Figuren. Die Karte zeichnet Halte in ihrem Canvas; Fahrzeuge und
 * Figuren liegen als HTML darüber und verdeckten sie. Diese Ebene zeichnet dieselben Symbole (gleiche Bilder, Lage,
 * Größe, Reihenfolge) noch einmal obenauf – klickdurchlässig, nur wenn sich die Karte neu zeichnet (kein Dauertakt).
 */
import type { Map as MlMap } from "maplibre-gl";

/** Gleiche Größenregel wie die Kartenebenen (icon-size, linear nach Zoom); Bild 64 px bei pixelRatio 2 = 32 CSS-px. */
const GROESSE: Record<string, [number, number][]> = {
  halte: [[11, 0.45], [15, 0.7], [18, 0.9]],
  reisehalte: [[11, 0.55], [15, 0.85], [18, 1]],
};
export function symbolGroesse(ebene: string, zoom: number): number {
  const s = GROESSE[ebene] ?? GROESSE.halte!;
  if (zoom <= s[0]![0]) return s[0]![1];
  for (let i = 1; i < s.length; i++) {
    const [z0, v0] = s[i - 1]!, [z1, v1] = s[i]!;
    if (zoom <= z1) return v0 + ((zoom - z0) / (z1 - z0)) * (v1 - v0);
  }
  return s.at(-1)![1];
}

export class HaltOberEbene {
  private readonly c = document.createElement("canvas");
  private readonly g = this.c.getContext("2d");
  private geplant = 0;

  constructor(private readonly map: MlMap, private readonly bilder: Map<string, HTMLImageElement>) {
    this.c.className = "halt-oben";
    this.c.setAttribute("aria-hidden", "true");
    map.getCanvasContainer().append(this.c);
    map.on("render", this.planen);
    map.on("resize", this.planen);
  }

  readonly planen = () => {
    if (this.geplant) return;
    this.geplant = requestAnimationFrame(() => { this.geplant = 0; this.zeichnen(); });
  };

  private zeichnen() {
    const m = this.map, g = this.g; if (!g) return;
    const cv = m.getCanvas(), w = cv.clientWidth, h = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (this.c.width !== Math.round(w * dpr) || this.c.height !== Math.round(h * dpr)) {
      this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
      this.c.style.width = `${w}px`; this.c.style.height = `${h}px`;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const ebenen = Object.keys(GROESSE).filter((l) => m.getLayer(l) && m.getLayoutProperty(l, "visibility") !== "none");
    if (!ebenen.length) return;
    const z = m.getZoom();
    const fs = m.queryRenderedFeatures({ layers: ebenen })
      .filter((f) => f.geometry.type === "Point")
      .sort((a, b) => Number(a.properties?.rang ?? 0) - Number(b.properties?.rang ?? 0));
    for (const f of fs) {
      const img = this.bilder.get(`halt-${f.properties?.vm as string}`);
      if (!img?.complete) continue;
      const p = m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
      const s = 32 * symbolGroesse(f.layer.id, z);
      g.drawImage(img, p.x - s / 2, p.y - s / 2, s, s);
    }
  }

  entfernen() {
    if (this.geplant) cancelAnimationFrame(this.geplant);
    this.map.off("render", this.planen); this.map.off("resize", this.planen);
    this.c.remove();
  }
}
