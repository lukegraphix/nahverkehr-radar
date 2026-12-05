/**
 * „Mein Kiez“ (G2, 0023): eine kleine Ecke am Heimathalt, die man mit Funken ausbaut.
 * - Feste Plätze statt Ziehen (Knöpfe, ux-feedback): jedes Teil hat seinen Platz in der Szene.
 * - Laden-Struktur ist allgemein (`Ware`), damit später Hüte dazukommen können (Punkt 7):
 *   `preis: null` = nicht kaufbar, nur über Auszeichnungen. Funken gibt es nie für Echtgeld.
 * - Sportgeräte schalten zusätzliche Übungen der Figur zu Hause frei.
 */
import type { Sport } from "./figur.ts";

export interface Ware {
  id: string;
  art: "kiez";
  name: string;
  /** Preis in Funken; null = nur als Auszeichnung erhältlich, nie im Laden. */
  preis: number | null;
  text: string;
  /** Schaltet eine Übung der Figur frei. */
  sport?: Sport;
  /** Zeichenreihenfolge (klein = weiter hinten). */
  ebene: number;
  svg: string;
}

const S = `stroke="#1f2937" stroke-width="1.2"`;
export const KIEZ: Ware[] = [
  { id: "kiez.schild", art: "kiez", name: "Haltestellenschild", preis: 0, ebene: 5, text: "Dein Heimathalt – der Anfang von allem.",
    svg: `<rect x="262" y="104" width="4" height="64" fill="#64748b" ${S}/><circle cx="264" cy="100" r="13" fill="#facc15" ${S}/><circle cx="264" cy="100" r="9.5" fill="#16a34a"/><text x="264" y="104.5" text-anchor="middle" font-size="12" font-weight="800" fill="#facc15" font-family="system-ui">H</text>` },
  { id: "kiez.bank", art: "kiez", name: "Bank", preis: 20, ebene: 4, text: "Zum Warten auf die nächste Bahn.",
    svg: `<rect x="200" y="146" width="40" height="5" rx="2" fill="#b45309" ${S}/><rect x="200" y="137" width="40" height="4" rx="2" fill="#b45309" ${S}/><rect x="204" y="151" width="3" height="11" fill="#78350f"/><rect x="233" y="151" width="3" height="11" fill="#78350f"/>` },
  { id: "kiez.laterne", art: "kiez", name: "Laterne", preis: 30, ebene: 4, text: "Macht abends den Kiez gemütlich.",
    svg: `<rect x="288" y="96" width="4" height="70" fill="#334155" ${S}/><path d="M282 96 L298 96 L294 86 L286 86 Z" fill="#1e293b" ${S}/><circle cx="290" cy="99" r="4" fill="#fde68a" class="kz-licht"/>` },
  { id: "kiez.baum", art: "kiez", name: "Baum", preis: 40, ebene: 3, text: "Schatten und ein bisschen Grün.",
    svg: `<rect x="141" y="100" width="7" height="58" rx="2" fill="#78350f" ${S}/><circle cx="145" cy="88" r="22" fill="#16a34a" ${S}/><circle cx="131" cy="98" r="12" fill="#22c55e" ${S}/><circle cx="160" cy="96" r="13" fill="#15803d" ${S}/>` },
  { id: "kiez.blumen", art: "kiez", name: "Blumenbeet", preis: 40, ebene: 7, text: "Bunte Blumen am Gehweg.",
    svg: `<rect x="18" y="176" width="64" height="12" rx="3" fill="#92400e" ${S}/>${[24, 34, 44, 54, 64, 74].map((x, i) => `<path d="M${x} 176 V166" stroke="#15803d" stroke-width="2"/><circle cx="${x}" cy="164" r="4" fill="${["#f43f5e", "#facc15", "#a855f7", "#fb923c", "#ec4899", "#38bdf8"][i]}" stroke="#1f2937" stroke-width=".8"/>`).join("")}` },
  { id: "kiez.fahrrad", art: "kiez", name: "Fahrradständer", preis: 60, ebene: 7, text: "Mit dem Rad zur Haltestelle.",
    svg: `<g fill="none" stroke="#1f2937" stroke-width="2"><circle cx="305" cy="178" r="8"/><circle cx="330" cy="178" r="8"/><path d="M305 178 L314 166 L326 166 L330 178 M314 166 L318 178 L305 178 M326 166 L324 161 L320 161" stroke="#2563eb"/></g><path d="M296 186 H344" stroke="#64748b" stroke-width="3"/>` },
  { id: "kiez.haeuschen", art: "kiez", name: "Wartehäuschen", preis: 80, ebene: 3, text: "Trocken warten, auch wenn's regnet.",
    svg: `<rect x="192" y="102" width="58" height="6" rx="2" fill="#475569" ${S}/><rect x="194" y="108" width="54" height="52" fill="#bae6fd" opacity=".55" ${S}/><rect x="194" y="108" width="3" height="54" fill="#475569"/><rect x="245" y="108" width="3" height="54" fill="#475569"/><rect x="200" y="114" width="16" height="20" rx="1" fill="#fff" ${S}/><path d="M203 119 H213 M203 123 H213 M203 127 H210" stroke="#64748b" stroke-width="1"/>` },
  { id: "kiez.seil", art: "kiez", name: "Springseil", preis: 25, ebene: 8, sport: "seil", text: "Deine Figur springt Seil.",
    svg: `<path d="M226 188 q6 -8 12 0 q6 8 12 0" fill="none" stroke="#7c2d12" stroke-width="2"/><rect x="222" y="184" width="4" height="7" rx="1.5" fill="#dc2626"/><rect x="250" y="184" width="4" height="7" rx="1.5" fill="#dc2626"/>` },
  { id: "kiez.matte", art: "kiez", name: "Yogamatte", preis: 30, ebene: 6, sport: "yoga", text: "Deine Figur macht Yoga.",
    svg: `<rect x="152" y="185" width="56" height="6" rx="3" fill="#a855f7" ${S}/>` },
  { id: "kiez.ball", art: "kiez", name: "Ball", preis: 35, ebene: 8, sport: "ball", text: "Deine Figur dribbelt.",
    svg: `<circle cx="96" cy="190" r="6" fill="#f97316" ${S}/><path d="M90 190 H102 M96 184 V196" stroke="#1f2937" stroke-width=".8"/>` },
  { id: "kiez.kiosk", art: "kiez", name: "Kiosk", preis: 120, ebene: 2, text: "Zeitung, Kaffee, Brezel.",
    svg: `<rect x="98" y="108" width="40" height="46" fill="#fef3c7" ${S}/><path d="M94 108 L142 108 L138 96 L98 96 Z" fill="#dc2626" ${S}/><path d="M98 108 l6 6 l6 -6 l6 6 l6 -6 l6 6 l6 -6 l6 6" fill="none" stroke="#fff" stroke-width="1.5"/><rect x="104" y="120" width="28" height="14" fill="#7dd3fc" ${S}/><text x="118" y="149" text-anchor="middle" font-size="7" font-weight="700" fill="#92400e" font-family="system-ui">KIOSK</text>` },
  { id: "kiez.brunnen", art: "kiez", name: "Brunnen", preis: 150, ebene: 6, text: "Plätschert leise vor sich hin.",
    svg: `<ellipse cx="120" cy="178" rx="22" ry="6" fill="#94a3b8" ${S}/><path d="M98 178 V170 H142 V178" fill="#94a3b8" ${S}/><ellipse cx="120" cy="170" rx="22" ry="5" fill="#38bdf8" ${S}/><rect x="117" y="152" width="6" height="18" fill="#94a3b8" ${S}/><path d="M120 152 q-8 -6 -12 6 M120 152 q8 -6 12 6" fill="none" stroke="#38bdf8" stroke-width="2" class="kz-wasser"/>` },
  { id: "kiez.cafe", art: "kiez", name: "Café", preis: 200, ebene: 1, text: "Kaffee mit Blick auf die Haltestelle.",
    svg: `<rect x="8" y="64" width="80" height="94" fill="#fca5a5" ${S}/><rect x="8" y="58" width="80" height="8" fill="#7f1d1d" ${S}/><rect x="16" y="76" width="18" height="18" fill="#bae6fd" ${S}/><rect x="62" y="76" width="18" height="18" fill="#bae6fd" ${S}/><path d="M12 112 L84 112 L80 102 L16 102 Z" fill="#16a34a" ${S}/><rect x="16" y="116" width="26" height="34" fill="#bae6fd" ${S}/><rect x="52" y="118" width="18" height="40" fill="#7c2d12" ${S}/><text x="48" y="73" text-anchor="middle" font-size="7" font-weight="700" fill="#fff" font-family="system-ui">CAFÉ</text>` },
  { id: "kiez.depot", art: "kiez", name: "Kleines Depot", preis: 300, ebene: 1, text: "Hier schläft nachts deine Bahn.",
    svg: `<rect x="286" y="62" width="70" height="96" fill="#d6d3d1" ${S}/><path d="M282 62 L321 40 L360 62 Z" fill="#78716c" ${S}/><path d="M296 158 V104 Q321 80 346 104 V158 Z" fill="#44403c" ${S}/><rect x="301" y="112" width="40" height="46" rx="6" fill="#ea580c" ${S}/><rect x="306" y="118" width="30" height="14" rx="2" fill="#bae6fd" ${S}/><circle cx="309" cy="148" r="2.5" fill="#fde68a"/><circle cx="333" cy="148" r="2.5" fill="#fde68a"/>` },
];
export const KIEZ_NACH_ID = new Map(KIEZ.map((w) => [w.id, w]));

/** Grundübungen immer; weitere mit dem passenden Kiez-Teil. */
export function sportArten(gekauft: Record<string, unknown>): Sport[] {
  const s: Sport[] = ["hampelmann", "kniebeuge", "joggen", "strecken"];
  for (const w of KIEZ) if (w.sport && gekauft[w.id]) s.push(w.sport);
  return s;
}

/** Szene (viewBox 360×200): Himmel, Gehweg, Gleis und alle gebauten Teile an ihren festen Plätzen. */
export function kiezSzene(gekauft: Record<string, unknown>, nacht = false): string {
  const teile = KIEZ.filter((w) => w.preis === 0 || gekauft[w.id]).sort((a, b) => a.ebene - b.ebene);
  return `<svg viewBox="0 0 360 200" class="kiez-szene${nacht ? " nacht" : ""}" role="img" aria-label="Dein Kiez mit ${teile.length} Teilen">
  <defs><linearGradient id="kz-himmel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${nacht ? "#1e1b4b" : "#7dd3fc"}"/><stop offset="1" stop-color="${nacht ? "#4338ca" : "#e0f2fe"}"/></linearGradient></defs>
  <rect width="360" height="160" fill="url(#kz-himmel)"/>
  ${nacht ? `<circle cx="320" cy="26" r="10" fill="#fef9c3"/>` : `<circle cx="36" cy="30" r="13" fill="#fde047"/>`}
  <path d="M0 140 Q60 118 120 136 T240 132 T360 138 V160 H0 Z" fill="${nacht ? "#14532d" : "#86efac"}"/>
  <rect y="158" width="360" height="42" fill="${nacht ? "#57534e" : "#d6d3d1"}"/>
  <path d="M0 160 H360" stroke="#a8a29e" stroke-width="2"/><path d="M0 196 H360" stroke="#78716c" stroke-width="2"/>
  ${teile.map((w) => `<g class="kz-teil" data-id="${w.id}">${w.svg}</g>`).join("\n  ")}
</svg>`;
}
