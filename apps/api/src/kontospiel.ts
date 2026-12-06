/**
 * Spielstand + Figur mit dem Konto sichern (G2, 0023, Opt-in). Nur der Kontoinhaber liest und schreibt.
 * Das Gerät führt Server- und Gerätestand zusammen und lädt das Ergebnis hoch; der Server speichert nur.
 * Heimathalte werden nicht übertragen.
 */
import type pg from "pg";

export const SPIEL_MAX_BYTES = 200_000;
/**
 * Plausibilität (0041): Funken entstehen nur durch begleitete Fahrten, Kasse, Ziele und Verkäufe – alles gedeckelt.
 * Mehr als 400 ✦ Zuwachs je Tag seit der letzten Sicherung ist mit normalem Spiel nicht erreichbar (Funde ≤ 10/Tag,
 * Kasse ≤ 30/Tag, Verkäufe ≤ 40/Tag, Tages-/Wochenziele) und deutet auf einen bearbeiteten Spielstand hin.
 */
export const SPIEL_GRENZEN = { maxZuwachsJeTag: 400, maxFunken: 1_000_000 } as const;
export function funkenPlausibel(alt: number | null, neu: unknown, seitMs: number): string | null {
  if (typeof neu !== "number" || !Number.isInteger(neu) || neu < 0 || neu > SPIEL_GRENZEN.maxFunken) return "Funken ungültig";
  // Erste Sicherung: wer lange ohne Konto gespielt hat, darf seinen Stand mitnehmen (nur Obergrenze)
  if (alt === null) return null;
  const tage = Math.max(1, seitMs / 86_400_000);
  return neu - alt > SPIEL_GRENZEN.maxZuwachsJeTag * tage ? "Spielstand unplausibel – so viele Funken sind in dieser Zeit nicht erreichbar" : null;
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
