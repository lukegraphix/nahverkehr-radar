/**
 * Spielstand + Figur mit dem Konto sichern (Opt-in). Nur der Kontoinhaber liest und schreibt.
 * Das Gerät führt Server- und Gerätestand zusammen und lädt das Ergebnis hoch; der Server speichert nur.
 * Heimathalte: mit Name und Lage, damit ein neues Gerät sie übernimmt (vorher nur auf dem Gerät – auf einem
 * zweiten Gerät war der Platz dann wegen der Monatsregel gesperrt). Nur Haltestellen, nie Adressen; Ausschalten der
 * Sicherung oder Kontolöschung entfernt die Kopie. Lokale Zwischenstände (Verkehr, Umgebung) werden nicht übertragen.
 */
import type pg from "pg";
import { z } from "zod";

const HEIMAT_HALT = z.object({
  name: z.string().min(1).max(120),
  zusatz: z.string().max(120).nullable(),
  lat: z.number().min(47).max(55.2),
  lon: z.number().min(5.5).max(15.5),
  seit: z.number().int().min(0),
  bis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();
export const HEIMAT_SYNC = z.object({
  plaetze: z.object({ fest1: HEIMAT_HALT.optional(), fest2: HEIMAT_HALT.optional(), temp: HEIMAT_HALT.optional() }).strict(),
  benutzt: z.array(z.enum(["fest1", "fest2", "temp"])).max(3),
  letzteAenderung: z.number().int().min(0).nullable(),
  geaendert: z.number().int().min(0),
}).strict();
export type HeimatSync = z.infer<typeof HEIMAT_SYNC>;

/** Haltestellenfavoriten (privat, mit Löschmarken). Kein Standortverlauf: nur gewählte Stationen. */
export const FAVORITEN_SYNC = z.object({
  eintraege: z.array(z.object({
    schluessel: z.string().min(1).max(200),
    name: z.string().min(1).max(120),
    lat: z.number().min(47).max(55.2),
    lon: z.number().min(5.5).max(15.5),
    um: z.number().int().positive(),
    weg: z.literal(true).optional(),
    vm: z.array(z.string().max(20)).max(10).optional(),
  }).strict()).max(400),
  geaendert: z.number().int().min(0),
}).strict();

/** Kiezkollektionen: Tagebuch mit pseudonymen Schlüsseln je Kalendertag (kein Standortverlauf). */
export const KOLLEKTIONEN_SYNC = z.object({
  buch: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.record(z.string().max(2), z.unknown())),
  salz: z.string().min(1).max(40),
  geaendert: z.number().int().min(0),
}).strict();

/** Geräte-Einstellungen, die mit „Mein Radar“ gesichert werden. Unbekannte Werte fallen weg (ältere/neuere App). */
export const EINSTELLUNGEN_SYNC = z.object({
  werte: z.object({
    thema: z.enum(["system", "hell", "dunkel"]),
    fahrzeuge: z.boolean(),
    umstiegsreserveMin: z.number().int().min(0).max(120),
    zugangMin: z.number().int().min(0).max(120),
    reserveMin: z.number().int().min(0).max(120),
    liveStandard: z.boolean(),
    grosseZiele: z.boolean(),
    fahrzeugKamera: z.enum(["kein_zoom", "folgen", "linie"]),
    fahrtenSync: z.boolean(),
    favoritenVorschlagen: z.boolean(),
  }).partial(),
  geaendert: z.number().int().min(0),
}).strict();

export const SPIEL_MAX_BYTES = 400_000;
/**
 * Plausibilität: Funken entstehen nur durch begleitete Fahrten, Kasse, Ziele und Verkäufe – alles gedeckelt.
 * Mehr als 400 ✦ Zuwachs je Tag seit der letzten Sicherung ist mit normalem Spiel nicht erreichbar (Funde ≤ 10/Tag,
 * Kasse ≤ 30/Tag, Verkäufe ≤ 40/Tag, Tages-/Wochenziele) und deutet auf einen bearbeiteten Spielstand hin.
 */
export const SPIEL_GRENZEN = { maxZuwachsJeTag: 400, maxFunken: 1_000_000 } as const;
/** `geschenkt`: seit der letzten Sicherung eingelöste Funken-Geschenke – zählen zusätzlich zur Tagesgrenze. */
export function funkenPlausibel(alt: number | null, neu: unknown, seitMs: number, geschenkt = 0): string | null {
  if (typeof neu !== "number" || !Number.isInteger(neu) || neu < 0 || neu > SPIEL_GRENZEN.maxFunken) return "Funken ungültig";
  // Erste Sicherung: wer lange ohne Konto gespielt hat, darf seinen Stand mitnehmen (nur Obergrenze)
  if (alt === null) return null;
  const tage = Math.max(1, seitMs / 86_400_000);
  return neu - alt > SPIEL_GRENZEN.maxZuwachsJeTag * tage + geschenkt ? "Spielstand unplausibel – so viele Funken sind in dieser Zeit nicht erreichbar" : null;
}

export class KontoSpiel {
  constructor(private readonly db: pg.Pool) {}

  /** Letzter gesicherter Funkenstand und wann (für die Plausibilität). */
  async funkenStand(kontoId: string): Promise<{ funken: number | null; um: number }> {
    const r = await this.db.query<{ f: unknown; um: Date }>("SELECT daten->'spiel'->'funken' AS f, aktualisiert AS um FROM konto_spiel WHERE konto_id = $1", [kontoId]);
    const z = r.rows[0];
    return z ? { funken: typeof z.f === "number" ? z.f : null, um: z.um.getTime() } : { funken: null, um: 0 };
  }

  async lesen(kontoId: string): Promise<{ daten: unknown | null; geaendert: number }> {
    const r = await this.db.query<{ daten: unknown; geaendert: string }>("SELECT daten, geaendert FROM konto_spiel WHERE konto_id = $1", [kontoId]);
    const z = r.rows[0];
    return z ? { daten: z.daten, geaendert: Number(z.geaendert) } : { daten: null, geaendert: 0 };
  }

  async speichern(kontoId: string, daten: unknown, geaendert: number): Promise<void> {
    await this.db.query(
      `INSERT INTO konto_spiel (konto_id, daten, geaendert) VALUES ($1, $2, $3)
       ON CONFLICT (konto_id) DO UPDATE SET daten = EXCLUDED.daten, geaendert = GREATEST(konto_spiel.geaendert, EXCLUDED.geaendert), aktualisiert = now()`,
      [kontoId, JSON.stringify(daten), geaendert]);
  }

  async entfernen(kontoId: string): Promise<boolean> {
    return ((await this.db.query("DELETE FROM konto_spiel WHERE konto_id = $1", [kontoId])).rowCount ?? 0) > 0;
  }
}
