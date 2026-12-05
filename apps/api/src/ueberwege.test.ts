/** Integration: Überwege entlang eines Fußwegs (PostGIS, 0017). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { HalteIndex } from "./halte.ts";
import { migrieren } from "../../worker/src/db.ts";

const URL = process.env.RADAR_TEST_DATABASE_URL;

describe.skipIf(!URL)("Überwege entlang eines Wegs", () => {
  let db: pg.Pool;
  beforeAll(async () => {
    db = new pg.Pool({ connectionString: URL });
    await migrieren(db);
    await db.query("TRUNCATE ueberweg");
    // Weg entlang lon 12.3380 (Nord-Süd). Ampel 5 m daneben, Zebra 11 m daneben, Querung 40 m daneben (zu weit)
    await db.query(`INSERT INTO ueberweg (osm_id, art, ton, geom) VALUES
      (1, 'ampel', true,  ST_SetSRID(ST_MakePoint(12.33807, 51.3320), 4326)::geography),
      (2, 'zebra', false, ST_SetSRID(ST_MakePoint(12.33816, 51.3322), 4326)::geography),
      (3, 'markiert', false, ST_SetSRID(ST_MakePoint(12.33858, 51.3321), 4326)::geography)`);
  });
  afterAll(async () => { await db?.query("TRUNCATE ueberweg"); await db?.end(); });

  it("findet nur Überwege bis 12 m Abstand, je Weg getrennt", async () => {
    const h = new HalteIndex(db);
    const [a, b] = await h.ueberwegeEntlang([[[12.3380, 51.3315], [12.3380, 51.3325]], [[13.0, 52.0], [13.001, 52.0]]]);
    expect(a!.map((x) => x.art).sort()).toEqual(["ampel", "zebra"]);
    expect(a!.find((x) => x.art === "ampel")!.ton).toBe(true);
    expect(b).toEqual([]);
    expect(await h.ueberwegeEntlang([[[12.338, 51.33]]])).toEqual([[]]); // Einzelpunkt -> leer
  });
});
