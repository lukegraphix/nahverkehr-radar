/**
 * Spielstand + Figur mit dem Konto sichern (G2, 0023, Opt-in). Nur der Kontoinhaber liest und schreibt.
 * Das Gerät führt Server- und Gerätestand zusammen und lädt das Ergebnis hoch; der Server speichert nur.
 * Heimathalte werden nicht übertragen.
 */
import type pg from "pg";

export const SPIEL_MAX_BYTES = 200_000;

export class KontoSpiel {
  constructor(private readonly db: pg.Pool) {}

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
