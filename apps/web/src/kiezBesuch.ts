/**
 * Kiez-Besuche (0026), Geräteseite.
 * - Öffnen ist freiwillig: erst dann gehen Heimathalt (Haltestelle), Spitzname, Figur, Kiez-Teile und Sortiment an den Server.
 *   Ändert sich etwas, wird der offene Kiez gebündelt aktualisiert. Schließen löscht ihn auf dem Server.
 * - Besuchen kann man Kieze an Halten, an denen man in einer begleiteten Fahrt vorbeigefahren ist (24 h lang).
 * - Handelsware: Waren aus fremden Kiezen (≥ 50 km vom eigenen Heimathalt) können in der Markthalle weiterverkauft werden.
 */
import { useSyncExternalStore } from "react";
import { kiezSchliessen, kiezVeroeffentlichen, type OeffentlicherKiez, type SortimentEintrag } from "./api.ts";
import { aussehen, aussehenAbonnieren } from "./figur.ts";
import { heimatAbonnieren, heimatListe, heimatStand } from "./heimat.ts";
import { aktiverKiez, kiezSicht } from "./kieze.ts";
import { KIEZ, platzWahl, sichtbar, standStufe } from "./kiez.ts";
import { frischerRucksack, spielAbonnieren, spielstand, type Spielstand } from "./spiel.ts";
import { abstandM, friseurFrisur, PRODUKTE, saisonsAm, sortiment, spezialitaet, type Produkt } from "./wirtschaft.ts";
import { zufallsAussehen } from "./figur.ts";

export const HANDEL = { mindestKm: 50, aufschlag: 1.5, maxPreis: 10, plaetze: 2 } as const;
export const PRODUKT_NACH_ID = new Map(PRODUKTE.map((p) => [p.id, p]));
export const handelsPreis = (p: Produkt) => Math.min(HANDEL.maxPreis, Math.ceil(p.preis * HANDEL.aufschlag));

const OFFEN_KEY = "radar.kiez.offen";
const BESUCHBAR_KEY = "radar.kiez.besuchbar";
let offen = (() => { try { return localStorage.getItem(OFFEN_KEY) === "1"; } catch { return false; } })();
let fehler: string | null = null;
const hoerer = new Set<() => void>();
const melden = () => hoerer.forEach((h) => h());
export const kiezOffenStand = () => ({ offen, fehler });
let schnappschuss: { offen: boolean; fehler: string | null } = { offen, fehler };
const lesen = () => schnappschuss;
export const useKiezOffen = () => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, lesen, lesen);
const setzen = (o: boolean, f: string | null) => { offen = o; fehler = f; schnappschuss = { offen, fehler }; try { localStorage.setItem(OFFEN_KEY, o ? "1" : "0"); } catch { /* privat */ } melden(); };

/** Heimathalt für den Kiez: erster fester, sonst zweiter, sonst Unterwegs-Heimat. */
/** Halt des gerade gezeigten Kiezes (0060: Kiez 1/2 am Heimathalt, Urlaubskiez am festen Halt). */
export function kiezHeimat() {
  return aktiverKiez(spielstand(), heimatStand())?.halt ?? null;
}
/** Spielstand aus Sicht des gerade gezeigten Kiezes (Gekauftes, Plätze, Ortschaft dieses Kiezes). */
export function aktiverKiezStand(s: Spielstand = spielstand()): Spielstand {
  const k = aktiverKiez(s, heimatStand())?.id ?? "k1";
  const v = kiezSicht(s, k);
  return { ...s, gekauft: v.gekauft, platziert: v.platziert, ort: v.ort };
}

/** Handelsware, die gerade angeboten werden darf (im Rucksack, frisch, weit genug her). */
/** Ware aus dem Umkreis eines EIGENEN Heimathalts (15 km) ist kein Handel – sonst handelt man mit sich selbst (0041). */
export const EIGENER_UMKREIS_KM = 15;
export function handelErlaubt(s: Spielstand, heimat: { lat: number; lon: number } | null, eigeneOrte: { lat: number; lon: number }[] = heimatListe(heimatStand()).map((x) => x.halt)): string[] {
  const r = frischerRucksack(s.rucksack);
  return Object.entries(r).filter(([id, w]) => PRODUKT_NACH_ID.has(id) && PRODUKT_NACH_ID.get(id)!.art !== "andenken" && heimat
    && abstandM(w.herkunft, heimat) >= HANDEL.mindestKm * 1000
    && !eigeneOrte.some((o) => abstandM(w.herkunft, o) < EIGENER_UMKREIS_KM * 1000)).map(([id]) => id);
}

/** Was öffentlich angeboten wird: eigenes Sortiment + (ab Markthalle) bis zu 2 Handelswaren. */
export const ortsMerkmale = (h: { umgebung?: { merkmale: { art: string }[] } } | null | undefined) => [...new Set((h?.umgebung?.merkmale ?? []).map((m) => m.art))];
export function oeffentlichesSortiment(s: Spielstand, heimat: ReturnType<typeof kiezHeimat>): SortimentEintrag[] {
  const stufe = standStufe(s.gekauft);
  const r = frischerRucksack(s.rucksack);
  const eigen = sortiment(stufe, { saisons: saisonsAm(new Date()), ortsMerkmale: ortsMerkmale(heimat), heimat }).map((p) => ({ id: p.id, preis: p.preis }));
  const erlaubt = new Set(handelErlaubt(s, heimat));
  const handel = stufe >= 3 ? s.handel.filter((id) => erlaubt.has(id)).slice(0, HANDEL.plaetze).map((id) => ({ id, preis: handelsPreis(PRODUKT_NACH_ID.get(id)!), handel: true, bestand: r[id]?.anzahl ?? 0 })) : [];
  // Friseur am Eckhaus: verkauft die Frisur dieser Stadt (dauerhaft, einmal je Besucher)
  const friseur = platzWahl("eck", s.gekauft, s.platziert ?? {}) === "kiez.friseur" ? [{ id: friseurFrisur(heimat).id, preis: friseurFrisur(heimat).preis }] : [];
  return [...eigen, ...handel.filter((h) => !eigen.some((e) => e.id === h.id)), ...friseur];
}

function paket(): Omit<OeffentlicherKiez, "id"> | string {
  const h = kiezHeimat();
  if (!h) return "Wähle zuerst einen Heimathalt.";
  const a = aussehen();
  if (!a.spitzname) return "Gib zuerst unter „Figur gestalten“ einen Spitznamen ein.";
  const s = aktiverKiezStand();
  if (standStufe(s.gekauft) < 1) return "Zum Öffnen brauchst du einen Verkaufsstand – sonst gibt es für Besucher nichts zu kaufen.";
  const teile = [...KIEZ.filter((w) => sichtbar(w, s.gekauft, s.platziert ?? {})).map((w) => w.id), ...(s.ort && s.ort !== "stadt" ? [`kiez.ort.${s.ort}`] : [])];
  const { spitzname: _s, ...figur } = a;
  return { haltName: h.name, lat: h.lat, lon: h.lon, spitzname: a.spitzname, figur, teile, sortiment: oeffentlichesSortiment(s, h) };
}

export async function kiezOeffnen(): Promise<string | null> {
  const p = paket();
  if (typeof p === "string") return p;
  try { await kiezVeroeffentlichen(p); setzen(true, null); return null; }
  catch (e) { const f = (e as Error).message; setzen(false, f); return f; }
}
export async function kiezZumachen(): Promise<string | null> {
  try { await kiezSchliessen(); setzen(false, null); return null; }
  catch { setzen(false, "Konnte den Kiez gerade nicht schließen – bitte später erneut."); return fehler; }
}

let timer: ReturnType<typeof setTimeout> | null = null;
function spaeter() {
  if (!offen) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { const p = paket(); if (typeof p !== "string") kiezVeroeffentlichen(p).then(() => { if (fehler) setzen(true, null); }).catch((e: Error) => setzen(true, e.message)); }, 4000);
}
/** Einmal beim Start: offenen Kiez bei Änderungen aktuell halten. */
export function kiezBesuchStarten() {
  spielAbonnieren(spaeter);
  aussehenAbonnieren(spaeter);
  heimatAbonnieren(spaeter);
}

// ---------- Besuchbar (an Halten vorbeigefahren) ----------
export interface Besuchbar { kiez: OeffentlicherKiez; bis: number }
let besuchbar: Besuchbar[] = (() => { try { return (JSON.parse(localStorage.getItem(BESUCHBAR_KEY) ?? "[]") as Besuchbar[]).filter((b) => b.bis > Date.now()); } catch { return []; } })();
const bHoerer = new Set<() => void>();
export const besuchbareKieze = () => besuchbar;
export const useBesuchbar = () => useSyncExternalStore((h) => { bHoerer.add(h); return () => { bHoerer.delete(h); }; }, besuchbareKieze, besuchbareKieze);
/** Beim Vorbeifahren merken (24 h besuchbar). */
export function vorbeigefahren(k: OeffentlicherKiez) {
  const neu = [{ kiez: k, bis: Date.now() + 86_400_000 }, ...besuchbar.filter((b) => b.kiez.id !== k.id && b.bis > Date.now())].slice(0, 20);
  besuchbar = neu;
  try { localStorage.setItem(BESUCHBAR_KEY, JSON.stringify(neu)); } catch { /* privat */ }
  bHoerer.forEach((h) => h());
}

// ---------- Test-Kieze (0031): nur im Admin-Testmodus, nur auf diesem Gerät ----------
/** Feste Test-Orte in verschiedenen Regionen – für Spezialitäten, Frisuren und Handel (≥ 50 km). */
export const TEST_ORTE = [
  { name: "Hamburg Hbf", lat: 53.553, lon: 10.007 }, { name: "München Hbf", lat: 48.14, lon: 11.558 },
  { name: "Berlin Alexanderplatz", lat: 52.522, lon: 13.411 }, { name: "Köln Hbf", lat: 50.943, lon: 6.959 },
  { name: "Dresden Hbf", lat: 51.04, lon: 13.732 }, { name: "Warnemünde", lat: 54.177, lon: 12.087 },
];
const NPC_NAMEN = ["Pendlerin Paula", "Nachtbus-Nick", "Tram-Toni", "S-Bahn-Sam", "Opa Otto", "Radlerin Rike", "Schaffnerin Susi", "Fernzug-Fritz"];
/** Erfundene Kieze mit echter regionaler Ware, Frisur (Friseur) und einem Andenken – Kennung beginnt mit „test-“. */
export function testKiezeErzeugen(orte: { name: string; lat: number; lon: number }[]): OeffentlicherKiez[] {
  const andenken = PRODUKTE.filter((p) => p.art === "andenken");
  return orte.map((o, i) => {
    const friseur = Math.random() < 0.6;
    const saison = sortiment(1, { saisons: saisonsAm(new Date()), ortsMerkmale: [], heimat: o })[0]!;
    const spezial = spezialitaet(o);
    const and = andenken[Math.floor(Math.random() * andenken.length)]!;
    const fr = friseurFrisur(o);
    const { spitzname: _s, ...figur } = zufallsAussehen();
    return {
      id: `test-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      haltName: o.name, lat: o.lat, lon: o.lon, spitzname: NPC_NAMEN[(i + Math.floor(Math.random() * 8)) % NPC_NAMEN.length]!, figur,
      teile: ["kiez.schild", "kiez.stand", "kiez.stand.2", "kiez.stand.3", friseur ? "kiez.friseur" : "kiez.cafe", "kiez.baum", "kiez.laterne", "kiez.haeuschen", "kiez.funkturm", "kiez.bank",
        ...(Math.random() < 0.5 ? ["kiez.ort.nordsee"] : Math.random() < 0.5 ? ["kiez.ort.berge"] : [])],
      sortiment: [{ id: saison.id, preis: saison.preis }, { id: spezial.id, preis: spezial.preis }, { id: and.id, preis: and.preis }, ...(friseur ? [{ id: fr.id, preis: fr.preis }] : [])],
    };
  });
}
export const istTestKiez = (id: string) => id.startsWith("test-");

// ---------- Bahnhofs-Kieze und NPCs (0032, auch im Livemodus) ----------
/** Kleine Runde: Familie und Freunde – damit es trotzdem überall etwas zu entdecken gibt, betreibt das Radar
 *  an Bahnhöfen eigene Kieze (gleich für denselben Bahnhof, nur auf dem Gerät erzeugt, Kennung „npc-…“). */
function saatZufall(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const NPC_GRENZEN = { jeKiezJeTag: 2, jeTag: 10 } as const;
export const istNpcKiez = (id: string) => id.startsWith("npc-");
export const istBahnhof = (name: string) => /\b(Hbf|Hauptbahnhof|Bahnhof|Bf\.?)\b/i.test(name);
const BETREIBER = ["Bahnhofsbäckerin Berta", "Kioskwirt Kalle", "Schaffner a. D. Siggi", "Imbiss-Ilse", "Gleis-Gerd", "Fahrkarten-Frieda", "Bahnhofsmissions-Moni", "Rangierer Rudi"];
export function bahnhofsKiez(h: { name: string; lat: number; lon: number }): OeffentlicherKiez {
  const r = saatZufall(h.name);
  const z = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]!;
  const saison = sortiment(1, { saisons: saisonsAm(new Date()), ortsMerkmale: [], heimat: h })[0]!;
  const spezial = spezialitaet(h);
  const and = z(PRODUKTE.filter((p) => p.art === "andenken"));
  const fr = friseurFrisur(h);
  const { spitzname: _s, ...figur } = (() => { const alt = Math.random; Math.random = r; try { return zufallsAussehen(); } finally { Math.random = alt; } })();
  return {
    id: `npc-${h.name.replace(/[^a-z0-9]/gi, "").slice(0, 24).toLowerCase()}`,
    haltName: h.name, lat: h.lat, lon: h.lon, spitzname: z(BETREIBER), figur,
    teile: ["kiez.schild", "kiez.stand", "kiez.stand.2", "kiez.stand.3", "kiez.friseur", "kiez.haeuschen", "kiez.depot", "kiez.laterne", "kiez.baum", "kiez.bank", "kiez.funkturm", "kiez.kiosk"],
    sortiment: [{ id: saison.id, preis: saison.preis }, { id: spezial.id, preis: spezial.preis }, { id: and.id, preis: and.preis }, { id: fr.id, preis: fr.preis }],
  };
}
/** Bahnhofs-Kieze an einer Reise: Ein-/Ausstiege von Zügen und Halte mit „Hbf/Bahnhof“ im Namen (höchstens 4). */
export function bahnhofsKiezeFuer(halte: { name: string; lat: number; lon: number; zug: boolean }[]): OeffentlicherKiez[] {
  const gesehen = new Set<string>();
  return halte.filter((h) => (h.zug || istBahnhof(h.name)) && !gesehen.has(h.name) && gesehen.add(h.name)).slice(0, 4).map(bahnhofsKiez);
}
/** Täglich wechselnde NPC-Besucher für den eigenen Kiez (nur Optik; ihr Einkauf steckt schon in den Stand-Einnahmen). */
export function npcBesucherHeute(heimat: string, tag: string, anzahl: number): { name: string; figur: unknown; produkt: string }[] {
  const r = saatZufall(`${heimat}|${tag}`);
  const namen = ["Pendlerin Paula", "Nachtbus-Nick", "Tram-Toni", "S-Bahn-Sam", "Opa Otto", "Radlerin Rike", "Schülerin Sophie", "Fernzug-Fritz"];
  return Array.from({ length: anzahl }, (_, i) => {
    const alt = Math.random; Math.random = r;
    try { const { spitzname: _x, ...figur } = zufallsAussehen(); return { name: namen[Math.floor(r() * namen.length)]!, figur, produkt: "" }; }
    finally { Math.random = alt; void i; }
  });
}
