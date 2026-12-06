/**
 * „Meine Fahrten“ mit dem Konto sichern (Opt-in). Nur der Kontoinhaber liest und schreibt.
 * Neuere Änderung gewinnt (geaendert, ms), Löschungen als Grabstein bis 24 h nach Fahrtende.
 */
import type pg from "pg";

export const MAX_FAHRTEN = 100;
export const MAX_BYTES = 300_000;

export interface KontoFahrt { id: string; daten: unknown | null; ende: string; geaendert: number; geloescht: boolean }

export class KontoFahrten {
  constructor(private readonly db: pg.Pool) {}

  async liste(kontoId: string): Promise<KontoFahrt[]> {
    const r = await this.db.query<{ id: string; daten: unknown; ende: Date; geaendert: string; geloescht: boolean }>(
      "SELECT id, daten, ende, geaendert, geloescht FROM konto_fahrt WHERE konto_id = $1 AND ende > now() - interval '24 hours' ORDER BY ende", [kontoId]);
    return r.rows.map((z) => ({ id: z.id, daten: z.daten, ende: z.ende.toISOString(), geaendert: Number(z.geaendert), geloescht: z.geloescht }));
  }

  /** Speichern, wenn neuer als der Serverstand (und nicht gelöscht, außer neu angelegt). "voll" = Grenze erreicht. */
  async speichern(kontoId: string, id: string, daten: unknown, ende: string, geaendert: number): Promise<"ok" | "veraltet" | "voll"> {
    const anzahl = (await this.db.query<{ n: number }>("SELECT count(*)::int n FROM konto_fahrt WHERE konto_id = $1 AND id <> $2 AND NOT geloescht", [kontoId, id])).rows[0]!.n;
    // Eine gelöschte Fahrt wird nur wiederbelebt, wenn sie NACH dem Löschen neu angelegt wurde (0038). Sonst würde ein
    // zweites Gerät, das die Fahrt noch offen hat, sie mit jeder kleinen Änderung zurückholen.
    const angelegt = Math.trunc(Number((daten as { angelegt?: unknown } | null)?.angelegt) || 0);
    if (anzahl >= MAX_FAHRTEN) return "voll";
    const r = await this.db.query(
      `INSERT INTO konto_fahrt (konto_id, id, daten, ende, geaendert, geloescht) VALUES ($1, $2, $3, $4, $5, false)
       ON CONFLICT (konto_id, id) DO UPDATE SET daten = EXCLUDED.daten, ende = EXCLUDED.ende, geaendert = EXCLUDED.geaendert, geloescht = false
       WHERE konto_fahrt.geaendert < EXCLUDED.geaendert AND (NOT konto_fahrt.geloescht OR $6::bigint > konto_fahrt.geaendert)`,
      [kontoId, id, JSON.stringify(daten), ende, geaendert, angelegt]);
    return r.rowCount ? "ok" : "veraltet";
  }

  async entfernen(kontoId: string, id: string, ende: string, geaendert: number): Promise<void> {
    await this.db.query(
      `INSERT INTO konto_fahrt (konto_id, id, daten, ende, geaendert, geloescht) VALUES ($1, $2, NULL, $3, $4, true)
       ON CONFLICT (konto_id, id) DO UPDATE SET daten = NULL, geloescht = true, geaendert = EXCLUDED.geaendert
       WHERE konto_fahrt.geaendert < EXCLUDED.geaendert`, [kontoId, id, ende, geaendert]);
  }

  /** Synchronisierung ausgeschaltet: alle Kopien auf dem Server entfernen. */
  async alleEntfernen(kontoId: string): Promise<number> {
    return (await this.db.query("DELETE FROM konto_fahrt WHERE konto_id = $1", [kontoId])).rowCount ?? 0;
  }

  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM konto_fahrt WHERE ende < now() - interval '24 hours'");
  }
}
