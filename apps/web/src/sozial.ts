/**
 * Belohnungen für Freundschaften und Geschenke.
 * - Gemeinsam gefahren: Fahrt mit GPS-Einstieg an den Server melden; er nennt Freunde auf derselben Fahrt
 *   (auch nachträglich, wenn der Freund später meldet: Nachsehen beim Start und nach jeder Fahrt).
 * - Partnertage: aus der Freundesliste (für die Auszeichnung nach 30 Tagen).
 * - Geschenke der Verwaltung: beim Start abholen, jedes genau einmal einlösen.
 * Nichts davon läuft ohne Konto oder im Admin-Testmodus (eigener Spielstand, der nie gesichert wird).
 */
import { gemeinsamMelden, geschenkEinloesen, geschenkeLaden, type FreundEintrag, type Geschenk } from "./api.ts";
import { kontoStand } from "./konto.ts";
import { spielEreignis } from "./spiel.ts";
import { testmodusAktiv, testpartnerAktiv, TESTPARTNER } from "./testmodus.ts";
import { freundeStand } from "./freunde.ts";
import { useSyncExternalStore } from "react";

const bereit = () => Boolean(kontoStand()?.angemeldet) && !testmodusAktiv();

// ---------- Mitfahrer in der laufenden Fahrt: Wagen zu zweit auf der Karte ----------
export interface Mitfahrende { id: string; spitzname: string; partner: boolean; figur: unknown }
let laufend: { fahrtId: string; liste: Mitfahrende[] } | null = null;
const mHoerer = new Set<() => void>();
const KEINE: Mitfahrende[] = [];
const mitfahrerLesen = () => laufend?.liste ?? KEINE;
export const useMitfahrer = () => useSyncExternalStore((h) => { mHoerer.add(h); return () => { mHoerer.delete(h); }; }, mitfahrerLesen, mitfahrerLesen);
const mitfahrerSetzen = (fahrtId: string, liste: Mitfahrende[]) => { laufend = { fahrtId, liste }; mHoerer.forEach((h) => h()); };
/** Fahrtende, Umstieg oder Abbruch: niemand mehr im selben Wagen. */
export function mitfahrerEnde(): void { if (laufend) { laufend = null; mHoerer.forEach((h) => h()); } }
export const mitfahrerBekannt = (fahrtId: string) => Boolean(laufend?.fahrtId === fahrtId && laufend.liste.length);

/** Nach dem GPS-Einstieg (fahrtId) oder nur nachsehen (null). */
export async function gemeinsamPruefen(fahrtId: string | null): Promise<void> {
  // Testmodus mit Testpartner: derselbe Ablauf mit einem simulierten Partner, nur im Test-Spielstand
  if (testpartnerAktiv() && fahrtId) {
    if (!mitfahrerBekannt(fahrtId)) {
      spielEreignis({ art: "gemeinsam", fahrtId, freund: TESTPARTNER.id, spitzname: TESTPARTNER.spitzname, partner: true });
      herzen();
    }
    mitfahrerSetzen(fahrtId, [{ id: TESTPARTNER.id, spitzname: TESTPARTNER.spitzname, partner: true, figur: TESTPARTNER.figur }]);
    return;
  }
  if (!bereit()) return;
  try {
    const r = await gemeinsamMelden(fahrtId);
    for (const f of r.freunde) spielEreignis({ art: "gemeinsam", fahrtId: f.fahrtId, freund: f.freund, spitzname: f.spitzname, partner: f.partner });
    if (r.freunde.some((f) => f.partner)) herzen();
    if (fahrtId) {
      const figuren = new Map(freundeStand().freunde.map((x) => [x.id, x.figur]));
      mitfahrerSetzen(fahrtId, r.freunde.filter((f) => f.fahrtId === fahrtId).map((f) => ({ id: f.freund, spitzname: f.spitzname, partner: f.partner, figur: figuren.get(f.freund) ?? null })));
    }
  } catch { /* ohne Netz: beim nächsten Nachsehen */ }
}

/** Kleiner Herz-Effekt für Partner (respektiert „Bewegung reduzieren“). */
export function herzen(): void {
  if (typeof document === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "herzen"; box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 7; i++) {
    const h = document.createElement("span");
    h.textContent = "❤";
    h.style.left = `${12 + i * 12 + Math.random() * 6}%`;
    h.style.animationDelay = `${(i * 0.18).toFixed(2)}s`;
    box.appendChild(h);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3200);
}

export function partnerTagePruefen(freunde: FreundEintrag[], jetzt = Date.now()): void {
  if (testmodusAktiv()) return;
  const tage = Math.max(0, ...freunde.map((f) => (f.partnerSeit ? Math.floor((jetzt - Date.parse(f.partnerSeit)) / 86_400_000) : 0)));
  if (tage > 0) spielEreignis({ art: "partnertage", tage });
}

let geschenkeLaeuft = false;
export async function geschenkePruefen(): Promise<void> {
  if (!bereit() || geschenkeLaeuft) return;
  geschenkeLaeuft = true;
  try {
    const { geschenke } = await geschenkeLaden();
    teilGeschenkeSetzen(geschenke.filter((g) => g.teil));
    // Teil-Geschenke holt man im Laden ab (Kiez wählen); hier nur Funken-Geschenke
    for (const g of geschenke.filter((x) => !x.teil)) {
      try {
        const r = await geschenkEinloesen(g.id);
        spielEreignis({ art: "geschenk", id: g.id, anzahl: r.anzahl, grund: r.grund });
      } catch { /* schon eingelöst (anderes Gerät) */ }
    }
  } catch { /* später erneut */ } finally { geschenkeLaeuft = false; }
}

/** offene Teil-Geschenke von Freunden (für den Laden und den Hinweis-Punkt). */
let teilGeschenke: Geschenk[] = [];
const tgHoerer = new Set<() => void>();
export function teilGeschenkeSetzen(l: Geschenk[]) { teilGeschenke = l; tgHoerer.forEach((h) => h()); }
export const useTeilGeschenke = () => useSyncExternalStore((h) => { tgHoerer.add(h); return () => { tgHoerer.delete(h); }; }, () => teilGeschenke, () => teilGeschenke);
