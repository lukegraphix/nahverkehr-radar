/**
 * „Mein Kiez“ (Wirtschaft und Stil).
 *
 * Kiez-Stil (verbindlich für alle Teile, siehe unten):
 * 1. Kontur 1,2 in #1f2937, runde Ecken – wie die Figur.
 * 2. Zwei Töne je Fläche: Grundfarbe + Schattenseite rechts (82 %), höchstens ein Glanzstreifen.
 * 3. Feste Palette `P`; Licht nur über den gemeinsamen weichen Verlauf `#kz-glow` (nachts stärker).
 * 4. Bühne 360×200, Boden bei y = 160, Raster 4. Jedes Teil hat einen festen Platz (Knöpfe statt Ziehen).
 * 5. Stapelbar: Deko ist eine eigene Ebene über Gebäuden und nutzt deren Andockpunkte (Dachkante Häuschen y≈102,
 *    Hintergrundplatz x 168–196, Vordergrundplatz x 226–252, Himmel).
 *
 * Laden: `preis: null` = nur als Auszeichnung, nie im Laden. Funken gibt es nie für Echtgeld.
 */
import KANAL_NACHT from "./kulissen/kanallichter-nacht.svg?raw";
import KANAL_TAG from "./kulissen/kanallichter-tag.svg?raw";
import { KULISSE } from "./kulissen.ts";
import type { Sport } from "./figur.ts";
import { ANTENNE, PLATZ_FAKTOR, sortiment, type Effekt, type KiezKontext, type SaisonId } from "./wirtschaft.ts";

export interface ZeichenKontext { nacht: boolean; saisons: SaisonId[]; produktSymbol: string; produktSymbole: string[];
  /** Was sonst noch steht (Andocken: Lichterkette am Häuschen/Schild) und Funkturm-Stufe */
  hat?: (id: string) => boolean; turmStufe?: number }
export interface Ware {
  id: string;
  art: "kiez" | "ausruestung";
  name: string;
  /** Preis in Funken; null = nur als Auszeichnung erhältlich, nie im Laden. */
  preis: number | null;
  text: string;
  sport?: Sport;
  effekte?: Effekt[];
  /** Nur in dieser Saison im Laden. */
  angebot?: SaisonId;
  /** Nur in der Saison sichtbar (Weihnachtsbaum im Juli wäre komisch). */
  nurInSaison?: SaisonId;
  /** Muss vorher gekauft sein (z. B. Antennen-Stufen). */
  voraussetzung?: string;
  ebene: number;
  /** Platz im Kiez (Typ + Wirtschaftsfaktor, wirtschaft.KIEZ_PLAETZE). Später: mehrere Gebäude je Platz zur Auswahl (Inventar). */
  platz?: string;
  svg: (k: ZeichenKontext) => string;
}

// ---------- Stil-Bausteine ----------
const K = `stroke="#1f2937" stroke-width="1.2" stroke-linejoin="round"`;
export const P = {
  holz: "#b45309", holzDunkel: "#78350f", stein: "#94a3b8", steinHell: "#d6d3d1", metall: "#475569", glas: "#bae6fd",
  gruen: "#22c55e", gruenDunkel: "#15803d", rot: "#dc2626", rosa: "#fca5a5", gelb: "#facc15", orange: "#f97316",
  lila: "#a855f7", blau: "#2563eb", creme: "#fef3c7", weiss: "#ffffff", nacht: "#1e1b4b",
} as const;
const dunkler = (hex: string, f = 0.82) => {
  const n = parseInt(hex.slice(1), 16);
  const k = (s: number) => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, "0");
  return `#${k(16)}${k(8)}${k(0)}`;
};
/** Kasten mit Schattenseite rechts und Kontur. */
function kasten(x: number, y: number, w: number, h: number, f: string, rx = 2): string {
  const s = Math.max(2, w * 0.2);
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/><path d="M${x + w - s} ${y} H${x + w - rx} Q${x + w} ${y} ${x + w} ${y + rx} V${y + h - rx} Q${x + w} ${y + h} ${x + w - rx} ${y + h} H${x + w - s} Z" fill="${dunkler(f)}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="none" ${K}/>`;
}
const glanz = (x: number, y: number, h: number) => `<rect x="${x}" y="${y}" width="2" height="${h}" rx="1" fill="#fff" opacity=".45"/>`;
/** Fenster: tagsüber Himmelblau mit Glanz, nachts warmes Licht. */
function fenster(x: number, y: number, w: number, h: number, k: ZeichenKontext): string {
  return `${k.nacht ? `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.max(w, h)}" fill="url(#kz-glow)" opacity=".55"/>` : ""}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${k.nacht ? "#fde68a" : P.glas}" ${K}/>${k.nacht ? "" : `<path d="M${x + 2} ${y + h - 2} L${x + w * 0.55} ${y + 2}" stroke="#fff" stroke-width="1.6" opacity=".7"/>`}`;
}
const licht = (cx: number, cy: number, r: number, k: ZeichenKontext) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#kz-glow)" opacity="${k.nacht ? 0.95 : 0.2}"/>`;
/** Markise mit Streifen und Bogenkante (Kiez-Stil). x0..x1 an der Unterkante y, Höhe h. */
function markise(x0: number, x1: number, y: number, h: number, f: string): string {
  const n = Math.max(4, Math.round((x1 - x0) / 9)), w = (x1 - x0) / n, e = 4;
  const oben = (x: number) => x0 + e + ((x - x0) / (x1 - x0)) * (x1 - x0 - 2 * e);
  const streifen = Array.from({ length: n }, (_, i) => (i % 2 ? `<path d="M${(x0 + i * w).toFixed(1)} ${y} L${oben(x0 + i * w).toFixed(1)} ${y - h} H${oben(x0 + (i + 1) * w).toFixed(1)} L${(x0 + (i + 1) * w).toFixed(1)} ${y} Z" fill="#fff"/>` : "")).join("");
  const boegen = Array.from({ length: n }, (_, i) => `<path d="M${(x0 + i * w).toFixed(1)} ${y} a${(w / 2).toFixed(2)} ${(w / 2.4).toFixed(2)} 0 0 0 ${w.toFixed(2)} 0 Z" fill="${i % 2 ? "#fff" : f}" ${K}/>`).join("");
  const umriss = `M${x0} ${y} L${x0 + e} ${y - h} H${x1 - e} L${x1} ${y} Z`;
  return `<path d="${umriss}" fill="${f}"/>${streifen}<path d="${umriss}" fill="none" ${K}/>${boegen}`;
}

/**
 * Wolkige Krone (Bäume/Büsche): Kreise erst mit dicker Kontur, dann ohne Kontur darüber –
 * ergibt eine Silhouette mit genau einer Außenlinie. Rechte Kreise im Schattenton, ein Glanzpunkt.
 */
function krone(kreise: [number, number, number][], f: string): string {
  const mx = kreise.reduce((s, k) => s + k[0], 0) / kreise.length;
  const aussen = kreise.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1f2937" stroke="#1f2937" stroke-width="2.4"/>`).join("");
  const innen = kreise.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${x > mx + 2 ? dunkler(f) : f}"/>`).join("");
  const [gx, gy, gr] = kreise.reduce((m, k) => (k[1] < m[1] ? k : m));
  return `${aussen}${innen}<circle cx="${gx - gr * 0.35}" cy="${gy - gr * 0.35}" r="${gr * 0.28}" fill="#fff" opacity=".3"/>`;
}

// ---------- Teile ----------
const SAISONAL = (s: SaisonId) => ({ angebot: s, nurInSaison: s });
export const KIEZ: Ware[] = [
  { id: "kiez.schild", art: "kiez", name: "Haltestellenschild", preis: 0, platz: "schild", ebene: 5, text: "Dein Heimathalt – der Anfang von allem.",
    svg: () => `<rect x="262" y="104" width="4" height="64" rx="1" fill="${P.metall}" ${K}/><circle cx="264" cy="100" r="13" fill="${P.gelb}" ${K}/><circle cx="264" cy="100" r="9.5" fill="#16a34a"/><text x="264" y="104.5" text-anchor="middle" font-size="12" font-weight="800" fill="${P.gelb}" font-family="system-ui">H</text>` },
  { id: "kiez.bank", art: "kiez", name: "Bank", preis: 20, platz: "bank", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 4, text: "Zum Warten auf die nächste Bahn.",
    // Parkbank: Metallgestell mit Füßen, drei Sitz- und zwei Lehnenlatten; Sitzfläche bei y = 149
    svg: () => `<g>
      <path d="M205 160 L206.5 149 M235 160 L233.5 149 M206.5 149 L205 138 M233.5 149 L235 138" stroke="#334155" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M203 160 h5 M232 160 h5" stroke="#334155" stroke-width="2" stroke-linecap="round"/>
      ${kasten(201, 136.5, 38, 3.4, P.holz, 1.4)}${kasten(201, 141, 38, 3.4, P.holz, 1.4)}
      ${kasten(199, 147, 42, 2.6, P.holz, 1.2)}${kasten(199.5, 149.4, 41, 2.6, dunkler(P.holz, 0.92), 1.2)}
      <path d="M208 152 L211 156 M232 152 L229 156" stroke="#334155" stroke-width="1.4"/></g>` },
  { id: "kiez.laterne", art: "kiez", name: "Laterne", preis: 30, platz: "laterne", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 4, text: "Macht abends den Kiez gemütlich.",
    svg: (k) => `<g class="kz-laternenlicht">${licht(290, 92, 26, k)}</g><rect x="288.5" y="98" width="3" height="68" rx="1" fill="${P.metall}" ${K}/><path d="M284 166 h12 v-3 h-12 Z" fill="${P.metall}" ${K}/>
      <path class="kz-glas" d="M283 84 L297 84 L295 98 L285 98 Z" fill="${k.nacht ? "#fde68a" : "#fef9c3"}" ${K}/><path d="M281 84 L299 84 L290 77 Z" fill="${P.metall}" ${K}/><circle cx="290" cy="76" r="1.6" fill="${P.metall}"/>` },
  { id: "kiez.baum", art: "kiez", name: "Baum", preis: 40, platz: "gruen1", effekte: [{ art: "wohlfuehl", prozent: 3 }], ebene: 3, text: "Schatten und ein bisschen Grün.",
    svg: () => `<path d="M149 160 L150.5 114 Q152 110 153.5 114 L155 160 Z" fill="#92400e" ${K}/><g class="kz-wind"><path d="M152 130 L143 121 M153 124 L161 117" stroke="#92400e" stroke-width="2.2" stroke-linecap="round"/>${krone([[140, 104, 11], [152, 92, 14], [165, 103, 11], [146, 112, 10], [159, 113, 10], [152, 104, 12]], P.gruen)}</g>` },
  { id: "kiez.blumen", art: "kiez", name: "Blumenkübel", preis: 40, platz: "gruen2", effekte: [{ art: "wohlfuehl", prozent: 3 }], ebene: 7, text: "Zwei Kübel mit bunten Blumen am Gehweg.",
    // Zwei Terrakotta-Kübel statt Beet – überschneiden sich nicht mit Stand/Terrasse
    svg: () => [[14, ["#f43f5e", P.gelb, P.lila]], [34, [P.orange, "#38bdf8", "#f43f5e"]]].map(([x, farben]) => {
      const cx = x as number;
      const bl = (farben as string[]).map((c, i) => { const bx = cx - 4 + i * 4, by = 166 - (i % 2) * 3; return `<path d="M${bx} ${by + 2} Q${bx + (i - 1) * 0.6} ${by + 6} ${cx - 1 + i} 176" stroke="${P.gruenDunkel}" stroke-width="1.2" fill="none"/><path d="M${bx - 1.6} ${by + 5} q1.6 -1.4 2.4 .6" fill="${P.gruen}"/>${[0, 72, 144, 216, 288].map((w) => `<ellipse cx="${(bx + Math.cos((w * Math.PI) / 180) * 1.7).toFixed(1)}" cy="${(by + Math.sin((w * Math.PI) / 180) * 1.7).toFixed(1)}" rx="1.3" ry="1.3" fill="${c}"/>`).join("")}<circle cx="${bx}" cy="${by}" r="1" fill="#fde047"/>`; }).join("");
      return `${bl}<path d="M${cx - 7.5} 175 H${cx + 7.5} L${cx + 5.5} 189 H${cx - 5.5} Z" fill="#c2410c" ${K}/><rect x="${cx - 8.5}" y="173.4" width="17" height="3.4" rx="1.2" fill="#9a3412" ${K}/><path d="M${cx + 2.5} 178 L${cx + 1.8} 187" stroke="#9a3412" stroke-width="1.2" opacity=".6"/>`;
    }).join("") },
  // Fahrrad mit Seitenständer: Reifen mit heller Felge (auch auf dunklem Grund sichtbar), Schutzbleche, Kette, Ständer
  { id: "kiez.fahrrad", art: "kiez", name: "Fahrrad mit Ständer", preis: 60, platz: "fahrrad", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 7, text: "Dein Rad an der Haltestelle – deine Figur fährt damit Runden.",
    svg: () => `<g class="kz-rad">
      ${[257, 283].map((x) => `<circle cx="${x}" cy="180" r="8" fill="none" stroke="#1f2937" stroke-width="2.6"/><circle cx="${x}" cy="180" r="6.4" fill="none" stroke="#cbd5e1" stroke-width=".9"/><path d="M${x} 173.6 V186.4 M${x - 6.4} 180 H${x + 6.4} M${x - 4.5} 175.5 L${x + 4.5} 184.5 M${x - 4.5} 184.5 L${x + 4.5} 175.5" stroke="#94a3b8" stroke-width=".5"/><circle cx="${x}" cy="180" r="1.3" fill="#475569"/>`).join("")}
      <path d="M248 179 Q249 170.5 257 170.5 Q262 170.5 264 174 M274.5 174 Q277 170.5 283 170.5 Q290 170.5 291.5 177" fill="none" stroke="${P.metall}" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M257 180 L266 168.5 L279.5 168.5 L283 180 M266 168.5 L270.5 180 L257 180 M279.5 168.5 L277.8 162.5" fill="none" stroke="${P.blau}" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M273.6 162.5 Q277.8 160.6 281.6 162.3" fill="none" stroke="#1f2937" stroke-width="1.8" stroke-linecap="round"/><circle cx="281.8" cy="162.4" r="1.1" fill="#1f2937"/>
      <path d="M265.5 168.5 V165.6" stroke="#1f2937" stroke-width="1.5"/><path d="M261.5 165.6 Q265.6 163.6 270 165.4 L269.3 167 H262.2 Z" fill="#1f2937"/>
      <circle cx="270.5" cy="180" r="2.4" fill="none" stroke="#475569" stroke-width="1.1"/><path d="M270.5 177.6 L257 178.6 M270.5 182.4 L257 181.4" stroke="#475569" stroke-width=".7"/>
      <path d="M270.5 180 L268.4 183.4" stroke="#1f2937" stroke-width="1.2" stroke-linecap="round"/><rect x="266.4" y="183.2" width="3.4" height="1.4" rx=".6" fill="#1f2937"/>
      <path d="M270 180.5 L274.5 189.2" stroke="#334155" stroke-width="1.5" stroke-linecap="round"/><path d="M273.2 189.3 H276.3" stroke="#334155" stroke-width="1.3" stroke-linecap="round"/>
    </g>` },
  { id: "kiez.haeuschen", art: "kiez", name: "Wartehäuschen", preis: 80, platz: "halt", effekte: [{ art: "wartende", proTag: 2 }, { art: "wohlfuehl", prozent: 2 }], ebene: 3, text: "Trocken warten, auch wenn's regnet.",
    svg: (k) => `${kasten(192, 102, 58, 6, P.metall, 2)}<rect x="194" y="108" width="54" height="52" fill="${P.glas}" opacity="${k.nacht ? 0.25 : 0.5}"/><rect x="194" y="108" width="3" height="52" fill="${P.metall}"/><rect x="245" y="108" width="3" height="52" fill="${P.metall}"/>${glanz(200, 112, 40)}${kasten(214, 113, 16, 20, P.weiss, 1)}<path d="M217 118 H227 M217 122 H227 M217 126 H224" stroke="#64748b" stroke-width="1"/>` },
  { id: "kiez.seil", art: "kiez", name: "Springseil", preis: 25, platz: "sport1", ebene: 8, sport: "seil", text: "Deine Figur springt Seil.",
    svg: () => `<path d="M114 191 q5 -7 10 0 q5 7 10 0" fill="none" stroke="#7c2d12" stroke-width="2"/><rect x="110" y="187" width="4" height="7" rx="1.5" fill="${P.rot}" ${K}/><rect x="134" y="187" width="4" height="7" rx="1.5" fill="${P.rot}" ${K}/>` },
  { id: "kiez.matte", art: "kiez", name: "Yogamatte", preis: 30, platz: "sport2", ebene: 6, sport: "yoga", text: "Deine Figur macht Yoga.",
    svg: () => `${kasten(152, 186, 56, 5, P.lila, 2.5)}` },
  { id: "kiez.ball", art: "kiez", name: "Ball", preis: 35, platz: "sport3", ebene: 8, sport: "ball", text: "Deine Figur dribbelt.",
    svg: () => `<circle cx="214" cy="190" r="6" fill="${P.orange}" ${K}/><path d="M208.5 190 H219.5 M214 184.5 V195.5" stroke="#1f2937" stroke-width=".8"/><circle cx="212" cy="188" r="1.4" fill="#fff8"/>` },
  { id: "kiez.stand", art: "kiez", name: "Verkaufsstand", preis: 100, platz: "markt", ebene: 7, effekte: [{ art: "stand", proTag: 4, stufe: 1 }],
    text: "Verkauft Saisonware. Mehr Verkehr = mehr Kundschaft.",
    // Optik je Stufe: 1 Holzstand, 2 Theke mit Regal und Schild, 3 Markthalle mit Dach und Säulen.
    // Zeigt die tatsächlich angebotenen Produkte (eigene + Handelsware), Dach höher, damit die Figur dahinter zu sehen ist.
    svg: (k) => {
      const stufe = k.hat?.("kiez.stand.3") ? 3 : k.hat?.("kiez.stand.2") ? 2 : 1;
      const sym = k.produktSymbole.slice(0, stufe === 3 ? 5 : stufe === 2 ? 4 : 3);
      const waren = (y: number, x0: number, x1: number, gr: number) => sym.map((s, i, l) => `<text x="${(x0 + ((x1 - x0) * (i + 0.5)) / l.length).toFixed(1)}" y="${y}" text-anchor="middle" font-size="${gr}">${s}</text>`).join("");
      if (stufe === 3) return `<g transform="translate(-14 0)">
        <path d="M54 136 L88 122 L122 136 Z" fill="#7c2d12" ${K}/><rect x="54" y="135" width="68" height="5" fill="#9a3412" ${K}/>
        <text x="88" y="133" text-anchor="middle" font-size="5.5" font-weight="800" fill="#fde68a" font-family="system-ui">MARKTHALLE</text>
        <rect x="57" y="140" width="3.4" height="22" fill="${P.holzDunkel}"/><rect x="115.6" y="140" width="3.4" height="22" fill="${P.holzDunkel}"/>
        ${markise(56, 120, 148, 8, "#16a34a")}
        ${kasten(56, 162, 64, 24, P.creme, 2)}<rect x="58" y="160" width="60" height="3" fill="${P.holz}"/>${waren(178, 58, 118, 10)}</g>`;
      if (stufe === 2) return `<g transform="translate(-12 0)">
        ${markise(58, 118, 146, 9, P.blau)}<rect x="62" y="146" width="2.4" height="16" fill="${P.holzDunkel}"/><rect x="112" y="146" width="2.4" height="16" fill="${P.holzDunkel}"/>
        ${kasten(60, 162, 56, 24, P.creme, 2)}<rect x="66" y="166" width="44" height="2" fill="${P.holz}"/>
        <rect x="76" y="129" width="24" height="7" rx="1.5" fill="#fff" ${K}/><text x="88" y="134.4" text-anchor="middle" font-size="5" font-weight="800" fill="${P.blau}" font-family="system-ui">THEKE</text>
        ${waren(180, 60, 116, 10.5)}</g>`;
      return `<g transform="translate(-10 0)">${kasten(64, 162, 46, 24, P.creme, 2)}${markise(60, 114, 146, 9, P.rot)}<rect x="66" y="146" width="2" height="16" fill="${P.holzDunkel}"/><rect x="106" y="146" width="2" height="16" fill="${P.holzDunkel}"/>${waren(180, 64, 110, sym.length > 1 ? 11 : 13)}</g>`;
    } },
  { id: "kiez.stand.2", art: "kiez", name: "Stand: Theke", preis: 180, platz: "markt", ebene: 0, voraussetzung: "kiez.stand", effekte: [{ art: "stand", proTag: 4, stufe: 2 }],
    text: "Größere Theke: verkauft zusätzlich die Spezialität deiner Haltestelle.", svg: () => "" },
  { id: "kiez.stand.3", art: "kiez", name: "Stand: Markthalle", preis: 350, platz: "markt", ebene: 0, voraussetzung: "kiez.stand.2", effekte: [{ art: "stand", proTag: 4, stufe: 3 }],
    text: "Drittes Produkt – passend zur Umgebung (Kino, Stadion, Zoo …) oder zur Jahreszeit.", svg: () => "" },
  { id: "kiez.kiosk", art: "kiez", name: "Kiosk", preis: 120, platz: "kiosk", ebene: 2, effekte: [{ art: "einkommen", proTag: 3 }], text: "Zeitung, Kaffee, Brezel – bringt 3 Funken am Tag.",
    svg: (k) => `${kasten(98, 108, 40, 52, P.creme, 1)}${markise(94, 142, 108, 11, "#16a34a")}${fenster(104, 120, 28, 14, k)}<g class="kz-gucker"><circle cx="118" cy="131" r="5" fill="#fde2c8" ${K}/><circle cx="116.4" cy="130" r=".8" fill="#1f2937"/><circle cx="119.6" cy="130" r=".8" fill="#1f2937"/></g><text x="117" y="150" text-anchor="middle" font-size="7" font-weight="700" fill="#92400e" font-family="system-ui">KIOSK</text>` },
  { id: "kiez.brunnen", art: "kiez", name: "Brunnen", preis: 150, platz: "platz", effekte: [{ art: "wohlfuehl", prozent: 4 }], ebene: 6, text: "Plätschert leise vor sich hin.",
    svg: () => `<path d="M300 180 V172 H344 V180 Q322 186 300 180 Z" fill="${P.stein}" ${K}/><ellipse cx="322" cy="172" rx="22" ry="4.5" fill="#38bdf8" ${K}/>${kasten(319, 154, 6, 18, P.stein, 1)}<path d="M322 154 q-8 -6 -12 6 M322 154 q8 -6 12 6" fill="none" stroke="#38bdf8" stroke-width="2" class="kz-wasser"/>` },
  { id: "kiez.cafe", art: "kiez", name: "Café", preis: 200, platz: "eck", ebene: 1, effekte: [{ art: "einkommen", proTag: 5 }], text: "Kaffee mit Blick auf die Haltestelle – 5 Funken am Tag.",
    svg: (k) => `${kasten(8, 64, 80, 96, P.rosa, 1)}${kasten(6, 58, 84, 8, "#7f1d1d", 1)}${fenster(16, 76, 18, 18, k)}${fenster(62, 76, 18, 18, k)}<g class="kz-gucker"><circle cx="71" cy="90" r="5.5" fill="#c68a5c" ${K}/><path d="M65.5 88 Q71 81 76.5 88" fill="#2b1d14"/><circle cx="69.4" cy="89.5" r=".8" fill="#1f2937"/><circle cx="72.6" cy="89.5" r=".8" fill="#1f2937"/></g><path d="M12 112 L84 112 L80 102 L16 102 Z" fill="#16a34a" ${K}/>${fenster(16, 116, 26, 30, k)}<rect x="52" y="118" width="18" height="42" fill="#1f1209"/><g class="kz-tuer" style="transform-origin:52px 139px">${kasten(52, 118, 18, 42, "#7c2d12", 1)}</g><text x="48" y="64.5" text-anchor="middle" font-size="6" font-weight="700" fill="#fff" font-family="system-ui">CAFÉ</text>
      <g class="kz-terrasse"><rect x="14" y="146" width="18" height="2.6" rx="1" fill="${P.weiss}" ${K}/><rect x="22" y="148.6" width="2" height="10.4" fill="${P.metall}"/><rect x="18" y="158.4" width="10" height="1.6" rx=".8" fill="${P.metall}"/>
        <path d="M8 148 V159 M8 152 H13 V159" stroke="${P.metall}" stroke-width="1.6" fill="none"/><path d="M38 148 V159 M38 152 H33 V159" stroke="${P.metall}" stroke-width="1.6" fill="none"/>
        <g class="kz-tasse"><rect x="25" y="142.4" width="3.6" height="3.6" rx=".8" fill="#fff" ${K}/><path d="M25.7 141.4 q.4 -1.4 0 -2.6 M27.7 141.4 q.4 -1.4 0 -2.6" stroke="#cbd5e1" stroke-width=".6" fill="none"/></g></g>` },
  { id: "kiez.friseur", art: "kiez", name: "Friseur", preis: 260, platz: "eck", ebene: 1, effekte: [{ art: "einkommen", proTag: 4 }],
    text: "Frisur deiner Stadt · 4 ✦ am Tag.",
    svg: (k) => `${kasten(8, 64, 80, 96, "#bfdbfe", 1)}${kasten(6, 58, 84, 8, "#1e3a8a", 1)}<text x="48" y="64.5" text-anchor="middle" font-size="6" font-weight="700" fill="#fff" font-family="system-ui">FRISEUR</text>
      ${fenster(16, 74, 18, 18, k)}${fenster(62, 74, 18, 18, k)}
      ${markise(12, 84, 108, 9, "#1e3a8a")}
      ${fenster(16, 114, 32, 32, k)}<ellipse cx="32" cy="124" rx="6" ry="7.5" fill="#e0f2fe" stroke="#94a3b8" stroke-width="1"/><path d="M27 146 V137 Q32 133 37 137 V146" fill="#dc2626" ${K}/>
      <rect x="54" y="116" width="18" height="44" fill="#0f172a"/><g class="kz-tuer" style="transform-origin:54px 138px">${kasten(54, 116, 18, 44, "#1e3a8a", 1)}<circle cx="68" cy="139" r="1.2" fill="#fbbf24"/></g>
      <g class="kz-meister"><circle cx="22" cy="126" r="4.4" fill="#c68a5c" ${K}/><path d="M17.6 124.5 Q22 118 26.4 124.5" fill="#1f2937"/><circle cx="20.6" cy="126" r=".7" fill="#1f2937"/><circle cx="23.4" cy="126" r=".7" fill="#1f2937"/><path d="M17 146 V134 Q22 130 27 134 V146 Z" fill="#fff" ${K}/>
        <g class="kz-meister-arm" style="transform-origin:25.6px 135px"><path d="M25.6 135 L31 129" stroke="#1f2937" stroke-width="3.6" stroke-linecap="round"/><path d="M25.6 135 L31 129" stroke="#f1f5f9" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="31.4" cy="128.4" r="1.8" fill="#c68a5c" stroke="#1f2937" stroke-width=".7"/>
          <g transform="translate(33.6 125.6) rotate(-30)"><circle cx="-.9" cy="1.6" r=".9" fill="none" stroke="#475569" stroke-width=".6"/><circle cx=".9" cy="1.6" r=".9" fill="none" stroke="#475569" stroke-width=".6"/><path d="M-.5 .9 L.9 -2.6 M.5 .9 L-.9 -2.6" stroke="#94a3b8" stroke-width=".7"/></g></g></g>
      <g><rect x="78" y="112" width="6" height="28" rx="3" fill="#fff" ${K}/><clipPath id="kz-pol"><rect x="78" y="112" width="6" height="28" rx="3"/></clipPath><g clip-path="url(#kz-pol)"><g class="kz-barbier">${[-2, -1, 0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M78 ${110 + i * 6} l6 -4 v3 l-6 4 Z" fill="${i % 2 ? "#2563eb" : "#dc2626"}"/>`).join("")}</g></g><rect x="78" y="112" width="6" height="28" rx="3" fill="none" ${K}/><circle cx="81" cy="111" r="2.2" fill="#fbbf24" ${K}/><circle cx="81" cy="141" r="2.2" fill="#fbbf24" ${K}/></g>
      <g transform="translate(44 96)"><circle cx="-2" cy="2" r="1.6" fill="none" stroke="#fff" stroke-width=".9"/><circle cx="2" cy="2" r="1.6" fill="none" stroke="#fff" stroke-width=".9"/><path d="M-1 1 L2.5 -4 M1 1 L-2.5 -4" stroke="#fff" stroke-width=".9"/></g>` },
  { id: "kiez.depot", art: "kiez", name: "Depot mit Bahn", preis: 300, platz: "depot", ebene: 1, effekte: [{ art: "einkommen", proTag: 8 }], text: "Hier schläft nachts deine Bahn – 8 Funken am Tag.",
    svg: (k) => `${kasten(286, 62, 70, 98, P.steinHell, 1)}<path d="M282 62 L321 40 L360 62 Z" fill="#78716c" ${K}/><path d="M296 160 V104 Q321 80 346 104 V160 Z" fill="#44403c" ${K}/>${kasten(301, 112, 40, 48, "#ea580c", 6)}${fenster(306, 118, 30, 14, k)}<g class="kz-scheinwerfer"><circle cx="309" cy="150" r="9" fill="url(#kz-glow)" class="kz-sw-glow"/><circle cx="333" cy="150" r="9" fill="url(#kz-glow)" class="kz-sw-glow"/><circle cx="309" cy="150" r="2.5" fill="#fde68a" ${K}/><circle cx="333" cy="150" r="2.5" fill="#fde68a" ${K}/></g>` },

  { id: "kiez.funkturm", art: "kiez", name: "Funkturm", preis: 80, platz: "turm", ebene: 0,
    text: "Umkreis 180 statt 80 m · Rucksack mit Antenne.",
    svg: (k) => {
      const st = Math.max(0, Math.min(5, k.turmStufe ?? 0));
      const oben = 70 - st * 9;
      const segs = Array.from({ length: Math.ceil((160 - oben) / 10) }, (_, i) => { const y = 160 - i * 10; const b = 7 - ((160 - y) / (160 - oben)) * 4; return `<path d="M${222 - b} ${y} L${222 + b * 0.7} ${y - 10} M${222 + b} ${y} L${222 - b * 0.7} ${y - 10}" stroke="#94a3b8" stroke-width=".8"/>`; }).join("");
      const wellen = Array.from({ length: st }, (_, i) => `<path class="kz-welle" style="animation-delay:${(i * 0.4).toFixed(1)}s" d="M${213 - i * 5} ${oben - 6 - i * 3} Q222 ${oben - 15 - i * 6} ${231 + i * 5} ${oben - 6 - i * 3}" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-linecap="round"/>`).join("");
      return `<path d="M215 160 L219.5 ${oben} H224.5 L229 160 Z" fill="none" stroke="#64748b" stroke-width="1.6" stroke-linejoin="round"/>${segs}
        ${st ? Array.from({ length: Math.min(st, 3) }, (_, i) => `<rect x="${i % 2 ? 224 : 215.5}" y="${oben + 8 + i * 12}" width="4.5" height="6" rx="1" fill="#e2e8f0" ${K}/>`).join("") : ""}
        <rect x="221.2" y="${oben - 10}" width="1.6" height="10" fill="#64748b"/><circle class="kz-blink" cx="222" cy="${oben - 11}" r="2" fill="#ef4444" ${K}/>${wellen}`;
    } },
  // Haustiere (immer sichtbar, laufen umher)
  { id: "kiez.hase", art: "kiez", name: "Hase", preis: 60, platz: "tier1", ebene: 9, angebot: "ostern", effekte: [{ art: "haustier" }], text: "Kiez-Haustier – hoppelt herum. Nur zu Ostern im Laden.",
    svg: () => `<g transform="translate(176 4)"><g class="kz-hopsen"><ellipse cx="124" cy="186" rx="8" ry="6" fill="#e7e5e4" ${K}/><circle cx="131" cy="180" r="4.5" fill="#e7e5e4" ${K}/><path d="M130 176 q-1 -9 1 -10 q2 1 1 10 M133 176 q1 -8 3 -8 q1 2 -1 9" fill="#e7e5e4" ${K}/><circle cx="132.5" cy="179.5" r=".9" fill="#1f2937"/><circle cx="116" cy="185" r="2.4" fill="#fff" ${K}/></g></g>` },
  { id: "kiez.huhn", art: "kiez", name: "Huhn", preis: 50, platz: "tier2", ebene: 9, angebot: "ostern", effekte: [{ art: "haustier" }], text: "Kiez-Haustier – pickt Körner. Nur zu Ostern im Laden.",
    svg: () => `<g class="kz-picken"><ellipse cx="346" cy="186" rx="7" ry="6" fill="#fff" ${K}/><circle cx="352" cy="179" r="3.6" fill="#fff" ${K}/><path d="M355 179 l3 1 l-3 1 Z" fill="${P.orange}"/><path d="M351 175 q1 -3 2 0 q1 -3 2 0" fill="${P.rot}"/><circle cx="352.6" cy="178.3" r=".8" fill="#1f2937"/><path d="M344 192 v3 M348 192 v3" stroke="${P.orange}" stroke-width="1.2"/></g>` },

  // Weihnachten
  { id: "kiez.weihnachtsbaum", art: "kiez", name: "Weihnachtsbaum", preis: 80, platz: "saison-hinten", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 2, ...SAISONAL("weihnachten"), text: "Mit Kugeln und Stern – leuchtet in der Weihnachtszeit.",
    svg: (k) => `${licht(182, 96, 16, k)}<rect x="179" y="150" width="6" height="10" fill="#92400e" ${K}/>${[[182, 104, 12], [182, 118, 16], [182, 134, 20]].map(([x, y, w]) => `<path d="M${x} ${y! - 12} L${x! + w!} ${y! + 16} H${x! - w!} Z" fill="${P.gruenDunkel}" ${K}/>`).join("")}${[[176, 120, P.rot], [189, 128, P.gelb], [174, 142, P.blau], [192, 146, P.rot], [183, 136, P.gelb]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.3" fill="${c}" ${K}/>`).join("")}<path d="M182 86 l2 4 l4 .5 l-3 3 l1 4 l-4 -2 l-4 2 l1 -4 l-3 -3 l4 -.5 Z" fill="${P.gelb}" ${K}/>` },
  { id: "kiez.lichterkette", art: "kiez", name: "Lichterkette", preis: 40, platz: "saison-dach", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 10, ...SAISONAL("weihnachten"), text: "Vom Wartehäuschen (oder einer Stange) bis zum Haltestellenmast.",
    svg: (k) => {
      // links am Häuschen-Dach, sonst an einer eigenen Stange; rechts am Mast
      const links = k.hat?.("kiez.haeuschen") ? { x: 193, y: 103, stange: "" } : { x: 196, y: 108, stange: `<rect x="194.8" y="106" width="2.4" height="54" rx="1" fill="${P.metall}" ${K}/>` };
      // rechts am Mast unter dem Schild festgebunden, nicht am Schild selbst
      const r = { x: 262, y: 120 };
      const n = 7;
      const pkt = Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; const x = links.x + (r.x - links.x) * t; const y = links.y + (r.y - links.y) * t + Math.sin(t * Math.PI) * 9; return [x, y] as const; });
      const bogen = `M${links.x} ${links.y} Q${(links.x + r.x) / 2} ${(links.y + r.y) / 2 + 18} ${r.x} ${r.y}`;
      const farben = [P.rot, P.gelb, P.gruen, P.blau];
      const knoten = `<rect x="261" y="118" width="6" height="3.2" rx="1.2" fill="#334155" stroke="#1f2937" stroke-width=".6"/>`;
      return `${links.stange}<path d="${bogen}" fill="none" stroke="#1f2937" stroke-width=".9"/>${knoten}${pkt.map(([x, y], i) => `${k.nacht ? `<circle cx="${x.toFixed(1)}" cy="${(y + 2).toFixed(1)}" r="5" fill="url(#kz-glow)"/>` : ""}<circle class="kz-birne" style="animation-delay:${(i * 0.3).toFixed(1)}s" cx="${x.toFixed(1)}" cy="${(y + 2).toFixed(1)}" r="2" fill="${farben[i % 4]}" ${K}/>`).join("")}`;
    } },
  { id: "kiez.schneemann", art: "kiez", name: "Schneemann", preis: 50, platz: "saison-vorne", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 8, ...SAISONAL("weihnachten"), text: "Mit Karottennase und Schal.",
    svg: () => `<defs><radialGradient id="kz-schnee" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#f1f5f9" stop-opacity=".95"/><stop offset="1" stop-color="#f1f5f9" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="238" cy="191" rx="24" ry="5.5" fill="url(#kz-schnee)"/><ellipse cx="229" cy="190" rx="6" ry="2.4" fill="#fff" opacity=".8"/><ellipse cx="248" cy="191.5" rx="5" ry="2" fill="#fff" opacity=".7"/>
      <circle cx="238" cy="182" r="9" fill="#fff" ${K}/><path d="M233 186 q5 2.5 10 0" stroke="#cbd5e1" stroke-width="1.2" fill="none"/><circle cx="238" cy="167" r="6.5" fill="#fff" ${K}/><path d="M238 167 l6 1.5 l-6 1 Z" fill="${P.orange}"/><circle cx="236" cy="165" r=".9" fill="#1f2937"/><circle cx="240" cy="165" r=".9" fill="#1f2937"/><path d="M232 172 q6 3 12 0 v2.5 q-6 3 -12 0 Z" fill="${P.rot}" ${K}/><rect x="233" y="157" width="10" height="4" fill="#1f2937"/><rect x="235" y="152" width="6" height="6" fill="#1f2937"/>` },
  // Halloween
  { id: "kiez.kuerbis", art: "kiez", name: "Kürbisse", preis: 20, platz: "saison-vorne", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 8, ...SAISONAL("halloween"), text: "Drei Kürbisse am Gehweg.",
    svg: () => [[230, 186, 7], [244, 188, 5], [252, 186, 6]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r! * 0.8}" fill="${P.orange}" ${K}/><path d="M${x} ${y! - r! * 0.8} v-3" stroke="${P.gruenDunkel}" stroke-width="1.6"/>`).join("") },
  { id: "kiez.leuchtkuerbis", art: "kiez", name: "Leuchtkürbis", preis: 40, platz: "saison-hinten", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 8, ...SAISONAL("halloween"), text: "Grinst und leuchtet in der Dunkelheit.",
    svg: (k) => `${licht(182, 148, 18, { ...k, nacht: true })}<ellipse cx="182" cy="150" rx="12" ry="10" fill="${P.orange}" ${K}/><path d="M182 140 v-4" stroke="${P.gruenDunkel}" stroke-width="2"/><path d="M175 147 l3 -3 l3 3 Z M183 147 l3 -3 l3 3 Z M175 153 q7 5 14 0 l-3 1.5 l-2 -1.5 l-2 1.5 l-2 -1.5 l-2 1.5 Z" fill="#fde047"/>` },
  { id: "kiez.fledermaeuse", art: "kiez", name: "Fledermäuse", preis: 30, platz: "saison-himmel", effekte: [{ art: "wohlfuehl", prozent: 1 }], ebene: 11, ...SAISONAL("halloween"), text: "Flattern über dem Kiez.",
    svg: () => `<g class="kz-flattern">${[[120, 40], [150, 28], [230, 46]].map(([x, y]) => `<path d="M${x} ${y} q-5 -5 -10 -1 q3 1 3 4 q3 -3 7 -1 q4 -2 7 1 q0 -3 3 -4 q-5 -4 -10 1 Z" fill="#1f2937"/>`).join("")}</g>` },
  { id: "kiez.schaedel", art: "kiez", name: "Grusel-Schädel", preis: 35, platz: "saison-dach", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 10, ...SAISONAL("halloween"), voraussetzung: "kiez.haeuschen", text: "Sitzt auf dem Dach des Wartehäuschens (braucht das Wartehäuschen).",
    svg: () => `<path d="M215 101 q0 -10 8 -10 q8 0 8 10 v3 h-16 Z" fill="#f5f5f4" ${K}/><circle cx="220" cy="97" r="2" fill="#1f2937"/><circle cx="226" cy="97" r="2" fill="#1f2937"/><path d="M219 104 v-2 M223 104 v-2 M227 104 v-2" stroke="#1f2937" stroke-width=".8"/>` },
  // Ostern
  { id: "kiez.ostereier", art: "kiez", name: "Ostereier", preis: 20, platz: "saison-vorne", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 8, ...SAISONAL("ostern"), text: "Bunt bemalt im Gras versteckt.",
    svg: () => [[230, 189, P.rosa], [240, 191, P.gelb], [250, 189, "#7dd3fc"]].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="5.2" fill="${c}" ${K}/><path d="M${Number(x) - 3.6} ${y} q3.6 -2 7.2 0" stroke="#fff" stroke-width="1" fill="none"/>`).join("") },
  // Sommer
  { id: "kiez.sonnenschirm", art: "kiez", name: "Sonnenschirm", preis: 30, platz: "saison-hinten", effekte: [{ art: "wohlfuehl", prozent: 2 }], ebene: 2, ...SAISONAL("sommer"), text: "Schatten für heiße Tage.",
    svg: () => `<rect x="181" y="112" width="2.4" height="48" fill="${P.metall}"/><path d="M160 116 Q182 92 204 116 Z" fill="${P.rot}" ${K}/><path d="M167 116 Q172 101 182 98 M197 116 Q192 101 182 98" stroke="#fff" stroke-width="3" fill="none"/>` },
];

/** Funkenantenne: Ausrüstung in Stufen (eigene Stufe, unabhängig vom Hut – Hüte sind reine Optik). */
export const ANTENNEN: Ware[] = ANTENNE.preis.slice(1).map((preis, i) => ({
  id: `ausruestung.antenne.${i + 1}`, art: "ausruestung" as const, name: `Funkturm-Ausbau ${i + 1}`, preis, ebene: 0,
  effekte: [{ art: "fundradius" as const, stufe: i + 1 }], voraussetzung: i ? `ausruestung.antenne.${i}` : "kiez.funkturm",
  text: `Entdeckt unterwegs Funken im Umkreis von ${ANTENNE.radius[i + 2]} m (bisher ${ANTENNE.radius[i + 1]} m), im Schnitt ${String(ANTENNE.funkenJeStufe[i + 2]).replace(".", ",")} ✦ je Fund.`, svg: () => "",
}));

export const ALLE_WAREN: Ware[] = [...KIEZ, ...ANTENNEN];
export const WARE_NACH_ID = new Map(ALLE_WAREN.map((w) => [w.id, w]));

/** Fund-Stufe: 0 ohne Turm, 1 Funkturm gebaut, 2–6 mit Ausbau 1–5. */
export function fundStufe(gekauft: Record<string, unknown>): number {
  return gekauft["kiez.funkturm"] ? 1 + antennenStufe(gekauft) : 0;
}
/** Ausbaustufe des Funkturms (0–5) aus dem Gekauften. */
export function antennenStufe(gekauft: Record<string, unknown>): number {
  let s = 0;
  for (const w of ANTENNEN) for (const e of w.effekte ?? []) if (e.art === "fundradius" && gekauft[w.id]) s = Math.max(s, e.stufe);
  return s;
}
/** Steht die Ware gerade im Laden? (Saison-Angebot, Voraussetzung, nicht nur Auszeichnung) */
export function imLaden(w: Ware, gekauft: Record<string, unknown>, saisons: SaisonId[]): boolean {
  if (w.preis === null || w.preis <= 0) return false;
  if (w.angebot && !saisons.includes(w.angebot) && !gekauft[w.id]) return false;
  if (w.voraussetzung && !gekauft[w.voraussetzung]) return false;
  return true;
}
/**
 * Was man im Kiez wieder wegräumen kann. Gebäude, Stand, Brunnen, Funkturm und Schild bleiben je Kiez für immer;
 * Deko, Sportgeräte, Tiere und Saisonsachen lassen sich ausblenden (dann ohne Wohlfühl-Bonus) und wieder aufstellen.
 */
const FESTE_PLAETZE = new Set(["halt", "markt", "kiosk", "platz", "eck", "depot", "turm", "schild"]);
export const ausblendbar = (w: Pick<Ware, "art" | "platz">) => w.art === "kiez" && !FESTE_PLAETZE.has(w.platz ?? "");

/** Plätze mit Gebäude-Auswahl (Kiez-Inventar): je Platz steht genau ein Gebäude, die anderen sind eingelagert. */
export const WAHL_PLAETZE = ["eck", "kiosk", "depot"] as const;
export function platzWahl(platz: string, gekauft: Record<string, unknown>, platziert: Record<string, string> = {}): string | null {
  const owned = KIEZ.filter((w) => w.platz === platz && gekauft[w.id]).map((w) => w.id);
  if (!owned.length) return null;
  return platziert[platz] && owned.includes(platziert[platz]!) ? platziert[platz]! : owned[0]!;
}
/** Steht dieses Teil gerade im Kiez? (Auswahl je Platz, Saison) */
export function sichtbar(w: Ware, gekauft: Record<string, unknown>, platziert: Record<string, string> = {}, saisons?: SaisonId[]): boolean {
  if (w.preis !== 0 && !gekauft[w.id]) return false;
  // braucht ein anderes Teil (z. B. Schädel aufs Wartehäuschen) – ohne dieses nicht zeichnen
  if (w.art === "kiez" && w.voraussetzung && !gekauft[w.voraussetzung]) return false;
  if (saisons && w.nurInSaison && !saisons.includes(w.nurInSaison)) return false;
  if (w.platz && (WAHL_PLAETZE as readonly string[]).includes(w.platz)) return platzWahl(w.platz, gekauft, platziert) === w.id;
  return true;
}

/** Stand-Stufe aus dem Gekauften. */
export function standStufe(gekauft: Record<string, unknown>): number {
  let s = 0;
  for (const w of KIEZ) for (const e of w.effekte ?? []) if (e.art === "stand" && gekauft[w.id]) s = Math.max(s, e.stufe);
  return s;
}
/** Wirtschaftsposten aller gebauten, gerade sichtbaren Teile (Saison-Deko nur in ihrer Saison), Stand nur höchste Stufe. */
export function postenVon(gekauft: Record<string, unknown>, saisons: SaisonId[], platziert: Record<string, string> = {}): { effekt: Effekt; platzFaktor: number; ware: string }[] {
  const stufe = standStufe(gekauft);
  return KIEZ.filter((w) => gekauft[w.id] && sichtbar(w, gekauft, platziert, saisons)).flatMap((w) => (w.effekte ?? [])
    .filter((e) => e.art !== "stand" || e.stufe === stufe)
    .map((effekt) => ({ effekt, platzFaktor: PLATZ_FAKTOR.get(w.platz ?? "") ?? 1, ware: w.id })));
}
export const effekteVon = (gekauft: Record<string, unknown>) => ALLE_WAREN.filter((w) => gekauft[w.id]).flatMap((w) => w.effekte ?? []);

/** Grundübungen immer; weitere mit dem passenden Kiez-Teil. */
export function sportArten(gekauft: Record<string, unknown>): Sport[] {
  const s: Sport[] = ["hampelmann", "kniebeuge", "joggen", "strecken"];
  for (const w of KIEZ) if (w.sport && gekauft[w.id]) s.push(w.sport);
  return s;
}

/** Szene (viewBox 360×200): Himmel, Gehweg und alle gebauten Teile an ihren festen Plätzen. */
// ---------- Ortschaften: Hintergrund je Kiez, freigeschaltet durch Errungenschaften ----------
export type Ortschaft = "stadt" | "berge" | "ostsee" | "nordsee" | "land" | "kanallichter" | "fruehschicht" | "regenlinie" | "osterfahrt" | "seebrise" | "geisterbahn" | "winterdorf";
/** extra: Ko-fi-Dankeschön, freigeschaltet über das Konto statt über einen Meilenstein. */
export const ORTSCHAFTEN: { id: Ortschaft; name: string; meilenstein: string | null; extra?: string; text: string }[] = [
  { id: "stadt", name: "Stadt", meilenstein: null, text: "Häuserzeile im Hintergrund – von Anfang an." },
  { id: "land", name: "Auf dem Land", meilenstein: "land", text: "Felder, Scheune und Windrad – für 25 verschiedene Stationen." },
  { id: "berge", name: "In den Bergen", meilenstein: "berge", text: "Gipfel mit Schnee – für eine begleitete Fahrt in den Alpen (südlich von 47,8° N)." },
  { id: "ostsee", name: "An der Ostsee", meilenstein: "ostsee", text: "Strand, Strandkorb, ruhiges Meer – für eine begleitete Fahrt an der Ostseeküste." },
  { id: "nordsee", name: "An der Nordsee", meilenstein: "nordsee", text: "Deich, Leuchtturm, Wellen – für eine begleitete Fahrt an der Nordseeküste." },
  { id: "fruehschicht", name: "Bahnsteig Frühschicht", meilenstein: null, extra: "kulisse.fruehschicht", text: "Bahnsteig im ersten Licht mit einfahrender Bahn – Kollektion „Frühschicht“." },
  { id: "regenlinie", name: "Regenlinie", meilenstein: null, extra: "kulisse.regenlinie", text: "Regen am Bahnsteig mit Pfützen – Kollektion „Regenlinie“." },
  { id: "osterfahrt", name: "Blütenkulisse", meilenstein: null, extra: "kulisse.osterfahrt", text: "Frühlingsbahnsteig voller Blüten – Kollektion „Osterfahrt“." },
  { id: "seebrise", name: "Seebrise am Wasser", meilenstein: null, extra: "kulisse.seebrise", text: "Bahnsteig am See – Kollektion „Seebrise“." },
  { id: "geisterbahn", name: "Geisterbahn", meilenstein: null, extra: "kulisse.geisterbahn", text: "Laternen, Nebel und die Geisterbahn – Kollektion „Geisterbahn“." },
  { id: "winterdorf", name: "Winterdorf", meilenstein: null, extra: "kulisse.winterdorf", text: "Verschneites Dorf mit Markt und beleuchteter Tram – Kollektion „Winterdorf“." },
  { id: "kanallichter", name: "Kanallichter", meilenstein: null, extra: "kulisse.kanallichter", text: "Kanal mit Speichern, Uferweg und Tram auf dem Viadukt, tagsüber und nachts – Ko-fi-Dankeschön ab „Kiezatelier“." },
];
/** Ortschaft frei? Meilenstein erreicht, Ko-fi-Extra im Konto oder Testmodus. */
export const ortFrei = (o: (typeof ORTSCHAFTEN)[number], auszeichnungen: Record<string, unknown>, hatExtra: (id: string) => boolean, test: boolean) =>
  // Ko-fi-Kulissen auch im Testmodus nur, wenn abgeholt (Testmodus: im Test abgeholt) – sonst lässt sich das Paket nicht testen
  o.extra ? hatExtra(o.extra) : test || !o.meilenstein || Boolean(auszeichnungen[o.meilenstein]);
/**
 * Kanallichter: vollständiger Hintergrund (Himmel, Kanal, Viadukt mit Tram, Uferweg, Straße, Gehweg) aus der
 * Vorlage, Tag- und Nachtfassung (eigene ID-Präfixe kt-/kn-).
 * Der Text ist je Fassung fest (einmal gebaut). Vorher änderte ein Zähler den Text bei jedem Aufruf – die Szene
 * wurde bei jedem Neuzeichnen (in der Begleitung mehrmals pro Sekunde) komplett neu eingesetzt und die Tram sprang.
 * Die Phase der Tram stellt `tramNachUhr` beim Start der Animation nach der Uhr ein.
 */
const KANAL_FERTIG: Partial<Record<"tag" | "nacht", string>> = {};
function kanallichterSvg(nacht: boolean): string {
  const art = nacht ? "nacht" : "tag";
  return KANAL_FERTIG[art] ??= (nacht ? KANAL_NACHT : KANAL_TAG).replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
}
/** Tram-Fahrt (32 s) nach der Uhr: jede neu eingesetzte Szene zeigt die Tram dort, wo sie gerade ist. */
const TRAM_DAUER_MS = 32_000;
function tramNachUhr(e: AnimationEvent): void {
  if (e.animationName !== "kl-tram-fahrt" || !(e.target instanceof Element)) return;
  for (const a of e.target.getAnimations?.() ?? []) if ((a as CSSAnimation).animationName === "kl-tram-fahrt") a.currentTime = Date.now() % TRAM_DAUER_MS;
}
if (typeof document !== "undefined") document.addEventListener("animationstart", tramNachUhr, true);
/** Bodenschatten unter den Teilen vorne – damit nichts schwebt. */
const schatten = (cx: number, y: number, rx: number) => `<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${(rx * 0.16).toFixed(1)}" fill="rgb(0 0 0 / .22)"/>`;
const SCHATTEN: Record<string, string> = {
  "kiez.brunnen": schatten(322, 183, 25), "kiez.stand": schatten(76, 187, 34), "kiez.fahrrad": schatten(270, 189, 25), "kiez.blumen": schatten(24, 189, 20),
  "kiez.schneemann": schatten(238, 192, 16), "kiez.hase": schatten(302, 192, 10), "kiez.huhn": schatten(346, 194, 8), "kiez.ball": schatten(214, 196, 6),
};
/** Teile, die vorne stehen (vor der Laufbahn der Figur) – alles andere ist Hintergrund. */
const VORNE = new Set(["kiez.blumen", "kiez.fahrrad", "kiez.seil", "kiez.matte", "kiez.ball", "kiez.stand", "kiez.brunnen", "kiez.schneemann", "kiez.kuerbis", "kiez.ostereier", "kiez.hase", "kiez.huhn"]);

// ---------- Naturanimationen: Möwen mit Flügelschlag, Böen mit Wirbel, Wellen mit Schaum ----------
/** Möwen: Flügel heben/senken sich um den Körper (Wechsel aus Schlagen und Gleiten), Flug quer über den Himmel. */
function moewenSvg(): string {
  return [[0, 46, 16, 0.95, 1.5], [-6, 30, 21, 0.75, 1.8], [-11, 58, 26, 1.1, 1.6]].map(([v, y, d, g, f]) => {
    const fl = (seite: 1 | -1) => `<g><path d="M0 0 Q${-3 * seite} -2.6 ${-7.5 * seite} -0.8 Q${-4.2 * seite} -0.2 0 0.8 Z" fill="#f8fafc" stroke="#1f2937" stroke-width=".45" stroke-linejoin="round"/><path d="M${-6.2 * seite} -0.9 L${-7.5 * seite} -0.8" stroke="#1f2937" stroke-width=".9" stroke-linecap="round"/>
      <animateTransform attributeName="transform" type="rotate" values="0;${30 * seite};${-16 * seite};${22 * seite};${-10 * seite};0;0" keyTimes="0;.12;.24;.36;.48;.6;1" dur="${f}s" repeatCount="indefinite"/></g>`;
    return `<g><g transform="scale(${g})">${fl(1)}${fl(-1)}<path d="M-2 0.2 Q0 -1.1 2.6 0.1 Q0.4 1.2 -2 0.2 Z" fill="#f8fafc" stroke="#1f2937" stroke-width=".45"/><path d="M2.5 0 l1.1 .2 l-1.1 .3 Z" fill="#f59e0b"/></g>
      <animateTransform attributeName="transform" type="translate" values="-20 ${y}; 100 ${y! - 7}; 220 ${y! + 3}; 300 ${y! - 4}; 380 ${y}" dur="${d}s" begin="${v}s" repeatCount="indefinite"/></g>`;
  }).join("");
}
/**
 * Windböen: Bahn = Linie → Schlaufe → Welle, die nach rechts weiterströmt. Ein heller Abschnitt wandert die
 * ganze Bahn entlang (mit schwächerem Schweif dahinter), dreht also durch die Schlaufe und läuft als Welle aus;
 * an den Enden blendet er weich ein und aus. Takt 11 s wie das Wiegen der Bäume.
 */
function boeenSvg(nacht: boolean): string {
  // CSS-Animationen statt SMIL (<animate>) – gleiche Werte, gleiche Zeitpunkte, gleiche Kurven je Abschnitt.
  // SMIL tastete die Böen jedes Bild auf dem Hauptthread ab, auch wenn sie unsichtbar waren (~1,4 s je 20 s gemessen).
  const farbe = nacht ? "#c7d2fe" : "#ffffff";
  const bahn = "M0 0 C12 -5 22 3 34 0 S52 -6 62 -4 C70 -3 77 -6 77 -11 C77 -16 69.5 -17.5 67 -13.5 C64.8 -10 69 -6.2 76 -6 C86 -5.8 92 -1 102 -2.5 S118 -7 130 -3.5 S146 1 160 -2";
  return [[66, 0, 0.95, 1.6], [92, 0.7, 0.7, 1.3], [79, 1.3, 0.85, 1.45]].map(([y, v, g, w]) => {
    const fenster = (laenge: number, versatz: number, breite: number, deck: number) => `<path class="kz-boe-strich" d="${bahn}" pathLength="100" stroke="${farbe}" stroke-width="${breite}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${deck}" stroke-dasharray="${laenge} ${200 - laenge}" stroke-dashoffset="${laenge}" style="--l:${laenge};--z:${-100 - versatz};animation-delay:${v}s"/>`;
    return `<g class="kz-boe-zug" opacity="0" transform="translate(-60 ${y})" style="--y:${y}px;--y2:${y! - 2}px;animation-delay:${v}s">
      <g transform="scale(${g})">${fenster(34, 0, w! * 0.55, 0.35)}${fenster(24, 10, w! * 0.8, 0.6)}${fenster(14, 20, w!, 1)}</g></g>`;
  }).join("");
}
/** Wellenlinie mit gleicher Befehlsfolge in zwei Höhen (für weiches Heben/Senken) – nahtlos verschiebbar um eine Periode. */
const wellenPfad = (y: number, amp: number, periode: number, anzahl: number) =>
  `M${-periode} ${y} ${Array.from({ length: anzahl }, () => `q${periode / 4} ${-amp} ${periode / 2} 0 q${periode / 4} ${amp} ${periode / 2} 0`).join(" ")}`;
function wellenSvg(art: "ostsee" | "nordsee", nacht: boolean): string {
  const zeilen = art === "ostsee" ? [[110, 2.2, 3.4, 60, 9, 0.75], [118, 1.6, 2.8, 60, 13, 0.55], [127, 1.4, 2.2, 60, 7, 0.5], [134, 1.2, 1.8, 60, 11, 0.45]]
    : [[114, 3.6, 5.2, 40, 5, 0.85], [121, 3, 4.4, 40, 7, 0.7], [129, 2.6, 3.6, 40, 6, 0.6], [136, 2.2, 3, 40, 8, 0.5]];
  const farbe = nacht ? "#c7d2fe" : "#f0f9ff";
  const anz = Math.ceil(440 / zeilen[0]![3]!) + 2;
  const linien = zeilen.map(([y, a1, a2, per, d, o], i) => `<path d="${wellenPfad(y!, a1!, per!, anz)}" stroke="${farbe}" stroke-width="${1.4 - i * 0.15}" fill="none" opacity="${o}" stroke-linecap="round">
      <animate attributeName="d" values="${wellenPfad(y!, a1!, per!, anz)};${wellenPfad(y!, a2!, per!, anz)};${wellenPfad(y!, a1!, per!, anz)}" dur="${(3.2 + i * 0.7).toFixed(1)}s" repeatCount="indefinite"/>
      <animateTransform attributeName="transform" type="translate" values="0 0;${per! / 2} ${i % 2 ? 1 : -1};${per} 0" dur="${d}s" repeatCount="indefinite"/></path>`).join("");
  // Schaumkronen: kurze helle Bögen, die auftauchen und vergehen
  const schaum = [[40, 116, 0], [130, 124, 1.3], [210, 112, 2.1], [300, 128, 0.7], [90, 131, 2.8], [255, 120, 3.6]].map(([x, y, v]) =>
    `<path d="M${x} ${y} q3 -2.4 6 0 q3 -1.6 5 0" stroke="#fff" stroke-width="1.2" fill="none" stroke-linecap="round" opacity="0"><animate attributeName="opacity" values="0;.9;0" dur="${art === "nordsee" ? 2.6 : 3.4}s" begin="${v}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;5 -.6;9 0" dur="${art === "nordsee" ? 2.6 : 3.4}s" begin="${v}s" repeatCount="indefinite"/></path>`).join("");
  return linien + schaum;
}

function kulisse(ort: Ortschaft, nacht: boolean, winter: boolean): string {
  const gruen = winter ? (nacht ? "#cbd5e1" : "#f1f5f9") : nacht ? "#14532d" : "#86efac";
  switch (ort) {
    case "berge": return `<path d="M-10 150 L50 70 L95 118 L150 52 L215 125 L262 80 L330 132 L370 98 V160 H-10 Z" fill="${nacht ? "#475569" : "#94a3b8"}" ${K}/>
      <path d="M50 70 L38 86 L48 84 L56 90 L64 81 Z M150 52 L134 72 L146 69 L155 76 L166 66 Z M262 80 L250 95 L260 93 L268 98 L275 91 Z" fill="#f8fafc"/>
      <path d="M0 140 Q60 128 120 138 T240 134 T360 140 V160 H0 Z" fill="${gruen}"/>${[[20, 140], [60, 136], [330, 142]].map(([x, y]) => `<path d="M${x} ${y} l6 -16 l6 16 Z" fill="#166534" ${K}/>`).join("")}`;
    case "ostsee": return `<rect y="104" width="360" height="40" fill="${nacht ? "#1e3a8a" : "#38bdf8"}"/>${wellenSvg("ostsee", nacht)}
      <path d="M0 140 Q90 128 180 136 T360 134 V160 H0 Z" fill="${nacht ? "#a8a29e" : "#fde68a"}"/>
      <path d="M0 139.5 Q90 127.5 180 135.5 T360 133.5" stroke="#fff" stroke-width="1.6" fill="none" opacity=".7"><animateTransform attributeName="transform" type="translate" values="0 0;0 -1.8;0 0" dur="4.5s" repeatCount="indefinite"/><animate attributeName="opacity" values=".7;.25;.7" dur="4.5s" repeatCount="indefinite"/></path><g transform="translate(330 116)"><path d="M0 22 V4 Q0 -2 7 -2 H13 V22 Z" fill="#fff" ${K}/><path d="M1 4 H13 V10 H1 Z" fill="#60a5fa"/><rect x="-1" y="20" width="16" height="3" fill="#a16207"/></g>
      ${moewenSvg()}`;
    case "nordsee": return `<rect y="110" width="360" height="34" fill="${nacht ? "#1e3a8a" : "#0ea5e9"}"/>${wellenSvg("nordsee", nacht)}
      <path d="M0 160 L0 132 Q90 116 180 124 T360 128 V160 Z" fill="${gruen}" ${K}/>
      <g transform="translate(150 50)"><path d="M4 76 L8 10 H18 L22 76 Z" fill="#fff" ${K}/><path d="M6.6 50 H19.4 L20.2 62 H5.8 Z M7.8 28 H18.2 L18.9 40 H7.1 Z" fill="#dc2626"/><rect x="6" y="2" width="14" height="9" rx="2" fill="#fde68a" ${K}/><path d="M5 2 L13 -6 L21 2 Z" fill="#dc2626" ${K}/>${nacht ? `<path d="M13 6 L-40 -6 L-40 18 Z" fill="#fde68a" opacity=".35" class="kz-leuchtfeuer"/>` : ""}</g>
      ${moewenSvg()}`;
    case "land": return `<path d="M0 132 Q60 120 120 130 T240 126 T360 132 V160 H0 Z" fill="${gruen}"/>
      ${[0, 1, 2, 3].map((i) => `<path d="M${i * 95} ${136 + (i % 2) * 2} l90 -6 v8 l-90 6 Z" fill="${winter ? "#e2e8f0" : i % 2 ? "#facc15" : "#65a30d"}" opacity=".85"/>`).join("")}
      <g transform="translate(40 92)"><path d="M0 40 V14 L16 2 L32 14 V40 Z" fill="#b91c1c" ${K}/><path d="M10 40 V26 H22 V40" fill="#7f1d1d" ${K}/></g>
      <g transform="translate(300 54)"><path d="M-1.5 80 L-0.8 0 H0.8 L1.5 80 Z" fill="#f1f5f9" ${K}/><g>${[0, 120, 240].map((w) => `<path transform="rotate(${w})" d="M-1.2 -2 Q-3.2 -14 -1.4 -27 Q0 -28.5 1.3 -27 Q2.2 -14 1.4 -2 Z" fill="#f8fafc" ${K}/>`).join("")}<animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="7s" repeatCount="indefinite"/></g><circle r="2.4" fill="#cbd5e1" ${K}/></g>`;
    default: return `${[[8, 90, 28, 60], [40, 76, 24, 74], [66, 94, 30, 56], [196, 84, 26, 66], [226, 70, 22, 80], [250, 92, 34, 58], [330, 80, 30, 70]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${nacht ? "#312e81" : "#cbd5e1"}" opacity=".9"/>${Array.from({ length: Math.floor((h! - 14) / 12) }, (_, r) => Array.from({ length: Math.floor(w! / 9) }, (_, c) => `<rect x="${x! + 3 + c * 9}" y="${y! + 4 + r * 12}" width="4" height="5" fill="${nacht ? (((r + c) * 7) % 3 ? "#fde68a" : "#4338ca") : "#e2e8f0"}"/>`).join("")).join("")}`).join("")}
      <path d="M0 144 Q60 134 120 142 T240 138 T360 144 V160 H0 Z" fill="${gruen}"/>`;
  }
}

export interface SzenenOptionen { symbole?: string[]; platziert?: Record<string, string>; ort?: Ortschaft; schicht?: "alles" | "hinten" | "vorne";
  /** Schild „Offen“/„Zu“ am Stand (nur eigener Kiez; undefined = kein Schild) */
  offen?: boolean }

/**
 * Schild am Stand: grün „Offen“ mit Herz, rot „Zu“ mit Mond. Hängt an zwei Schnüren unter der linken
 * Markisenkante (je Ausbaustufe anders), kein Pfahl und kein Haken mehr.
 */
export function offenSchild(offen: boolean, stufe: 1 | 2 | 3 = 1): string {
  const farbe = offen ? "#16a34a" : "#dc2626";
  // Linke Markisenecke im Bild (Markise x0 + Verschiebung der Stufe) und Unterkante der Bögen
  const ecke = stufe === 3 ? { x: 42, y: 151 } : stufe === 2 ? { x: 46, y: 149 } : { x: 50, y: 149 };
  const cx = ecke.x + 6, oben = ecke.y + 3, b = 22, h = 9, l = cx - b / 2;
  return `<g class="kz-schild-offen" data-offen="${offen}">
    <path d="M${cx - 5} ${ecke.y} L${l + 3} ${oben} M${cx + 5} ${ecke.y} L${l + b - 3} ${oben}" stroke="${P.holzDunkel}" stroke-width=".6" fill="none"/>
    <rect x="${l}" y="${oben}" width="${b}" height="${h}" rx="2.5" fill="${P.creme}" ${K}/><rect x="${l + 1.3}" y="${oben + 1.3}" width="${b - 2.6}" height="${h - 2.6}" rx="1.6" fill="none" stroke="${farbe}" stroke-width=".7"/>
    <text x="${cx - (offen ? 1.6 : 1)}" y="${oben + 6.2}" text-anchor="middle" font-size="4.4" font-weight="800" fill="${farbe}" font-family="system-ui">${offen ? "OFFEN" : "ZU"}</text>
    <text x="${cx + (offen ? 7.4 : 5)}" y="${oben + 6.3}" text-anchor="middle" font-size="3.6">${offen ? "♥" : "☾"}</text></g>`;
}
export function kiezSzene(gekauft: Record<string, unknown>, k: Pick<KiezKontext, "saisons" | "ortsMerkmale" | "heimat">, nacht = false, symboleOderOpt?: string[] | SzenenOptionen, platziertAlt: Record<string, string> = {}): string {
  const o: SzenenOptionen = Array.isArray(symboleOderOpt) || !symboleOderOpt ? { symbole: symboleOderOpt as string[] | undefined, platziert: platziertAlt } : symboleOderOpt;
  const platziert = o.platziert ?? {};
  const schicht = o.schicht ?? "alles";
  const sym = o.symbole?.length ? o.symbole : sortiment(Math.max(1, standStufe(gekauft)), k).map((p) => p.symbol);
  const zk: ZeichenKontext = { nacht, saisons: k.saisons, produktSymbol: sym[0] ?? "🍋", produktSymbole: sym, hat: (id) => Boolean(gekauft[id]), turmStufe: antennenStufe(gekauft) };
  const teile = KIEZ.filter((w) => sichtbar(w, gekauft, platziert, k.saisons))
    .filter((w) => schicht === "alles" || (schicht === "vorne") === VORNE.has(w.id)).sort((a, b) => a.ebene - b.ebene);
  const winter = k.saisons.includes("winter");
  const neu = o.ort ? KULISSE[o.ort] : undefined;
  // Kollektionskulissen als eigenes Bild: getrennte IDs/Animationen, reduzierte Bewegung gilt im Bild
  const hintergrund = schicht === "vorne" ? "" : o.ort === "kanallichter" ? kanallichterSvg(nacht) : neu ? `<image href="${nacht ? neu.nacht : neu.tag}" x="0" y="0" width="360" height="200" preserveAspectRatio="xMidYMid slice"/>` : `<defs><linearGradient id="kz-himmel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${nacht ? "#1e1b4b" : "#7dd3fc"}"/><stop offset="1" stop-color="${nacht ? "#4338ca" : "#e0f2fe"}"/></linearGradient></defs>
  <rect width="360" height="160" fill="url(#kz-himmel)"/>
  ${nacht ? `<circle cx="320" cy="26" r="10" fill="#fef9c3"/><circle cx="316" cy="23" r="10" fill="#312e81"/>${[[40, 20], [90, 40], [200, 18], [250, 36], [150, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#fff"/>`).join("")}` : `<circle cx="36" cy="30" r="13" fill="#fde047"/>`}
  ${kulisse(o.ort ?? "stadt", nacht, winter)}
  <g class="kz-boeen">${boeenSvg(nacht)}</g>
  <rect y="148" width="360" height="52" fill="${nacht ? "#57534e" : P.steinHell}"/>
  <rect y="148" width="360" height="14" fill="${nacht ? "#6b6460" : "#e7e5e4"}"/>${Array.from({ length: 24 }, (_, i) => `<path d="M${i * 15 + 7} 148 V162" stroke="${nacht ? "#57534e" : "#d6d3d1"}" stroke-width=".8"/>`).join("")}
  <path d="M0 162 H360" stroke="#a8a29e" stroke-width="2.4"/><path d="M0 196 H360" stroke="#78716c" stroke-width="2"/>`;
  return `<svg viewBox="0 0 360 200" class="kiez-szene${nacht ? " nacht" : ""}${schicht === "vorne" ? " kiez-vorne" : ""}" ${schicht === "vorne" ? 'aria-hidden="true"' : `role="img" aria-label="Dein Kiez mit ${teile.length} Teilen"`}>
  <defs><radialGradient id="kz-glow${schicht === "vorne" ? "-v" : ""}"><stop offset="0" stop-color="#fde68a" stop-opacity=".9"/><stop offset=".45" stop-color="#fde68a" stop-opacity=".35"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/></radialGradient></defs>
  ${hintergrund}
  <g class="kz-hintergrund" transform="translate(0 -12)">${teile.filter((w) => !VORNE.has(w.id)).map((w) => `<g class="kz-teil" data-id="${w.id}">${w.svg(zk)}</g>`).join("\n  ")}</g>
  <g class="kz-vordergrund" transform="translate(0 5)">${teile.filter((w) => VORNE.has(w.id)).map((w) => `<g class="kz-teil" data-id="${w.id}">${SCHATTEN[w.id] ?? ""}${w.svg(zk)}</g>`).join("\n  ")}${o.offen !== undefined && schicht !== "hinten" && teile.some((w) => w.id === "kiez.stand") ? offenSchild(o.offen, zk.hat?.("kiez.stand.3") ? 3 : zk.hat?.("kiez.stand.2") ? 2 : 1) : ""}</g>
</svg>`.replace(schicht === "vorne" ? /url\(#kz-glow\)/g : /$^/, "url(#kz-glow-v)");
}

/** Szene aus veröffentlichten Teilen (Kiez-Besuch, Kiez eines Freundes): Platzwahl und Ortschaft aus den Teilen. */
export function szeneAusTeilen(teile: readonly string[], nacht: boolean, saisons: SaisonId[], symbole?: string[]): string {
  const gekauft = Object.fromEntries(teile.filter((t) => KIEZ.some((w) => w.id === t)).map((t) => [t, 1]));
  const platziert = Object.fromEntries(teile.flatMap((t) => { const w = KIEZ.find((x) => x.id === t); return w?.platz ? [[w.platz, t]] : []; }));
  const ort = ORTSCHAFTEN.find((o) => teile.includes(`kiez.ort.${o.id}`))?.id ?? "stadt";
  return kiezSzene(gekauft, { saisons, ortsMerkmale: [], heimat: null }, nacht, { platziert, ort, ...(symbole ? { symbole } : {}) });
}

