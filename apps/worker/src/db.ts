import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

export function pool(): pg.Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL ist nicht gesetzt");
  return new pg.Pool({ connectionString: url, max: 4 });
}

const MIGRATIONEN = path.resolve(import.meta.dirname, "../../../db/migrations");
const LOCK_ID = 4_711_001; // Advisory Lock: Migrationen laufen nie parallel (BETRIEB.md)

/** Wendet alle noch fehlenden Migrationen in Reihenfolge an, jede in eigener Transaktion. */
export async function migrieren(db: pg.Pool, verzeichnis = MIGRATIONEN): Promise<string[]> {
  const c = await db.connect();
  const angewendet: string[] = [];
  try {
    await c.query("SELECT pg_advisory_lock($1)", [LOCK_ID]);
    await c.query("CREATE TABLE IF NOT EXISTS schema_migration (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const vorhanden = new Set((await c.query<{ version: string }>("SELECT version FROM schema_migration")).rows.map((r) => r.version));
    const dateien = (await readdir(verzeichnis)).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort();
    for (const f of dateien) {
      const version = f.slice(0, 3);
      if (vorhanden.has(version)) continue;
      const sql = await readFile(path.join(verzeichnis, f), "utf8");
      await c.query("BEGIN");
      try {
        await c.query(sql);
        await c.query("INSERT INTO schema_migration (version) VALUES ($1) ON CONFLICT DO NOTHING", [version]);
        await c.query("COMMIT");
        angewendet.push(f);
      } catch (e) {
        await c.query("ROLLBACK");
        throw new Error(`Migration ${f} fehlgeschlagen: ${(e as Error).message}`);
      }
    }
  } finally {
    await c.query("SELECT pg_advisory_unlock($1)", [LOCK_ID]).catch(() => {});
    c.release();
  }
  return angewendet;
}
