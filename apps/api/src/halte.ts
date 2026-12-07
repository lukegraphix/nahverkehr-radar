import type pg from "pg";
import { anzeigeName, haltSchluessel, type Halt, type Steig, type Verkehrsmittel } from "@radar/contracts";
import { unzuverlaessig, type SteigOrt } from "./steiglage.ts";

export interface AktiverStand { name: string; prefix: string; gueltigBis: string; feedQuelle: string; feedLizenz: string }

interface Zeile { stop_id: string; name: string; lat: number; lon: number; modi: Verkehrsmittel[]; d?: number }

export class HalteIndex {
  private stand: AktiverStand | null = null;
  private standUm = 0;
  private steigCache = new Map<string, string | null>();
  private ortCache = new Map<string, SteigOrt>();

  constructor(private readonly db: pg.Pool) {}

  /**
   * Überwege (OSM) höchstens maxM Meter neben je einer Linie [lon, lat][] (0017). Fehlt die Tabelle
   * (noch nicht importiert), gibt es leere Listen – der Fußweg bleibt nutzbar.
   */
  /** Überwege im Umkreis um einen Punkt (Steig), für den Straßenseiten-Hinweis (0018). */
  async ueberwegeUm(p: { lat: number; lon: number }, maxM = 60): Promise<{ lat: number; lon: number; art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"; ton: boolean }[]> {
    try {
      const r = await this.db.query<{ lat: number; lon: number; art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"; ton: boolean }>(
        `SELECT ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon, art, ton FROM ueberweg
          WHERE ST_DWithin(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3) LIMIT 40`, [p.lon, p.lat, maxM]);
      return r.rows;
    } catch { return []; }
  }

  async ueberwegeEntlang(linien: [number, number][][], maxM = 12): Promise<{ lat: number; lon: number; art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"; ton: boolean }[][]> {
    return Promise.all(linien.map(async (l) => {
      if (l.length < 2) return [];
      const wkt = `SRID=4326;LINESTRING(${l.map(([x, y]) => `${x} ${y}`).join(",")})`;
      try {
        const r = await this.db.query<{ lat: number; lon: number; art: "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn"; ton: boolean }>(
          `SELECT ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon, art, ton FROM ueberweg
            WHERE ST_DWithin(geom, ST_GeogFromText($1), $2) LIMIT 60`, [wkt, maxM]);
        return r.rows;
      } catch { return []; }
    }));
  }

  /** Aktiver Datenstand, 15 s zwischengespeichert (Umschalten wirkt spätestens nach 15 s). */
  async aktiverStand(): Promise<AktiverStand | null> {
    if (Date.now() - this.standUm < 15_000) return this.stand;
    const r = await this.db.query<{ name: string; router_prefix: string; gueltig_bis: string; feed_quelle: string; feed_lizenz: string }>(
      "SELECT name, router_prefix, to_char(gueltig_bis, 'YYYY-MM-DD') AS gueltig_bis, feed_quelle, feed_lizenz FROM snapshot WHERE status = 'aktiv'");
    const z = r.rows[0];
    const neu = z ? { name: z.name, prefix: z.router_prefix, gueltigBis: z.gueltig_bis, feedQuelle: z.feed_quelle, feedLizenz: z.feed_lizenz } : null;
    if (neu?.name !== this.stand?.name) { this.steigCache.clear(); this.ortCache.clear(); }
    this.stand = neu;
    this.standUm = Date.now();
    return neu;
  }

  private alsHalt(z: Zeile, prefix: string): Halt {
    return {
      id: prefix + z.stop_id,
      schluessel: haltSchluessel(z.name, z.lat, z.lon),
      name: anzeigeName(z.name),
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

  /**
   * Steige je Station für die Karte: an Bahnhöfen die Bahnsteige mit Gleisnummer aus OSM (Fahrplan hat dort meist keine),
   * sonst die Steige (platform_code) der Kindhalte aus dem Fahrplan.
   */
  async steigeVon(stand: AktiverStand, halte: Halt[]): Promise<Map<string, Steig[]>> {
    const erg = new Map<string, Steig[]>();
    const add = (k: string, s: Steig) => {
      const liste = erg.get(k) ?? [];
      if (!liste.some((x) => x.bezeichnung === s.bezeichnung && Math.abs(x.lat - s.lat) < 0.0002 && Math.abs(x.lon - s.lon) < 0.0003)) liste.push(s);
      erg.set(k, liste);
    };
    const bahnhoefe = halte.filter((h) => h.verkehrsmittel.some((v) => v === "fernzug" || v === "regionalzug" || v === "s_bahn"));
    if (bahnhoefe.length) {
      const r = await this.db.query<{ halt: string; osm_id: string; ref: string; lat: number; lon: number }>(
        `SELECT h.id AS halt, b.osm_id, b.ref, ST_Y(b.geom::geometry) AS lat, ST_X(b.geom::geometry) AS lon
           FROM unnest($2::text[], $3::float8[], $4::float8[]) AS h(id, lat, lon)
           JOIN bahnsteig b ON b.snapshot = $1 AND ST_DWithin(b.geom, ST_MakePoint(h.lon, h.lat)::geography, 350)`,
        [stand.name, bahnhoefe.map((h) => h.id), bahnhoefe.map((h) => h.lat), bahnhoefe.map((h) => h.lon)]);
      for (const z of r.rows) add(z.halt, { id: `osm_${z.osm_id}`, bezeichnung: z.ref.split(/\s*;\s*/).slice(0, 3).join("/"), lat: z.lat, lon: z.lon });
    }
    const ids = halte.filter((h) => h.id.startsWith(stand.prefix)).map((h) => h.id.slice(stand.prefix.length));
    if (ids.length) {
      const r = await this.db.query<{ parent_id: string; stop_id: string; steig: string; lat: number; lon: number }>(
        `SELECT parent_id, stop_id, steig, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon
           FROM stop WHERE snapshot = $1 AND parent_id = ANY($2) AND steig IS NOT NULL AND steig <> ''`,
        [stand.name, ids]);
      const anzahl = new Map<string, number>();
      for (const z of r.rows) anzahl.set(z.parent_id, (anzahl.get(z.parent_id) ?? 0) + 1);
      for (const z of r.rows) {
        const k = stand.prefix + z.parent_id;
        if (bahnhoefe.some((h) => h.id === k) && erg.get(k)?.length) continue; // OSM-Gleise haben Vorrang
        // Unzuverlässiger Bus-/Tramsteig weit neben der Haltestelle (0052): nicht anzeigen
        const mitte = halte.find((h) => h.id === k);
        if (mitte && !bahnhoefe.includes(mitte) && unzuverlaessig([z.lon, z.lat], [mitte.lon, mitte.lat], anzahl.get(z.parent_id) ?? 0)) continue;
        add(k, { id: stand.prefix + z.stop_id, bezeichnung: z.steig, lat: z.lat, lon: z.lon });
      }
    }
    return erg;
  }

  /** Lädt Steige (platform_code) und Lage (eigene + Haltestellenmitte, 0052) für Router-Halt-IDs in den Cache. */
  async steigeLaden(stand: AktiverStand, routerIds: string[]): Promise<void> {
    const fehlend = [...new Set(routerIds)].filter((id) => id.startsWith(stand.prefix) && !this.steigCache.has(id));
    if (!fehlend.length) return;
    const r = await this.db.query<{ stop_id: string; steig: string | null; lat: number; lon: number; mlat: number | null; mlon: number | null; n: number }>(
      `SELECT s.stop_id, s.steig, ST_Y(s.geom::geometry) AS lat, ST_X(s.geom::geometry) AS lon, ST_Y(p.geom::geometry) AS mlat, ST_X(p.geom::geometry) AS mlon,
              (SELECT count(*)::int FROM stop g WHERE g.snapshot = s.snapshot AND g.parent_id = s.parent_id) AS n
         FROM stop s LEFT JOIN stop p ON p.snapshot = s.snapshot AND p.stop_id = s.parent_id
        WHERE s.snapshot = $1 AND s.stop_id = ANY($2)`,
      [stand.name, fehlend.map((id) => id.slice(stand.prefix.length))]);
    for (const id of fehlend) this.steigCache.set(id, null);
    for (const z of r.rows) {
      this.steigCache.set(stand.prefix + z.stop_id, z.steig);
      this.ortCache.set(stand.prefix + z.stop_id, { lat: z.lat, lon: z.lon, mitteLat: z.mlat, mitteLon: z.mlon, steige: z.n });
    }
    if (this.steigCache.size > 200_000) { this.steigCache.clear(); this.ortCache.clear(); }
  }

  ort = (routerId: string): SteigOrt | null => this.ortCache.get(routerId) ?? null;
  steig = (routerId: string): string | null => this.steigCache.get(routerId) ?? null;
}
