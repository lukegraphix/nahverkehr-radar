/**
 * Haltestellenfavoriten: frei verwaltbare, private Liste (localStorage), unabhängig von den Heimathalten.
 * Schlüssel ist der stabile Halt-Schlüssel (Name + Koordinate der Station, Gleise zusammengeführt).
 * Löschmarken verhindern, dass ein entfernter Favorit nach einem Offline-Abgleich wieder auftaucht.
 */
export interface Favorit { schluessel: string; name: string; lat: number; lon: number; um: number; weg?: true; /** Verkehrsmittel der Station (unterscheidet gleichnamige, z. B. Hbf und Hbf tief) */ vm?: string[] }
export interface FavoritenSync { eintraege: Favorit[]; geaendert: number }

const KEY = "radar.favoriten";
const MAX = 200;
const WEG_HALTEN_MS = 180 * 86_400_000;

const hoerer = new Set<() => void>();

function lesen(): Record<string, Favorit> {
  // bewusst ohne Zwischenspeicher: Kontowechsel leert localStorage direkt
  try {
    const roh = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Favorit>;
    return roh && typeof roh === "object" && !Array.isArray(roh) ? roh : {};
  } catch { return {}; }
}
function schreiben(d: Record<string, Favorit>): boolean {
  let ok = true;
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { ok = false; }
  for (const h of hoerer) h();
  return ok;
}
const gueltig = (f: Partial<Favorit>): f is Favorit =>
  typeof f.schluessel === "string" && f.schluessel.length > 0 && f.schluessel.length <= 200 && typeof f.name === "string"
  && typeof f.lat === "number" && typeof f.lon === "number" && Number.isFinite(f.lat) && Number.isFinite(f.lon)
  && typeof f.um === "number" && f.um > 0;

/** Aktive Favoriten, neueste zuerst. */
export function favoriten(): Favorit[] {
  return Object.values(lesen()).filter((f) => !f.weg).sort((a, b) => b.um - a.um);
}
export const istFavorit = (schluessel: string) => { const f = lesen()[schluessel]; return Boolean(f && !f.weg); };

/** Favorit setzen; gibt false zurück, wenn der Speicher voll/gesperrt ist. `neu` = erstmals gespeichert (für Aufgaben). */
export function favoritSetzen(h: { schluessel: string; name: string; lat: number; lon: number; verkehrsmittel?: string[] }, jetzt = Date.now()): { ok: boolean; neu: boolean } {
  const d = { ...lesen() };
  const vorher = d[h.schluessel];
  if (vorher && !vorher.weg) return { ok: true, neu: false };
  if (favoriten().length >= MAX) return { ok: false, neu: false };
  d[h.schluessel] = { schluessel: h.schluessel, name: h.name.slice(0, 120), lat: h.lat, lon: h.lon, um: Math.max(jetzt, (vorher?.um ?? 0) + 1), ...(h.verkehrsmittel?.length ? { vm: h.verkehrsmittel.slice(0, 10) } : {}) };
  return { ok: schreiben(d), neu: !vorher };
}
/** Verkehrsmittel eines Favoriten nachtragen (beim Öffnen seiner Tafel), ohne die Reihenfolge zu ändern. */
export function favoritVmAuffrischen(schluessel: string, vm: string[]): void {
  const d = { ...lesen() }; const f = d[schluessel];
  if (!f || f.weg || !vm.length || (f.vm && f.vm.join() === vm.join())) return;
  d[schluessel] = { ...f, vm: vm.slice(0, 10) };
  schreiben(d);
}
export function favoritEntfernen(schluessel: string, jetzt = Date.now()): boolean {
  const d = { ...lesen() };
  const f = d[schluessel]; if (!f || f.weg) return true;
  d[schluessel] = { ...f, weg: true, um: Math.max(jetzt, f.um + 1) };
  return schreiben(d);
}
export function favoritenAbonnieren(h: () => void) { hoerer.add(h); return () => { hoerer.delete(h); }; }

export function favoritenGeaendert(): number { return Object.values(lesen()).reduce((m, f) => Math.max(m, f.um), 0); }
export function favoritenFuerKonto(jetzt = Date.now()): FavoritenSync {
  const eintraege = Object.values(lesen()).filter((f) => !f.weg || jetzt - f.um < WEG_HALTEN_MS)
    .filter((f) => f.lat >= 47 && f.lat <= 55.2 && f.lon >= 5.5 && f.lon <= 15.5);
  return { eintraege, geaendert: favoritenGeaendert() };
}
/** Je Schlüssel gewinnt die neuere Änderung (auch eine Löschmarke). Gibt true zurück, wenn sich lokal etwas änderte. */
export function favoritenUebernehmen(s: Partial<FavoritenSync> | null | undefined): boolean {
  if (!s || !Array.isArray(s.eintraege)) return false;
  const d = { ...lesen() };
  let geaendert = false;
  for (const f of s.eintraege) {
    if (!gueltig(f)) continue;
    const lokal = d[f.schluessel];
    if (!lokal || f.um > lokal.um) { d[f.schluessel] = f.weg ? { ...f, weg: true } : { schluessel: f.schluessel, name: f.name, lat: f.lat, lon: f.lon, um: f.um, ...(Array.isArray(f.vm) ? { vm: f.vm.filter((x) => typeof x === "string").slice(0, 10) } : {}) }; geaendert = true; }
  }
  if (geaendert) schreiben(d);
  return geaendert;
}
