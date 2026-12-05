/**
 * Kiez-Besuche (0026, Opt-in): Wer an einer Haltestelle vorbeifährt, sieht die geöffneten Kieze dort
 * (Spitzname, Figur, Teile, Sortiment – nie E-Mail oder Konto-ID) und kann am Stand kaufen.
 * Der Server führt das Kassenbuch der Verkäufer; Grenzen gegen Missbrauch:
 * - Käufer: höchstens 10 Käufe in 24 h, höchstens 2 je Kiez in 24 h
 * - Verkäufer: höchstens 40 Funken Einnahmen aus Besuchen in 24 h („für heute ausverkauft“)
 * - Preise 1–10 Funken, höchstens 5 Produkte (3 eigene + 2 Handelswaren)
 */
import type pg from "pg";

export const KIEZ_GRENZEN = { kaeufeJeTag: 10, jeKiezJeTag: 2, einnahmenJeTag: 40, maxProdukte: 5, maxTeile: 60 } as const;

export interface SortimentEintrag { id: string; preis: number; handel?: boolean }
export interface OeffentlicherKiez {
  id: string; haltName: string; lat: number; lon: number; spitzname: string;
  figur: unknown; teile: string[]; sortiment: SortimentEintrag[];
}

export class KiezBesuche {
  constructor(private readonly db: pg.Pool) {}

  async veroeffentlichen(kontoId: string, k: Omit<OeffentlicherKiez, "id">): Promise<string> {
    const r = await this.db.query<{ oeffentlich_id: string }>(
      `INSERT INTO kiez_oeffentlich (konto_id, halt_name, lat, lon, spitzname, figur, teile, sortiment)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (konto_id) DO UPDATE SET halt_name = EXCLUDED.halt_name, lat = EXCLUDED.lat, lon = EXCLUDED.lon, spitzname = EXCLUDED.spitzname,
         figur = EXCLUDED.figur, teile = EXCLUDED.teile, sortiment = EXCLUDED.sortiment, aktualisiert = now()
       RETURNING oeffentlich_id`,
      [kontoId, k.haltName, Math.round(k.lat * 1e4) / 1e4, Math.round(k.lon * 1e4) / 1e4, k.spitzname, JSON.stringify(k.figur), JSON.stringify(k.teile), JSON.stringify(k.sortiment)]);
    return r.rows[0]!.oeffentlich_id;
  }

  async schliessen(kontoId: string): Promise<boolean> {
    return ((await this.db.query("DELETE FROM kiez_oeffentlich WHERE konto_id = $1", [kontoId])).rowCount ?? 0) > 0;
  }

  async eigener(kontoId: string): Promise<{ id: string; gesperrt: boolean } | null> {
    const r = await this.db.query<{ oeffentlich_id: string; gesperrt: boolean }>("SELECT oeffentlich_id, gesperrt FROM kiez_oeffentlich WHERE konto_id = $1", [kontoId]);
    return r.rows[0] ? { id: r.rows[0].oeffentlich_id, gesperrt: r.rows[0].gesperrt } : null;
  }

  /** Geöffnete Kieze im Umkreis von ca. 400 m um die angegebenen Halte (große Stationen: Bahnhof ≠ Tram-Halt) (ohne den eigenen). */
  async amHalt(kontoId: string | null, halte: { lat: number; lon: number }[]): Promise<OeffentlicherKiez[]> {
    if (!halte.length) return [];
    const r = await this.db.query<{ oeffentlich_id: string; halt_name: string; lat: number; lon: number; spitzname: string; figur: unknown; teile: string[]; sortiment: SortimentEintrag[] }>(
      `SELECT DISTINCT ON (k.konto_id) k.oeffentlich_id, k.halt_name, k.lat, k.lon, k.spitzname, k.figur, k.teile, k.sortiment
       FROM kiez_oeffentlich k JOIN unnest($1::float8[], $2::float8[]) AS h(lat, lon)
         ON abs(k.lat - h.lat) < 0.0036 AND abs(k.lon - h.lon) < 0.0058
       WHERE NOT k.gesperrt AND ($3::uuid IS NULL OR k.konto_id <> $3)
       ORDER BY k.konto_id, k.aktualisiert DESC LIMIT 20`,
      [halte.map((h) => h.lat), halte.map((h) => h.lon), kontoId]);
    return r.rows.map((z) => ({ id: z.oeffentlich_id, haltName: z.halt_name, lat: z.lat, lon: z.lon, spitzname: z.spitzname, figur: z.figur, teile: z.teile, sortiment: z.sortiment }));
  }

  async kaufen(kaeufer: string, kiezId: string, produkt: string):
    Promise<{ ok: true; preis: number; handel: boolean; haltName: string; lat: number; lon: number } | { ok: false; grund: string }> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      const k = (await c.query<{ konto_id: string; sortiment: SortimentEintrag[]; halt_name: string; lat: number; lon: number }>(
        "SELECT konto_id, sortiment, halt_name, lat, lon FROM kiez_oeffentlich WHERE oeffentlich_id = $1 AND NOT gesperrt FOR UPDATE", [kiezId])).rows[0];
      if (!k) { await c.query("ROLLBACK"); return { ok: false, grund: "Diesen Kiez gibt es nicht mehr" }; }
      if (k.konto_id === kaeufer) { await c.query("ROLLBACK"); return { ok: false, grund: "Im eigenen Kiez kannst du nicht kaufen" }; }
      const p = k.sortiment.find((s) => s.id === produkt);
      if (!p) { await c.query("ROLLBACK"); return { ok: false, grund: "Nicht mehr im Sortiment" }; }
      const z = (await c.query<{ alle: number; hier: number }>(
        `SELECT count(*)::int alle, count(*) FILTER (WHERE verkaeufer = $2)::int hier FROM kiez_verkauf WHERE kaeufer = $1 AND um > now() - interval '24 hours'`, [kaeufer, k.konto_id])).rows[0]!;
      if (z.alle >= KIEZ_GRENZEN.kaeufeJeTag) { await c.query("ROLLBACK"); return { ok: false, grund: `Höchstens ${KIEZ_GRENZEN.kaeufeJeTag} Käufe am Tag` }; }
      if (z.hier >= KIEZ_GRENZEN.jeKiezJeTag) { await c.query("ROLLBACK"); return { ok: false, grund: "Hier hast du heute schon eingekauft – morgen wieder" }; }
      const e = (await c.query<{ s: number }>("SELECT coalesce(sum(preis), 0)::int s FROM kiez_verkauf WHERE verkaeufer = $1 AND um > now() - interval '24 hours'", [k.konto_id])).rows[0]!.s;
      if (e + p.preis > KIEZ_GRENZEN.einnahmenJeTag) { await c.query("ROLLBACK"); return { ok: false, grund: "Dieser Stand ist für heute ausverkauft" }; }
      await c.query("INSERT INTO kiez_verkauf (verkaeufer, kaeufer, produkt, preis, handel) VALUES ($1, $2, $3, $4, $5)", [k.konto_id, kaeufer, produkt, p.preis, Boolean(p.handel)]);
      await c.query("COMMIT");
      return { ok: true, preis: p.preis, handel: Boolean(p.handel), haltName: k.halt_name, lat: k.lat, lon: k.lon };
    } catch (err) { await c.query("ROLLBACK").catch(() => {}); throw err; } finally { c.release(); }
  }

  /** Offene Einnahmen abholen (einmalig, atomar). */
  async abholen(kontoId: string): Promise<{ summe: number; anzahl: number; verkauft: Record<string, number> }> {
    const r = await this.db.query<{ produkt: string; preis: number; handel: boolean }>(
      "UPDATE kiez_verkauf SET abgeholt = true WHERE verkaeufer = $1 AND NOT abgeholt RETURNING produkt, preis, handel", [kontoId]);
    const verkauft: Record<string, number> = {};
    for (const z of r.rows) if (z.handel) verkauft[z.produkt] = (verkauft[z.produkt] ?? 0) + 1;
    return { summe: r.rows.reduce((a, z) => a + z.preis, 0), anzahl: r.rowCount ?? 0, verkauft };
  }

  async offen(kontoId: string): Promise<{ summe: number; anzahl: number }> {
    const r = await this.db.query<{ s: number; n: number }>("SELECT coalesce(sum(preis), 0)::int s, count(*)::int n FROM kiez_verkauf WHERE verkaeufer = $1 AND NOT abgeholt", [kontoId]);
    return { summe: r.rows[0]!.s, anzahl: r.rows[0]!.n };
  }

  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM kiez_verkauf WHERE abgeholt AND um < now() - interval '30 days'");
  }
}
