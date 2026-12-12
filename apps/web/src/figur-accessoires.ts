import type { Ansicht } from "./figur.ts";

const KONTUR = 'stroke="#1f2937" stroke-width=".8" stroke-linejoin="round"';
const stoff = (d: string, f: string) => `<path d="${d}" fill="${f}" ${KONTUR}/>`;
const linie = (d: string, f: string, breite = .75) => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${breite}" stroke-linecap="round"/>`;

export function halsSchal(ansicht: Ansicht, farbe: string, schatten: string, fan: boolean): string {
  const ring = {
    vorne: "M17.9 28.6 Q19.9 27.2 24 27.6 Q28.7 27.1 30.1 28.7 L31 31.45 Q24 35.3 17.05 31.45Z",
    seite: "M18.8 28.65 Q21.3 27.1 24.9 27.85 Q28.75 28.5 30.5 28.15 L31.25 31.1 Q27.2 34.1 19.0 31.55Z",
    hinten: "M17.7 28.3 Q24 29.8 30.3 28.3 L30.9 31.45 Q24 34.2 17.1 31.45Z",
  }[ansicht];
  const falte = ansicht === "seite" ? "M19.6 30.35 Q25.6 32.6 30.25 29.85" : "M18.4 30.35 Q24 32.95 29.6 30.35";
  const streifen = {
    vorne: "M19.6 30.35 l-.35 1.7 M22.25 31.0 l-.1 2 M25.7 31.0 l.1 2 M28.6 30.4 l.45 1.7",
    seite: "M20.7 29.75 l.1 1.65 M24.1 30.35 l.25 1.65 M27.2 30.1 l.3 1.6 M29.6 29.45 l.45 1.4",
    hinten: "M19.6 29.1 l-.25 2.45 M22.15 29.6 l-.1 2.5 M25.7 29.6 l.1 2.5 M28.5 29.15 l.2 2.45",
  }[ansicht];
  let enden = "";
  if (ansicht === "vorne") {
    enden = stoff("M26.45 32.1 Q26.1 36.9 25.65 42.8 L29.5 43.2 L30.15 32.1Z", farbe)
      + stoff("M28.6 32.25 L31.1 41.35 L34.1 40.55 L31.35 31.2Z", schatten)
      + linie("M26.35 43.05 v1.15 M27.5 43.2 v1.15 M28.65 43.25 v1.15 M31.85 41.28 l.35 1.05 M33.1 40.87 l.35 1.05", schatten, .65)
      + linie("M26.35 37.05 L29.55 37.35 M30.15 36.2 l2.05 -.55 M30.8 38.1 l2.0 -.55", fan ? "#fff" : schatten, 1);
  } else if (ansicht === "seite") {
    enden = stoff("M28.8 31.2 Q29.45 34.4 31.3 39.65 L34.05 38.75 Q32.15 34.75 31.35 30.65Z", farbe)
      + linie("M31.75 39.65 l.4 1 M32.75 39.35 l.45 1 M33.65 39.05 l.45 1", schatten, .65)
      + linie("M30.25 35.55 l2.15 -.65 M31.0 37.2 l2.1 -.7", fan ? "#fff" : schatten, .9);
  }
  return `<g class="f-schal">${enden}<g class="f-schal-hals">${stoff(ring, farbe)}${linie(fan ? streifen : falte, fan ? "#fff" : schatten, fan ? .95 : .7)}</g></g>`;
}

/** Der hintere Stoff fällt außen am seitlichen Rucksack vorbei. Der Schulterteil liegt auf der Brust. */
export function umhangProfil(id: string | null | undefined, svg: string, rucksack: boolean) {
  if (!id || !svg) return { hinten: "", vorne: "" };
  const hinten = rucksack
    ? "M21.85 28.6 Q14.6 28.7 11.6 33.2 Q9.6 36.15 9.75 42.6 Q9.35 48.5 6.6 53.35 Q12.05 57 21.8 54.55 Q15.5 48.15 14.15 42.35 Q12.75 34.55 21.85 28.6Z"
    : "M22.0 28.55 Q16.05 29.4 14.15 35.85 Q12.1 44.85 8.3 53.45 Q13.9 57.05 23.2 54.35 Q19.65 44.95 19.3 37.05 Q19.45 32.6 22 28.55Z";
  const vorne = "M21.0 28.7 Q25.8 27.25 29.65 28.5 Q33.4 29.2 34.2 33.25 L35.7 41.3 Q32.15 42.6 29.0 39.55 Q27.1 34.6 22.25 32.35Z";
  const defs = /<defs>[\s\S]*?<\/defs>/.exec(svg)?.[0] ?? "";
  const farbe = /fill="(#[0-9a-f]{6}|url\([^)]*\))"/i.exec(svg)?.[1] ?? "#dc2626";
  const saum = ({
    "umhang.rot": "#fbbf24", "umhang.sterne": "#a5b4fc", "umhang.obsidian": "#7c3aed",
    "umhang.vampir": "#b91c1c", "umhang.gold": "#fff7ed", "umhang.regenbogen": "#fde68a",
  } as Record<string, string>)[id] ?? "#d9bbaa";
  const kragen = id === "umhang.vampir" ? stoff("M20.35 31.35 Q15.2 30.15 13.8 24.2 L21.5 28.0Z", "#b91c1c") : "";
  const glanz = id === "umhang.regenbogen"
    ? `<defs><clipPath id="fu-profil"><path d="${hinten}"/></clipPath></defs><g clip-path="url(#fu-profil)"><path class="f-profil-glanz" d="M12 32 L17 32 L13 55 L8.8 55Z" fill="url(#fu-glanz)"/></g>` : "";
  const sterne = id === "umhang.sterne" || id === "umhang.obsidian" ? ([[11.2, 48], [14.5, 51], [16.4, 53]] as const).map(([x, y], i) =>
    `<path class="f-funkeln" style="animation-delay:${i * .5}s" d="M${x} ${y - .85} l.3 .55 l.55 .3 l-.55 .3 l-.3 .55 l-.3 -.55 l-.55 -.3 l.55 -.3Z" fill="${id === "umhang.sterne" ? "#fde047" : "#e9d5ff"}"/>`).join("") : "";
  return {
    hinten: `<g class="f-umhang f-umhang-profil-hinten">${defs}${stoff(hinten, farbe)}${kragen}${glanz}${sterne}
      ${linie(rucksack ? "M7.85 52.75 Q12.15 54.9 19.85 53.95" : "M9.6 52.75 Q15.15 55 21.2 53.8", saum, .9)}</g>`,
    vorne: `<g class="f-umhang-profil-vorne">${stoff(vorne, farbe)}${linie("M23.15 31.25 Q28.6 32.6 31.05 38.35 Q32.25 40.1 34.15 40.35", saum, .9)}
      <circle cx="34.15" cy="36.3" r="1.05" fill="${saum}" ${KONTUR}/></g>`,
  };
}

export const HERZBALLON = "begleiter.herzballon";

/** In Handkoordinaten gezeichnet. Der Nullpunkt ist das untere Schnurende. */
export function handBallon(x: number, y: number, ansicht: Ansicht, unterUmhang = false): string {
  const seite = ansicht === "seite";
  // Im Profil schwebt das Herz frei vor dem Gesicht (vorher 12,6: überdeckte das Kinn); unter einem geschlossenen
  // Umhang (0071) läuft die Schnur vom verdeckten Griffpunkt noch etwas weiter nach vorn
  const offset = seite ? (unterUmhang ? 16.5 : 15) : ansicht === "hinten" ? -5.3 : 5.3;
  const knotenY = seite ? -11.2 : -11.75;
  const form = seite
    ? "M0 0 C-2.2 -1.65 -4.5 -4.9 -4.25 -7.55 C-4.02 -10.1 -1.8 -11.25 -.25 -9.05 C.7 -10.5 3.2 -9.75 3.9 -7.25 C4.5 -4.7 2.75 -1.85 0 0Z"
    : ansicht === "hinten"
      ? "M0 0 C-6.0 -3.25 -7.9 -8.65 -4.85 -10.55 C-2.6 -12.05 -.9 -10.85 0 -9.7 C.9 -10.85 2.6 -12.05 4.85 -10.55 C7.9 -8.65 6.0 -3.25 0 0Z"
      : "M0 0 C-5.7 -3.8 -7.8 -8.3 -5 -10.65 C-3.1 -12.2 -.8 -11.1 0 -9.7 C.9 -11.3 3.2 -12.2 5 -10.65 C7.8 -8.3 5.7 -3.8 0 0Z";
  const kontur = seite ? linie("M-.15 -8.7 Q1.15 -7.55 1.1 -5.65 Q.9 -3.25 0 -.5", "#9f1239", .55) : "";
  const glanz = ansicht === "hinten" ? "" : linie(seite ? "M-2.8 -7.9 Q-2.65 -9.1 -1.65 -8.95" : "M-4.45 -8.3 Q-3.9 -9.95 -2.35 -9.6", "#fee2e2", .7);
  return `<g class="f-ballongriff" transform="translate(${x} ${y})"><g class="f-ballon-aufrecht"><g class="f-ballon-pendelt">
    <g class="f-begleiter f-ballon-getragen">
      <path class="f-ballon-schnur" d="M0 0 Q${offset * .72} -3.5 ${offset * .65} -7.5 Q${offset * .66} -9.8 ${offset} ${knotenY}" stroke="#475569" stroke-width=".7" fill="none" stroke-linecap="round"/>
      <g transform="translate(${offset} ${knotenY})"><g class="f-ballon-herz f-ballon-herz-${ansicht}">
        ${stoff(form, ansicht === "hinten" ? "#e11d48" : "#f43f5e")}${kontur}${glanz}
        ${stoff("M-.55 .15 L.65 .15 L.8 1.15 L-.8 1.15Z", "#be123c")}</g></g>
    </g></g></g></g>`;
}
