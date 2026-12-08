/**
 * Kiez-Besuche (0026, Opt-in): Wer an einer Haltestelle vorbeifährt, sieht die geöffneten Kieze dort
 * (Spitzname, Figur, Teile, Sortiment – nie E-Mail oder Konto-ID) und kann am Stand kaufen.
 * Der Server führt das Kassenbuch der Verkäufer; Grenzen gegen Missbrauch:
 * - Käufer: höchstens 10 Käufe in 24 h, höchstens 2 je Kiez in 24 h
 * - Verkäufer: höchstens 40 Funken Einnahmen aus Besuchen in 24 h („für heute ausverkauft“)
 * - Preise 1–10 Funken, höchstens 6 Produkte (3 eigene + 2 Handelswaren + Friseur-Frisur)
 */
import type pg from "pg";

export const KIEZ_GRENZEN = { kaeufeJeTag: 10, jeKiezJeTag: 2, einnahmenJeTag: 40, maxProdukte: 6, maxTeile: 60 } as const;

/** handel: Weiterverkauf aus dem Rucksack; bestand: so viele Stück sind da (Server zählt mit, 0027). */
export interface SortimentEintrag { id: string; preis: number; handel?: boolean; bestand?: number }
export const KISTE = { menge: 5, preisFaktor: 4 } as const;
export interface OeffentlicherKiez {
  id: string; haltName: string; lat: number; lon: number; spitzname: string;
  figur: unknown; teile: string[]; sortiment: SortimentEintrag[];
  /** 0061: gehört einem Freund – dann dessen Konto-ID (kennt der Besucher schon aus der Freundesliste) */
  freundId?: string;
}

export class KiezBesuche {
  constructor(private readonly db: pg.Pool) {}

  async veroeffentlichen(kontoId: string, k: Omit<OeffentlicherKiez, "id">): Promise<string> {
    // Bestand der Handelsware: was das Gerät meldet, abzüglich schon verkaufter, noch nicht abgeholter Stücke
    const offen = (await this.db.query<{ produkt: string; n: number }>(
      "SELECT produkt, count(*)::int n FROM kiez_verkauf WHERE verkaeufer = $1 AND handel AND NOT abgeholt GROUP BY produkt", [kontoId])).rows;
    const verkauft = new Map(offen.map((z) => [z.produkt, z.n]));
    k = { ...k, sortiment: k.sortiment.map((e) => (e.handel ? { ...e, bestand: Math.max(0, (e.bestand ?? 1) - (verkauft.get(e.id) ?? 0)) } : e)).filter((e) => !e.handel || (e.bestand ?? 0) > 0) };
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
    const r = await this.db.query<{ oeffentlich_id: string; halt_name: string; lat: number; lon: number; spitzname: string; figur: unknown; teile: string[]; sortiment: SortimentEintrag[]; freund_id: string | null }>(
      `SELECT DISTINCT ON (k.konto_id) k.oeffentlich_id, k.halt_name, k.lat, k.lon, k.spitzname, k.figur, k.teile, k.sortiment,
              CASE WHEN $3::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM freundschaft f WHERE (f.a = $3 AND f.b = k.konto_id) OR (f.b = $3 AND f.a = k.konto_id))
                   THEN k.konto_id END AS freund_id
       FROM kiez_oeffentlich k JOIN unnest($1::float8[], $2::float8[]) AS h(lat, lon)
         ON abs(k.lat - h.lat) < 0.0036 AND abs(k.lon - h.lon) < 0.0058
       WHERE NOT k.gesperrt AND ($3::uuid IS NULL OR k.konto_id <> $3)
       ORDER BY k.konto_id, k.aktualisiert DESC LIMIT 20`,
      [halte.map((h) => h.lat), halte.map((h) => h.lon), kontoId]);
    return r.rows.map((z) => ({ id: z.oeffentlich_id, haltName: z.halt_name, lat: z.lat, lon: z.lon, spitzname: z.spitzname, figur: z.figur, teile: z.teile, sortiment: z.sortiment, ...(z.freund_id ? { freundId: z.freund_id } : {}) }));
  }

  async kaufen(kaeufer: string, kiezId: string, produkt: string, menge = 1, besucher: { spitzname: string; figur: unknown } | null = null):
    Promise<{ ok: true; preis: number; menge: number; handel: boolean; haltName: string; lat: number; lon: number } | { ok: false; grund: string }> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      const k = (await c.query<{ konto_id: string; sortiment: SortimentEintrag[]; halt_name: string; lat: number; lon: number }>(
        "SELECT konto_id, sortiment, halt_name, lat, lon FROM kiez_oeffentlich WHERE oeffentlich_id = $1 AND NOT gesperrt FOR UPDATE", [kiezId])).rows[0];
      if (!k) { await c.query("ROLLBACK"); return { ok: false, grund: "Diesen Kiez gibt es nicht mehr" }; }
      if (k.konto_id === kaeufer) { await c.query("ROLLBACK"); return { ok: false, grund: "Im eigenen Kiez kannst du nicht kaufen" }; }
      const p = k.sortiment.find((s) => s.id === produkt);
      if (!p) { await c.query("ROLLBACK"); return { ok: false, grund: "Nicht mehr im Sortiment" }; }
      if (p.handel && (p.bestand ?? 0) < menge) { await c.query("ROLLBACK"); return { ok: false, grund: "Nicht mehr genug vorrätig" }; }
      const preis = menge === KISTE.menge ? p.preis * KISTE.preisFaktor : p.preis;
      const z = (await c.query<{ alle: number; hier: number }>(
        `SELECT count(*) FILTER (WHERE preis > 0)::int alle, count(*) FILTER (WHERE verkaeufer = $2 AND preis > 0)::int hier FROM kiez_verkauf WHERE kaeufer = $1 AND um > now() - interval '24 hours'`, [kaeufer, k.konto_id])).rows[0]!;
      if (z.alle >= KIEZ_GRENZEN.kaeufeJeTag) { await c.query("ROLLBACK"); return { ok: false, grund: `Höchstens ${KIEZ_GRENZEN.kaeufeJeTag} Käufe am Tag` }; }
      if (z.hier >= KIEZ_GRENZEN.jeKiezJeTag) { await c.query("ROLLBACK"); return { ok: false, grund: "Hier hast du heute schon eingekauft – morgen wieder" }; }
      const e = (await c.query<{ s: number }>("SELECT coalesce(sum(preis), 0)::int s FROM kiez_verkauf WHERE verkaeufer = $1 AND um > now() - interval '24 hours'", [k.konto_id])).rows[0]!.s;
      if (e + preis > KIEZ_GRENZEN.einnahmenJeTag) { await c.query("ROLLBACK"); return { ok: false, grund: "Dieser Stand ist für heute ausverkauft" }; }
      // Je Stück eine Zeile (Abholen zählt verkaufte Handelsware stückweise)
      for (let i = 0; i < menge; i++) await c.query("INSERT INTO kiez_verkauf (verkaeufer, kaeufer, produkt, preis, handel, besucher_name, besucher_figur) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [k.konto_id, kaeufer, produkt, i === 0 ? preis : 0, Boolean(p.handel), i === 0 ? besucher?.spitzname ?? null : null, i === 0 && besucher ? JSON.stringify(besucher.figur) : null]);
      if (p.handel) await c.query("UPDATE kiez_oeffentlich SET sortiment = $2 WHERE konto_id = $1",
        [k.konto_id, JSON.stringify(k.sortiment.map((x) => (x.id === produkt ? { ...x, bestand: (x.bestand ?? 0) - menge } : x)).filter((x) => !x.handel || (x.bestand ?? 0) > 0))]);
      await c.query("COMMIT");
      return { ok: true, preis, menge, handel: Boolean(p.handel), haltName: k.halt_name, lat: k.lat, lon: k.lon };
    } catch (err) { await c.query("ROLLBACK").catch(() => {}); throw err; } finally { c.release(); }
  }

  /** Offene Einnahmen abholen (einmalig, atomar). */
  async abholen(kontoId: string): Promise<{ summe: number; anzahl: number; verkauft: Record<string, number> }> {
    const r = await this.db.query<{ produkt: string; preis: number; handel: boolean }>(
      "UPDATE kiez_verkauf SET abgeholt = true WHERE verkaeufer = $1 AND NOT abgeholt RETURNING produkt, preis, handel", [kontoId]);
    const verkauft: Record<string, number> = {};
    for (const z of r.rows) if (z.handel) verkauft[z.produkt] = (verkauft[z.produkt] ?? 0) + 1;
    return { summe: r.rows.reduce((a, z) => a + z.preis, 0), anzahl: r.rows.filter((z) => z.preis > 0).length, verkauft };
  }

  /** Letzte Besucher (48 h, höchstens 8) für die Szene im eigenen Kiez. */
  async letzteBesucher(kontoId: string): Promise<{ name: string | null; figur: unknown | null; produkt: string; um: string }[]> {
    const r = await this.db.query<{ besucher_name: string | null; besucher_figur: unknown; produkt: string; um: Date }>(
      "SELECT besucher_name, besucher_figur, produkt, um FROM kiez_verkauf WHERE verkaeufer = $1 AND preis > 0 AND um > now() - interval '48 hours' ORDER BY um DESC LIMIT 8", [kontoId]);
    return r.rows.map((z) => ({ name: z.besucher_name, figur: z.besucher_figur, produkt: z.produkt, um: z.um.toISOString() }));
  }

  async offen(kontoId: string): Promise<{ summe: number; anzahl: number }> {
    const r = await this.db.query<{ s: number; n: number }>("SELECT coalesce(sum(preis), 0)::int s, count(*) FILTER (WHERE preis > 0)::int n FROM kiez_verkauf WHERE verkaeufer = $1 AND NOT abgeholt", [kontoId]);
    return { summe: r.rows[0]!.s, anzahl: r.rows[0]!.n };
  }

  /** Kiez melden (einmal je Person); ab 3 Meldungen automatisch ausgeblendet. */
  async melden(melder: string, kiezId: string): Promise<boolean> {
    const k = (await this.db.query<{ konto_id: string }>("SELECT konto_id FROM kiez_oeffentlich WHERE oeffentlich_id = $1", [kiezId])).rows[0];
    if (!k || k.konto_id === melder) return false;
    await this.db.query("INSERT INTO kiez_meldung (kiez_konto, melder) VALUES ($1, $2) ON CONFLICT DO NOTHING", [k.konto_id, melder]);
    await this.db.query(`UPDATE kiez_oeffentlich SET gesperrt = true, gesperrt_grund = 'automatisch: mehrfach gemeldet'
      WHERE konto_id = $1 AND NOT gesperrt AND (SELECT count(*) FROM kiez_meldung WHERE kiez_konto = $1) >= 3`, [k.konto_id]);
    return true;
  }

  /** Für die Moderation: gemeldete und gesperrte zuerst. */
  async moderationsListe(): Promise<{ id: string; spitzname: string; haltName: string; gesperrt: boolean; grund: string | null; meldungen: number; aktualisiert: string }[]> {
    const r = await this.db.query<{ oeffentlich_id: string; spitzname: string; halt_name: string; gesperrt: boolean; gesperrt_grund: string | null; n: number; aktualisiert: Date }>(
      `SELECT k.oeffentlich_id, k.spitzname, k.halt_name, k.gesperrt, k.gesperrt_grund, k.aktualisiert,
         (SELECT count(*)::int FROM kiez_meldung m WHERE m.kiez_konto = k.konto_id) n
       FROM kiez_oeffentlich k ORDER BY k.gesperrt DESC, n DESC, k.aktualisiert DESC LIMIT 200`);
    return r.rows.map((z) => ({ id: z.oeffentlich_id, spitzname: z.spitzname, haltName: z.halt_name, gesperrt: z.gesperrt, grund: z.gesperrt_grund, meldungen: z.n, aktualisiert: z.aktualisiert.toISOString() }));
  }

  async moderieren(kiezId: string, aktion: "sperren" | "freigeben"): Promise<boolean> {
    const r = await this.db.query(
      aktion === "sperren" ? "UPDATE kiez_oeffentlich SET gesperrt = true, gesperrt_grund = 'Moderation' WHERE oeffentlich_id = $1"
        : "UPDATE kiez_oeffentlich SET gesperrt = false, gesperrt_grund = NULL WHERE oeffentlich_id = $1", [kiezId]);
    if (aktion === "freigeben") await this.db.query("DELETE FROM kiez_meldung WHERE kiez_konto = (SELECT konto_id FROM kiez_oeffentlich WHERE oeffentlich_id = $1)", [kiezId]);
    return (r.rowCount ?? 0) > 0;
  }

  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM kiez_verkauf WHERE abgeholt AND um < now() - interval '30 days'");
  }
}
