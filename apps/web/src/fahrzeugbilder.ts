/**
 * Fahrzeugbilder für die Karte und die Legende: Seitenansichten im eigenen Stil (keine Betreiberlogos/-designs).
 * Erkennbar an Silhouette + Farbe + kurzer Aufschrift. Bildfläche 120×60, weißer Rand für jede Kartenfarbe.
 */
import type { Verkehrsmittel } from "@radar/contracts";

export type FahrzeugTyp = "ice" | "ic" | "re" | "rb" | "s" | "u" | "tram" | "bus" | "sev" | "faehre" | "seilbahn" | "sonstig";

export const FAHRZEUG_NAME: Record<FahrzeugTyp, string> = {
  ice: "ICE (Hochgeschwindigkeit)", ic: "IC/EC und weiterer Fernverkehr", re: "Regional-Express (RE)", rb: "Regionalbahn (RB)",
  s: "S-Bahn", u: "U-Bahn", tram: "Straßenbahn", bus: "Bus", sev: "Ersatzbus (SEV)", faehre: "Fähre", seilbahn: "Seilbahn", sonstig: "Sonstiges",
};

/** Typ aus Verkehrsmittel und Linienname (Fahrplan). */
export function fahrzeugTyp(vm: Verkehrsmittel, linie: string): FahrzeugTyp {
  const l = linie.trim().toUpperCase();
  switch (vm) {
    case "fernzug": return /^ICE/.test(l) ? "ice" : "ic";
    case "regionalzug": return /^(RE|IRE|MEX|FEX)/.test(l) ? "re" : "rb";
    case "s_bahn": return "s";
    case "u_bahn": return "u";
    case "tram": return "tram";
    case "bus": return /^(SEV|EV\b|EV\d|BUS\s*(RE|RB|S)\d|(RE|RB|S)\d+\s*(SEV|EV|BUS)?$)|ERSATZ|\bSEV\b/.test(l) ? "sev" : "bus";
    case "faehre": return "faehre";
    case "seilbahn": return "seilbahn";
    default: return "sonstig";
  }
}

const RAND = `stroke="#ffffff" stroke-width="5" stroke-linejoin="round" paint-order="stroke"`;
const KONTUR = `stroke="#1f2937" stroke-width="1.6" stroke-linejoin="round"`;
const schatten = (x1: number, x2: number) => `<ellipse cx="${(x1 + x2) / 2}" cy="53" rx="${(x2 - x1) / 2}" ry="3" fill="#000" opacity=".18"/>`;
const rad = (x: number, y = 47, r = 3.4) => `<circle cx="${x}" cy="${y}" r="${r + 1.6}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${r}" fill="#1f2937"/>`;
/** Beim gespiegelten Bild (Fahrt nach Westen) wird jede Aufschrift um ihre eigene Achse zurückgespiegelt – lesbar. */
let gespiegelt = false;
const schrift = (x: number, y: number, t: string, farbe = "#fff", groesse = 10) =>
  `${gespiegelt ? `<g transform="matrix(-1 0 0 1 ${2 * x} 0)">` : "<g>"}<text x="${x}" y="${y}" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${groesse}" fill="${farbe}" text-anchor="middle">${t}</text></g>`;
const fensterreihe = (x0: number, x1: number, y: number, h: number, n: number, farbe = "#1e3a5f") => {
  const b = (x1 - x0 - (n - 1) * 2.5) / n;
  return Array.from({ length: n }, (_, i) => `<rect x="${(x0 + i * (b + 2.5)).toFixed(1)}" y="${y}" width="${b.toFixed(1)}" height="${h}" rx="1.5" fill="${farbe}"/>`).join("");
};
const strom = (x: number, y: number) => {
  const d = `M${x - 7} ${y} L${x} ${y - 8} L${x + 7} ${y} M${x - 9} ${y - 8} H${x + 9}`;
  return `<path d="${d}" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#1f2937" stroke-width="2" fill="none" stroke-linecap="round"/>`;
};

const ZEICHNUNG: Record<FahrzeugTyp, () => string> = {
  // ICE: lang, flach, spitze Nase rechts, weiß mit rotem Band
  ice: () => `${schatten(8, 112)}
    <path d="M8 44 V25 Q8 17 17 17 H84 Q101 17 111 33 Q115 40 110 44 Z" fill="#f8fafc" ${RAND}/>
    <path d="M8 44 V25 Q8 17 17 17 H84 Q101 17 111 33 Q115 40 110 44 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(32, 82, 22, 7, 5)}<path d="M88 21 Q99 22 105 31 H90 Z" fill="#1e3a5f"/>
    <rect x="8.8" y="35" width="101" height="3.4" fill="#e11d48"/>${schrift(20, 30, "ICE", "#e11d48", 9)}
    ${rad(20)}${rad(30)}${rad(86)}${rad(96)}`,
  // IC/EC: Lok-Front (stumpf, schräge Scheibe), weiß mit rotem Band
  ic: () => `${schatten(8, 112)}
    <path d="M8 44 V21 Q8 16 13 16 H101 Q106 16 108 21 L112 44 Z" fill="#f8fafc" ${RAND}/>
    <path d="M8 44 V21 Q8 16 13 16 H101 Q106 16 108 21 L112 44 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(28, 86, 21, 8, 6)}<path d="M94 20 H104 L106 30 H94 Z" fill="#1e3a5f"/><line x1="90" y1="17" x2="90" y2="43" stroke="#94a3b8" stroke-width="1"/>
    <rect x="8.8" y="34" width="102" height="3.4" fill="#e11d48"/>${schrift(18, 29, "IC", "#e11d48", 9)}
    ${rad(18)}${rad(28)}${rad(92)}${rad(102)}`,
  // RE: Doppelstockwagen, zwei Fensterreihen, dunkles Blaugrau mit gelben Türen
  re: () => `${schatten(10, 110)}
    <path d="M10 44 V14 Q10 8 17 8 H96 Q106 8 109 18 L110 44 Z" fill="#475569" ${RAND}/>
    <path d="M10 44 V14 Q10 8 17 8 H96 Q106 8 109 18 L110 44 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(30, 92, 12, 7, 6, "#cbd5e1")}${fensterreihe(30, 92, 26, 7, 6, "#cbd5e1")}<path d="M97 12 H104 L107 22 H97 Z" fill="#cbd5e1"/>
    <rect x="58" y="25" width="5" height="18" fill="#facc15"/>
    ${schrift(20, 30, "RE", "#fff", 10)}${rad(20)}${rad(30)}${rad(90)}${rad(100)}`,
  // RB: kurzer einstöckiger Triebwagen mit runder Front, helles Blaugrau
  rb: () => `${schatten(18, 104)}
    <path d="M18 44 V22 Q18 16 25 16 H90 Q101 16 104 27 L104 44 Z" fill="#94a3b8" ${RAND}/>
    <path d="M18 44 V22 Q18 16 25 16 H90 Q101 16 104 27 L104 44 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(38, 86, 21, 8, 4, "#1e3a5f")}<path d="M91 20 Q99 21 101 29 H91 Z" fill="#1e3a5f"/>
    <rect x="61" y="20" width="5" height="23" fill="#facc15"/>${schrift(29, 33, "RB", "#1f2937", 10)}${rad(28)}${rad(38)}${rad(84)}${rad(94)}`,
  // S-Bahn: grüner Triebzug mit Stromabnehmer und S-Scheibe
  s: () => `${schatten(8, 112)}${strom(60, 15)}
    <path d="M8 44 V23 Q8 16 15 16 H100 Q109 16 112 27 L112 44 Z" fill="#16a34a" ${RAND}/>
    <path d="M8 44 V23 Q8 16 15 16 H100 Q109 16 112 27 L112 44 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(30, 94, 21, 9, 6, "#dcfce7")}<path d="M100 20 Q107 21 109 29 H100 Z" fill="#dcfce7"/>
    <circle cx="19" cy="29" r="8" fill="#fff"/>${schrift(19, 33, "S", "#16a34a", 11)}
    ${rad(20)}${rad(30)}${rad(90)}${rad(100)}`,
  // U-Bahn: blauer, kurzer Zug, beide Enden rund, U-Schild
  u: () => `${schatten(12, 108)}
    <rect x="12" y="15" width="96" height="29" rx="9" fill="#2563eb" ${RAND}/><rect x="12" y="15" width="96" height="29" rx="9" fill="none" ${KONTUR}/>
    ${fensterreihe(36, 102, 20, 10, 5, "#dbeafe")}<rect x="16" y="21" width="15" height="15" rx="3" fill="#fff"/>${schrift(23.5, 33, "U", "#2563eb", 12)}
    ${rad(26)}${rad(36)}${rad(84)}${rad(94)}`,
  // Straßenbahn: orange, Niederflur, drei Glieder, Stromabnehmer
  tram: () => `${schatten(6, 114)}${strom(60, 18)}
    <path d="M6 45 V26 Q6 19 14 19 H106 Q114 19 114 26 V45 Z" fill="#ea580c" ${RAND}/>
    <path d="M6 45 V26 Q6 19 14 19 H106 Q114 19 114 26 V45 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(10, 38, 23, 11, 2, "#ffedd5")}${fensterreihe(46, 74, 23, 11, 2, "#ffedd5")}${fensterreihe(82, 110, 23, 11, 2, "#ffedd5")}
    <line x1="42" y1="19" x2="42" y2="45" stroke="#7c2d12" stroke-width="1.6"/><line x1="78" y1="19" x2="78" y2="45" stroke="#7c2d12" stroke-width="1.6"/>
    ${rad(22, 47, 3)}${rad(60, 47, 3)}${rad(98, 47, 3)}`,
  // Bus: lila, große Fenster, zwei große Räder
  bus: () => `${schatten(14, 106)}
    <path d="M14 43 V19 Q14 13 21 13 H97 Q104 13 105 20 L106 43 Z" fill="#9333ea" ${RAND}/>
    <path d="M14 43 V19 Q14 13 21 13 H97 Q104 13 105 20 L106 43 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(19, 92, 18, 12, 5, "#f3e8ff")}<path d="M96 18 H102 L103.5 33 H96 Z" fill="#f3e8ff"/>
    <rect x="14" y="36" width="92" height="2.5" fill="#6b21a8"/>${rad(32, 44, 5)}${rad(88, 44, 5)}`,
  // Ersatzbus (SEV): Busform, gelb-orange, deutliche Aufschrift
  sev: () => `${schatten(14, 106)}
    <path d="M14 43 V19 Q14 13 21 13 H97 Q104 13 105 20 L106 43 Z" fill="#f59e0b" ${RAND}/>
    <path d="M14 43 V19 Q14 13 21 13 H97 Q104 13 105 20 L106 43 Z" fill="none" ${KONTUR}/>
    ${fensterreihe(19, 92, 17, 9, 5, "#fff7ed")}<path d="M96 17 H102 L103.5 30 H96 Z" fill="#fff7ed"/>
    <rect x="40" y="29" width="40" height="11" rx="2.5" fill="#1f2937"/>${schrift(60, 38, "SEV", "#facc15", 9.5)}${rad(32, 44, 5)}${rad(88, 44, 5)}`,
  // Fähre: Rumpf, Aufbau, Wellen
  faehre: () => `<path d="M10 34 H110 L100 47 H20 Z" fill="#0891b2" ${RAND}/><path d="M10 34 H110 L100 47 H20 Z" fill="none" ${KONTUR}/>
    <rect x="32" y="20" width="52" height="14" rx="2" fill="#f8fafc" ${KONTUR}/>${fensterreihe(37, 79, 24, 5, 5)}<rect x="66" y="11" width="6" height="9" fill="#0891b2"/>
    <path d="M4 53 q6 -4 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" stroke="#fff" stroke-width="5.5" fill="none"/><path d="M4 53 q6 -4 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" stroke="#0891b2" stroke-width="2.5" fill="none"/>`,
  // Seilbahn: Kabine am Seil
  seilbahn: () => `<path d="M4 10 L116 18 M60 14 V22" stroke="#fff" stroke-width="5.5"/><path d="M4 10 L116 18 M60 14 V22" stroke="#1f2937" stroke-width="2.5"/>
    <rect x="38" y="22" width="44" height="26" rx="7" fill="#a16207" ${RAND}/><rect x="38" y="22" width="44" height="26" rx="7" fill="none" ${KONTUR}/>${fensterreihe(43, 77, 27, 10, 3, "#fef3c7")}`,
  sonstig: () => `<circle cx="60" cy="30" r="16" fill="#475569" ${RAND}/><circle cx="60" cy="30" r="6" fill="#fff"/>`,
};

export const ALLE_FAHRZEUGTYPEN = Object.keys(ZEICHNUNG) as FahrzeugTyp[];

/** SVG eines Fahrzeugs; breite = Pixelbreite (Höhe = halbe Breite). nachWesten = gespiegelt (Front links). */
export function fahrzeugSvg(typ: FahrzeugTyp, breite = 120, nachWesten = false): string {
  gespiegelt = nachWesten;
  const inhalt = ZEICHNUNG[typ]();
  gespiegelt = false;
  const g = nachWesten ? `<g transform="matrix(-1 0 0 1 120 0)">${inhalt}</g>` : inhalt;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${breite}" height="${breite / 2}" viewBox="0 0 120 60">${g}</svg>`;
}

/** Kartensymbol für Überwege entlang von Fußwegen (OSM highway=crossing / railway=crossing), 56×56 px. */
export function ueberwegSvg(art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"): string {
  const k = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 28 28"><circle cx="14" cy="14" r="12.5" fill="#fff" stroke="#1f2937" stroke-width="1.5"/>`;
  const innen = {
    ampel: `<rect x="10" y="5" width="8" height="18" rx="2.5" fill="#1f2937"/><circle cx="14" cy="9" r="2" fill="#ef4444"/><circle cx="14" cy="14" r="2" fill="#f59e0b"/><circle cx="14" cy="19" r="2" fill="#22c55e"/>`,
    zebra: `<g fill="#1f2937">${[7, 11, 15, 19].map((x) => `<rect x="${x}" y="7" width="2.4" height="14"/>`).join("")}</g>`,
    markiert: `<g fill="#475569">${[8, 13, 18].map((x) => `<rect x="${x}" y="8" width="2" height="12"/>`).join("")}</g>`,
    ungeregelt: `<path d="M6 14h16M14 6v16" stroke="#64748b" stroke-width="2.4" stroke-linecap="round"/>`,
    bahn: `<path d="M7 7l14 14M21 7L7 21" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>`,
  }[art];
  return `${k}${innen}</svg>`;
}
