/**
 * Angaben der eigenen Instanz (Betreiber), nicht im Repository: Links zu Impressum und Datenschutzerklärung
 * sowie zum Quellcode der laufenden Version (AGPL-3.0 § 13) und optional eine Spendenseite für die Serverkosten
 * (SPENDEN_URL, z. B. Ko-fi; leer = kein Spendenhinweis). Aus Umgebungsvariablen, nur https-Adressen.
 */
export interface Instanz {
  impressum: string | null; datenschutz: string | null; quellcode: string; spenden: string | null;
  /** Kiezkollektionen: neue Etappen und Vergaben (KOLLEKTIONEN_AKTIV, Standard an). Aus = vorhandener Bestand bleibt. */
  kollektionen: boolean;
  /** Ko-fi-Mitgliedsstufen mit automatischer Zuordnung (KOFI_TIERS_AKTIV, Standard aus). */
  kofiTiers: boolean;
}

export const QUELLCODE_STANDARD = "https://github.com/lukegraphix/nahverkehr-radar";

function https(name: string, wert: string | undefined): string | null {
  if (!wert) return null;
  let u: URL;
  try { u = new URL(wert); } catch { throw new Error(`${name} ist keine gültige Adresse`); }
  if (u.protocol !== "https:") throw new Error(`${name} muss mit https:// beginnen`);
  return u.toString();
}

/** Schalter: true/1/ja/an bzw. false/0/nein/aus; fehlend oder ungültig = Standard. */
export function schalter(wert: string | undefined, standard: boolean): boolean {
  const w = (wert ?? "").trim().toLowerCase();
  if (["true", "1", "ja", "an", "on", "yes"].includes(w)) return true;
  if (["false", "0", "nein", "aus", "off", "no"].includes(w)) return false;
  return standard;
}

export function instanzAusUmgebung(env: NodeJS.ProcessEnv): Instanz {
  return {
    impressum: https("IMPRESSUM_URL", env.IMPRESSUM_URL),
    datenschutz: https("DATENSCHUTZ_URL", env.DATENSCHUTZ_URL),
    quellcode: https("QUELLCODE_URL", env.QUELLCODE_URL) ?? QUELLCODE_STANDARD,
    spenden: https("SPENDEN_URL", env.SPENDEN_URL),
    kollektionen: schalter(env.KOLLEKTIONEN_AKTIV, true),
    kofiTiers: schalter(env.KOFI_TIERS_AKTIV, false),
  };
}
