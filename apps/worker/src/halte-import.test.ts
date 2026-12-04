/**
 * Integrationstest gegen eine echte PostGIS-Testdatenbank (nicht die Arbeitsdatenbank).
 * Läuft nur mit RADAR_TEST_DATABASE_URL, z. B. über scripts/test-integration.sh.
 */
import { createWriteStream } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import yazl from "yazl";
import { migrieren } from "./db.ts";
import { aktivieren, aufraeumen, halteImportieren } from "./halte-import.ts";

const URL = process.env.RADAR_TEST_DATABASE_URL;
const FIXTURE = path.resolve(import.meta.dirname, "../../../tests/fixtures/gtfs-mini");

async function zippe(verzeichnis: string, ziel: string): Promise<void> {
  const z = new yazl.ZipFile();
  for (const f of (await readdir(verzeichnis)).filter((f) => f.endsWith(".txt")).sort()) z.addFile(path.join(verzeichnis, f), f);
  z.end();
  await new Promise<void>((ok, fehler) => z.outputStream.pipe(createWriteStream(ziel)).on("close", ok).on("error", fehler));
}

describe.skipIf(!URL)("Haltestellen-Import (PostGIS)", () => {
  let db: pg.Pool;
  let tmp: string;
  let zip: string;
  const meta = { feedQuelle: "synthetisch", feedLizenz: "CC0", gueltigVon: "2026-11-30", gueltigBis: "2026-12-12" };

  beforeAll(async () => {
    db = new pg.Pool({ connectionString: URL });
    await db.query("DROP TABLE IF EXISTS stop, snapshot, schema_migration CASCADE");
    await migrieren(db);
    tmp = await mkdtemp(path.join(tmpdir(), "radar-test-"));
    zip = path.join(tmp, "mini.zip");
    await zippe(FIXTURE, zip);
  });
  afterAll(async () => {
    await db?.end();
    if (tmp) await rm(tmp, { recursive: true, force: true });
  });

  it("migriert idempotent", async () => {
    expect(await migrieren(db)).toEqual([]);
  });

  it("importiert Halte mit Verkehrsmitteln, Stationen erben von Steigen", async () => {
    const e = await halteImportieren(db, zip, { name: "test-a", ...meta }, () => {});
    expect(e.halte).toBe(5);
    const r = await db.query<{ stop_id: string; modi: string[]; steig: string | null }>(
      "SELECT stop_id, modi, steig FROM stop WHERE snapshot = 'test-a' ORDER BY stop_id");
    const m = Object.fromEntries(r.rows.map((x) => [x.stop_id, x.modi.sort()]));
    expect(m.S1a).toEqual(["bus"]);
    expect(m.S2g1).toEqual(["bus", "fernzug"]);
    expect(m.S2).toEqual(["bus", "fernzug"]); // Station erbt von Steig S2g1
    expect(m.S3).toEqual(["bus", "fernzug"]);
    expect(r.rows.find((x) => x.stop_id === "S2g1")?.steig).toBe("1");
  });

  it("findet Halte im Umkreis über den GiST-Index", async () => {
    const r = await db.query<{ stop_id: string }>(
      `SELECT stop_id FROM stop WHERE snapshot = 'test-a'
       AND ST_DWithin(geom, ST_MakePoint(11.9750, 51.2025)::geography, 1000) ORDER BY stop_id`);
    expect(r.rows.map((x) => x.stop_id)).toEqual(["S1", "S1a", "S2", "S2g1"]);
  });

  it("schaltet aktiv/vorher/verworfen um und räumt auf", async () => {
    await halteImportieren(db, zip, { name: "test-b", ...meta }, () => {});
    await halteImportieren(db, zip, { name: "test-c", ...meta }, () => {});
    await aktivieren(db, "test-a");
    await aktivieren(db, "test-b");
    await aktivieren(db, "test-c");
    const st = Object.fromEntries((await db.query<{ name: string; status: string }>("SELECT name, status FROM snapshot")).rows.map((x) => [x.name, x.status]));
    expect(st).toEqual({ "test-a": "verworfen", "test-b": "vorher", "test-c": "aktiv" });
    expect(await aufraeumen(db)).toBe(1);
    expect((await db.query("SELECT 1 FROM stop WHERE snapshot = 'test-a'")).rowCount).toBe(0);
    // Rücksprung
    await aktivieren(db, "test-b");
    const st2 = Object.fromEntries((await db.query<{ name: string; status: string }>("SELECT name, status FROM snapshot")).rows.map((x) => [x.name, x.status]));
    expect(st2).toEqual({ "test-b": "aktiv", "test-c": "vorher" });
  });

  it("verweigert unbekannten Stand", async () => {
    await expect(aktivieren(db, "gibt-es-nicht")).rejects.toThrow(/nicht importiert/);
  });
});
