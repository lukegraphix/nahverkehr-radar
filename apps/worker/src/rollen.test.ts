/**
 * Getrennte Datenbankrollen (0070): Rechte gegen eine echte Testdatenbank prüfen.
 * Rollen sind clusterweit – Testnamen mit Zufallsteil, am Ende wieder entfernt.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { migrieren } from "./db.ts";
import { rollenAusUmgebung, rollenEinrichten, scramPruefwert, type RollenAngabe } from "./rollen.ts";

const URL = process.env.RADAR_TEST_DATABASE_URL;

describe("Rollen aus der Umgebung (0070)", () => {
  it("nur vollständige, eigene Namen; Eigentümer = nicht getrennt", () => {
    expect(rollenAusUmgebung({}, "radar")).toEqual([]);
    expect(rollenAusUmgebung({ DB_APP_USER: "radar", DB_APP_PASSWORD: "x" }, "radar")).toEqual([]);
    expect(() => rollenAusUmgebung({ DB_APP_USER: "radar_app", DB_APP_PASSWORD: "kurz" }, "radar")).toThrow(/16 Zeichen/);
    expect(() => rollenAusUmgebung({ DB_APP_USER: "Radar-App", DB_APP_PASSWORD: "a".repeat(20) }, "radar")).toThrow(/Kleinbuchstaben/);
    expect(() => rollenAusUmgebung({ DB_APP_USER: "x", DB_APP_PASSWORD: "a".repeat(20), DB_WORKER_USER: "x", DB_WORKER_PASSWORD: "b".repeat(20) }, "radar")).toThrow(/eigenen Namen/);
    expect(rollenAusUmgebung({ DB_WORKER_USER: "radar_worker", DB_WORKER_PASSWORD: "b".repeat(20) }, "radar")).toEqual([{ art: "worker", name: "radar_worker", passwort: "b".repeat(20) }]);
  });
  it("SCRAM-Prüfwert im PostgreSQL-Format, kein Klartext (echte Anmeldung prüft der Datenbanktest)", () => {
    expect(scramPruefwert("geheim-passwort-123")).toMatch(/^SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]{24}\$[A-Za-z0-9+/=]{44}:[A-Za-z0-9+/=]{44}$/);
    expect(scramPruefwert("geheim-passwort-123")).not.toContain("geheim");
  });
});

describe.skipIf(!URL)("Getrennte Rollen (PostgreSQL)", () => {
  const db = new pg.Pool({ connectionString: URL, max: 2 });
  const teil = randomBytes(4).toString("hex");
  const pw = () => randomBytes(18).toString("hex");
  const rollen: RollenAngabe[] = [
    { art: "app", name: `rt_app_${teil}`, passwort: pw() },
    { art: "worker", name: `rt_worker_${teil}`, passwort: pw() },
    { art: "backup", name: `rt_backup_${teil}`, passwort: pw() },
  ];
  const als = (r: RollenAngabe) => { const u = new globalThis.URL(URL!); u.username = r.name; u.password = r.passwort; return new pg.Pool({ connectionString: u.toString(), max: 1 }); };
  const fehlt = async (p: pg.Pool, sql: string) => { try { await p.query(sql); return false; } catch (e) { return /permission denied|must be owner|keine Berechtigung/i.test((e as Error).message); } };

  beforeAll(async () => { await migrieren(db); });
  afterAll(async () => {
    const { datenbank } = (await db.query<{ datenbank: string }>("SELECT current_database() AS datenbank")).rows[0]!;
    for (const r of rollen) {
      await db.query(`DROP OWNED BY "${r.name}"`).catch(() => {});
      await db.query(`REVOKE ALL ON DATABASE "${datenbank}" FROM "${r.name}"`).catch(() => {});
      await db.query(`DROP ROLE IF EXISTS "${r.name}"`).catch(() => {});
    }
    await db.end();
  });

  it("App: lesen/schreiben, keine DDL; Worker: zusätzlich TRUNCATE/ANALYZE der Importtabellen; Backup: nur lesen; mehrfach aufrufbar", async () => {
    expect(await rollenEinrichten(db, rollen)).toEqual(rollen.map((r) => `${r.art}=${r.name}`));
    expect(await rollenEinrichten(db, rollen)).toHaveLength(3); // zweiter Lauf: Abgleich ohne Fehler
    const [app, worker, backup] = rollen.map(als) as [pg.Pool, pg.Pool, pg.Pool];
    try {
      const attr = (await db.query("SELECT rolname, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = ANY($1) ORDER BY rolname", [rollen.map((r) => r.name)])).rows;
      expect(attr.every((a) => !a.rolsuper && !a.rolcreatedb && !a.rolcreaterole)).toBe(true);
      // App
      expect((await app.query("SELECT count(*)::int n FROM schema_migration")).rows[0].n).toBeGreaterThan(0);
      await app.query("BEGIN");
      await app.query("INSERT INTO konto (id, email) VALUES (gen_random_uuid(), $1)", [`rolle-${teil}@example.org`]);
      await app.query("ROLLBACK");
      expect(await fehlt(app, "CREATE TABLE rt_neu (x int)")).toBe(true);
      expect(await fehlt(app, "DROP TABLE konto")).toBe(true);
      expect(await fehlt(app, "ALTER TABLE konto ADD COLUMN rt int")).toBe(true);
      expect(await fehlt(app, "TRUNCATE ueberweg")).toBe(true);
      // Migrationen ohne ausstehende Datei laufen auch ohne Schemarechte durch (Dienste prüfen beim Start nur den Stand)
      expect(await migrieren(app)).toEqual([]);
      // Worker: Importwege
      const c = await worker.connect();
      try {
        await c.query("BEGIN");
        await c.query("CREATE TEMP TABLE ueberweg_roh (osm_id bigint) ON COMMIT DROP");
        await c.query("TRUNCATE ueberweg");
        await c.query("ANALYZE ueberweg");
        await c.query("ROLLBACK");
      } finally { c.release(); }
      expect(await fehlt(worker, "TRUNCATE konto")).toBe(true);
      expect(await fehlt(worker, "CREATE TABLE rt_neu (x int)")).toBe(true);
      // Backup
      expect((await backup.query("SELECT count(*)::int n FROM konto")).rows[0].n).toBeGreaterThanOrEqual(0);
      expect(await fehlt(backup, `INSERT INTO konto (id, email) VALUES (gen_random_uuid(), 'x-${teil}@example.org')`)).toBe(true);
      // Neue Tabelle einer künftigen Migration (vom Eigentümer): Laufzeitrollen dürfen sie sofort nutzen
      await db.query(`CREATE TABLE rt_zukunft_${teil} (x int)`);
      try {
        await app.query(`INSERT INTO rt_zukunft_${teil} VALUES (1)`);
        expect((await backup.query(`SELECT count(*)::int n FROM rt_zukunft_${teil}`)).rows[0].n).toBe(1);
      } finally { await db.query(`DROP TABLE rt_zukunft_${teil}`); }
    } finally {
      await Promise.all([app.end(), worker.end(), backup.end()]);
    }
  });
});
