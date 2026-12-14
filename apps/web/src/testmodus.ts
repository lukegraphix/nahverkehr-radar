/**
 * Admin-Testmodus: nur für Konten mit Rolle „admin“.
 * - Eigener Spielstand („radar.spiel.test“) – Live-Spielstand und Konto-Sicherung bleiben unberührt.
 * - Funken „cheaten“ und eine begleitete Fahrt simulieren (GPS folgt dem Fahrplan in Echtzeit, mit leichtem Rauschen),
 *   damit Einstieg, Kurs, „Alles gut?“ und Funkenfunde genau wie bei einer echten Fahrt geprüft werden.
 * Ohne Admin-Rolle ist der Schalter wirkungslos, auch wenn er im Gerätespeicher steht.
 */
import { useSyncExternalStore } from "react";
import type { Reise } from "@radar/contracts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";
import { dekodiere } from "./polyline.ts";
import { wacheLive, wacheLoeschen } from "./api.ts";

const KEY = "radar.testmodus";
let an = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
const hoerer = new Set<() => void>();
const melden = () => hoerer.forEach((h) => h());
kontoAbonnieren(() => {
  // Ohne Admin-Rolle (z. B. nach Abmelden) zurück in den Livemodus
  const k = kontoStand();
  if (an && k && k.konto?.rolle !== "admin") { an = false; try { localStorage.setItem(KEY, "0"); } catch { /* privat */ } location.reload(); return; }
  melden();
});

export const istAdmin = () => kontoStand()?.konto?.rolle === "admin";
export const testmodusAktiv = () => an && istAdmin();
/** Test-Fahrten, -Begleitung und ihre Erinnerungen/Live-Updates auf dem Server entfernen (beim Wechsel in den Livemodus). */
async function testFahrtenEntfernen() {
  try {
    const l = JSON.parse(localStorage.getItem("radar.test.fahrten") ?? "[]") as { wache: { id: string; token: string } | null }[];
    for (const f of l) if (f.wache) { await wacheLive(f.wache.id, f.wache.token, false, []).catch(() => {}); await wacheLoeschen(f.wache.id, f.wache.token).catch(() => {}); }
    localStorage.removeItem("radar.test.fahrten");
    localStorage.removeItem("radar.test.begleitung");
  } catch { /* privat */ }
}
export async function testmodusSetzen(b: boolean) {
  if (!b) { simulationStoppen(); await testFahrtenEntfernen(); }
  an = b;
  try { localStorage.setItem(KEY, b ? "1" : "0"); } catch { /* privat */ }
  if (!b) {
    simulationStoppen();
    try { localStorage.removeItem("radar.test.saison"); } catch { /* privat */ }
    // Test-Kieze existieren nur auf dem Gerät – beim Wechsel in den Livemodus löschen
    try { const l = JSON.parse(localStorage.getItem("radar.kiez.besuchbar") ?? "[]") as { kiez: { id: string } }[]; localStorage.setItem("radar.kiez.besuchbar", JSON.stringify(l.filter((x) => !x.kiez.id.startsWith("test-")))); } catch { /* privat */ }
  }
  melden();
  // Spielstand wechselt zwischen live/test: sauber neu laden
  location.reload();
}
/** Testmodus zurücksetzen: Test-Spielstand, Test-Figur, Test-Outfits, abgeholte Ko-fi-Stücke und alle Besuchs-Karten löschen. */
export async function testZuruecksetzen() {
  if (!testmodusAktiv()) return;
  simulationStoppen();
  await testFahrtenEntfernen();
  try {
    localStorage.removeItem("radar.spiel.test");
    localStorage.removeItem("radar.figur.test");
    // Test-Outfits und im Test abgeholte Ko-fi-Stücke – danach ist alles wieder gesperrt
    localStorage.removeItem("radar.test.outfits");
    localStorage.removeItem("radar.test.extras");
    // alle Besuchs-Karten (Test-, Bahnhofs- und echte Kieze der letzten 24 h) – Test beginnt wirklich bei null
    localStorage.setItem("radar.kiez.besuchbar", "[]");
  } catch { /* privat */ }
  location.reload();
}
export function testmodusAbonnieren(h: () => void) { hoerer.add(h); return () => { hoerer.delete(h); }; }
export const useTestmodus = () => useSyncExternalStore(testmodusAbonnieren, testmodusAktiv, testmodusAktiv);
/** Speicher-Schlüssel des Spielstands: im Testmodus getrennt (Rolle wird beim Laden noch nicht sicher gekannt → nur Flag). */
export const spielSchluessel = () => (an ? "radar.spiel.test" : "radar.spiel");
/** Figur im Testmodus getrennt (beim ersten Mal von der Live-Figur kopiert) – nichts bleibt im Livemodus hängen. */
export function figurSchluessel(): string {
  if (!an) return "radar.figur";
  try { if (!localStorage.getItem("radar.figur.test") && localStorage.getItem("radar.figur")) localStorage.setItem("radar.figur.test", localStorage.getItem("radar.figur")!); } catch { /* privat */ }
  return "radar.figur.test";
}
export const testFlag = () => an;

// ---------- Plan-Position ----------
const zeit = (z: { geplant: string; erwartet: string | null }) => Date.parse(z.erwartet ?? z.geplant);
function entlang(pkt: [number, number][], f: number): { lat: number; lon: number } {
  if (pkt.length === 1 || f <= 0) return { lon: pkt[0]![0], lat: pkt[0]![1] };
  const seg: number[] = [];
  let gesamt = 0;
  for (let i = 1; i < pkt.length; i++) { const d = Math.hypot(pkt[i]![0] - pkt[i - 1]![0], (pkt[i]![1] - pkt[i - 1]![1]) * 1.6); seg.push(d); gesamt += d; }
  let rest = Math.min(1, f) * gesamt;
  for (let i = 0; i < seg.length; i++) {
    if (rest <= seg[i]! || i === seg.length - 1) { const t = seg[i]! ? Math.min(1, rest / seg[i]!) : 1; const a = pkt[i]!, b = pkt[i + 1]!; return { lon: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t }; }
    rest -= seg[i]!;
  }
  const z = pkt.at(-1)!; return { lon: z[0], lat: z[1] };
}
/** Wo wäre man laut Plan zur Zeit t? (Fußwege und Fahrten entlang ihres Verlaufs, dazwischen wartend am Halt) */
export function planPosition(r: Reise, t: number): { lat: number; lon: number } {
  let letzte: { lat: number; lon: number } | null = null;
  let letzteBis = 0;
  for (const a of r.abschnitte) {
    const von = a.art === "fuss" ? Date.parse(a.start) : zeit(a.einstieg.zeit);
    const bis = a.art === "fuss" ? Date.parse(a.ende) : zeit(a.ausstieg.zeit);
    const pkt = dekodiere(a.verlauf.polyline, a.verlauf.praezision);
    const anfang = pkt.length ? { lon: pkt[0]![0], lat: pkt[0]![1] } : a.art === "fuss" ? a.von : a.einstieg;
    if (t < von) {
      if (!letzte) return anfang;
      // Umstieg ohne eigenen Fußweg (anderer Steig): in der ersten Hälfte der Umstiegszeit hinüberlaufen, dann warten
      const weit = Math.abs(letzte.lat - anfang.lat) + Math.abs(letzte.lon - anfang.lon) > 0.0003;
      if (!weit) return letzte;
      const f = Math.min(1, (t - letzteBis) / Math.max(30_000, (von - letzteBis) / 2));
      return { lat: letzte.lat + (anfang.lat - letzte.lat) * f, lon: letzte.lon + (anfang.lon - letzte.lon) * f };
    }
    if (t <= bis) return pkt.length ? entlang(pkt, (t - von) / Math.max(1, bis - von)) : anfang;
    letzte = pkt.length ? { lon: pkt.at(-1)![0], lat: pkt.at(-1)![1] } : a.art === "fuss" ? a.nach : a.ausstieg;
    letzteBis = bis;
  }
  return letzte ?? { lat: 51.16, lon: 10.45 };
}

/** Beginn des nächsten Abschnitts nach t (für „Warten überspringen“). */
export function naechsterStart(r: Reise, t: number): number | null {
  const starts = r.abschnitte.map((a) => (a.art === "fuss" ? Date.parse(a.start) : zeit(a.einstieg.zeit))).filter((x) => x > t + 20_000);
  return starts.length ? Math.min(...starts) : null;
}

// ---------- Testuhr (Zeitraffer, nur während einer Simulation) ----------
const EchtDate = Date;
const echtJetzt = () => EchtDate.now();
let uhr: { realStart: number; simStart: number; faktor: number } | null = null;
const simJetzt = () => (uhr ? uhr.simStart + (echtJetzt() - uhr.realStart) * uhr.faktor : echtJetzt());
function uhrStellen(simStart: number, faktor: number) {
  uhr = { realStart: echtJetzt(), simStart, faktor };
  class SimDate extends EchtDate {
    constructor(...a: unknown[]) { if (a.length === 0) super(simJetzt()); else super(...(a as [string | number])); }
    static override now() { return simJetzt(); }
  }
  (globalThis as { Date: DateConstructor }).Date = SimDate as unknown as DateConstructor;
}
function uhrZurueck() { uhr = null; (globalThis as { Date: DateConstructor }).Date = EchtDate; }
export const simFaktor = () => uhr?.faktor ?? 1;
/** Simulierte Uhrzeit für die Anzeige (nur Testmodus): null, wenn keine Zeitraffer-Uhr läuft. */
export const simUhrzeit = (): { ms: number; faktor: number } | null => (uhr ? { ms: simJetzt(), faktor: uhr.faktor } : null);
/** Testmodus: Wartezeit überspringen – Uhr springt kurz vor den nächsten Abschnitt (Abfahrt/Fußweg). */
export function simSpringen() {
  if (!sim) return;
  const jetzt = simJetzt();
  const ziel = naechsterStart(sim, jetzt);
  if (!ziel) return;
  uhrStellen(ziel - 15_000, uhr?.faktor ?? 5);
  simHoerer.forEach((h) => h());
}

// ---------- Simuliertes GPS ----------
let sim: Reise | null = null;
const simHoerer = new Set<() => void>();
export const simulation = () => sim;
export function simulationAbonnieren(h: () => void) { simHoerer.add(h); return () => { simHoerer.delete(h); }; }
export const useSimulation = () => useSyncExternalStore(simulationAbonnieren, simulation, simulation);

type Erfolg = PositionCallback;
const beobachter = new Map<number, Erfolg>();
let naechsteId = 90_000;
let takt: ReturnType<typeof setInterval> | null = null;
function simPosition(): GeolocationPosition {
  const p = planPosition(sim!, Date.now());
  const rausch = () => (Math.random() - 0.5) * 0.00008;
  const coords = { latitude: p.lat + rausch(), longitude: p.lon + rausch(), accuracy: 8, altitude: null, altitudeAccuracy: null, heading: null, speed: null };
  return { coords: { ...coords, toJSON: () => coords }, timestamp: Date.now(), toJSON: () => ({ coords, timestamp: Date.now() }) } as GeolocationPosition;
}
/**
 * Simulation starten. Mit Zeitraffer (faktor > 1) springt die Testuhr kurz vor den Start der Reise und läuft schneller –
 * die ganze App (Phasen, Einstieg, Kurs, Funde) sieht dieselbe Uhr, die Figur fährt also sofort los.
 */
export function simulationStarten(r: Reise, faktor = 1) {
  if (!testmodusAktiv()) return;
  sim = r;
  if (faktor > 1) uhrStellen(Math.max(echtJetzt(), Date.parse(r.start) - 45_000), faktor);
  else uhrZurueck();
  if (takt) clearInterval(takt);
  takt = setInterval(() => { if (sim) { const p = simPosition(); beobachter.forEach((cb) => cb(p)); } }, faktor > 1 ? 1000 : 2000);
  simHoerer.forEach((h) => h());
}
/** uhrBehalten: bei der Ankunft bleibt die simulierte Zeit stehen, bis die Begleitung schließt – sonst sprängen
 *  Live-Leiste und Phasen zurück in die echte (frühere) Zeit. */
export function simulationStoppen(uhrBehalten = false) {
  sim = null;
  if (!uhrBehalten) uhrZurueck();
  if (takt) { clearInterval(takt); takt = null; }
  simHoerer.forEach((h) => h());
}

/** Einmal beim Start: Geolocation so umhüllen, dass während einer Simulation simulierte Werte kommen. */
export function geoUmhuellen() {
  const g = navigator.geolocation as Geolocation | undefined;
  if (!g) return;
  const orig = { watch: g.watchPosition.bind(g), clear: g.clearWatch.bind(g), get: g.getCurrentPosition.bind(g) };
  const echt = new Map<number, number>();
  g.watchPosition = (ok, fehler, opt) => {
    const id = naechsteId++;
    beobachter.set(id, ok);
    echt.set(id, orig.watch((p) => { if (!sim) ok(p); }, fehler ?? undefined, opt));
    if (sim) setTimeout(() => sim && ok(simPosition()), 50);
    return id;
  };
  g.clearWatch = (id) => { beobachter.delete(id); const e = echt.get(id); if (e !== undefined) { orig.clear(e); echt.delete(id); } };
  g.getCurrentPosition = (ok, fehler, opt) => { if (sim) setTimeout(() => ok(simPosition()), 50); else orig.get(ok, fehler ?? undefined, opt); };
}

// ---------- Saison simulieren ----------
export const SAISON_SIMULATIONEN = [
  { id: "echt", name: "Echt (heute)", saisons: null },
  { id: "weihnachten", name: "Weihnachten", saisons: ["weihnachten", "winter"] },
  { id: "halloween", name: "Halloween", saisons: ["halloween", "herbst"] },
  { id: "ostern", name: "Ostern", saisons: ["ostern", "fruehling"] },
  { id: "sommer", name: "Sommer", saisons: ["sommer"] },
  { id: "fruehling", name: "Frühling", saisons: ["fruehling"] },
  { id: "herbst", name: "Herbst", saisons: ["herbst"] },
  { id: "winter", name: "Winter (ohne Fest)", saisons: ["winter"] },
] as const;
const SAISON_KEY = "radar.test.saison";
export const testSaison = (): string => { try { return localStorage.getItem(SAISON_KEY) ?? "echt"; } catch { return "echt"; } };
/** Beim Start: nur mit Testmodus-Flag wirksam (ohne Admin-Rolle wird das Flag beim Laden des Kontos zurückgesetzt). */
export function saisonSimulationAnwenden(setzen: (s: string[] | null) => void) {
  const e = SAISON_SIMULATIONEN.find((x) => x.id === testSaison());
  setzen(an && e?.saisons ? [...e.saisons] : null);
}
export function testSaisonSetzen(id: string) {
  if (!testmodusAktiv()) return;
  try { localStorage.setItem(SAISON_KEY, id); } catch { /* privat */ }
  location.reload();
}

// ---------- Testpartner ----------
/**
 * Simulierter Partner für Partnerfahrten ohne zweites Handy: steht auf der Karte neben dir (Nebeneinander-Darstellung)
 * und fährt in der simulierten Begleitung dieselbe Fahrt (Wagen zu zweit, +10 ✦ und Herzen im Test-Spielstand).
 */
export const TESTPARTNER = { id: "testpartner", spitzname: "Testpartner", partner: true,
  figur: { haut: 3, frisur: "locken", haarfarbe: 7, kopf: "keins", oberteil: 6, unten: "rock", untenfarbe: 8, schal: true, schalfarbe: 4, brille: true } } as const;
const PARTNER_KEY = "radar.test.partner";
let partnerAn = (() => { try { return localStorage.getItem(PARTNER_KEY) === "1"; } catch { return false; } })();
const partnerHoerer = new Set<() => void>();
export const testpartnerAktiv = () => partnerAn && testmodusAktiv();
export function testpartnerSetzen(b: boolean) {
  partnerAn = b;
  try { if (b) localStorage.setItem(PARTNER_KEY, "1"); else localStorage.removeItem(PARTNER_KEY); } catch { /* privat */ }
  partnerHoerer.forEach((h) => h());
}
export const useTestpartner = () => useSyncExternalStore((h) => { partnerHoerer.add(h); const ab = testmodusAbonnieren(h); return () => { partnerHoerer.delete(h); ab(); }; }, testpartnerAktiv, testpartnerAktiv);
