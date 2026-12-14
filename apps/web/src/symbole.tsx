/**
 * Eigene Fahrzeug- und Bediensymbole (24×24). Platzhalter: {V} = Symbolfarbe, {H} = Aussparungen.
 * Dieselbe Quelle dient für React (Liste/Navigation) und als Kartenbild (MapLibre addImage).
 */
import type { Verkehrsmittel } from "@radar/contracts";

const ZUG = `<rect x="5" y="2.5" width="14" height="15" rx="3.5" fill="{V}"/><rect x="7" y="5" width="10" height="5" rx="1.2" fill="{H}"/>
<circle cx="8.6" cy="13.6" r="1.3" fill="{H}"/><circle cx="15.4" cy="13.6" r="1.3" fill="{H}"/><path d="M8.2 18.3 6.3 21.5h2.3l1.1-1.9h4.6l1.1 1.9h2.3l-1.9-3.2z" fill="{V}"/>`;

export const SYMBOL_PFADE: Record<Verkehrsmittel | "fuss", string> = {
  fernzug: `<path d="M12 2c3.9 0 7 2.6 7 6.5v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-6C5 4.6 8.1 2 12 2z" fill="{V}"/><path d="M7.2 8.6c.3-2.4 2.3-4 4.8-4s4.5 1.6 4.8 4z" fill="{H}"/>
<rect x="5" y="11.3" width="14" height="1.4" fill="{H}"/><circle cx="8.6" cy="14.9" r="1.1" fill="{H}"/><circle cx="15.4" cy="14.9" r="1.1" fill="{H}"/><path d="M8.2 18.3 6.3 21.5h2.3l1.1-1.9h4.6l1.1 1.9h2.3l-1.9-3.2z" fill="{V}"/>`,
  regionalzug: ZUG,
  s_bahn: `<circle cx="12" cy="12" r="10" fill="{V}"/><path d="M15.4 8.1c-.8-1-2.1-1.6-3.6-1.6-2.1 0-3.6 1.2-3.6 2.9 0 3.6 6.4 2.3 6.4 4.8 0 .9-.9 1.5-2.3 1.5-1.3 0-2.4-.5-3.1-1.4l-1.4 1.3c1 1.2 2.6 1.9 4.5 1.9 2.5 0 4.2-1.3 4.2-3.3 0-3.9-6.4-2.6-6.4-4.9 0-.7.7-1.2 1.8-1.2 1 0 1.8.4 2.4 1.1z" fill="{H}"/>`,
  u_bahn: `<rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="{V}"/><path d="M8 6.5h2.2v6.6c0 1.4.7 2.1 1.8 2.1s1.8-.7 1.8-2.1V6.5H16v6.7c0 2.6-1.5 4.1-4 4.1s-4-1.5-4-4.1z" fill="{H}"/>`,
  tram: `<path d="M9 2h6v1.6h-2.1v1.6h2.6a3 3 0 0 1 3 3v8.6a2.5 2.5 0 0 1-2.4 2.5l1.4 2.2h-2.2l-1.4-2.2h-3.8l-1.4 2.2H6.5l1.4-2.2a2.5 2.5 0 0 1-2.4-2.5V8.2a3 3 0 0 1 3-3h2.6V3.6H9z" fill="{V}"/>
<rect x="7.4" y="7.4" width="9.2" height="5.2" rx="1" fill="{H}"/><circle cx="9" cy="15.6" r="1.1" fill="{H}"/><circle cx="15" cy="15.6" r="1.1" fill="{H}"/>`,
  bus: `<rect x="4" y="2.5" width="16" height="15.5" rx="3" fill="{V}"/><rect x="6" y="5" width="12" height="6.4" rx="1.1" fill="{H}"/>
<circle cx="8.2" cy="14.6" r="1.3" fill="{H}"/><circle cx="15.8" cy="14.6" r="1.3" fill="{H}"/><rect x="6" y="17.5" width="3.2" height="3.8" rx="1.1" fill="{V}"/><rect x="14.8" y="17.5" width="3.2" height="3.8" rx="1.1" fill="{V}"/>`,
  faehre: `<path d="M3.5 14h17l-2.8 5H6.3z" fill="{V}"/><path d="M7 13V8.5h10V13z" fill="{V}"/><rect x="10.8" y="4.5" width="2.4" height="4" fill="{V}"/>
<rect x="8.6" y="9.8" width="2" height="1.8" fill="{H}"/><rect x="13.4" y="9.8" width="2" height="1.8" fill="{H}"/><path d="M2 21.6c1.7 0 1.7-.9 3.3-.9s1.7.9 3.4.9 1.7-.9 3.3-.9 1.7.9 3.4.9 1.7-.9 3.3-.9 1.6.9 3.3.9" stroke="{V}" stroke-width="1.4" fill="none"/>`,
  seilbahn: `<path d="M2 4.5 22 8" stroke="{V}" stroke-width="1.6"/><path d="M12 6v3" stroke="{V}" stroke-width="1.6"/><rect x="6.5" y="9" width="11" height="10" rx="2.5" fill="{V}"/><rect x="8.3" y="11" width="7.4" height="3.6" rx=".8" fill="{H}"/>`,
  sonstiges: `<circle cx="12" cy="12" r="9" fill="{V}"/><circle cx="12" cy="12" r="3" fill="{H}"/>`,
  fuss: `<circle cx="13.2" cy="3.8" r="2.1" fill="{V}"/><path d="M11 7.4 7.6 9.6v3.7h2v-2.6l1.3-.8-1.8 7.9L6.6 21.5h2.5l2.2-3.2.8-3.3 2.1 2.1v3.9h2.1v-5.2l-2.1-2.3.7-3 1.2 1.7h2.6v-2h-1.6l-1.9-2.6a2.1 2.1 0 0 0-2.4-.6z" fill="{V}"/>`,
};

/** Farben je Verkehrsmittel – kräftig, im Hell- und Dunkelmodus lesbar. */
export const VM_FARBE: Record<Verkehrsmittel | "fuss", string> = {
  fernzug: "#e11d48", regionalzug: "#64748b", s_bahn: "#16a34a", u_bahn: "#2563eb", tram: "#ea580c",
  bus: "#9333ea", faehre: "#0891b2", seilbahn: "#a16207", sonstiges: "#475569", fuss: "#475569",
};

function fuellen(pfad: string, v: string, h: string) {
  return pfad.replaceAll("{V}", v).replaceAll("{H}", h);
}

export function VmSymbol({ vm, groesse = 20, titel }: { vm: Verkehrsmittel | "fuss"; groesse?: number; titel?: string }) {
  return (
    <svg width={groesse} height={groesse} viewBox="0 0 24 24" role={titel ? "img" : undefined} aria-hidden={titel ? undefined : true} aria-label={titel}
      className="vm-symbol" dangerouslySetInnerHTML={{ __html: fuellen(SYMBOL_PFADE[vm], "currentColor", "var(--symbol-loch, #fff)") }} />
  );
}

/**
 * Kartenbild für Halte (Kreis) und Fahrzeuge (abgerundetes Quadrat) mit weißem Fahrzeugsymbol.
 * S-Bahn und U-Bahn zeigen stattdessen direkt das bekannte Schild: grüner Kreis mit S, blaues Quadrat mit U.
 */
export function kartenbildSvg(vm: Verkehrsmittel | "fuss", form: "kreis" | "fahrzeug", px = 64): string {
  const f = VM_FARBE[vm];
  const kopf = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 64 64">`;
  if (vm === "s_bahn" || vm === "u_bahn") {
    const rand = vm === "s_bahn"
      ? `<circle cx="32" cy="32" r="29" fill="#ffffff"/>`
      : `<rect x="3" y="3" width="58" height="58" rx="13" fill="#ffffff"/>`;
    // Symbol 24er-Raster (Schild füllt 2,5–21,5) auf 6–58 skalieren
    return `${kopf}${rand}<g transform="translate(-1.4 -1.4) scale(2.7)">${fuellen(SYMBOL_PFADE[vm], f, "#ffffff")}</g></svg>`;
  }
  const innen = fuellen(SYMBOL_PFADE[vm], "#ffffff", f);
  const grund = form === "kreis"
    ? `<circle cx="32" cy="32" r="27" fill="${f}" stroke="#ffffff" stroke-width="5"/>`
    : `<rect x="5" y="5" width="54" height="54" rx="16" fill="${f}" stroke="#ffffff" stroke-width="5"/>`;
  return `${kopf}${grund}<g transform="translate(16 16) scale(1.333)">${innen}</g></svg>`;
}

/** Einfache Bediensymbole (Linien, currentColor). */
const UI: Record<string, string> = {
  radar: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 18.5 5.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>`,
  route: `<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>`,
  info: `<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>`,
  standort: `<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>`,
  links: `<path d="M15 5l-7 7 7 7"/>`,
  rechts: `<path d="M9 5l7 7-7 7"/>`,
  tauschen: `<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>`,
  schliessen: `<path d="M6 6l12 12M18 6 6 18"/>`,
  ebenen: `<path d="M12 3 2 8l10 5 10-5z"/><path d="M2 13l10 5 10-5"/>`,
  suche: `<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>`,
  zahnrad: `<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.6"/>`,
  liste: `<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>`,
  ziel: `<path d="M4 4h16v16H4z" stroke-dasharray="2 2"/><path d="M8 12h8M12 8v8"/>`,
  strecke: `<path d="M4 18c4-1 3-8 8-8s4 7 8 6"/><circle cx="4" cy="18" r="1.8" fill="currentColor"/><circle cx="20" cy="16" r="1.8" fill="currentColor"/>`,
  glocke: `<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>`,
  hoch: `<path d="M6 15l6-6 6 6"/>`,
  runter: `<path d="M6 9l6 6 6-6"/>`,
  vergroessern: `<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>`,
  karte: `<path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>`,
  melden: `<path d="M4 10v4h3l7 4V6L7 10z"/><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5M20 7.5a7 7 0 0 1 0 9"/>`,
  person: `<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>`,
  schild: `<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>`,
  brief: `<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M4 7.5l8 6 8-6"/>`,
  verkleinern: `<path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"/>`,
};
export function UiSymbol({ name, groesse = 22 }: { name: keyof typeof UI | string; groesse?: number }) {
  return (
    <svg width={groesse} height={groesse} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden className="ui-symbol" dangerouslySetInnerHTML={{ __html: UI[name] ?? "" }} />
  );
}

/**
 * Drehpfeil: Kreisbogen über ~290° mit gefüllter Spitze – zeigt eindeutig eine Drehung.
 * richtung "rechts" = im Uhrzeigersinn (↻), "links" = gespiegelt (↺).
 */
export function DrehPfeil({ richtung, groesse = 26 }: { richtung: "links" | "rechts"; groesse?: number }) {
  return (
    <svg className={`dreh-pfeil dreh-${richtung}`} viewBox="0 0 24 24" width={groesse} height={groesse} aria-hidden="true">
      <g transform={richtung === "links" ? "matrix(-1 0 0 1 24 0)" : undefined}>
        <path d="M12 4.5 A7.5 7.5 0 1 1 4.95 9.43" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M6.4 5.4 L8.2 10.9 L2.6 9.6 Z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
