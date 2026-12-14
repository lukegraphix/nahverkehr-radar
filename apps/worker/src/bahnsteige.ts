import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type pg from "pg";
import { from as copyFrom } from "pg-copy-streams";

/**
 * Importiert Bahnsteige aus einem osmium-GeoJSON-Seq-Export (railway=platform mit ref oder local_ref).
 * Erzeugt mit: osmium tags-filter … nwr/railway=platform nwr/public_transport=platform && osmium export -f geojsonseq -a type,id
 */
export async function bahnsteigeImportieren(db: pg.Pool, stand: string, datei: string): Promise<{ gelesen: number; importiert: number }> {
  let gelesen = 0;
  const zeilen: string[] = [];
  const rl = createInterface({ input: createReadStream(datei), crlfDelay: Infinity });
  for await (const roh of rl) {
    const zeile = roh.replace(/^\x1e/, "").trim();
    if (!zeile) continue;
    gelesen++;
    let f: { geometry: unknown; properties: Record<string, string> };
    try { f = JSON.parse(zeile); } catch { continue; }
    const p = f.properties;
    if (p.railway !== "platform") continue;
    const ref = (p.ref ?? p.local_ref ?? "").trim();
    if (!ref || ref.length > 20) continue;
    const id = `${String(p["@type"] ?? "x")[0]}${p["@id"] ?? gelesen}`;
    const feld = (v: string | null) => (v ? v.replace(/[\\\t\n\r]/g, " ") : "\\N");
    zeilen.push([stand, id, feld(ref), feld(p.name ?? null), JSON.stringify(f.geometry)].join("\t") + "\n");
  }
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    await c.query("DELETE FROM bahnsteig WHERE snapshot = $1", [stand]);
    await c.query("CREATE TEMP TABLE bahnsteig_roh (snapshot text, osm_id text, ref text, name text, geojson text) ON COMMIT DROP");
    await pipeline(Readable.from(zeilen), c.query(copyFrom("COPY bahnsteig_roh FROM STDIN")));
    const r = await c.query(
      `INSERT INTO bahnsteig (snapshot, osm_id, ref, name, geom)
       SELECT snapshot, osm_id, ref, name, ST_PointOnSurface(ST_GeomFromGeoJSON(geojson))::geography
         FROM bahnsteig_roh ON CONFLICT DO NOTHING`);
    await c.query("ANALYZE bahnsteig");
    await c.query("COMMIT");
    return { gelesen, importiert: r.rowCount ?? 0 };
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
