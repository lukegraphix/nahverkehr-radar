/**
 * Ereignisse für „Mein Radar“ (0038): Markierung am Menüsymbol und Liste oben in „Mein Radar“.
 * Nur lokal berechnet, keine Server-Anfrage.
 */
import { useEffect, useState } from "react";
import { useHeimat } from "./heimat.ts";
import { kiezListe, kiezSicht } from "./kieze.ts";
import { ortsMerkmale } from "./kiezBesuch.ts";
import { postenVon } from "./kiez.ts";
import { aktiveStaerkungen, tagKey, useSpiel } from "./spiel.ts";
import { ANTENNE, einkommenDetails, GENIESSEN, kasse, saisonsAm, type KiezKontext } from "./wirtschaft.ts";

export interface RadarHinweis { id: string; symbol: string; text: string; ziel: "kiez" | "profil" }

export function useRadarHinweise(): RadarHinweis[] {
  const sp = useSpiel();
  const kieze = kiezListe(sp, useHeimat());
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setJetzt(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const d = new Date(jetzt);
  const aus: RadarHinweis[] = [];
  // Kasse je Kiez (0060): ein Hinweis je Kiez mit Namen, sobald es mehrere gibt
  for (const kz of kieze) {
    const heim = kz.halt;
    const v = kiezSicht(sp, kz.id);
    const kontext: KiezKontext = { saisons: saisonsAm(d), ortsMerkmale: ortsMerkmale(heim), abfahrtenProStunde: heim.verkehr?.abf ?? null, heimat: heim,
      staerkungProzent: aktiveStaerkungen(sp, jetzt).length * GENIESSEN.prozent };
    const proTag = einkommenDetails(postenVon(v.gekauft, kontext.saisons, v.platziert), kontext).proTag;
    const k = kasse(v.kasseSeit, sp.letzteFahrt, proTag, jetzt);
    const wo = kieze.length > 1 ? ` (Kiez ${kz.name})` : "";
    if (k.voll) aus.push({ id: `kasse-voll-${kz.id}`, symbol: "💰", text: `Kasse voll${wo}: ${k.betrag} ✦ – einsammeln, sonst verdient der Kiez nichts dazu`, ziel: "kiez" });
    else if (k.betrag >= Math.max(10, proTag)) aus.push({ id: `kasse-${kz.id}`, symbol: "💰", text: `${k.betrag} ✦ in der Kasse${wo}`, ziel: "kiez" });
    if (proTag > 0 && k.ruht && !aus.some((x) => x.id === "kasse-ruht")) aus.push({ id: "kasse-ruht", symbol: "😴", text: "Dein Kiez ruht – eine begleitete Fahrt weckt ihn wieder", ziel: "kiez" });
  }
  const fundeHeute = sp.funde.tag === tagKey(d) ? sp.funde.keys.length : 0;
  if (fundeHeute >= ANTENNE.maxFundeJeTag) aus.push({ id: "funde", symbol: "📡", text: `Funkenfunde für heute ausgeschöpft (${fundeHeute}/${ANTENNE.maxFundeJeTag}) – morgen geht es weiter`, ziel: "profil" });
  return aus;
}
