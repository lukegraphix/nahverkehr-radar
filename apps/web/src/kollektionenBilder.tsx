/**
 * Motive und Geschichten der Kiezkollektionen. Kulissen als eigene SVG-Dateien (als Bild eingebunden: eigene
 * IDs und Animationen bleiben getrennt, unsichtbare Bilder rendert der Browser nicht; reduzierte Bewegung gilt im Bild).
 */
import FRUEH_TAG from "./kulissen/fruehschicht-tag.svg?url";
import FRUEH_NACHT from "./kulissen/fruehschicht-nacht.svg?url";
import REGEN_TAG from "./kulissen/regenlinie-tag.svg?url";
import REGEN_NACHT from "./kulissen/regenlinie-nacht.svg?url";
import KANAL_TAG from "./kulissen/kanallichter-tag.svg?url";
import KANAL_NACHT from "./kulissen/kanallichter-nacht.svg?url";
import OSTER_TAG from "./kulissen/osterfahrt-tag.svg?url";
import OSTER_NACHT from "./kulissen/osterfahrt-nacht.svg?url";
import SEE_TAG from "./kulissen/seebrise-tag.svg?url";
import SEE_NACHT from "./kulissen/seebrise-nacht.svg?url";
import GEIST_TAG from "./kulissen/geisterbahn-tag.svg?url";
import GEIST_NACHT from "./kulissen/geisterbahn-nacht.svg?url";
import WINTER_TAG from "./kulissen/winterdorf-tag.svg?url";
import WINTER_NACHT from "./kulissen/winterdorf-nacht.svg?url";
import type { KollektionAnsicht } from "./kollektionenSpiel.ts";

/** Kulisse je Kollektion (Tag, Nacht). Nachtzug nutzt die vorhandenen Kanallichter. */
export const KULISSE: Record<string, { tag: string; nacht: string }> = {
  fruehschicht: { tag: FRUEH_TAG, nacht: FRUEH_NACHT }, regenlinie: { tag: REGEN_TAG, nacht: REGEN_NACHT },
  nachtzug: { tag: KANAL_TAG, nacht: KANAL_NACHT }, osterfahrt: { tag: OSTER_TAG, nacht: OSTER_NACHT },
  seebrise: { tag: SEE_TAG, nacht: SEE_NACHT }, geisterbahn: { tag: GEIST_TAG, nacht: GEIST_NACHT }, winterdorf: { tag: WINTER_TAG, nacht: WINTER_NACHT },
};
export const istNacht = (d = new Date()) => d.getHours() < 6 || d.getHours() >= 20;

/** Geschichte: Titel und ein Text je erreichter Etappe (0–3). */
export const GESCHICHTE: Record<string, { titel: string; texte: [string, string, string, string]; meilensteine?: string[] }> = {
  fruehschicht: { titel: "Entdeckerpass", texte: [
    "Die Sonne kommt über das Bahnsteigdach. Dein Entdeckerpass ist noch leer.",
    "Die ersten Stempel sind drin – die orange Linienmütze sitzt.",
    "Weichenjacke an, Kupfersträhne im Wind: Der Pass füllt sich.",
    "Pass voll! Der Bahnsteig der Frühschicht gehört jetzt zu deinem Kiez."] },
  regenlinie: { titel: "Fiete im Regen", texte: [
    "Kleine Pfotenspuren in einer Pfütze am Bahnsteig …",
    "Unter dem Unterstand schaut Fiete neugierig zu dir herüber.",
    "Ein Sprung durch die Pfütze – Fiete läuft ein Stück mit.",
    "Fiete zieht bei dir ein. Die Regenkulisse gehört dir."] },
  nachtzug: { titel: "Der Bahnhof-Dackel", texte: [
    "Am Kanal leuchten die Fenster. Eine Pfotenspur führt zum Gleis.",
    "Ein Halsband liegt auf der Bank – jemand vermisst es.",
    "Der Dackel wartet jeden Abend auf dich.",
    "Der Bahnhof-Dackel hat ein neues Zuhause – bei dir."],
    meilensteine: ["🐾 Spur", "🦴 Halsband", "🐕 Dackel im Kiez", "⏳ Dackel wartet", "🏠 Einzug"] },
  osterfahrt: { titel: "Sieben Ostereier", texte: [
    "Irgendwo im Kiez sind sieben bunte Eier versteckt.",
    "Das Blütenband sitzt – die ersten Eier sind gefunden.",
    "Mit der Latzhose geht die Suche weiter.",
    "Alle Eier gefunden: Der Frühling zieht in deinen Kiez."],
    meilensteine: ["🥚 Kiez", "🥚 Halt", "🥚 Fahrt", "🥚 Verbindung", "🥚 Rückweg", "🥚 Ausflug", "🥚 Ankunft"] },
  seebrise: { titel: "Ausflug ans Wasser", texte: [
    "Eine leere Ausflugskarte – wohin geht es?",
    "Die Hinfahrt ist eingezeichnet. Der Strohhut ist eingepackt.",
    "Hin und zurück: Die Karte zeigt schon das Ufer.",
    "Am Wasser angekommen – die Seebrise ist deine Kulisse."] },
  geisterbahn: { titel: "Das Geisterticket", texte: [
    "Eine Laterne flackert am Gleis …",
    "Ein Kürbis grinst dich an. Das Ticket ist halb zusammen.",
    "Nebel zieht auf – da fährt die Geisterbahn vorbei!",
    "Das Geisterticket ist komplett. Die Geisterbahn hält jetzt in deinem Kiez."],
    meilensteine: ["🏮 Laterne", "🎃 Kürbis", "🌫️ Nebel", "👻 Geisterbahn", "🎟️ Ticket"] },
  winterdorf: { titel: "Ein Dorf im Schnee", texte: [
    "Ein verschneiter Bahnsteig. Noch ist es still.",
    "Die ersten Lichterketten leuchten.",
    "Der Baum steht, die Marktstände öffnen.",
    "Die Tram fährt beleuchtet ein – das Winterdorf ist fertig."],
    meilensteine: ["✨ Lichterketten", "🎄 Baum", "🏮 Marktstände", "🚋 Tram", "🏘️ Dorf"] },
};

/**
 * Erreichte Zwischenstände einer Geschichte (Darstellung, keine zusätzliche Sperre). Fünfteilige Geschichten:
 * erste Teilaufgabe, erster Abschluss, erste Teilaufgabe der zweiten Etappe, zweiter Abschluss, Finale.
 * Ostereier: je eines für die ersten zwei Haken beider Etappen, den zweiten und dritten aktiven Tag und das Finale.
 */
export function zwischenstaende(v: KollektionAnsicht): number {
  const fertig = v.vergeben.map(Boolean);
  const haken = (i: number) => (v.a.status === "laeuft" && v.a.etappe === i ? v.a.haken.length : fertig[i] ? 2 : 0);
  if (v.k.id === "osterfahrt") {
    return Math.min(2, haken(0)) + Math.min(2, haken(1)) + (v.a.aktiveTage >= 2 || fertig[1] ? 1 : 0) + (v.a.aktiveTage >= 3 || fertig[2] ? 1 : 0) + (fertig[2] ? 1 : 0);
  }
  return (haken(0) > 0 || fertig[0] ? 1 : 0) + (fertig[0] ? 1 : 0) + (haken(1) > 0 || fertig[1] ? 1 : 0) + (fertig[1] ? 1 : 0) + (fertig[2] ? 1 : 0);
}

/** Motiv im Seitenverhältnis 2:1 (Tag oder Nacht nach Uhrzeit). */
export function KollektionMotiv({ id, stufe }: { id: string; stufe: number }) {
  const k = KULISSE[id];
  if (!k) return null;
  return <div className={`ko-motiv ko-stufe-${stufe}`}><img src={istNacht() ? k.nacht : k.tag} alt="" loading="lazy" decoding="async" width={360} height={200} /></div>;
}
