/** Umgebungsmerkmale (OSM, 0027) um einen Heimathalt: je Art das nächste Objekt im Umkreis von 800 m. */
import type pg from "pg";

export const UMGEBUNG_RADIUS_M = 800;
export interface Merkmal { art: string; name: string | null; abstandM: number }

export class Umgebung {
  constructor(private readonly db: pg.Pool) {}
  async um(lat: number, lon: number): Promise<Merkmal[]> {
    const r = await this.db.query<{ art: string; name: string | null; d: number }>(
      `SELECT DISTINCT ON (art) art, name, ST_Distance(geom, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) d
       FROM umgebung WHERE ST_DWithin(geom, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3)
       ORDER BY art, d`, [lat, lon, UMGEBUNG_RADIUS_M]);
    return r.rows.map((z) => ({ art: z.art, name: z.name, abstandM: Math.round(z.d) })).sort((a, b) => a.abstandM - b.abstandM);
  }
}
