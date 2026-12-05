/**
 * Hüte (Punkt 7, 0025): das Haupt-Sammelobjekt der Figur – reine Optik, kein Spielvorteil.
 * - Laden-Hüte kosten Funken (besondere teurer), Saison-Hüte nur in ihrer Saison im Laden.
 * - Auszeichnungs-Hüte gibt es NIE im Laden, nur für erreichte Meilensteine (`preis: null`).
 * - Gezeichnet im Kiez-Stil (Kontur 1,2, zwei Töne) in Figur-Koordinaten (Kopf: Mitte 24/18, Radius 11, Scheitel y = 7);
 *   der Hut liegt in der Kopf-Gruppe und kippt mit.
 * - Erweiterbar: neuer Eintrag in HUETE (+ ggf. Meilenstein in MEILENSTEINE). Umhänge/Haustiere folgen derselben Struktur.
 */
import type { SaisonId } from "./wirtschaft.ts";

export type Seltenheit = "normal" | "selten" | "episch" | "legendaer";
export const SELTENHEIT: Record<Seltenheit, { name: string; farbe: string }> = {
  normal: { name: "Normal", farbe: "#64748b" }, selten: { name: "Selten", farbe: "#2563eb" },
  episch: { name: "Episch", farbe: "#9333ea" }, legendaer: { name: "Legendär", farbe: "#d97706" },
};

export interface Hut {
  id: string; name: string; seltenheit: Seltenheit;
  /** Funken im Laden; null = nur als Auszeichnung */
  preis: number | null;
  saison?: SaisonId;
  /** Meilenstein, der den Hut freischaltet */
  meilenstein?: string;
  svg: string;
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
   <rect x="13.2" y="9.5" width="21.6" height="3.4" fill="${band}" ${K}/><path d="M12 12.6 Q24 17 36 12.6 Q30 15.5 24 15.6 Q18 15.5 12 12.6 Z" fill="${schirmF}" ${K}/>${abzeichen}`;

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
    svg: `<path d="M17 9 Q16.5 -2 21 -1 Q24 1 27 -1 Q31.5 -2 31 9 Z" fill="#a16207" ${K}/><path d="M17.5 6.5 H30.5" stroke="#451a03" stroke-width="2"/><path d="M7 7 Q12 12 24 11.5 Q36 12 41 7 Q38 13.5 24 13.6 Q10 13.5 7 7 Z" fill="#854d0e" ${K}/>` },
  { id: "hut.schaffner", name: "Schaffnermütze", seltenheit: "episch", preis: 280,
    svg: schirm("#1e3a8a", "#dc2626", "#111827", `<circle cx="24" cy="7" r="2.3" fill="#fbbf24" ${K}/>`) },
  { id: "hut.kapitaen", name: "Kapitänsmütze", seltenheit: "episch", preis: 300,
    svg: schirm("#ffffff", "#111827", "#111827", `<path d="M24 4.5 v4.5 M22 6 h4 M21.5 8.2 q2.5 2 5 0" stroke="#fbbf24" stroke-width="1.1" fill="none"/>`) },
  // ---- Saison (nur in der Saison im Laden) ----
  { id: "hut.weihnachtsmuetze", name: "Weihnachtsmütze", seltenheit: "selten", preis: 120, saison: "weihnachten",
    svg: `<path d="M13 12 Q14 0 25 -1 Q35 -1 38 9 Q36 6 34 5 Q35 9 35 12 Z" fill="#dc2626" ${K}/><path d="M29 0 Q35 1 38 9 Q35 5 33 5 Z" fill="${d("#dc2626")}"/><rect x="12" y="10.5" width="24" height="4.2" rx="2.1" fill="#fff" ${K}/><circle cx="38" cy="10" r="2.8" fill="#fff" ${K}/>` },
  { id: "hut.geweih", name: "Rentiergeweih", seltenheit: "selten", preis: 150, saison: "weihnachten",
    svg: `<path d="M13 11 Q24 2 35 11" fill="none" stroke="#1f2937" stroke-width="2.6"/><path d="M13 11 Q24 2 35 11" fill="none" stroke="#dc2626" stroke-width="1.4"/><g fill="none" stroke="#92400e" stroke-width="2.2" stroke-linecap="round"><path d="M17 7 Q14 1 10 -1 M14.5 3 L11 4 M15.5 1.5 L16 -2"/><path d="M31 7 Q34 1 38 -1 M33.5 3 L37 4 M32.5 1.5 L32 -2"/></g>` },
  { id: "hut.hexenhut", name: "Hexenhut", seltenheit: "selten", preis: 150, saison: "halloween",
    svg: `<path d="M17.5 9 L25 -12 Q27 -10 30 -9 Q27 -7 28.5 -3 L31 9 Z" fill="#4c1d95" ${K}/><rect x="17.5" y="5" width="13.5" height="3" fill="#f97316"/><ellipse cx="24" cy="10" rx="14.5" ry="2.8" fill="#3b0764" ${K}/>` },
  { id: "hut.kuerbis", name: "Kürbishut", seltenheit: "selten", preis: 160, saison: "halloween",
    svg: `<ellipse cx="24" cy="5" rx="10" ry="7.5" fill="#f97316" ${K}/><path d="M20 -1 Q19 5 20 11 M28 -1 Q29 5 28 11" stroke="#c2410c" stroke-width="1"/><path d="M24 -2.5 v-3.5" stroke="#15803d" stroke-width="2.2" stroke-linecap="round"/><path d="M19.5 4 l2 -2 l2 2 Z M24.5 4 l2 -2 l2 2 Z" fill="#fde047"/>` },
  { id: "hut.hasenohren", name: "Hasenohren", seltenheit: "selten", preis: 120, saison: "ostern",
    svg: `<path d="M13 11 Q24 2 35 11" fill="none" stroke="#1f2937" stroke-width="2.6"/><path d="M13 11 Q24 2 35 11" fill="none" stroke="#f9a8d4" stroke-width="1.4"/><path d="M18 6 Q14 -10 18 -12 Q22 -10 21 5 Z" fill="#f5f5f4" ${K}/><path d="M18.4 3 Q16.5 -7 18.4 -9 Q20 -7 19.6 3 Z" fill="#f9a8d4"/><path d="M27 5 Q26 -10 30 -12 Q34 -10 30 6 Z" fill="#f5f5f4" ${K}/><path d="M28.4 3 Q28 -7 29.8 -9 Q31.4 -7 29.6 3 Z" fill="#f9a8d4"/>` },
  { id: "hut.strohhut", name: "Strohhut", seltenheit: "normal", preis: 120, saison: "sommer",
    svg: `<path d="M17 9.5 Q17 0.5 24 0.5 Q31 0.5 31 9.5 Z" fill="#fde68a" ${K}/><rect x="17" y="5.5" width="14" height="3" fill="#ef4444"/><ellipse cx="24" cy="10" rx="17" ry="3" fill="#fcd34d" ${K}/>` },
  // ---- Nur als Auszeichnung (nie im Laden) ----
  { id: "hut.lokfuehrer", name: "Lokführermütze", seltenheit: "selten", preis: null, meilenstein: "fahrten50",
    svg: `<path d="M13 12.5 Q12.5 2 24 2 Q35.5 2 35 12.5 Z" fill="#60a5fa" ${K}/><path d="M16 4 V12 M20 2.6 V12 M24 2.2 V12 M28 2.6 V12 M32 4 V12" stroke="#fff" stroke-width="1"/><path d="M13 12.5 Q12.5 2 24 2 Q35.5 2 35 12.5 Z" fill="none" ${K}/><path d="M12 12.4 Q24 16.5 36 12.4 Q30 15 24 15 Q18 15 12 12.4 Z" fill="#1e3a8a" ${K}/>` },
  { id: "hut.goldschaffner", name: "Goldene Schaffnermütze", seltenheit: "legendaer", preis: null, meilenstein: "linien100",
    svg: schirm("#f59e0b", "#7c2d12", "#78350f", `<circle cx="24" cy="7" r="2.4" fill="#fff7ed" ${K}/><path d="M22.8 7 h2.4" stroke="#b45309" stroke-width="1"/>`) },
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
    svg: `<path d="M12.6 14 Q13 3 24 3 Q35 3 35.4 14 Z" fill="#312e81" ${K}/><path d="M15 6 L14 0 L18.5 4 Z M33 6 L34 0 L29.5 4 Z" fill="#312e81" ${K}/><circle cx="20.5" cy="8" r="2.4" fill="#fde047" ${K}/><circle cx="27.5" cy="8" r="2.4" fill="#fde047" ${K}/><circle cx="20.5" cy="8" r=".9" fill="#1f2937"/><circle cx="27.5" cy="8" r=".9" fill="#1f2937"/><path d="M23 10.5 l1 1.5 l1 -1.5 Z" fill="#f97316"/>` },
];
export const HUT_NACH_ID = new Map(HUETE.map((h) => [h.id, h]));

// ---------- Meilensteine (Auszeichnungen) ----------
export interface Statistik { fahrten: number; checkins: number; wochenziele: number; frueh: boolean; nacht: boolean }
export const STATISTIK_LEER: Statistik = { fahrten: 0, checkins: 0, wochenziele: 0, frueh: false, nacht: false };
export interface Meilenstein { id: string; name: string; text: string; ziel: number; wert: (s: { statistik: Statistik; linien: number; halte: number; serie: number }) => number }
export const MEILENSTEINE: Meilenstein[] = [
  { id: "fahrten50", name: "Vielfahrer", text: "50 begleitete Fahrten", ziel: 50, wert: (s) => s.statistik.fahrten },
  { id: "linien100", name: "Linienkenner", text: "100 verschiedene Linien", ziel: 100, wert: (s) => s.linien },
  { id: "stationen100", name: "Entdecker", text: "100 verschiedene Stationen", ziel: 100, wert: (s) => s.halte },
  { id: "serie30", name: "Unaufhaltsam", text: "30 Tage Serie", ziel: 30, wert: (s) => s.serie },
  { id: "ziele10", name: "Zielstrebig", text: "10 Wochenziele geschafft", ziel: 10, wert: (s) => s.statistik.wochenziele },
  { id: "checkins50", name: "Zuverlässig", text: "50× „Alles gut?“ beantwortet", ziel: 50, wert: (s) => s.statistik.checkins },
  { id: "frueh", name: "Frühaufsteher", text: "Eine begleitete Fahrt vor 6 Uhr", ziel: 1, wert: (s) => (s.statistik.frueh ? 1 : 0) },
  { id: "nacht", name: "Nachteule", text: "Eine begleitete Fahrt zwischen 0 und 4 Uhr", ziel: 1, wert: (s) => (s.statistik.nacht ? 1 : 0) },
];
