/**
 * Ereignisse für „Mein Radar“: Markierung am Menüsymbol und Liste oben in „Mein Radar“.
 * Nur lokal berechnet, keine Server-Anfrage.
 */
import { useHeimat } from "./heimat.ts";
import { kiezListe, kiezSicht } from "./kieze.ts";
import { ortsMerkmale } from "./kiezBesuch.ts";
import { postenVon } from "./kiez.ts";
import { aktiveStaerkungen, tagKey, useSpiel } from "./spiel.ts";
import { ANTENNE, einkommenDetails, GENIESSEN, kasse, saisonsAm, type KiezKontext } from "./wirtschaft.ts";
import { useJetzt } from "./uhr.ts";

export interface RadarHinweis { id: string; symbol: string; text: string; ziel: "kiez" | "profil" }

export function useRadarHinweise(): RadarHinweis[] {
  const sp = useSpiel();
  const kieze = kiezListe(sp, useHeimat());
  const jetzt = useJetzt(60_000);
  const d = new Date(jetzt);
  const aus: RadarHinweis[] = [];
  // Kasse je Kiez: ein Hinweis je Kiez mit Namen, sobald es mehrere gibt
  for (const kz of kieze) {
    const heim = kz.halt;
    const v = kiezSicht(sp, kz.id);
    const kontext: KiezKontext = { saisons: saisonsAm(d), ortsMerkmale: ortsMerkmale(heim), abfahrtenProStunde: heim.verkehr?.abf ?? null, heimat: heim,
      staerkungProzent: aktiveStaerkungen(sp, jetzt).length * GENIESSEN.prozent };
    const proTag = einkommenDetails(postenVon(v.gekauft, kontext.saisons, v.platziert), kontext).proTag;
    const k = kasse(v.kasseSeit, sp.letzteFahrt, proTag, jetzt);
    const wo = kieze.length > 1 ? ` (Kiez ${kz.name})` : "";
    if (k.voll) aus.push({ id: `kasse-voll-${kz.id}`, symbol: "💰", text: `Kasse voll${wo}: ${k.betrag} ✦ – einsammeln`, ziel: "kiez" });
    else if (k.betrag >= Math.max(10, proTag)) aus.push({ id: `kasse-${kz.id}`, symbol: "💰", text: `${k.betrag} ✦ in der Kasse${wo}`, ziel: "kiez" });
    if (proTag > 0 && k.ruht && !aus.some((x) => x.id === "kasse-ruht")) aus.push({ id: "kasse-ruht", symbol: "😴", text: "Kiez ruht – fahr mit Begleitung", ziel: "kiez" });
  }
  const fundeHeute = sp.funde.tag === tagKey(d) ? sp.funde.keys.length : 0;
  if (fundeHeute >= ANTENNE.maxFundeJeTag) aus.push({ id: "funde", symbol: "📡", text: `Funde heute: ${fundeHeute}/${ANTENNE.maxFundeJeTag} – morgen weiter`, ziel: "profil" });
  return aus;
}
