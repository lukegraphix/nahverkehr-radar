/**
 * Hüte (Punkt 7): das Haupt-Sammelobjekt der Figur – reine Optik, kein Spielvorteil.
 * - Laden-Hüte kosten Funken (besondere teurer), Saison-Hüte nur in ihrer Saison im Laden.
 * - Auszeichnungs-Hüte gibt es NIE im Laden, nur für erreichte Meilensteine (`preis: null`).
 * - Gezeichnet im Kiez-Stil (Kontur 1,2, zwei Töne) in Figur-Koordinaten (Kopf: Mitte 24/18, Radius 11, Scheitel y = 7);
 *   der Hut liegt in der Kopf-Gruppe und kippt mit.
 * - Erweiterbar: neuer Eintrag in HUETE (+ ggf. Meilenstein in MEILENSTEINE). Umhänge/Haustiere folgen derselben Struktur.
 */
import type { SaisonId } from "./wirtschaft.ts";
import { KOLLEKTIONEN } from "@radar/contracts";
import { KOLLEKTION_HUETE } from "./kollektionTeile.ts";
import { SCHNITTE } from "./schnitte.ts";
import { FIETE_SVG, LINIENMUETZE_SVG, LINIENUMHANG_SVG, type KofiStufe } from "./kofi-extras.ts";

export type Seltenheit = "normal" | "selten" | "episch" | "legendaer";
export const SELTENHEIT: Record<Seltenheit, { name: string; farbe: string }> = {
  normal: { name: "Normal", farbe: "#64748b" }, selten: { name: "Selten", farbe: "#2563eb" },
  episch: { name: "Episch", farbe: "#9333ea" }, legendaer: { name: "Legendär", farbe: "#d97706" },
};

/** Ausstattung der Figur: Hüte, Umhänge, Begleiter – alles reine Optik, gleiche Laden-/Auszeichnungsregeln. */
export type AusstattungsArt = "hut" | "kleidung" | "umhang" | "begleiter";
export interface Hut {
  id: string; name: string; seltenheit: Seltenheit;
  /** Funken im Laden; null = nur als Auszeichnung */
  preis: number | null;
  saison?: SaisonId;
  /** Meilenstein, der den Hut freischaltet */
  meilenstein?: string;
  /** Ko-fi-Dankeschön ab dieser Stufe (Freischaltung über das Konto) */
  kofi?: KofiStufe;
  /** Kiezkollektion, deren Etappe das Teil freischaltet (Freischaltung über das Konto) */
  kollektion?: string;
  svg: string;
  svgHinten?: string;
}

const K = `stroke="#1f2937" stroke-width="1.2" stroke-linejoin="round"`;
const d = (hex: string, f = 0.8) => {
  const n = parseInt(hex.slice(1), 16);
  const k = (s: number) => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, "0");
  return `#${k(16)}${k(8)}${k(0)}`;
};
/** Schirmmütze-Grundform (Schaffner, Lokführer, Kapitän …) */
const schirm = (krone: string, band: string, schirmF: string, abzeichen: string) =>
  `<path d="M13.5 12 Q13 3 24 2.5 Q35 3 34.5 12 Z" fill="${krone}" ${K}/><path d="M27 3.5 Q34 4 34.5 12 L29 12 Z" fill="${d(krone)}"/><path d="M13.5 12 Q13 3 24 2.5 Q35 3 34.5 12 Z" fill="none" ${K}/>
   <rect x="13.2" y="9.5" width="21.6" height="3.4" fill="${band}" ${K}/><path d="M12 12.6 Q24 13.4 36 12.6 Q30 15.5 24 15.6 Q18 15.5 12 12.6 Z" fill="${schirmF}" ${K}/><g class="hv">${abzeichen}</g>`;

/** Rückansicht der Schirmmützen: Krone und durchgehendes Band, der Schirm liegt vorne und ist verdeckt. */
const schirmHinten = (krone: string, band: string) =>
  `<path d="M13.5 12 Q13 3 24 2.5 Q35 3 34.5 12 Z" fill="${krone}" ${K}/><rect x="13.2" y="9.5" width="21.6" height="3.4" fill="${band}" ${K}/>`;
const COWBOY_RUECKEN = `<path d="M17 9 Q16.5 -2 21 -1 Q24 1 27 -1 Q31.5 -2 31 9 Z" fill="#a16207" ${K}/><path d="M17.5 6.5 H30.5" stroke="#451a03" stroke-width="2"/><path d="M7 7 Q12 12 24 11.5 Q36 12 41 7 Q38 13.5 24 13.6 Q10 13.5 7 7 Z" fill="#854d0e" ${K}/>`;

export const HUETE: Hut[] = [
  // ---- Laden ----
  { id: "hut.partyhut", name: "Partyhut", seltenheit: "normal", preis: 80,
    svg: `<path d="M16.5 9.5 L25 -9 L31.5 9.5 Q24 12 16.5 9.5 Z" fill="#ec4899" ${K}/><path d="M19 4 L28.5 2.5 M21 -1 L27 -2.2 M18 7.5 L30 6.5" stroke="#facc15" stroke-width="1.6"/><circle cx="25" cy="-9.5" r="2.4" fill="#facc15" ${K}/>` },
  { id: "hut.ringel", name: "Ringelmütze", seltenheit: "normal", preis: 100,
    svg: `<path d="M12.6 15 Q13 3 24 3 Q35 3 35.4 15 Z" fill="#16a34a" ${K}/><path d="M13.2 10 H34.8 M13 13 H35" stroke="#fde047" stroke-width="1.8"/><path d="M12.6 15 Q13 3 24 3 Q35 3 35.4 15 Z" fill="none" ${K}/><rect x="12" y="13.5" width="24" height="3.2" rx="1.5" fill="#15803d" ${K}/><circle cx="24" cy="2" r="3" fill="#fde047" ${K}/>` },
  { id: "hut.baske", name: "Baskenmütze", seltenheit: "normal", preis: 120,
    svg: `<path d="M11 10 Q12 1.5 25 2.5 Q37 4 36 10.5 Q24 14 11 10 Z" fill="#b91c1c" ${K}/><path d="M28 3.5 Q36 5 36 10.5 Q31 12 29 12 Z" fill="${d("#b91c1c")}"/><path d="M11 10 Q12 1.5 25 2.5 Q37 4 36 10.5 Q24 14 11 10 Z" fill="none" ${K}/><path d="M25 2.5 v-2.5" stroke="#1f2937" stroke-width="1.6"/>` },
  { id: "hut.zylinder", name: "Zylinder", seltenheit: "selten", preis: 180,
    svg: `<rect x="16" y="-8" width="16" height="17" rx="1.5" fill="#1f2937" ${K}/><rect x="26.5" y="-8" width="5.5" height="17" fill="#374151"/><rect x="16" y="4" width="16" height="3" fill="#dc2626"/><ellipse cx="24" cy="9.5" rx="13" ry="2.6" fill="#111827" ${K}/>` },
  { id: "hut.cowboy", name: "Cowboyhut", seltenheit: "selten", preis: 200,
    svg: `<path d="M7 7 Q13 10.1 17 8.8 Q24 7.65 31 8.8 Q35 10.1 41 7 Q36 12.35 24 12.55 Q12 12.35 7 7Z" fill="#94601d"/>${COWBOY_RUECKEN}`,
    svgHinten: COWBOY_RUECKEN },
  { id: "hut.schaffner", name: "Schaffnermütze", seltenheit: "episch", preis: 280,
    svgHinten: schirmHinten("#1e3a8a", "#dc2626"), svg: schirm("#1e3a8a", "#dc2626", "#111827", `<circle cx="24" cy="7" r="2.3" fill="#fbbf24" ${K}/>`) },
  { id: "hut.kapitaen", name: "Kapitänsmütze", seltenheit: "episch", preis: 300,
    svgHinten: schirmHinten("#ffffff", "#111827"), svg: schirm("#ffffff", "#111827", "#111827", `<path d="M24 4.5 v4.5 M22 6 h4 M21.5 8.2 q2.5 2 5 0" stroke="#fbbf24" stroke-width="1.1" fill="none"/>`) },
  // ---- Saison (nur in der Saison im Laden) ----
  { id: "hut.weihnachtsmuetze", name: "Weihnachtsmütze", seltenheit: "selten", preis: 120, saison: "weihnachten",
    svg: `<path d="M13 12 Q14 0 25 -1 Q35 -1 38 9 Q36 6 34 5 Q35 9 35 12 Z" fill="#dc2626" ${K}/><path d="M29 0 Q35 1 38 9 Q35 5 33 5 Z" fill="${d("#dc2626")}"/><rect x="12" y="10.5" width="24" height="4.2" rx="2.1" fill="#fff" ${K}/><circle cx="38" cy="10" r="2.8" fill="#fff" ${K}/>` },
  { id: "hut.geweih", name: "Rentiergeweih", seltenheit: "selten", preis: 150, saison: "weihnachten",
    svg: `<path d="M13 11 Q24 2 35 11" fill="none" stroke="#1f2937" stroke-width="2.6"/><path d="M13 11 Q24 2 35 11" fill="none" stroke="#dc2626" stroke-width="1.4"/><g fill="none" stroke="#92400e" stroke-width="2.2" stroke-linecap="round"><path d="M17 7 Q14 1 10 -1 M14.5 3 L11 4 M15.5 1.5 L16 -2"/><path d="M31 7 Q34 1 38 -1 M33.5 3 L37 4 M32.5 1.5 L32 -2"/></g>` },
  { id: "hut.hexenhut", name: "Hexenhut", seltenheit: "selten", preis: 150, saison: "halloween",
    svg: `<path d="M17.5 9 L25 -12 Q27 -10 30 -9 Q27 -7 28.5 -3 L31 9 Z" fill="#4c1d95" ${K}/><rect x="17.5" y="5" width="13.5" height="3" fill="#f97316"/><ellipse cx="24" cy="10" rx="14.5" ry="2.8" fill="#3b0764" ${K}/>` },
  { id: "hut.kuerbis", name: "Kürbishut", seltenheit: "selten", preis: 160, saison: "halloween",
    svg: `<ellipse cx="24" cy="5" rx="10" ry="7.5" fill="#f97316" ${K}/><path d="M20 -1 Q19 5 20 11 M28 -1 Q29 5 28 11" stroke="#c2410c" stroke-width="1"/><path d="M24 -2.5 v-3.5" stroke="#15803d" stroke-width="2.2" stroke-linecap="round"/><path class="hv" d="M19.5 4 l2 -2 l2 2 Z M24.5 4 l2 -2 l2 2 Z" fill="#fde047"/>` },
  { id: "hut.hasenohren", name: "Hasenohren", seltenheit: "selten", preis: 120, saison: "ostern",
    svg: `<path d="M13 11 Q24 2 35 11" fill="none" stroke="#1f2937" stroke-width="2.6"/><path d="M13 11 Q24 2 35 11" fill="none" stroke="#f9a8d4" stroke-width="1.4"/><path d="M18 6 Q14 -10 18 -12 Q22 -10 21 5 Z" fill="#f5f5f4" ${K}/><path d="M18.4 3 Q16.5 -7 18.4 -9 Q20 -7 19.6 3 Z" fill="#f9a8d4"/><path d="M27 5 Q26 -10 30 -12 Q34 -10 30 6 Z" fill="#f5f5f4" ${K}/><path d="M28.4 3 Q28 -7 29.8 -9 Q31.4 -7 29.6 3 Z" fill="#f9a8d4"/>` },
  { id: "hut.strohhut", name: "Strohhut", seltenheit: "normal", preis: 120, saison: "sommer",
    svg: `<path d="M17 9.5 Q17 0.5 24 0.5 Q31 0.5 31 9.5 Z" fill="#fde68a" ${K}/><rect x="17" y="5.5" width="14" height="3" fill="#ef4444"/><ellipse cx="24" cy="10" rx="17" ry="3" fill="#fcd34d" ${K}/>` },
  // ---- Nur als Auszeichnung (nie im Laden) ----
  { id: "hut.lokfuehrer", name: "Lokführermütze", seltenheit: "selten", preis: null, meilenstein: "fahrten50",
    svgHinten: `<path d="M13 12.5 Q12.5 2 24 2 Q35.5 2 35 12.5 Z" fill="#60a5fa" ${K}/><path d="M16 4 V12 M20 2.6 V12 M24 2.2 V12 M28 2.6 V12 M32 4 V12" stroke="#fff" stroke-width="1"/><path d="M13 12.5 Q12.5 2 24 2 Q35.5 2 35 12.5 Z" fill="none" ${K}/><rect x="12.8" y="10.6" width="22.4" height="2.4" rx=".8" fill="#1e3a8a" ${K}/>`,
    svg: `<path d="M13 12.5 Q12.5 2 24 2 Q35.5 2 35 12.5 Z" fill="#60a5fa" ${K}/><path d="M16 4 V12 M20 2.6 V12 M24 2.2 V12 M28 2.6 V12 M32 4 V12" stroke="#fff" stroke-width="1"/><path d="M13 12.5 Q12.5 2 24 2 Q35.5 2 35 12.5 Z" fill="none" ${K}/><path d="M12 12.4 Q24 13.3 36 12.4 Q30 15 24 15 Q18 15 12 12.4 Z" fill="#1e3a8a" ${K}/>` },
  { id: "hut.goldschaffner", name: "Goldene Schaffnermütze", seltenheit: "legendaer", preis: null, meilenstein: "linien100",
    svgHinten: schirmHinten("#f59e0b", "#7c2d12"), svg: schirm("#f59e0b", "#7c2d12", "#78350f", `<circle cx="24" cy="7" r="2.4" fill="#fff7ed" ${K}/><path d="M22.8 7 h2.4" stroke="#b45309" stroke-width="1"/>`) },
  { id: "hut.entdecker", name: "Entdeckerhut", seltenheit: "episch", preis: null, meilenstein: "stationen100",
    svg: `<path d="M15 10 Q15 -1 24 -1 Q33 -1 33 10 Z" fill="#d6b98c" ${K}/><path d="M28 0 Q33 2 33 10 L29 10 Z" fill="${d("#d6b98c")}"/><rect x="15" y="6" width="18" height="2.6" fill="#78350f"/><ellipse cx="24" cy="10.4" rx="15" ry="2.8" fill="#c8a873" ${K}/>` },
  { id: "hut.krone", name: "Krone", seltenheit: "legendaer", preis: null, meilenstein: "serie30",
    svg: `<path d="M14.5 11 L14 0 L19 5 L24 -3 L29 5 L34 0 L33.5 11 Z" fill="#fbbf24" ${K}/><path d="M28 3 L29 5 L34 0 L33.5 11 L29 11 Z" fill="${d("#fbbf24")}"/><rect x="14.3" y="8.5" width="19.4" height="3" fill="#f59e0b" ${K}/><circle cx="19" cy="10" r="1.2" fill="#dc2626"/><circle cx="24" cy="10" r="1.2" fill="#2563eb"/><circle cx="29" cy="10" r="1.2" fill="#16a34a"/>` },
  { id: "hut.lorbeer", name: "Lorbeerkranz", seltenheit: "episch", preis: null, meilenstein: "ziele10",
    svg: `<path d="M13 12 Q24 2 35 12" fill="none" stroke="#166534" stroke-width="1.6"/>${[[14.5, 9.5, -40], [17.5, 6.5, -25], [21, 4.8, -10], [27, 4.8, 10], [30.5, 6.5, 25], [33.5, 9.5, 40]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="3" transform="rotate(${r} ${x} ${y})" fill="#22c55e" ${K}/>`).join("")}` },
  { id: "hut.signal", name: "Signalkappe", seltenheit: "episch", preis: null, meilenstein: "checkins50",
    svg: `<path d="M13.5 12.5 Q13 3 24 3 Q35 3 34.5 12.5 Z" fill="#f97316" ${K}/><path d="M13.6 9 H34.4" stroke="#e5e7eb" stroke-width="2"/><path d="M13.5 12.5 Q13 3 24 3 Q35 3 34.5 12.5 Z" fill="none" ${K}/><path d="M30 12 Q38 11.5 40 14 Q35 15 30 14 Z" fill="${d("#f97316")}" ${K}/>` },
  { id: "hut.schlafmuetze", name: "Frühaufsteher-Schlafmütze", seltenheit: "selten", preis: null, meilenstein: "frueh",
    svg: `<path d="M13 12 Q13 2 24 1.5 Q33 1 40 8 Q41 13 38 16 Q37 9 34 7 Q35 9 35 12 Z" fill="#3b82f6" ${K}/><circle cx="38" cy="17" r="2.6" fill="#fde047" ${K}/><path d="M20 6 l.8 1.6 l1.6 .3 l-1.2 1.1 l.3 1.7 l-1.5 -.8 l-1.5 .8 l.3 -1.7 l-1.2 -1.1 l1.6 -.3 Z" fill="#fde047"/><rect x="12" y="10.5" width="24" height="3.5" rx="1.7" fill="#fff" ${K}/>` },
  { id: "hut.nachteule", name: "Nachteulen-Mütze", seltenheit: "selten", preis: null, meilenstein: "nacht",
    svg: `<path d="M12.6 14 Q13 3 24 3 Q35 3 35.4 14 Z" fill="#312e81" ${K}/><path d="M15 6 L14 0 L18.5 4 Z M33 6 L34 0 L29.5 4 Z" fill="#312e81" ${K}/><g class="hv"><circle cx="20.5" cy="8" r="2.4" fill="#fde047" ${K}/><circle cx="27.5" cy="8" r="2.4" fill="#fde047" ${K}/><circle cx="20.5" cy="8" r=".9" fill="#1f2937"/><circle cx="27.5" cy="8" r=".9" fill="#1f2937"/><path d="M23 10.5 l1 1.5 l1 -1.5 Z" fill="#f97316"/></g>` },
  // Reisebuddys – Fischerhut mit zwei Anstecknadeln (Bahn + Herz-Händedruck)
  { id: "hut.reisebuddy", name: "Reisebuddy-Hut", seltenheit: "episch", preis: null, meilenstein: "reisebuddys",
    svg: `<path d="M16 9.5 Q16.5 0 24 0 Q31.5 0 32 9.5 Z" fill="#0d9488" ${K}/><path d="M11 11.5 Q24 6 37 11.5 Q24 14.5 11 11.5 Z" fill="#0f766e" ${K}/><rect x="16.2" y="6" width="15.6" height="2.4" fill="#fbbf24"/><circle cx="20" cy="3.6" r="1.9" fill="#f8fafc" ${K}/><path d="M18.9 3.6 h2.2 M20 2.5 v2.2" stroke="#0369a1" stroke-width=".8"/><circle cx="27.6" cy="3.4" r="1.9" fill="#fef2f2" ${K}/><path d="M27.6 4.6 l-1.1 -1.1 a.6 .6 0 0 1 1.1 -.7 a.6 .6 0 0 1 1.1 .7 Z" fill="#e11d48"/>` },
];

// ---- Umhänge (hinter dem Körper, Schultern bei y 31) ----
const umhang = (f: string, innen: string, extra = "") => `<path d="M15 31 Q24 28.5 33 31 L39 54 Q24 57.5 9 54 Z" fill="${f}" ${K}/><path d="M29 30.2 Q31.5 30.6 33 31 L39 54 Q35 55.6 31 56 Z" fill="${d(f)}"/><path d="M15 31 Q24 28.5 33 31 L39 54 Q24 57.5 9 54 Z" fill="none" ${K}/><path d="M10.5 52 Q24 55.5 37.5 52" stroke="${innen}" stroke-width="1.4" fill="none"/>${extra}`;
export const UMHAENGE: Hut[] = [
  { id: "umhang.rot", name: "Roter Umhang", seltenheit: "normal", preis: 150, svg: umhang("#dc2626", "#fbbf24") },
  { id: "umhang.regenbogen", name: "Regenbogen-Umhang", seltenheit: "selten", preis: 200,
    svg: `<defs><linearGradient id="fu-regenbogen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e40303"/><stop offset=".2" stop-color="#ff8c00"/><stop offset=".4" stop-color="#ffed00"/><stop offset=".6" stop-color="#008026"/><stop offset=".8" stop-color="#004dff"/><stop offset="1" stop-color="#750787"/></linearGradient>
      <linearGradient id="fu-glanz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <clipPath id="fu-form"><path d="M15 31 Q24 28.5 33 31 L39 54 Q24 57.5 9 54 Z"/></clipPath></defs>
      <path d="M15 31 Q24 28.5 33 31 L39 54 Q24 57.5 9 54 Z" fill="url(#fu-regenbogen)" opacity=".82" ${K}/>
      <g clip-path="url(#fu-form)"><rect class="f-glanz" x="-6" y="26" width="9" height="34" fill="url(#fu-glanz)" transform="skewX(-18)"/></g>` },
  { id: "umhang.sterne", name: "Sternenhimmel-Umhang", seltenheit: "episch", preis: 260,
    svg: umhang("#1e1b4b", "#a5b4fc", [[13, 45], [20, 50], [33, 47], [36, 52], [27, 53], [18, 40], [30, 41], [24, 46]].map(([x, y], i) => `<path class="f-funkeln" style="animation-delay:${(i * 0.45).toFixed(2)}s" d="M${x} ${y! - 1.6} l.5 1.1 l1.1 .5 l-1.1 .5 l-.5 1.1 l-.5 -1.1 l-1.1 -.5 l1.1 -.5 Z" fill="${i % 3 ? "#fde047" : "#e0e7ff"}"/>`).join("")) },
  { id: "umhang.obsidian", name: "Obsidian-Umhang", seltenheit: "legendaer", preis: 480,
    svg: `<defs><radialGradient id="fu-loch" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#000"/><stop offset=".25" stop-color="#1e0b3a"/><stop offset=".55" stop-color="#3b0764"/><stop offset="1" stop-color="#0a0a0a"/></radialGradient></defs>
      <path d="M15 31 Q24 28.5 33 31 L39 54 Q24 57.5 9 54 Z" fill="url(#fu-loch)" ${K}/>
      <g class="f-strudel"><path d="M24 45 m-7 0 a7 5 0 1 1 14 0 a5 3.5 0 1 1 -10 0 a3 2 0 1 1 6 0" fill="none" stroke="#a855f7" stroke-width=".8" opacity=".75"/><circle cx="24" cy="45" r="1.8" fill="#000" stroke="#c084fc" stroke-width=".5"/></g>
      ${[[14, 38], [34, 40], [20, 52], [31, 51], [12, 48]].map(([x, y], i) => `<circle class="f-funkeln" style="animation-delay:${(i * 0.5).toFixed(1)}s" cx="${x}" cy="${y}" r=".8" fill="#e9d5ff"/>`).join("")}
      <path d="M10.5 52 Q24 55.5 37.5 52" stroke="#7c3aed" stroke-width="1.2" fill="none"/>` },
  { id: "umhang.vampir", name: "Vampir-Umhang", seltenheit: "selten", preis: 180, saison: "halloween",
    svg: `${umhang("#111827", "#b91c1c")}<path d="M15 31 L11 22 L18 29 Z M33 31 L37 22 L30 29 Z" fill="#b91c1c" ${K}/>` },
  { id: "umhang.gold", name: "Goldener Sammler-Umhang", seltenheit: "legendaer", preis: null, meilenstein: "sammler20", svg: umhang("#f59e0b", "#fff7ed") },
];

// ---- Begleiter (sitzen rechts neben der Figur, Boden y ≈ 59) ----
export const BEGLEITER: Hut[] = [
  { id: "begleiter.spatz", name: "Spatz", seltenheit: "normal", preis: 80,
    svg: `<ellipse cx="42" cy="55.5" rx="4" ry="3.2" fill="#a16207" ${K}/><circle cx="45" cy="52.5" r="2.4" fill="#a16207" ${K}/><path d="M47.2 52.4 l1.6 .4 l-1.6 .5 Z" fill="#f59e0b"/><circle cx="45.6" cy="52" r=".55" fill="#1f2937"/><path d="M38.5 54.5 l-2.6 -1.4 l.4 2.4 Z" fill="#78350f"/><path d="M41.5 58.6 v1.4 M43.5 58.6 v1.4" stroke="#f59e0b" stroke-width=".9"/>` },
  { id: "begleiter.katze", name: "Katze", seltenheit: "selten", preis: 200,
    svg: `<path d="M38 59.5 Q37 52 41.5 51 Q46 52 45.5 59.5 Z" fill="#9ca3af" ${K}/><circle cx="41.7" cy="49" r="3.4" fill="#9ca3af" ${K}/><path d="M39 47 l.4 -3 l2 2 Z M44.4 47 l-.4 -3 l-2 2 Z" fill="#9ca3af" ${K}/><circle cx="40.5" cy="48.8" r=".6" fill="#1f2937"/><circle cx="42.9" cy="48.8" r=".6" fill="#1f2937"/><path d="M45.5 58 q4 -1 3 -6" stroke="#6b7280" stroke-width="1.6" fill="none" stroke-linecap="round" class="f-schwanz"/>` },
  { id: "begleiter.hund", name: "Hund", seltenheit: "selten", preis: 220,
    svg: `<path d="M37.5 59.5 Q37 51.5 42 51 Q47 51.5 46.5 59.5 Z" fill="#b45309" ${K}/><circle cx="42" cy="48.6" r="3.6" fill="#b45309" ${K}/><path d="M38.6 47 q-1.6 2.6 .2 4.4 M45.4 47 q1.6 2.6 -.2 4.4" stroke="#78350f" stroke-width="2.2" stroke-linecap="round" fill="none"/><ellipse cx="42" cy="50" rx="1.6" ry="1.1" fill="#fde68a"/><circle cx="42" cy="49.3" r=".7" fill="#1f2937"/><circle cx="40.6" cy="47.6" r=".55" fill="#1f2937"/><circle cx="43.4" cy="47.6" r=".55" fill="#1f2937"/><path d="M46.5 57 q3 -2 2 -5" stroke="#b45309" stroke-width="1.8" fill="none" stroke-linecap="round" class="f-schwanz"/>` },
  { id: "begleiter.dackel", name: "Bahnhofsdackel", seltenheit: "legendaer", preis: null, meilenstein: "fahrten100",
    // Langhaardackel: steht auf vier Pfoten; ab und zu Kunststück auf den Hinterpfoten mit drei Jonglierbällen
    svg: (() => {
      const fell = "#9a3412", dunkel = "#7c2d12", hell = "#c2410c";
      return `<g class="f-dackel"><g class="f-dackel-normal">
      <path class="f-schwanz" d="M34 52.5 q-3.4 -1.2 -4 -5 q1.8 1.6 3 1.1 q-1.4 -2.4 -.2 -4.4 q1.2 2.6 3.2 3.4 Z" fill="${hell}" ${K}/>
      <path d="M33.8 53 Q34 50.2 38 50.2 H44.6 Q47.6 50.2 47.6 53 V55.6 q-1.15 1.5 -2.3 0 q-1.15 1.5 -2.3 0 q-1.15 1.5 -2.3 0 q-1.15 1.5 -2.3 0 q-1.15 1.5 -2.3 0 q-1.15 1.5 -2.3 0 Q33.6 55.6 33.8 53 Z" fill="${fell}" ${K}/>
      <path d="M36 51.6 Q40.5 50.6 45.5 51.4" stroke="${hell}" stroke-width="1" fill="none" stroke-linecap="round" opacity=".8"/>
      <g fill="${dunkel}" ${K}><rect x="35" y="55.4" width="2.2" height="4.4" rx="1"/><rect x="38" y="55.4" width="2.2" height="4.4" rx="1"/><rect x="42.2" y="55.4" width="2.2" height="4.4" rx="1"/><rect x="45" y="55.4" width="2.2" height="4.4" rx="1"/></g>
      <path d="M46.6 50.8 Q48.6 52.4 50.4 50.6" stroke="#fbbf24" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="48.6" cy="53" r="1" fill="#60a5fa" stroke="#1f2937" stroke-width=".5"/>
      <circle cx="48.6" cy="47.8" r="3.5" fill="${fell}" ${K}/>
      <ellipse cx="51.9" cy="49" rx="2.5" ry="1.65" fill="${hell}" ${K}/><circle cx="54.1" cy="48.6" r=".95" fill="#1f2937"/>
      <circle cx="49.5" cy="46.8" r=".85" fill="#1f2937"/><circle cx="49.8" cy="46.5" r=".3" fill="#fff"/>
      <path d="M46.6 45.8 Q44 46.6 44.6 50.4 q.6 1.4 1.6 .4 q.6 1.2 1.6 .2 Q48.2 48.4 46.6 45.8 Z" fill="${dunkel}" ${K}/>
      </g>
      <g class="f-dackel-trick">
      <path d="M38.5 58.5 q-3.6 .4 -4.6 -3 q1.8 .8 2.8 .1" fill="${hell}" ${K}/>
      <path d="M38.6 59.6 Q37 52 40 46.8 Q42.4 44.4 44.8 46.8 Q47.6 52 46 59.6 q-1.2 1 -2.2 0 q-1 1 -2.2 0 q-1 1 -2.2 0 Q38.8 60.4 38.6 59.6 Z" fill="${fell}" ${K}/>
      <path d="M40.8 50 Q42.4 48.6 44 50" stroke="${hell}" stroke-width="1" fill="none"/>
      <g fill="${dunkel}" ${K}><rect x="39.4" y="58" width="2.4" height="2.4" rx="1"/><rect x="43" y="58" width="2.4" height="2.4" rx="1"/><rect x="38.6" y="47.6" width="2" height="4.6" rx="1" transform="rotate(-35 39.6 49.9)"/><rect x="44.6" y="47.6" width="2" height="4.6" rx="1" transform="rotate(35 45.6 49.9)"/></g>
      <path d="M40.2 45.6 Q42.4 47.4 44.6 45.6" stroke="#fbbf24" stroke-width="2.1" fill="none" stroke-linecap="round"/><circle cx="42.4" cy="47.6" r=".95" fill="#60a5fa" stroke="#1f2937" stroke-width=".5"/>
      <circle cx="42.4" cy="42" r="3.4" fill="${fell}" ${K}/><ellipse cx="45.2" cy="43" rx="2.2" ry="1.5" fill="${hell}" ${K}/><circle cx="47.1" cy="42.6" r=".85" fill="#1f2937"/>
      <circle cx="43.2" cy="41" r=".8" fill="#1f2937"/><path d="M40.6 40 Q38.2 40.8 38.8 44.4 q.6 1.2 1.5 .3 q.6 1.1 1.4 .1 Q42 42.4 40.6 40 Z" fill="${dunkel}" ${K}/>
      </g>
      <g class="f-jongl"><circle class="f-jb f-jb1" cx="42.4" cy="34" r="1.25" fill="#ef4444" stroke="#1f2937" stroke-width=".4"/><circle class="f-jb f-jb2" cx="42.4" cy="34" r="1.25" fill="#facc15" stroke="#1f2937" stroke-width=".4"/><circle class="f-jb f-jb3" cx="42.4" cy="34" r="1.25" fill="#22c55e" stroke="#1f2937" stroke-width=".4"/></g>
      <path class="f-funkeln" d="M38 46 l.5 1 l1 .5 l-1 .5 l-.5 1 l-.5 -1 l-1 -.5 l1 -.5 Z" fill="#fde047"/><path class="f-funkeln" style="animation-delay:.8s" d="M54 42 l.4 .8 l.8 .4 l-.8 .4 l-.4 .8 l-.4 -.8 l-.8 -.4 l.8 -.4 Z" fill="#fde047"/>
      </g>`;
    })() },
  // Partner – Herzballon (30 Tage verbunden)
  { id: "begleiter.herzballon", name: "Herzballon", seltenheit: "episch", preis: null, meilenstein: "partner30",
    svg: `<path d="M40 58 Q42.5 48 41.5 40.5" stroke="#6b7280" stroke-width=".7" fill="none"/><g class="f-ballon"><path d="M41.5 40.5 C35 35.5 34.5 29 38.4 27.8 C40.2 27.3 41.2 28.6 41.5 29.6 C41.8 28.6 42.8 27.3 44.6 27.8 C48.5 29 48 35.5 41.5 40.5 Z" fill="#f43f5e" ${K}/><path d="M38.2 30.4 Q38.8 29 40 29.2" stroke="#fff" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".8"/><path d="M40.8 40.6 l.7 1.2 l.7 -1.2 Z" fill="#be123c"/></g>` },
];
/** Kollektion je Teil (aus dem gemeinsamen Modell). */
const KOLLEKTION_VON: Record<string, string> = Object.fromEntries(KOLLEKTIONEN.flatMap((k) => k.etappen.flatMap((e) => e.teile.map((t) => [t, k.id]))));
/** Kleidung über dem Oberteil: Rumpf in der Vorderansicht, Ärmel in den bewegten Armgruppen. */
export const KLEIDUNG: Hut[] = [];
export const AUSSTATTUNG: Record<AusstattungsArt, Hut[]> = { hut: HUETE, kleidung: KLEIDUNG, umhang: UMHAENGE, begleiter: BEGLEITER };
// Ko-fi-Extras der Kiezkollektion (nur Freischaltung über das Konto)
HUETE.push({ id: "hut.linienmuetze", name: "Linienmütze", seltenheit: "episch", preis: null, kofi: "fruehschicht", svg: LINIENMUETZE_SVG });
// Schnitte der Kiezkollektionen (Weichenjacke auch Ko-fi-Dankeschön): Vorschau = Rumpf vorne in Standardfarben
for (const s of SCHNITTE) KLEIDUNG.push({ id: s.id, name: s.name, seltenheit: "episch", preis: null, kollektion: KOLLEKTION_VON[s.id],
  ...(s.id === "oberteil.weichenjacke" ? { kofi: "fruehschicht" as const } : {}), svg: `<g style="--stoff:${s.stoff};--besatz:${s.besatz}">${s.ansicht.vorne.torso}</g>` });
for (const h of KOLLEKTION_HUETE) HUETE.push({ id: h.id, name: h.name, seltenheit: "episch", preis: null, kollektion: h.kollektion, svg: h.vorne, svgHinten: h.hinten });
UMHAENGE.push({ id: "umhang.linienumhang", name: "Linienumhang", seltenheit: "episch", preis: null, kofi: "liniencrew", svg: LINIENUMHANG_SVG });
BEGLEITER.push({ id: "begleiter.fiete", name: "Fiete, der Bahnsteigfuchs", seltenheit: "legendaer", preis: null, kofi: "liniencrew", svg: FIETE_SVG });
export const HUT_NACH_ID = new Map(HUETE.map((h) => [h.id, h]));
export const KLEIDUNG_NACH_ID = new Map(KLEIDUNG.map((h) => [h.id, h]));
export const UMHANG_NACH_ID = new Map(UMHAENGE.map((h) => [h.id, h]));
export const BEGLEITER_NACH_ID = new Map(BEGLEITER.map((h) => [h.id, h]));

// ---------- Meilensteine (Auszeichnungen) ----------
/** buddy: meiste gemeinsame Fahrten mit einem Freund; partnerTage: längste Partnerschaft in Tagen */
export interface Statistik { fahrten: number; checkins: number; wochenziele: number; frueh: boolean; nacht: boolean; buddy: number; partnerTage: number }
export const STATISTIK_LEER: Statistik = { fahrten: 0, checkins: 0, wochenziele: 0, frueh: false, nacht: false, buddy: 0, partnerTage: 0 };
export interface Meilenstein { id: string; name: string; text: string; ziel: number; wert: (s: { statistik: Statistik; linien: number; halte: number; serie: number; sammelbuch: number; regionen: Set<string> }) => number }
/** Küsten/Alpen aus den Koordinaten gesammelter Stationen (Stempel „Name@lat,lon“). */
export function regionenAusHalten(keys: string[]): Set<string> {
  const r = new Set<string>();
  for (const k of keys) {
    const m = /@(-?\d+\.\d+),(-?\d+\.\d+)$/.exec(k);
    if (!m) continue;
    const lat = Number(m[1]), lon = Number(m[2]);
    if (lat < 47.8) r.add("berge");
    if (lat > 53.85 && lon > 10.6) r.add("ostsee");
    if (lat > 53.3 && lon < 9.2) r.add("nordsee");
  }
  return r;
}
export const MEILENSTEINE: Meilenstein[] = [
  { id: "fahrten50", name: "Vielfahrer", text: "50 begleitete Fahrten", ziel: 50, wert: (s) => s.statistik.fahrten },
  { id: "linien100", name: "Linienkenner", text: "100 verschiedene Linien", ziel: 100, wert: (s) => s.linien },
  { id: "stationen100", name: "Entdecker", text: "100 verschiedene Stationen", ziel: 100, wert: (s) => s.halte },
  { id: "serie30", name: "Unaufhaltsam", text: "30 Tage Serie", ziel: 30, wert: (s) => s.serie },
  { id: "ziele10", name: "Zielstrebig", text: "10 Wochenziele geschafft", ziel: 10, wert: (s) => s.statistik.wochenziele },
  { id: "checkins50", name: "Zuverlässig", text: "50× „Alles gut?“ beantwortet", ziel: 50, wert: (s) => s.statistik.checkins },
  { id: "frueh", name: "Frühaufsteher", text: "Eine begleitete Fahrt vor 6 Uhr", ziel: 1, wert: (s) => (s.statistik.frueh ? 1 : 0) },
  { id: "fahrten100", name: "Stammgast", text: "100 begleitete Fahrten", ziel: 100, wert: (s) => s.statistik.fahrten },
  { id: "sammler20", name: "Sammler", text: "20 Einträge im Sammelbuch", ziel: 20, wert: (s) => s.sammelbuch },
  { id: "land", name: "Landei", text: "25 verschiedene Stationen – Ortschaft „Auf dem Land“", ziel: 25, wert: (s) => s.halte },
  { id: "berge", name: "Gipfelstürmer", text: "Begleitete Fahrt in den Alpen – Ortschaft „In den Bergen“", ziel: 1, wert: (s) => (s.regionen.has("berge") ? 1 : 0) },
  { id: "ostsee", name: "Ostsee-Fan", text: "Begleitete Fahrt an der Ostseeküste – Ortschaft „An der Ostsee“", ziel: 1, wert: (s) => (s.regionen.has("ostsee") ? 1 : 0) },
  { id: "nordsee", name: "Nordsee-Fan", text: "Begleitete Fahrt an der Nordseeküste – Ortschaft „An der Nordsee“", ziel: 1, wert: (s) => (s.regionen.has("nordsee") ? 1 : 0) },
  { id: "nacht", name: "Nachteule", text: "Eine begleitete Fahrt zwischen 0 und 4 Uhr", ziel: 1, wert: (s) => (s.statistik.nacht ? 1 : 0) },
  // Freundschaft und Partnerschaft (ohne Funken, nur Auszeichnung)
  { id: "reisebuddys", name: "Reisebuddys", text: "10 gemeinsame Fahrten mit einem Freund", ziel: 10, wert: (s) => s.statistik.buddy },
  { id: "partner30", name: "Ein Herz und eine Linie", text: "30 Tage als Partner verbunden", ziel: 30, wert: (s) => s.statistik.partnerTage },
];
