/** Bild eines Kiez-Teils: Ausschnitt der eigenen Zeichnung, wie im Kiez – für Laden, Kiez-Inventar und Geschenke. */
import { useLayoutEffect, useRef } from "react";
import { WARE_NACH_ID, type Ware } from "./kiez.ts";

export function Vorschau({ svg, klasse = "kl-vorschau" }: { svg: string; klasse?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    try { const b = (el.firstElementChild as SVGGElement).getBBox(); const p = 4; if (b.width > 0) el.setAttribute("viewBox", `${b.x - p} ${b.y - p} ${b.width + 2 * p} ${b.height + 2 * p}`); } catch { /* jsdom */ }
  }, [svg]);
  return <svg ref={ref} viewBox="0 0 360 200" className={klasse} aria-hidden dangerouslySetInnerHTML={{ __html: `<g>${svg}</g>` }} />;
}

/** Zeichnung einer Ware; Ausbaustufen (Stand, Funkturm) zeigen das Teil in dieser Stufe. */
export function wareSvg(w: Ware): string {
  const stufe = w.id.startsWith("ausruestung.antenne.") ? Number(w.id.split(".").at(-1)) : 0;
  const basis = w.id.startsWith("kiez.stand.") ? WARE_NACH_ID.get("kiez.stand")! : stufe ? WARE_NACH_ID.get("kiez.funkturm")! : w;
  return basis.svg({ nacht: false, saisons: [], produktSymbol: "🍋", produktSymbole: ["🍋", "🥨", "☕"], hat: (id) => id === w.id || (w.id === "kiez.stand.3" && id === "kiez.stand.2"), turmStufe: stufe });
}

export function WareBild({ ware, klasse }: { ware: Ware; klasse?: string }) {
  return <Vorschau svg={wareSvg(ware)} klasse={klasse} />;
}
