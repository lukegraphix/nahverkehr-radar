import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type pg from "pg";
import { from as copyFrom } from "pg-copy-streams";

export type UeberwegArt = "ampel" | "zebra" | "markiert" | "ungeregelt" | "bahn";

/** Art eines Überwegs aus OSM-Tags (Wiki „Key:crossing“, „crossing:markings“, „crossing:signals“). */
export function ueberwegArt(p: Record<string, string | undefined>): UeberwegArt {
  if (p.railway === "crossing") return "bahn";
  const c = p.crossing ?? "";
  if (c === "traffic_signals" || p["crossing:signals"] === "yes" || p.crossing_ref === "pelican" || p.crossing_ref === "toucan") return "ampel";
  if (c === "zebra" || p.crossing_ref === "zebra" || p["crossing:markings"] === "zebra") return "zebra";
  if (c === "marked" || c === "uncontrolled" || (p["crossing:markings"] && p["crossing:markings"] !== "no")) return "markiert";
  return "ungeregelt";
}

/**
 * Importiert Überwege aus einem osmium-GeoJSON-Seq-Export und ersetzt die Tabelle.
 * Erzeugt mit: osmium tags-filter … n/highway=crossing n/railway=crossing && osmium export -f geojsonseq -a type,id
 */
export async function ueberwegeImportieren(db: pg.Pool, datei: string): Promise<{ gelesen: number; importiert: number; arten: Record<UeberwegArt, number> }> {
  let gelesen = 0;
  const arten: Record<UeberwegArt, number> = { ampel: 0, zebra: 0, markiert: 0, ungeregelt: 0, bahn: 0 };
  const zeilen: string[] = [];
  const rl = createInterface({ input: createReadStream(datei), crlfDelay: Infinity });
  for await (const roh of rl) {
    const zeile = roh.replace(/^\x1e/, "").trim();
    if (!zeile) continue;
    gelesen++;
    let f: { geometry: { type: string; coordinates: [number, number] }; properties: Record<string, string> };
    try { f = JSON.parse(zeile); } catch { continue; }
    if (f.geometry?.type !== "Point") continue;
    const p = f.properties;
    // Nur Querungen für Fußgänger: reine Radquerungen und „crossing=no“ auslassen
    if (p.crossing === "no" || p.foot === "no" || (p.highway === "crossing" && p.bicycle === "designated" && p.foot === undefined && p.crossing === "cycleway")) continue;
    const art = ueberwegArt(p);
    arten[art]++;
    const [lon, lat] = f.geometry.coordinates;
    zeilen.push(`${p["@id"]}\t${art}\t${p["traffic_signals:sound"] === "yes" ? "t" : "f"}\t${lon}\t${lat}\n`);
  }
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    await c.query("CREATE TEMP TABLE ueberweg_roh (osm_id bigint, art text, ton boolean, lon double precision, lat double precision) ON COMMIT DROP");
    await pipeline(Readable.from(zeilen), c.query(copyFrom("COPY ueberweg_roh FROM STDIN")));
    await c.query("TRUNCATE ueberweg");
    const r = await c.query(`INSERT INTO ueberweg (osm_id, art, ton, geom)
      SELECT osm_id, art, ton, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography FROM ueberweg_roh ON CONFLICT DO NOTHING`);
    await c.query("ANALYZE ueberweg");
    await c.query("COMMIT");
    return { gelesen, importiert: r.rowCount ?? 0, arten };
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
