import { KOLLEKTION_HUETE } from "./kollektionTeile.ts";
/** Eigenständige Profilzeichnungen im Figurenraster 48 × 62. Die Blickrichtung ist rechts. */
const KONTUR = 'stroke="#1f2937" stroke-width=".95" stroke-linejoin="round"';
const pfad = (d: string, fill: string) => `<path d="${d}" fill="${fill}" ${KONTUR}/>`;
const linie = (d: string, stroke: string, breite = .8) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${breite}" stroke-linecap="round"/>`;
const oval = (cx: number, cy: number, rx: number, ry: number, fill: string) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${KONTUR}/>`;

const OFFEN = new Set(["hut.partyhut", "hut.geweih", "hut.hasenohren", "hut.krone", "hut.lorbeer"]);

function schirmmuetze(krone: string, band: string, schirm: string, details = "", abzeichen = "") {
  return `${pfad("M12.15 14.5 Q11.65 8.6 16.8 5.7 Q22.5 2.2 29.8 3.8 Q34.3 4.7 34.8 10.1 L35.1 13.1 Q25 11.6 12.15 14.5Z", krone)}
    ${details}
    ${pfad("M12.2 12.6 Q23.1 9.8 34.8 10.3 L35.25 13.4 Q23 13 12.5 16Z", band)}
    <g class="f-hut-schirm">${pfad("M30.2 12.9 Q36.55 11.75 41.3 14.25 Q39.3 16.3 33.15 16.15Z", schirm)}</g>
    ${abzeichen}`;
}

function krempenhut(krone: string, band: string, krempe: string, form: string, details = "") {
  return `${pfad("M8.2 13.4 Q13.15 9.8 23.8 9.3 Q33.6 9.2 40.1 12.35 Q38.1 15.95 25.7 16.4 Q12 16.7 8.2 13.4Z", krempe)}
    ${pfad(form, krone)}
    ${pfad("M14.75 9.55 Q24.9 11.23 33.65 8.8 L34.2 11.65 Q27.1 14.6 14.15 12.7Z", band)}
    ${details}`;
}

function ohr(farbe: string, fern: boolean) {
  const d = fern
    ? "M20.6 8.1 Q19.35 2 18.65 -4.1 Q18.2 -8.9 20.25 -10.2 Q22.25 -10.35 22.95 -4.75 Q23.55 1.5 23.8 7.6Z"
    : "M21.25 8 Q21.9 1 21.05 -4.7 Q20.15 -10.8 22.35 -12.35 Q24.95 -12.7 25.65 -6.25 Q26.05 .35 24.5 7.8Z";
  return `<g class="f-hut-ohr f-hut-ohr-${fern ? "fern" : "nah"}">${pfad(d, farbe)}${fern ? "" : linie("M23.15 -9.45 Q24.9 -6 23.8 3.75", "#f9a8d4", .85)}</g>`;
}

export const HUT_PROFILE: Readonly<Record<string, string>> = {
  "hut.partyhut": `
    ${pfad("M16.4 11.1 L23.5 -8.7 L31.25 9.5 Q25.35 13.55 16.4 11.1Z", "#ec4899")}
    ${linie("M18.3 6 Q23.45 7 28.5 3.2 M20.35 .15 Q24 .85 26.55 -1.65 M17.5 9.25 Q24.6 10.75 30 6.95", "#facc15", 1.35)}
    ${oval(23.4, -9.2, 2.3, 2.1, "#facc15")}`,
  "hut.ringel": `
    ${pfad("M11.8 15.6 Q11.25 6.25 19.65 4.1 Q25.35 2.55 30.15 5.9 Q33.75 8.3 35.2 14.2 Q24.4 11.55 11.8 15.6Z", "#16a34a")}
    ${linie("M13.55 10.25 Q23.5 6.25 32.8 9.85 M12.65 13.05 Q23.3 8.8 34.35 12.5", "#fde047", 1.55)}
    ${pfad("M11.85 14.1 Q22.65 10.6 34.8 12.65 L35.35 15.35 Q24.1 13.45 12.25 17.35Z", "#15803d")}
    ${oval(21.3, 2.8, 2.85, 2.65, "#fde047")}`,
  "hut.baske": `
    ${pfad("M11.2 12.85 Q10.6 8.2 15.2 5.7 Q19.4 2.35 27.1 3.7 Q33.85 4.65 35.6 8.9 Q36.7 12.75 29.5 13.6 Q18.6 12.7 11.2 14.5Z", "#b91c1c")}
    ${linie("M12.2 12.15 Q19.55 8.85 29.45 10.35", "#7f1d1d", 1.15)}
    ${linie("M24.4 3.45 l-.7 -2.05", "#1f2937", 1.3)}`,
  "hut.zylinder": `
    ${pfad("M10.5 12.1 Q14.75 9.15 24.35 9.1 Q34.9 8.75 37.8 12.1 Q36.15 15.6 24.45 15.8 Q14.7 15.9 10.5 12.1Z", "#111827")}
    ${pfad("M16.5 11.65 L15.6 -5.35 Q23.1 -7.5 31.65 -5.95 L32.2 11.02 Q24.85 13.55 16.5 11.65Z", "#1f2937")}
    ${oval(23.7, -5.55, 8.1, 1.8, "#374151")}
    ${pfad("M16.2 7.05 Q24.5 8.3 32 6.65 L32.2 10 Q24.65 11.85 16.4 10.45Z", "#dc2626")}
    ${linie("M29.2 -3.1 L29.5 5.3", "#64748b", 1)}`,
  "hut.cowboy": `
    ${pfad("M7.9 10.15 Q11.9 12.75 15.9 10.9 Q29.3 11.75 34.2 11.1 Q38.95 10.4 41.5 7.9 Q41.55 12.45 36.2 14.25 Q25.25 17.1 13.6 14.85 Q8.35 13.7 7.9 10.15Z", "#854d0e")}
    ${pfad("M15.35 12.3 Q16.55 6.2 17.8 1.2 Q20.15 -1.9 24.8 .2 Q27.1 1.2 29.1 -.25 Q32.25 -.25 33.6 10.9 Q26.15 14.4 15.35 12.3Z", "#a16207")}
    ${linie("M16.2 9.3 Q24.6 11.45 32.65 8.65", "#451a03", 1.7)}
    ${linie("M20.3 2.1 Q24.8 3.8 28.6 2.25", "#78350f")}`,
  "hut.schaffner": schirmmuetze("#1e3a8a", "#dc2626", "#111827", linie("M16.4 9.3 Q21.5 5.3 28.9 5.5", "#60a5fa"), oval(33.65, 8.25, .75, 1.55, "#fbbf24")),
  "hut.kapitaen": schirmmuetze("#ffffff", "#111827", "#111827", linie("M16.5 9.3 Q23.1 5.5 30.3 6.1", "#cbd5e1"), linie("M33.75 6.9 l.4 2.7 m-.95 -.7 l1.25 -.35", "#fbbf24", .85)),
  "hut.weihnachtsmuetze": `
    ${pfad("M12.15 13.25 Q12.8 7.3 16.4 4.25 Q13.2 4.7 11 8.25 Q9.9 10.1 9.65 12.35 L6.65 11.6 Q7.25 4.25 14.5 1.65 Q23.65 -2.7 29.8 2.85 Q34.3 6.05 35.1 12.65 Q23.8 10.85 12.15 13.25Z", "#dc2626")}
    ${linie("M10.1 7.95 Q14.8 4 19.05 3.95", "#991b1b", 1.15)}
    ${oval(7.85, 12.65, 2.7, 2.55, "#fff")}
    ${pfad("M12.05 12.05 Q21.55 9.95 34.45 10.65 Q36 10.8 35.65 14.05 Q23.6 13.2 12.35 16.2 Q10.95 14.6 12.05 12.05Z", "#fff")}`,
  "hut.geweih": `
    <g class="f-hut-geweih-fern">${linie("M23.7 7.7 Q22.8 1.6 19.9 -1.3 M22.1 3.8 L24.15 -.5 M21.3 1.4 L18.2 .9", "#6f3a20", 1.65)}</g>
    ${linie("M12.7 13.2 Q21.15 6.2 33.85 10.85", "#1f2937", 2.65)}
    ${linie("M12.7 13.2 Q21.15 6.2 33.85 10.85", "#dc2626", 1.35)}
    <g class="f-hut-geweih-nah">${linie("M22.2 9.5 Q20.65 4.2 16.15 1.3 Q14.35 .3 13.8 -2.1 M18.85 3.8 L19.15 -.85 M16.15 1.3 L13.05 1.95", "#92400e", 2.05)}</g>`,
  "hut.hexenhut": `
    ${pfad("M8.05 13.05 Q13.5 8.9 24.6 9.6 Q35.35 8.8 40.5 11.8 Q36.8 15.5 25.15 15.85 Q14.55 16 8.05 13.05Z", "#3b0764")}
    ${pfad("M15.65 12.05 Q17.9 2.9 23.1 -6.95 Q24.9 -11.2 31.5 -10.25 L35.55 -8.45 Q30.0 -8.45 28.8 -5.0 Q28.6 -1.7 32.7 11.05 Q25.1 14 15.65 12.05Z", "#4c1d95")}
    ${pfad("M16.55 8.3 Q24.45 9.7 31.55 7.6 L32.25 10.2 Q25.05 12.8 15.85 11.2Z", "#f97316")}
    ${linie("M23.35 -4.5 Q25.6 -8.2 29.35 -8.65", "#a78bfa")}`,
  "hut.kuerbis": `
    ${pfad("M15.2 11.45 Q12.4 6.8 15.75 3.3 Q18.4 .45 24.65 1.5 Q30.6 -.35 34 3.45 Q37.3 7 34.7 11.35 Q30.55 15.65 23.65 14.45 Q17.85 14.75 15.2 11.45Z", "#f97316")}
    ${linie("M22.55 2.4 Q17.95 7.0 21.5 13.1 M28.6 1.8 Q31.65 6.75 29 13.35", "#c2410c", 1.05)}
    ${linie("M24.85 1.55 Q25.1 -.55 23.9 -2.7", "#15803d", 2.25)}
    <g class="f-hut-gesicht">${pfad("M33.6 5.45 L35.3 8.3 L33.45 8.0Z", "#fde047")}</g>`,
  "hut.hasenohren": `
    ${ohr("#d6d3d1", true)}
    ${linie("M12.7 13.2 Q21.15 6.2 33.85 10.85", "#1f2937", 2.65)}
    ${linie("M12.7 13.2 Q21.15 6.2 33.85 10.85", "#f9a8d4", 1.35)}
    ${ohr("#f5f5f4", false)}`,
  "hut.strohhut": krempenhut("#fde68a", "#ef4444", "#fcd34d",
    "M14.15 12.7 Q15.0 7.5 17.0 4.1 Q21.25 1.25 26.8 2.6 Q31.7 3.2 33.05 7.65 L34.2 11.65 Q27.1 14.6 14.15 12.7Z",
    linie("M18.2 7.9 Q22.0 5.9 28.6 6.4 M12.25 14.1 Q17.0 15.2 24.1 15.0", "#ca8a04", .68)),
  "hut.lokfuehrer": schirmmuetze("#60a5fa", "#93c5fd", "#1e3a8a",
    linie("M16.6 7.2 L16.65 11.5 M20.1 5.6 L20.15 10.85 M23.65 4.7 L23.75 10.15 M27.25 4.75 L27.45 9.85 M30.6 5.4 L30.7 9.6", "#fff", .85)),
  "hut.goldschaffner": schirmmuetze("#f59e0b", "#7c2d12", "#78350f", linie("M16.2 9.35 Q22.65 5.55 29.5 5.65", "#fde68a"), oval(33.55, 8.2, .75, 1.65, "#fff7ed")),
  "hut.entdecker": krempenhut("#d6b98c", "#78350f", "#c8a873",
    "M14.15 12.7 Q14.55 7.1 16.6 3.55 Q20.25 1.25 25.4 2.45 Q30.7 2.0 32.8 5.35 L34.2 11.65 Q27.1 14.6 14.15 12.7Z",
    linie("M17.45 6.8 Q22.25 4.45 27.9 5.25", "#fef3c7")),
  "hut.krone": `
    ${pfad("M13.0 12.9 L12.55 4.3 L17.15 7.1 L17.65 1.15 L22.55 5.3 L25.75 .25 L28.95 5.05 L33.8 1.2 L34.25 11.5 Q25.9 14.7 13.0 12.9Z", "#fbbf24")}
    ${pfad("M12.95 10.3 Q24.8 11.65 34.1 8.6 L34.25 11.5 Q25.9 14.7 13 12.9Z", "#f59e0b")}
    ${oval(29.85, 10.65, 1.0, .86, "#16a34a")}${oval(33.05, 9.9, .52, .78, "#2563eb")}`,
  "hut.lorbeer": `
    ${linie("M12.8 13.3 Q18.8 5.6 28.2 6.95 Q31.7 7.45 34.65 10.25", "#166534", 1.5)}
    ${pfad("M13.6 12.1 Q11.45 7.7 15.55 6.2 Q17.6 9.15 13.6 12.1Z", "#16a34a")}
    ${pfad("M17.25 9.8 Q15.8 4.6 20.25 4.0 Q21.2 7.85 17.25 9.8Z", "#22c55e")}
    ${pfad("M21.6 7.75 Q22.9 3.2 27.35 4.9 Q27.4 8.35 21.6 7.75Z", "#22c55e")}
    ${pfad("M26.6 7.2 Q29.85 4.4 33.25 7.75 Q31.65 10.4 26.6 7.2Z", "#16a34a")}`,
  "hut.signal": schirmmuetze("#f97316", "#e5e7eb", "#c45c15", linie("M15.5 9.85 Q21.2 6.35 30.4 6.6", "#fdba74")),
  "hut.schlafmuetze": `
    ${pfad("M12.4 14.75 Q11.1 9.7 14.7 5.5 Q19 .45 26.25 2.3 Q33.2 3.55 35.3 11.85 L35.75 14.1 Q26.75 12.55 12.4 14.75Z", "#3b82f6")}
    ${pfad("M22.6 2.1 Q17.9 1.75 13.35 4.75 Q7.0 9.4 8.0 16.35 L11.15 15.7 Q11.75 11.35 15.5 9.15", "#3b82f6")}
    ${oval(8.9, 17.2, 2.6, 2.57, "#fde047")}
    ${pfad("M22.1 5.7 l.7 1.4 l1.6 .1 l-1.1 1 l.3 1.65 l-1.5 -.65 l-1.4 .8 l.12 -1.55 l-1.15 -.95 l1.55 -.3Z", "#fde047")}
    ${pfad("M12 12.75 Q22 10.7 35.0 11.65 Q36.15 12.55 35.35 15.0 Q24.05 13.8 12.5 16.9 Q11.35 15.9 12 12.75Z", "#fff")}`,
  "hut.nachteule": `
    ${pfad("M22.1 6.3 L21.65 .55 Q23.35 .35 26.25 4.25Z", "#292665")}
    ${pfad("M11.9 16.25 Q11.7 9.1 16.9 5.65 Q22.3 2.35 27.75 4.05 Q34.15 4.3 35.35 12.85 Q35.55 14.65 35.45 15.0 Q23.3 12.2 11.9 16.25Z", "#312e81")}
    ${pfad("M24.2 5.4 L24.35 -.05 Q26.25 -.55 29.7 4.65", "#373494")}
    ${linie("M13.0 13.9 Q22.05 10.95 30 12.3", "#4338ca", .9)}
    <g class="f-hut-gesicht">
      ${oval(33.3, 8.85, 1.12, 1.76, "#fde047")}
      <path d="M33.52 8.12 q.88 .7 .06 1.55 q-.6 -.65 -.06 -1.55Z" fill="#1f2937"/>
      ${pfad("M34.85 10.1 L36.45 10.95 L35.3 11.85Z", "#f97316")}
    </g>`,
  "hut.reisebuddy": krempenhut("#0d9488", "#fbbf24", "#0f766e",
    "M14.15 12.7 Q15.7 7.75 17.2 4.75 Q20.5 1.55 26.75 2.45 Q31.5 2.75 32.9 7.7 L34.2 11.65 Q27.1 14.6 14.15 12.7Z",
    `<g class="f-hut-abzeichen">${oval(31.3, 6.8, .97, 1.43, "#fef2f2")}${linie("M31.21 7.25 l.52 -.75", "#e11d48", .8)}</g>`),
  // Die separat gelieferte Kiez-Kollektion kann bereits im Entwicklungsstand vorhanden sein.
  // Seitenansicht wie vorn/hinten – orange Strickmütze mit Rippen und umgeschlagenem Bund (vorher dunkelblau, andere Form)
  "hut.linienmuetze": `
    <path d="M12.1 13 Q12.3 7 17.3 4 Q23 .8 29 3 Q34.6 5.6 35.6 12.2 L35 13 Q24 11.6 12.8 14Z" fill="#ee8337" stroke="#192d40" stroke-width=".85" stroke-linejoin="round"/>
    ${linie("M17.6 10 Q18.4 6.6 21 4.2 M22.6 9.4 Q23 6 24.6 3.6 M27.4 9.4 Q27.6 6.2 27.2 3.8 M31.6 10.4 Q31.4 7.4 30 5.4", "#b65a2e", .7)}
    <path d="M11.6 11.3 Q23.6 8.2 35.7 10.8 Q36.6 13.7 35.7 16.3 Q24 18.4 11.7 17.3 Q11 14.9 11.6 11.3Z" fill="#f49943" stroke="#192d40" stroke-width=".85" stroke-linejoin="round"/>
    ${linie("M12.3 12.9 Q23.9 10.2 35.3 12.4 M12.3 15 Q24 13.4 35.4 14.6", "#192d40", .85)}`,
};

const KOLLEKTION_PROFIL = new Map(KOLLEKTION_HUETE.map((h) => [h.id, h]));
export const hutOffen = (id: string) => OFFEN.has(id) || Boolean(KOLLEKTION_PROFIL.get(id)?.offen);

export function hutProfil(id: string): string {
  const zeichnung = HUT_PROFILE[id] ?? KOLLEKTION_PROFIL.get(id)?.profil;
  return zeichnung ? `<g class="f-hut f-hut-seite">${zeichnung}</g>` : "";
}
