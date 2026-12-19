// Reiseabschluss: bestätigte Fahrtabschnitte und offene Ankünfte lokal über Hintergrund, Neustart und
// Wiederöffnen hinweg (höchstens 24 h). Keine Standorte gespeichert – nur Ziel der Reise und Abschnittsnummern.
import { ABSCHLUSS, abschlussPruefen, abschlussZiel, type AbschlussZiel, type Messung, type Reise } from "@radar/contracts";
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
  /** GPS-Verdacht: diese Reise bringt keine Funken. */
  verdacht: boolean;
  status: "offen" | "angekommen";
  /** Jubel und Belohnung wurden sichtbar gezeigt. */
  gefeiert: boolean;
}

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
  a[reise.id] = { reiseId: reise.id, ziel, halt: { name: h.name, lat: h.lat, lon: h.lon }, farbe,
    bestaetigt: alt?.bestaetigt ?? [], ausgestempelt: alt?.ausgestempelt ?? [], verdacht: alt?.verdacht ?? false, eingestiegen: alt?.eingestiegen ?? false,
    status: alt?.status ?? "offen", gefeiert: alt?.gefeiert ?? false };
  ablegen(a);
}

export const abschnittBestaetigen = (id: string, i: number) => aendern(id, (a) => (a.bestaetigt.includes(i) ? a : { ...a, bestaetigt: [...a.bestaetigt, i] }));
export const abschnittAusgestempelt = (id: string, i: number) => aendern(id, (a) => (a.ausgestempelt.includes(i) ? a : { ...a, ausgestempelt: [...a.ausgestempelt, i] }));
export const einstiegMerken = (id: string) => aendern(id, (a) => (a.eingestiegen ? a : { ...a, eingestiegen: true }));
export const verdachtMerken = (id: string) => aendern(id, (a) => ({ ...a, verdacht: true }));
export const gefeiertMerken = (id: string) => aendern(id, (a) => ({ ...a, gefeiert: true }));

/** Als angekommen markieren und – nur mit bestätigter Mitfahrt und ohne Verdacht – einmalig belohnen. */
function abschliessen(a: Abschluss): Abschluss {
  if (a.bestaetigt.length && !a.verdacht) {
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
    if (x.status !== "offen" || !m || (nurId && id !== nurId) || !x.bestaetigt.length || x.verdacht) continue;
    if (abschlussPruefen(x.ziel, m, jetzt) !== "angekommen") continue;
    a[id] = abschliessen(x); neu.push(id); geaendert = true;
  }
  if (geaendert) ablegen(a);
  return neu;
}

/** Ankunft nach Fahrplan (Zeit) erkannt: angekommen, aber ohne GPS-Zielnähe keine Funken – die prüft nachpruefen(). */
export const offenUndBestaetigt = () => Object.values(alle()).filter((x) => x.status === "offen" && x.bestaetigt.length > 0 && !x.verdacht);
export const ungefeiert = () => Object.values(alle()).filter((x) => x.status === "angekommen" && !x.gefeiert);
