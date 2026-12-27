// Reiseabschluss: bestätigte Fahrtabschnitte und offene Ankünfte lokal über Hintergrund, Neustart und
// Wiederöffnen hinweg (höchstens 24 h). Keine Standorte gespeichert – nur Ziel der Reise und Abschnittsnummern.
import { ABSCHLUSS, abschlussPruefen, abschlussZiel, type AbschlussZiel, type Messung, type Reise, type Verkehrsmittel } from "@radar/contracts";
import { VM_FARBE } from "./symbole.tsx";
import { haltKey, spielEreignis } from "./spiel.ts";
import { aktion } from "./kollektionenSpiel.ts";

export interface Abschluss {
  reiseId: string;
  ziel: AbschlussZiel;
  halt: { name: string; lat: number; lon: number };
  farbe: string;
  /** Abschnitte mit GPS-bestätigter Mitfahrt (Einstieg belohnt). */
  bestaetigt: number[];
  ausgestempelt: number[];
  /** Einstieg in die erste Fahrt erkannt oder bestätigt – übersteht Neuladen/Update, sonst führte die App wieder zum Einstieg. */
  eingestiegen?: boolean;
  /** Zuletzt beantwortete „Alles gut?“-Frage je Abschnitt (ms) – übersteht das Beenden der App durch iOS. */
  gefragt?: Record<string, number>;
  status: "offen" | "angekommen";
  /** Jubel und Belohnung wurden sichtbar gezeigt. */
  gefeiert: boolean;
  /** Einstiegshalt der ersten Fahrt und ihre (erwartete) Abfahrt – für den Start-Ziel-Beleg. */
  start?: { lat: number; lon: number; abMs: number };
  /** Fahrtabschnitte (für nachträgliche Einstiegsbuchung, wenn das Display während der Fahrt gesperrt war). */
  fahrten?: { index: number; halt: { name: string; lat: number; lon: number }; linie: string; vm: Verkehrsmittel; betreiber: string; umstieg: boolean }[];
  /** Zeitpunkt einer GPS-Messung am Einstiegshalt kurz vor/zur Abfahrt (kein Ort gespeichert). */
  startBeleg?: number;
}

/**
 * Start-Ziel-Beleg: Wer zur Abfahrt nachweislich am Einstiegshalt war und nach der Ankunftszeit am Ziel, ist mitgefahren –
 * auch wenn das Display während der Fahrt gesperrt war (kein Hintergrund-GPS). Zeit allein genügt nie.
 */
export const BELEG = { vorMs: 20 * 60_000, nachMs: 3 * 60_000, ankunftBisMs: 3 * 3_600_000, mindestAnteilFahrzeit: 0.6, mindestAbstandM: 400 };
const meter = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lon - b.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180), (a.lat - b.lat) * 110_540);

const KEY = "radar.abschluesse";
const hoerer = new Set<() => void>();
export const abschlussAbonnieren = (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; };

function alle(): Record<string, Abschluss> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Abschluss>; } catch { return {}; }
}
function ablegen(a: Record<string, Abschluss>) {
  try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* voll/privat: nur diese Sitzung */ }
  hoerer.forEach((h) => h());
}
function aendern(id: string, f: (a: Abschluss) => Abschluss | null) {
  const a = alle(); const x = a[id]; if (!x) return;
  const n = f(x); if (n) a[id] = n; else delete a[id];
  ablegen(a);
}

export const abschluss = (id: string): Abschluss | null => alle()[id] ?? null;

/** Beim Begleiten anlegen bzw. Ziel/Zeiten nach Prognose oder Einstiegswechsel aktualisieren. Bestätigungen bleiben. */
export function abschlussMerken(reise: Reise, farbe: string) {
  const ziel = abschlussZiel(reise);
  if (!ziel) return;
  const a = alle();
  const s = reise.abschnitte.at(-1)!;
  const letzte = [...reise.abschnitte].reverse().find((x) => x.art === "fahrt");
  const h = letzte && letzte.art === "fahrt" ? letzte.ausstieg : s.art === "fuss" ? s.nach : null;
  if (!h) return;
  const alt = a[reise.id];
  const fahrten = reise.abschnitte.flatMap((x, index) => (x.art === "fahrt" ? [{ index, halt: { name: x.einstieg.name, lat: x.einstieg.lat, lon: x.einstieg.lon }, linie: x.linie, vm: x.verkehrsmittel, betreiber: x.betreiber, umstieg: false }] : []))
    .map((f, i) => ({ ...f, umstieg: i > 0 }));
  const erste = reise.abschnitte.find((x) => x.art === "fahrt");
  const start = erste && erste.art === "fahrt" ? { lat: erste.einstieg.lat, lon: erste.einstieg.lon, abMs: Date.parse(erste.einstieg.zeit.erwartet ?? erste.einstieg.zeit.geplant) } : undefined;
  a[reise.id] = { reiseId: reise.id, ziel, halt: { name: h.name, lat: h.lat, lon: h.lon }, farbe,
    bestaetigt: alt?.bestaetigt ?? [], ausgestempelt: alt?.ausgestempelt ?? [], eingestiegen: alt?.eingestiegen ?? false,
    status: alt?.status ?? "offen", gefeiert: alt?.gefeiert ?? false, fahrten, ...(start ? { start } : {}), ...(alt?.startBeleg ? { startBeleg: alt.startBeleg } : {}), ...(alt?.gefragt ? { gefragt: alt.gefragt } : {}) };
  ablegen(a);
}

export const abschnittBestaetigen = (id: string, i: number) => aendern(id, (a) => (a.bestaetigt.includes(i) ? a : { ...a, bestaetigt: [...a.bestaetigt, i] }));
export const abschnittAusgestempelt = (id: string, i: number) => aendern(id, (a) => (a.ausgestempelt.includes(i) ? a : { ...a, ausgestempelt: [...a.ausgestempelt, i] }));
export const einstiegMerken = (id: string) => aendern(id, (a) => (a.eingestiegen ? a : { ...a, eingestiegen: true }));
/** Messung am Einstiegshalt zur Abfahrt (Radius wie beim Ziel, Genauigkeit berücksichtigt) als Start-Beleg merken. */
export function startBelegPruefen(id: string, m: Messung): void {
  aendern(id, (a) => {
    if (a.startBeleg || !a.start || a.status !== "offen" || m.genauigkeitM > ABSCHLUSS.maxGenauigkeitM) return a;
    if (m.zeit < a.start.abMs - BELEG.vorMs || m.zeit > a.start.abMs + BELEG.nachMs) return a;
    if (meter(m, a.start) > ABSCHLUSS.radiusM + Math.min(m.genauigkeitM, ABSCHLUSS.genauigkeitZuschlagM)) return a;
    return { ...a, startBeleg: m.zeit };
  });
}
/** Hat die Reise einen Beleg für die Mitfahrt (GPS unterwegs oder Start-Ziel-Beleg)? */
export const mitBeleg = (a: Abschluss) => a.bestaetigt.length > 0 || Boolean(a.startBeleg && a.fahrten?.length);
export const gefragtMerken = (id: string, i: number, um = Date.now()) => aendern(id, (a) => ({ ...a, gefragt: { ...a.gefragt, [i]: um } }));
export const gefeiertMerken = (id: string) => aendern(id, (a) => ({ ...a, gefeiert: true }));

/** Reise belegt? Bestätigter Abschnitt + Ziel, sonst Start-Ziel-Beleg: Ankunft frühestens nach dem größeren Teil der Fahrzeit, höchstens 3 h nach Plan, Start ≠ Ziel. */
function belegReicht(a: Abschluss, m: Messung): boolean {
  if (!a.fahrten?.length || m.zeit > a.ziel.ankunftFahrtMs + BELEG.ankunftBisMs) return false;
  // Eine Fahrt der Reise ist per GPS bestätigt und man ist am Ziel: die übrigen Abschnitte gehören dazu
  if (a.bestaetigt.length) return true;
  if (!a.startBeleg || !a.start) return false;
  if (m.zeit - a.startBeleg < Math.max(0, a.ziel.ankunftFahrtMs - a.start.abMs) * BELEG.mindestAnteilFahrzeit) return false;
  return meter(a.start, a.halt) >= BELEG.mindestAbstandM;
}
/** Abschnitte nachträglich verbuchen (gleiche Schlüssel wie live: nie doppelt), dann wie gewohnt abschließen. */
function nachtragen(a: Abschluss): Abschluss {
  const offen = (a.fahrten ?? []).filter((f) => !a.bestaetigt.includes(f.index));
  for (const f of offen) {
    spielEreignis({ art: "einstieg", schluessel: `${a.reiseId}|${f.index}`, halt: { key: haltKey(f.halt.name, f.halt.lat, f.halt.lon), name: f.halt.name },
      linie: { linie: f.linie, vm: f.vm, betreiber: f.betreiber, farbe: VM_FARBE[f.vm] }, umstieg: f.umstieg });
    aktion.einstieg(f.halt, f.linie, f.betreiber, f.vm, f.umstieg);
  }
  return { ...a, bestaetigt: [...a.bestaetigt, ...offen.map((f) => f.index)], eingestiegen: true };
}

/** Als angekommen markieren und – nur mit bestätigter Mitfahrt – einmalig belohnen. */
function abschliessen(a: Abschluss): Abschluss {
  if (a.bestaetigt.length) {
    spielEreignis({ art: "abschluss", schluessel: `abschluss|${a.reiseId}`, halt: { key: haltKey(a.halt.name, a.halt.lat, a.halt.lon), name: a.halt.name }, farbe: a.farbe });
    aktion.fahrt(a.reiseId, a.halt);
  }
  return { ...a, status: "angekommen" };
}

/**
 * Offene Abschlüsse mit einer Messung nachprüfen (Begleitung oder einmalige Abfrage beim Wiederöffnen).
 * Gibt die Ids zurück, die jetzt angekommen sind. Abgelaufene (24 h) werden entfernt.
 */
export function abschluesseNachpruefen(m: Messung | null, jetzt = Date.now(), nurId?: string): string[] {
  const a = alle(); const neu: string[] = []; let geaendert = false;
  for (const [id, x] of Object.entries(a)) {
    if (jetzt > x.ziel.ankunftFahrtMs + ABSCHLUSS.haltenMs) { delete a[id]; geaendert = true; continue; }
    if (x.status !== "offen" || !m || (nurId && id !== nurId) || !mitBeleg(x)) continue;
    if (abschlussPruefen(x.ziel, m, jetzt) !== "angekommen") continue;
    // Ohne GPS unterwegs (Display gesperrt) zählt nur der Start-Ziel-Beleg
    if (!x.bestaetigt.length && !belegReicht(x, m)) continue;
    a[id] = abschliessen(x.bestaetigt.length && (x.fahrten ?? []).every((f) => x.bestaetigt.includes(f.index)) ? x : belegReicht(x, m) ? nachtragen(x) : x); neu.push(id); geaendert = true;
  }
  if (geaendert) ablegen(a);
  return neu;
}

/** Ankunft nach Fahrplan (Zeit) erkannt: angekommen, aber ohne GPS-Zielnähe keine Funken – die prüft nachpruefen(). */
export const offenUndBestaetigt = () => Object.values(alle()).filter((x) => x.status === "offen" && mitBeleg(x));
export const ungefeiert = () => Object.values(alle()).filter((x) => x.status === "angekommen" && !x.gefeiert);
