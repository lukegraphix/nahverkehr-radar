/**
 * Kontobindung der Gerätesicherung (Sicherheitsprüfung 2026-12-09).
 *
 * Fehler vorher: Die Schalter „Fahrten/Fortschritt mit dem Konto sichern“ gelten je Gerät. Meldete sich nach Konto A
 * ein Konto B auf demselben Gerät an, lud die Sicherung A's Fahrten, Spielstand, Figur und Heimathalte in B's Konto.
 *
 * Regel jetzt:
 * - Die Sicherung merkt sich (als Prüfsumme, nicht als Adresse), für welches Konto sie eingeschaltet wurde.
 * - Sie läuft nur für genau dieses Konto. Ein anderes Konto bekommt nichts hochgeladen.
 * - Abmelden bei eingeschalteter Sicherung entfernt die gesicherten Daten vom Gerät (sie liegen im Konto) und
 *   schaltet die Sicherung aus. Beim nächsten Anmelden fragt die App wie auf einem neuen Gerät (KontoUebernehmen).
 * - Daten ohne Sicherung gehören dem Gerät (App ohne Konto nutzbar) und bleiben.
 */
import { abmelden } from "./api.ts";
import { einstellungen, einstellungenAbonnieren, setzen as einstellungSetzen } from "./einstellungen.ts";
import { kontoAbonnieren, kontoAktualisieren, kontoStand } from "./konto.ts";
import { einladungPushGeraetAus } from "./Einladungen.tsx";

const KEY = "radar.sync.konto";
const GEFRAGT = "radar.kontoUebernehmen.gefragt";
/** Mit dem Konto gesicherte Gerätedaten (Schlüssel wie in fahrten.ts, spiel.ts, figur.ts, heimat.ts, kiezBesuch.ts). */
const FAHRTEN = ["radar.fahrten", "radar.fahrten.weg"];
const SPIEL = ["radar.spiel", "radar.figur", "radar.figur.um", "radar.heimat", "radar.heimat.aktiv", "radar.kiez.bekannt", "radar.favoriten", "radar.kollektionen", "radar.kollektionen.server", "radar.kollektionen.gemeldet", "radar.einstellungen.um"]; // Einstellungen selbst bleiben, nur ihr Stand: das nächste Konto gewinnt

/** Kurze, nicht umkehrbare Kennung der Adresse (FNV-1a) – die Adresse selbst bleibt nicht auf dem Gerät. */
export function kennung(email: string): string {
  let h = 0x811c9dc5;
  for (const c of email.trim().toLowerCase()) { h ^= c.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
const lesen = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const aktuelleKennung = () => { const e = kontoStand()?.angemeldet ? kontoStand()?.konto?.email : null; return e ? kennung(e) : null; };

/** Darf die Sicherung für das angemeldete Konto laufen? (Ungebunden = Bestand vor dieser Regel, wird sofort gebunden.) */
export function sicherungFuerDiesesKonto(): boolean {
  const ich = aktuelleKennung();
  if (!ich) return false;
  const gebunden = lesen();
  return gebunden === null || gebunden === ich;
}

/** Gesicherte Daten vom Gerät entfernen, Sicherung aus, beim nächsten Anmelden wieder fragen. */
function geraetsDatenEntfernen(): boolean {
  const e = einstellungen();
  if (!e.fahrtenSync && !e.spielSync) return false;
  try {
    for (const k of [...(e.fahrtenSync ? FAHRTEN : []), ...(e.spielSync ? SPIEL : [])]) localStorage.removeItem(k);
    localStorage.removeItem(KEY);
    localStorage.removeItem(GEFRAGT);
  } catch { /* Speicher gesperrt */ }
  einstellungSetzen({ fahrtenSync: false, spielSync: false }, null); // kein „neuer Stand“: beim nächsten Anmelden gewinnt das Konto
  return true;
}

/** Abmelden-Knopf: erst noch offene Änderungen sichern, dann abmelden und gesicherte Daten vom Gerät nehmen. */
export async function abmeldenMitAufraeumen(vorher: () => Promise<void>): Promise<void> {
  await vorher().catch(() => {});
  await einladungPushGeraetAus().catch(() => {}); // dieses Gerät bekommt keine Einladungen des Kontos mehr
  await abmelden().catch(() => {});
  const entfernt = geraetsDatenEntfernen();
  await kontoAktualisieren();
  if (entfernt) location.reload(); // Zustände im Speicher (Spiel, Figur, Fahrten) neu laden
}

/** Einmal beim Start: Bindung setzen bzw. bei Kontowechsel die Daten des vorherigen Kontos vom Gerät nehmen. */
export function kontoBindungStarten(): void {
  const pruefen = () => {
    const e = einstellungen();
    // Sicherung aus: keine Bindung mehr – wer sie später einschaltet, bindet sie an sein Konto
    if (!e.fahrtenSync && !e.spielSync) { try { localStorage.removeItem(KEY); } catch { /* privat */ } return; }
    const ich = aktuelleKennung();
    if (!ich) return;
    const gebunden = lesen();
    if (gebunden && gebunden !== ich && (e.fahrtenSync || e.spielSync)) {
      // Anderes Konto als das der Sicherung: nichts hochladen, Daten des vorherigen Kontos (liegen in dessen Konto) entfernen
      geraetsDatenEntfernen();
      location.reload();
      return;
    }
    if (gebunden !== ich) { try { localStorage.setItem(KEY, ich); } catch { /* privat */ } }
  };
  kontoAbonnieren(pruefen);
  einstellungenAbonnieren(pruefen);
  pruefen();
}
