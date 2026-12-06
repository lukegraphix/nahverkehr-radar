/**
 * Heimatorte auf dem Server (0041), grob gerundet:
 * - Änderungsregel: erstes Belegen eines Platzes frei, danach höchstens eine Änderung in 30 Tagen (über alle Plätze);
 *   Entfernen + neu Belegen zählt als Änderung. Gilt auch, wenn jemand die App-Daten löscht.
 * - Entfernungsregel: Mehr als 10 Erkundungs-Anfragen (In der Nähe, Fahrzeuge, Routensuche, Kieze) in 10 Minuten,
 *   die über 100 km von allen Heimatorten entfernt liegen -> 5 Minuten Pause. Ausgenommen: Admins und deren Freunde.
 */
import type pg from "pg";

export const HEIMAT_REGELN = { aenderungTage: 30, rundung: 0.05, fernKm: 100, fernAnfragen: 10, fensterMin: 10, pauseMin: 5 } as const;
const PLATZ = ["fest1", "fest2", "temp"] as const;
export type HeimatPlatz = (typeof PLATZ)[number];
const runde = (x: number) => Math.round(x / HEIMAT_REGELN.rundung) * HEIMAT_REGELN.rundung;
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const f = Math.PI / 180, x = (b.lon - a.lon) * f * Math.cos(((a.lat + b.lat) / 2) * f), y = (b.lat - a.lat) * f;
  return Math.sqrt(x * x + y * y) * 6371;
}

export class HeimatOrte {
  private cache = new Map<string, { orte: { lat: number; lon: number }[]; frei: boolean; bis: number }>();
  private zaehler = new Map<string, { zeiten: number[]; pauseBis: number }>();
  constructor(private db: pg.Pool) {}

  async liste(kontoId: string): Promise<{ platz: HeimatPlatz; gesetzt: boolean; bis: string | null }[]> {
    const r = await this.db.query<{ platz: HeimatPlatz; lat: number | null; bis: Date | null }>("SELECT platz, lat, bis FROM konto_heimat WHERE konto_id = $1", [kontoId]);
    return r.rows.map((z) => ({ platz: z.platz, gesetzt: z.lat !== null, bis: z.bis ? z.bis.toISOString().slice(0, 10) : null }));
  }
  async naechsteAenderung(kontoId: string, jetzt: Date): Promise<Date | null> {
    const r = await this.db.query<{ letzte: Date }>("SELECT letzte FROM konto_heimat_aenderung WHERE konto_id = $1", [kontoId]);
    const l = r.rows[0]?.letzte; if (!l) return null;
    const ab = new Date(l.getTime() + HEIMAT_REGELN.aenderungTage * 86_400_000);
    return ab > jetzt ? ab : null;
  }

  /** Setzen (lat/lon) oder entfernen (null). Liefert null bei Erfolg oder das Datum, ab dem wieder geändert werden darf. */
  async setzen(kontoId: string, platz: HeimatPlatz, ort: { lat: number; lon: number; bis?: string | null } | null, jetzt: Date): Promise<{ ok: true } | { ok: false; ab: Date }> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      const alt = (await c.query<{ lat: number | null; lon: number | null }>("SELECT lat, lon FROM konto_heimat WHERE konto_id = $1 AND platz = $2 FOR UPDATE", [kontoId, platz])).rows[0];
      if (!ort) {
        if (alt) await c.query("UPDATE konto_heimat SET lat = NULL, lon = NULL, bis = NULL, gesetzt_um = $3 WHERE konto_id = $1 AND platz = $2", [kontoId, platz, jetzt]);
        await c.query("COMMIT"); this.cache.delete(kontoId); return { ok: true };
      }
      const lat = runde(ort.lat), lon = runde(ort.lon);
      const gleich = alt && alt.lat !== null && Math.abs(alt.lat - lat) < 1e-6 && Math.abs((alt.lon ?? 0) - lon) < 1e-6;
      const aenderung = Boolean(alt) && !gleich;
      if (aenderung) {
        const l = (await c.query<{ letzte: Date }>("SELECT letzte FROM konto_heimat_aenderung WHERE konto_id = $1 FOR UPDATE", [kontoId])).rows[0]?.letzte;
        if (l && l.getTime() + HEIMAT_REGELN.aenderungTage * 86_400_000 > jetzt.getTime()) { await c.query("ROLLBACK"); return { ok: false, ab: new Date(l.getTime() + HEIMAT_REGELN.aenderungTage * 86_400_000) }; }
        await c.query("INSERT INTO konto_heimat_aenderung (konto_id, letzte) VALUES ($1, $2) ON CONFLICT (konto_id) DO UPDATE SET letzte = EXCLUDED.letzte", [kontoId, jetzt]);
      }
      await c.query(
        `INSERT INTO konto_heimat (konto_id, platz, lat, lon, bis, gesetzt_um) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (konto_id, platz) DO UPDATE SET lat = EXCLUDED.lat, lon = EXCLUDED.lon, bis = EXCLUDED.bis, gesetzt_um = EXCLUDED.gesetzt_um`,
        [kontoId, platz, lat, lon, platz === "temp" ? ort.bis ?? null : null, jetzt]);
      await c.query("COMMIT");
      this.cache.delete(kontoId);
      return { ok: true };
    } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); }
  }

  /**
   * Sicherung (0043): nur Heimathalte behalten, deren gerundeter Ort zum Server-Eintrag passt. So lässt sich die
   * Monatsregel nicht über die Konto-Sicherung umgehen; neu Setzen läuft immer über PUT /api/konto/heimat/:platz.
   */
  async passende<T extends { lat: number; lon: number }>(kontoId: string, plaetze: Partial<Record<HeimatPlatz, T>>): Promise<Partial<Record<HeimatPlatz, T>>> {
    const r = await this.db.query<{ platz: HeimatPlatz; lat: number | null; lon: number | null }>("SELECT platz, lat, lon FROM konto_heimat WHERE konto_id = $1", [kontoId]);
    const aus: Partial<Record<HeimatPlatz, T>> = {};
    for (const p of PLATZ) {
      const h = plaetze[p]; const s = r.rows.find((z) => z.platz === p);
      if (h && s && s.lat !== null && s.lon !== null && Math.abs(runde(h.lat) - s.lat) < 1e-6 && Math.abs(runde(h.lon) - s.lon) < 1e-6) aus[p] = h;
    }
    return aus;
  }

  /** Orte (aktive, ohne abgelaufenes „unterwegs“) und ob die Person von der Entfernungsregel ausgenommen ist. */
  private async info(kontoId: string, rolle: string, jetzt: Date) {
    const c = this.cache.get(kontoId);
    if (c && c.bis > jetzt.getTime()) return c;
    const orte = (await this.db.query<{ lat: number; lon: number }>(
      "SELECT lat, lon FROM konto_heimat WHERE konto_id = $1 AND lat IS NOT NULL AND (bis IS NULL OR bis >= $2::date)", [kontoId, jetzt])).rows;
    const adminFreund = rolle === "admin" || Boolean((await this.db.query(
      `SELECT 1 FROM freundschaft f JOIN konto k ON k.id = CASE WHEN f.a = $1 THEN f.b ELSE f.a END WHERE (f.a = $1 OR f.b = $1) AND k.rolle = 'admin' LIMIT 1`, [kontoId])).rowCount);
    const neu = { orte, frei: adminFreund, bis: jetzt.getTime() + 5 * 60_000 };
    if (this.cache.size > 20_000) this.cache.clear();
    this.cache.set(kontoId, neu);
    return neu;
  }

  /** Zählt eine Erkundungs-Anfrage. null = erlaubt, sonst Sekunden bis zum Ende der Pause. */
  async anfrage(kontoId: string, rolle: string, punkt: { lat: number; lon: number }, jetzt: Date): Promise<number | null> {
    const i = await this.info(kontoId, rolle, jetzt);
    if (i.frei || !i.orte.length) return null;
    const t = jetzt.getTime();
    const z = this.zaehler.get(kontoId) ?? { zeiten: [], pauseBis: 0 };
    if (z.pauseBis > t) return Math.ceil((z.pauseBis - t) / 1000);
    if (i.orte.some((o) => km(o, punkt) <= HEIMAT_REGELN.fernKm)) return null;
    z.zeiten = [...z.zeiten.filter((x) => x > t - HEIMAT_REGELN.fensterMin * 60_000), t];
    if (z.zeiten.length > HEIMAT_REGELN.fernAnfragen) { z.pauseBis = t + HEIMAT_REGELN.pauseMin * 60_000; z.zeiten = []; }
    if (this.zaehler.size > 50_000) this.zaehler.clear();
    this.zaehler.set(kontoId, z);
    return z.pauseBis > t ? Math.ceil((z.pauseBis - t) / 1000) : null;
  }
}
