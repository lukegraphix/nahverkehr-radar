/**
 * Spielstand + Figur mit dem Konto sichern (G2, 0023; Opt-in unter Einstellungen → Konto).
 * - Spielstand wird zusammengeführt (Funken je Gerät, Stempel/Gekauftes vereinigt) – nichts geht verloren,
 *   nichts wird doppelt gezählt. Figur: neuere Änderung gewinnt.
 * - Heimathalte (0043) gehen mit: neuere Änderung gewinnt; Übernehmen auf ein neues Gerät zählt nicht als Änderung.
 *   Der Server behält nur Halte, die zu seiner Monatsregel passen.
 * - Abgleich beim Start, beim Einschalten/Anmelden, beim Sichtbarwerden; Änderungen gehen gebündelt hoch.
 */
import { kontoSpiel, kontoSpielSpeichern } from "./api.ts";
import { einstellungen, einstellungenAbonnieren } from "./einstellungen.ts";
import { kontoAbonnieren, kontoStand } from "./konto.ts";
import { geraetId, normalisieren, spielAenderungAbonnieren, spielstand, spielUebernehmen, type Spielstand } from "./spiel.ts";
import { aussehen, aussehenAbonnieren, aussehenUebernehmen, aussehenUm, type Aussehen } from "./figur.ts";
import { heimatAbonnieren, heimatAnKontoMelden, heimatFuerKonto, heimatUebernehmen, type HeimatSync } from "./heimat.ts";

import { testFlag } from "./testmodus.ts";
import { sicherungFuerDiesesKonto } from "./kontoBindung.ts";
/** Nie im Admin-Testmodus (eigener Test-Spielstand). */
export const spielSyncAktiv = () => einstellungen().spielSync && Boolean(kontoStand()?.angemeldet) && sicherungFuerDiesesKonto() && !testFlag();
let letzterAbgleich: number | null = null;
let fehler = false;

export function spielSyncText(): string {
  if (!spielSyncAktiv()) return "Dein Fortschritt liegt auf diesem Gerät. Tipp: Unter Einstellungen → Konto kannst du ihn mit deinem Konto sichern.";
  if (fehler) return "Sicherung im Konto gerade nicht möglich – wird nachgeholt.";
  return "Fortschritt und Figur sind mit deinem Konto gesichert.";
}

function paket() {
  return { spiel: spielstand(), figur: { aussehen: aussehen(), um: aussehenUm() }, heimat: heimatFuerKonto() };
}
async function hoch() {
  const p = paket();
  await kontoSpielSpeichern(p, Math.max(p.spiel.geaendert, p.figur.um, p.heimat.geaendert, 1));
}

let laeuft: Promise<void> | null = null;
export function spielAbgleichen(): Promise<void> {
  if (!spielSyncAktiv()) return Promise.resolve();
  laeuft ??= (async () => {
    try {
      const s = await kontoSpiel();
      if (s.daten?.spiel) spielUebernehmen(normalisieren(s.daten.spiel as Partial<Spielstand>, geraetId));
      if (s.daten?.figur) aussehenUebernehmen(s.daten.figur.aussehen as Partial<Aussehen>, s.daten.figur.um);
      if (s.daten?.heimat) heimatUebernehmen(s.daten.heimat as HeimatSync);
      // Halte, die der Server noch nicht kennt (z. B. vor 0041 gesetzt), zuerst melden – sonst verwirft er sie
      await heimatAnKontoMelden();
      await hoch();
      letzterAbgleich = Date.now(); fehler = false;
    } catch { fehler = true; } finally { laeuft = null; }
  })();
  return laeuft;
}

let timer: ReturnType<typeof setTimeout> | null = null;
function spaeterHoch() {
  if (!spielSyncAktiv()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { hoch().then(() => { fehler = false; }).catch(() => { fehler = true; }); }, 2500);
}

export function spielSyncStarten() {
  spielAenderungAbonnieren(spaeterHoch);
  aussehenAbonnieren(spaeterHoch);
  heimatAbonnieren(spaeterHoch);
  let vorher = spielSyncAktiv();
  const pruefen = () => { const jetzt = spielSyncAktiv(); if (jetzt && !vorher) void spielAbgleichen(); vorher = jetzt; };
  kontoAbonnieren(pruefen);
  einstellungenAbonnieren(pruefen);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && (!letzterAbgleich || Date.now() - letzterAbgleich > 60_000)) void spielAbgleichen();
  });
  void spielAbgleichen();
}
