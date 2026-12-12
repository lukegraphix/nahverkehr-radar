/**
 * Geschlossene Umhänge V5 (0071): je Figur genau eine geschlossene Stofffläche von den Schultern über Brust, Arme und
 * Hände bis zum Saum, Kragen unter dem Kinn. Ersetzt die geteilte Zeichnung aus V4 und die Ko-fi-Vorderbahn.
 * Links = gespiegelte Seitenansicht (über die Blickrichtung, nur einmal).
 */
import type { Ansicht } from "./figur.ts";

const stoffe: Record<string, readonly [string, string, string]> = {
  "umhang.rot": ["#dc2626", "#fbbf24", "#ac2028"],
  "umhang.regenlinie": ["#2e4767", "#ff9b37", "#496688"],
  // Ko-fi-Linienumhang: bestehende Katalog-ID (Besitzstände bleiben), Stil „regenlinie“
  "umhang.linienumhang": ["#2e4767", "#ff9b37", "#496688"],
  "umhang.regenbogen": ["#da2541", "#fff4b8", "#813953"],
  "umhang.sterne": ["#1e1b4b", "#a5b4fc", "#39376b"],
  "umhang.obsidian": ["#180f28", "#984cf3", "#382055"],
  "umhang.vampir": ["#111827", "#cc263e", "#88152a"],
  "umhang.gold": ["#f59e0b", "#fff7ed", "#b86410"],
};

const breit = {
  form: "M16 28 Q12.5 29 11 33 L5.3 47.6 Q4.8 49 6.6 50 Q23 58.8 41.4 50 Q43 49.2 42.7 47.6 L37 33 Q35.5 29 32 28 Q24 26 16 28Z",
  saum: "M7.1 47.8 Q16 52.3 23 52 Q28 52.1 31 50.3 Q36 50.5 40.9 47.8",
  falte: "M17 33 Q16 41 12.5 45 M31 33 Q32 41 35.5 45",
  schatten: "M27 31 Q29 43 26 54 Q34 53 41.6 49.3 Q35 46 32 32Z",
  kragen: "M15.5 26.9 Q24 29.8 32.5 26.9 L33.2 30.5 Q24 35.2 14.8 30.5Z",
  punkte: [[10,49.2],[19,51.7],[29,51.1],[38,49.1]],
  stern: [[16,37],[22,43],[31,39],[13,46],[29,48],[35,45]],
};
const profil = {
  form: "M18 28 Q15.5 29 15 33 Q14 39 8.2 51 Q7.6 52.4 9.3 53 Q23 57 36.3 50.9 Q37.5 50.2 36.9 48.5 Q33.5 40 32.4 32.3 Q32 29.1 29.6 27.8 Q24 26.7 18 28Z",
  saum: "M10 50.9 Q17 53.1 24 52.4 Q30 51.9 35 49.1",
  falte: "M21.3 33 Q20.6 41 16.8 47 M28 33 Q29 41.2 32 46",
  schatten: "M19.2 31 Q20 42 17.2 54 Q13 53.9 9 52.4 Q14.6 41 15.9 32Z",
  kragen: "M17.2 26.8 Q24 29.7 30.9 26.9 L32 30.6 Q27.1 34 16.7 31.2Z",
  punkte: [[12,51.45],[19,52.5],[26,52.2],[33,50.1]],
  stern: [[19,37],[25,42],[30,38],[16,47],[25,49],[31,46]],
};

/** Hat dieses Modell eine geschlossene V5-Zeichnung? */
export const geschlossen = (id: string | null | undefined) => Boolean(id && Object.hasOwn(stoffe, id));

export function geschlossenerUmhang(id: string | null | undefined, ansicht: Ansicht): string {
  if (!id || !Object.hasOwn(stoffe, id)) return "";
  const [basis, band, kragen] = stoffe[id]!;
  const seitlich = ansicht === "seite";
  const schnitt = seitlich ? profil : breit;
  const x = seitlich ? 30.2 : 24;
  const kontur = 'stroke="#182b41" stroke-width=".92" stroke-linejoin="round"';
  const mantel = (d: string, f: string) => `<path d="${d}" fill="${f}" ${kontur}/>`;
  const farben = ["#e40303","#ff8c00","#ffed00","#008026","#004dff","#750787"];
  const bunt = id === "umhang.regenbogen";
  const dunkel = id === "umhang.obsidian";
  const verlauf = bunt
    ? `<linearGradient id="radar-cape-spectrum" x2="0" y2="1">${farben.map((f,i) => `<stop offset="${i/5}" stop-color="${f}"/>`).join("")}</linearGradient>`
    : dunkel ? '<radialGradient id="radar-cape-night"><stop stop-color="#501282"/><stop offset="1" stop-color="#100c1c"/></radialGradient>' : "";
  const fuellung = bunt ? "url(#radar-cape-spectrum)" : dunkel ? "url(#radar-cape-night)" : basis;
  const sterne = id === "umhang.sterne" || dunkel ? schnitt.stern.map(([a,b], i) =>
    `<path class="f-funkeln" style="animation-delay:${i*.45}s" d="M${a} ${b} m0 -1.4 l.4 1 1 .4 -1 .4 -.4 1 -.4 -1 -1 -.4 1 -.4Z" fill="${i%2 ? "#fff6ae" : "#e4e6ff"}"/>`).join("") : "";
  const stationen = id === "umhang.regenlinie" || id === "umhang.linienumhang" ? schnitt.punkte.map(([a,b]) =>
    `<circle cx="${a}" cy="${b}" r=".95" fill="#ffe9b0" stroke="#f29132" stroke-width=".32"/>`).join("") : "";
  const spitzen = id === "umhang.vampir" ? mantel(seitlich ? "M17 31 L12 23 L24 29Z" : "M15 31 L10 23 L21 29Z M33 31 L38 23 L27 29Z", kragen) : "";
  const verschluss = ansicht === "hinten" ? "" : `<circle cx="${x}" cy="31" r="1.03" fill="#ffb448" ${kontur}/>`;
  return `<g class="f-cape-geschlossen f-cape-${ansicht}" data-umhang="${id}">
    ${verlauf ? `<defs>${verlauf}</defs>` : ""}${spitzen}
    ${mantel(schnitt.form, fuellung)}
    <path d="${schnitt.schatten}" fill="#071328" opacity=".19"/>
    <path d="${schnitt.falte}" fill="none" stroke="#fff" stroke-width=".68" stroke-linecap="round" opacity=".18"/>
    ${sterne}
    ${dunkel ? '<g class="f-strudel"><path d="M18 43a6 5 0 1 1 12 0a4 3.4 0 1 1 -8 0a2 2 0 1 1 4 0" fill="none" stroke="#bc86ff"/><circle cx="24" cy="43" r="1.5" fill="#080411"/></g>' : ""}
    <path d="${schnitt.saum}" fill="none" stroke="${band}" stroke-width="1.35" stroke-linecap="round"/>${stationen}
    ${mantel(schnitt.kragen, kragen)}${verschluss}</g>`;
}
