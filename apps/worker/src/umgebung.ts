import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type pg from "pg";
import { from as copyFrom } from "pg-copy-streams";

export type UmgebungArt = "kino" | "stadion" | "hochschule" | "theater" | "markt" | "badestelle" | "zoo" | "freizeitpark" | "sehenswuerdigkeit";

/** Art eines OSM-Objekts für die Kiez-Produkte (0027); null = nicht relevant. */
export function umgebungArt(p: Record<string, string | undefined>): UmgebungArt | null {
  const benannt = Boolean(p.name);
  if (p.amenity === "cinema") return benannt ? "kino" : null;
  if (p.leisure === "stadium") return "stadion";
  if (p.amenity === "university" || p.amenity === "college") return benannt ? "hochschule" : null;
  if (p.amenity === "theatre") return benannt ? "theater" : null;
  if (p.amenity === "marketplace") return "markt";
  if (p.leisure === "swimming_area" || p.leisure === "water_park" || p.natural === "beach") return "badestelle";
  if (p.tourism === "zoo") return benannt ? "zoo" : null;
  if (p.tourism === "theme_park") return benannt ? "freizeitpark" : null;
  if ((p.tourism === "attraction" || p.tourism === "museum") && benannt && (p.wikidata || p.wikipedia)) return "sehenswuerdigkeit";
  return null;
}

/** Mittelpunkt (Mitte der Ausdehnung) einer beliebigen GeoJSON-Geometrie. */
export function mitte(g: { type: string; coordinates: unknown }): [number, number] | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const lauf = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") { const [x, y] = c as [number, number]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    else if (Array.isArray(c)) c.forEach(lauf);
  };
  lauf(g.coordinates);
  return Number.isFinite(x0) ? [(x0 + x1) / 2, (y0 + y1) / 2] : null;
}

/**
 * Importiert Umgebungsmerkmale aus einem osmium-GeoJSON-Seq-Export und ersetzt die Tabelle.
 * Erzeugt mit: osmium tags-filter … nwr/amenity=cinema,university,college,theatre,marketplace nwr/leisure=stadium,swimming_area,water_park
 *   nwr/natural=beach nwr/tourism=zoo,attraction,museum,theme_park && osmium export -f geojsonseq -a type,id
 */
export async function umgebungImportieren(db: pg.Pool, datei: string): Promise<{ gelesen: number; importiert: number; arten: Record<string, number> }> {
  let gelesen = 0;
  const arten: Record<string, number> = {};
  const zeilen: string[] = [];
  const gesehen = new Set<string>();
  const rl = createInterface({ input: createReadStream(datei), crlfDelay: Infinity });
  for await (const roh of rl) {
    const zeile = roh.replace(/^\x1e/, "").trim();
    if (!zeile) continue;
    gelesen++;
    let f: { geometry: { type: string; coordinates: unknown }; properties: Record<string, string> };
    try { f = JSON.parse(zeile); } catch { continue; }
    const art = umgebungArt(f.properties);
    if (!art || !f.geometry) continue;
    const m = mitte(f.geometry);
    if (!m) continue;
    const id = `${f.properties["@type"]?.[0] ?? "x"}${f.properties["@id"]}`;
    if (gesehen.has(id)) continue;
    gesehen.add(id);
    arten[art] = (arten[art] ?? 0) + 1;
    const name = (f.properties.name ?? "").replace(/[\t\n\r\\]/g, " ").slice(0, 120);
    zeilen.push(`${id}\t${art}\t${name || "\\N"}\t${m[0]}\t${m[1]}\n`);
  }
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    await c.query("CREATE TEMP TABLE umgebung_roh (osm_id text, art text, name text, lon double precision, lat double precision) ON COMMIT DROP");
    await pipeline(Readable.from(zeilen), c.query(copyFrom("COPY umgebung_roh FROM STDIN")));
    await c.query("TRUNCATE umgebung");
    const r = await c.query(`INSERT INTO umgebung (osm_id, art, name, geom)
      SELECT osm_id, art, name, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography FROM umgebung_roh ON CONFLICT DO NOTHING`);
    await c.query("ANALYZE umgebung");
    await c.query("COMMIT");
    return { gelesen, importiert: r.rowCount ?? 0, arten };
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}
