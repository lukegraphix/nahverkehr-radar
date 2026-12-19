/**
 * Kleidung über dem Oberteil („Schnitte“ der Kiezkollektionen): je Schnitt eine Vektorvorlage im 48 × 62-Raster mit
 * vier Ansichten (vorne, rechts, hinten, links) und den Ebenen torso, arm-11/arm-31 (Arme vorne/hinten) und arm-21
 * (Profilarm). Farben über --stoff und --besatz, frei wählbar je Schnitt; Standard aus der Kollektion.
 * Die Vorlagen sind lokale, vertrauenswürdige Dateien des Projekts.
 */
import WEICHENJACKE from "./kleidung/weichenjacke.svg?raw";
import REGENPARKA from "./kleidung/regenparka.svg?raw";
import SCHAFFNERMANTEL from "./kleidung/schaffnermantel.svg?raw";
import LATZHOSE from "./kleidung/latzhose.svg?raw";
import MATROSENSHIRT from "./kleidung/matrosenshirt.svg?raw";
import FLEDERMAUSFRACK from "./kleidung/fledermausfrack.svg?raw";
import STEPPJACKE from "./kleidung/steppjacke.svg?raw";

export interface SchnittEbenen { torso: string; armL: string; armR: string; armProfil: string; /** Unterkante des Ärmels (vorne/hinten), für Hand und Unterarm */ aermelEnde: number }
export interface Schnitt { id: string; name: string; stoff: string; besatz: string; faerbtBeine: boolean; ansicht: Record<"vorne" | "seite" | "hinten", SchnittEbenen> }

/** Inhalt des ersten <g …> mit passendem Attribut ab `ab` (verschachtelte Gruppen werden mitgezählt). */
function gruppe(svg: string, attr: string, ab = 0): { innen: string; ende: number } | null {
  const start = svg.indexOf(`<g ${attr}`, ab);
  if (start < 0) return null;
  const auf = svg.indexOf(">", start) + 1;
  let tiefe = 1, i = auf;
  const re = /<g[\s>]|<\/g>/g;
  re.lastIndex = auf;
  for (let m = re.exec(svg); m; m = re.exec(svg)) {
    if (m[0] === "</g>") { if (--tiefe === 0) return { innen: svg.slice(auf, m.index), ende: m.index + 4 }; }
    else { const zu = svg.indexOf(">", m.index); if (svg[zu - 1] !== "/") tiefe++; }
    i = re.lastIndex;
  }
  void i;
  return null;
}
function ebenen(svg: string, view: string): SchnittEbenen {
  const v = gruppe(svg, `data-view="${view}"`);
  const innen = v?.innen ?? "";
  const slot = (s: string) => gruppe(innen, `data-slot="${s}"`)?.innen ?? "";
  const armL = slot("arm-11");
  const ende = Number(/M\s*[\d.]+\s+([\d.]+)/.exec(armL)?.[1] ?? 46);
  return { torso: slot("torso"), armL, armR: slot("arm-31"), armProfil: slot("arm-21"), aermelEnde: ende };
}
function schnitt(id: string, name: string, svg: string, stoff: string, besatz: string, faerbtBeine = false): Schnitt {
  return { id, name, stoff, besatz, faerbtBeine, ansicht: { vorne: ebenen(svg, "vorne"), seite: ebenen(svg, "rechts"), hinten: ebenen(svg, "hinten") } };
}

export const SCHNITTE: Schnitt[] = [
  schnitt("oberteil.weichenjacke", "Weichenjacke", WEICHENJACKE, "#253f60", "#f9a145"),
  schnitt("oberteil.regenparka", "Regenparka", REGENPARKA, "#196578", "#ffb43c"),
  schnitt("oberteil.schaffnermantel", "Schaffnermantel", SCHAFFNERMANTEL, "#783955", "#ffd280"),
  schnitt("oberteil.latzhose", "Latzhose", LATZHOSE, "#387c66", "#f5d381", true),
  schnitt("oberteil.matrosenshirt", "Matrosenshirt", MATROSENSHIRT, "#26609a", "#fff1ce"),
  schnitt("oberteil.fledermausfrack", "Fledermausfrack", FLEDERMAUSFRACK, "#4d345e", "#ff9841"),
  schnitt("oberteil.steppjacke", "Steppjacke", STEPPJACKE, "#a63546", "#ffe9b7"),
];
export const SCHNITT_NACH_ID = new Map(SCHNITTE.map((s) => [s.id, s]));

const HEX = /^#[0-9a-f]{6}$/i;
/** Farben eines Schnitts: eigene Wahl (je Schnitt gespeichert) oder Standard. */
export function schnittFarben(s: Schnitt, eigene?: Partial<Record<string, { stoff?: string; besatz?: string }>> | null): { stoff: string; besatz: string } {
  const e = eigene?.[s.id];
  return { stoff: e?.stoff && HEX.test(e.stoff) ? e.stoff : s.stoff, besatz: e?.besatz && HEX.test(e.besatz) ? e.besatz : s.besatz };
}
/** Nur gültige Einträge übernehmen (bekannter Schnitt, #rrggbb). */
export function schnittFarbenBereinigen(roh: unknown): Record<string, { stoff: string; besatz: string }> | undefined {
  if (!roh || typeof roh !== "object") return undefined;
  const r: Record<string, { stoff: string; besatz: string }> = {};
  for (const [id, w] of Object.entries(roh as Record<string, unknown>)) {
    const s = SCHNITT_NACH_ID.get(id); if (!s || !w || typeof w !== "object") continue;
    const x = w as Record<string, unknown>;
    r[id] = { stoff: typeof x.stoff === "string" && HEX.test(x.stoff) ? x.stoff : s.stoff, besatz: typeof x.besatz === "string" && HEX.test(x.besatz) ? x.besatz : s.besatz };
  }
  return Object.keys(r).length ? r : undefined;
}
