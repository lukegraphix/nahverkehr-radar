import type pg from "pg";
import { haltSchluessel, type Halt, type Steig, type Verkehrsmittel } from "@radar/contracts";

export interface AktiverStand { name: string; prefix: string; gueltigBis: string; feedQuelle: string; feedLizenz: string }

interface Zeile { stop_id: string; name: string; lat: number; lon: number; modi: Verkehrsmittel[]; d?: number }

export class HalteIndex {
  private stand: AktiverStand | null = null;
  private standUm = 0;
  private steigCache = new Map<string, string | null>();

  constructor(private readonly db: pg.Pool) {}

  /** Aktiver Datenstand, 15 s zwischengespeichert (Umschalten wirkt spätestens nach 15 s). */
  async aktiverStand(): Promise<AktiverStand | null> {
    if (Date.now() - this.standUm < 15_000) return this.stand;
    const r = await this.db.query<{ name: string; router_prefix: string; gueltig_bis: string; feed_quelle: string; feed_lizenz: string }>(
      "SELECT name, router_prefix, to_char(gueltig_bis, 'YYYY-MM-DD') AS gueltig_bis, feed_quelle, feed_lizenz FROM snapshot WHERE status = 'aktiv'");
    const z = r.rows[0];
    const neu = z ? { name: z.name, prefix: z.router_prefix, gueltigBis: z.gueltig_bis, feedQuelle: z.feed_quelle, feedLizenz: z.feed_lizenz } : null;
    if (neu?.name !== this.stand?.name) this.steigCache.clear();
    this.stand = neu;
    this.standUm = Date.now();
    return neu;
  }

  private alsHalt(z: Zeile, prefix: string): Halt {
    return {
      id: prefix + z.stop_id,
      schluessel: haltSchluessel(z.name, z.lat, z.lon),
      name: z.name,
      lat: z.lat,
      lon: z.lon,
      verkehrsmittel: z.modi,
      ...(z.d !== undefined ? { luftlinieM: Math.round(z.d) } : {}),
    };
  }

  /** Stationen (bzw. Einzelhalte ohne Station) im Umkreis, nächste zuerst. */
  async imUmkreis(stand: AktiverStand, lat: number, lon: number, radiusM: number, vm: Verkehrsmittel[] | null, max = 40): Promise<Halt[]> {
    const r = await this.db.query<Zeile>(
      `SELECT stop_id, name, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon, modi,
              ST_Distance(geom, ST_MakePoint($2, $3)::geography) AS d
         FROM stop
        WHERE snapshot = $1 AND parent_id IS NULL AND cardinality(modi) > 0
          AND ST_DWithin(geom, ST_MakePoint($2, $3)::geography, $4)
          AND ($5::text[] IS NULL OR modi && $5::text[])
        ORDER BY d LIMIT $6`,
      [stand.name, lon, lat, radiusM, vm, max]);
    return r.rows.map((z) => this.alsHalt(z, stand.prefix));
  }

  async perId(stand: AktiverStand, id: string): Promise<Halt | null> {
    if (!id.startsWith(stand.prefix)) return null;
    const r = await this.db.query<Zeile>(
      `SELECT stop_id, name, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon, modi FROM stop WHERE snapshot = $1 AND stop_id = $2`,
      [stand.name, id.slice(stand.prefix.length)]);
    return r.rows[0] ? this.alsHalt(r.rows[0], stand.prefix) : null;
  }

  /** Löst einen gespeicherten Schlüssel (Name@lat,lon) im aktiven Stand auf: gleicher Name, höchstens 300 m entfernt. */
  async ausSchluessel(stand: AktiverStand, schluessel: string): Promise<Halt | null> {
    const m = /^(.+)@(-?\d+\.\d+),(-?\d+\.\d+)$/.exec(schluessel);
    if (!m) return null;
    const [, name, lat, lon] = m;
    const r = await this.db.query<Zeile>(
      `SELECT stop_id, name, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon, modi,
              ST_Distance(geom, ST_MakePoint($3, $4)::geography) AS d
         FROM stop WHERE snapshot = $1 AND parent_id IS NULL AND name = $2
          AND ST_DWithin(geom, ST_MakePoint($3, $4)::geography, 300)
        ORDER BY d LIMIT 1`,
      [stand.name, name, Number(lon), Number(lat)]);
    return r.rows[0] ? this.alsHalt(r.rows[0], stand.prefix) : null;
  }

  /** Steige mit Bezeichnung und eigener Position je Station (für Gleisnummern auf der Karte). */
  async steigeVon(stand: AktiverStand, stationIds: string[]): Promise<Map<string, Steig[]>> {
    const ids = stationIds.filter((id) => id.startsWith(stand.prefix)).map((id) => id.slice(stand.prefix.length));
    const erg = new Map<string, Steig[]>();
    if (!ids.length) return erg;
    const r = await this.db.query<{ parent_id: string; stop_id: string; steig: string; lat: number; lon: number }>(
      `SELECT parent_id, stop_id, steig, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon
         FROM stop WHERE snapshot = $1 AND parent_id = ANY($2) AND steig IS NOT NULL AND steig <> ''`,
      [stand.name, ids]);
    for (const z of r.rows) {
      const k = stand.prefix + z.parent_id;
      const liste = erg.get(k) ?? [];
      // Mehrere Kindhalte mit gleicher Bezeichnung an fast gleicher Stelle nur einmal zeigen.
      if (!liste.some((s) => s.bezeichnung === z.steig && Math.abs(s.lat - z.lat) < 0.0002 && Math.abs(s.lon - z.lon) < 0.0003)) {
        liste.push({ id: stand.prefix + z.stop_id, bezeichnung: z.steig, lat: z.lat, lon: z.lon });
      }
      erg.set(k, liste);
    }
    return erg;
  }

  /** Lädt Steige (platform_code) für Router-Halt-IDs in den Cache. */
  async steigeLaden(stand: AktiverStand, routerIds: string[]): Promise<void> {
    const fehlend = [...new Set(routerIds)].filter((id) => id.startsWith(stand.prefix) && !this.steigCache.has(id));
    if (!fehlend.length) return;
    const r = await this.db.query<{ stop_id: string; steig: string | null }>(
      "SELECT stop_id, steig FROM stop WHERE snapshot = $1 AND stop_id = ANY($2)",
      [stand.name, fehlend.map((id) => id.slice(stand.prefix.length))]);
    for (const id of fehlend) this.steigCache.set(id, null);
    for (const z of r.rows) this.steigCache.set(stand.prefix + z.stop_id, z.steig);
    if (this.steigCache.size > 200_000) this.steigCache.clear();
  }

  steig = (routerId: string): string | null => this.steigCache.get(routerId) ?? null;
}
