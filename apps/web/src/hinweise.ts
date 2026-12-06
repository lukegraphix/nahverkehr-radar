/**
 * Ereignisse für „Mein Radar“ (0038): Markierung am Menüsymbol und Liste oben in „Mein Radar“.
 * Nur lokal berechnet, keine Server-Anfrage.
 */
import { useEffect, useState } from "react";
import { aktiverHeimat, useHeimat } from "./heimat.ts";
import { ortsMerkmale } from "./kiezBesuch.ts";
import { postenVon } from "./kiez.ts";
import { aktiveStaerkungen, tagKey, useSpiel } from "./spiel.ts";
import { ANTENNE, einkommenDetails, GENIESSEN, kasse, saisonsAm, type KiezKontext } from "./wirtschaft.ts";

export interface RadarHinweis { id: string; symbol: string; text: string; ziel: "kiez" | "profil" }

export function useRadarHinweise(): RadarHinweis[] {
  const sp = useSpiel();
  const hp = aktiverHeimat(useHeimat());
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setJetzt(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const heim = hp?.halt ?? null;
  const d = new Date(jetzt);
  const kontext: KiezKontext = { saisons: saisonsAm(d), ortsMerkmale: ortsMerkmale(heim), abfahrtenProStunde: heim?.verkehr?.abf ?? null, heimat: heim,
    staerkungProzent: aktiveStaerkungen(sp, jetzt).length * GENIESSEN.prozent };
  const proTag = einkommenDetails(postenVon(sp.gekauft, kontext.saisons, sp.platziert ?? {}), kontext).proTag;
  const k = kasse(sp.kasse.seit, sp.letzteFahrt, proTag, jetzt);
  const aus: RadarHinweis[] = [];
  if (k.voll) aus.push({ id: "kasse-voll", symbol: "💰", text: `Kasse voll (${k.betrag} ✦) – einsammeln, sonst verdient der Kiez nichts dazu`, ziel: "kiez" });
  else if (k.betrag >= Math.max(10, proTag)) aus.push({ id: "kasse", symbol: "💰", text: `${k.betrag} ✦ in der Kasse`, ziel: "kiez" });
  if (proTag > 0 && k.ruht) aus.push({ id: "kasse-ruht", symbol: "😴", text: "Dein Kiez ruht – eine begleitete Fahrt weckt ihn wieder", ziel: "kiez" });
  const fundeHeute = sp.funde.tag === tagKey(d) ? sp.funde.keys.length : 0;
  if (fundeHeute >= ANTENNE.maxFundeJeTag) aus.push({ id: "funde", symbol: "📡", text: `Funkenfunde für heute ausgeschöpft (${fundeHeute}/${ANTENNE.maxFundeJeTag}) – morgen geht es weiter`, ziel: "profil" });
  return aus;
}
