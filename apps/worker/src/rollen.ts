/**
 * Getrennte Datenbankrollen (0070, Sicherheitsprüfung 2026-12-12).
 * Der Migrationsschritt läuft mit dem Eigentümer der Datenbank. Danach legt er Laufzeitrollen ohne Schemarechte an:
 * - app (API): lesen und schreiben, keine DDL
 * - worker (Wecker, Importe): wie app, dazu TRUNCATE/ANALYZE der Importtabellen; Rohdaten sind TEMP-Tabellen
 * - backup: nur lesen (pg_read_all_data)
 * Eingeschaltet je Rolle durch DB_<ROLLE>_USER und DB_<ROLLE>_PASSWORD. Ohne Angaben bleibt alles beim Eigentümer
 * (bestehende Installationen laufen unverändert weiter).
 * Passwörter gehen nur als SCRAM-Prüfwert an den Server. So steht kein Klartext in SQL-Text oder Serverprotokoll.
 */
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import type pg from "pg";

export type RollenArt = "app" | "worker" | "backup";
export interface RollenAngabe { art: RollenArt; name: string; passwort: string }

const NAME = /^[a-z_][a-z0-9_]{0,62}$/;
const LIMIT: Record<RollenArt, number> = { app: 30, worker: 15, backup: 3 };
/** Tabellen, die Importe leeren bzw. deren Statistik sie nach dem Laden aktualisieren. */
const LEEREN = ["ueberweg", "umgebung"];
const STATISTIK = ["stop", "bahnsteig", "ueberweg", "umgebung"];

/** SCRAM-SHA-256-Prüfwert wie bei PostgreSQL (RFC 5802/7677, 4096 Runden). */
export function scramPruefwert(passwort: string, salz = randomBytes(16), runden = 4096): string {
  const salted = pbkdf2Sync(passwort.normalize("NFKC"), salz, runden, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest();
  const serverKey = createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${runden}:${salz.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}

/** Rollen aus der Umgebung lesen. Unvollständige Angaben oder der Eigentümer selbst sind ein Fehler bzw. werden übersprungen. */
export function rollenAusUmgebung(env: NodeJS.ProcessEnv, eigentuemer: string): RollenAngabe[] {
  const liste: RollenAngabe[] = [];
  for (const art of ["app", "worker", "backup"] as const) {
    const name = env[`DB_${art.toUpperCase()}_USER`]?.trim(), passwort = env[`DB_${art.toUpperCase()}_PASSWORD`] ?? "";
    if (!name || name === eigentuemer) continue; // nicht getrennt (Standard)
    if (!NAME.test(name)) throw new Error(`DB_${art.toUpperCase()}_USER: nur Kleinbuchstaben, Ziffern und _`);
    if (passwort.length < 16) throw new Error(`DB_${art.toUpperCase()}_PASSWORD fehlt oder ist kürzer als 16 Zeichen`);
    liste.push({ art, name, passwort });
  }
  if (new Set(liste.map((r) => r.name)).size !== liste.length) throw new Error("Jede getrennte Rolle braucht einen eigenen Namen");
  return liste;
}

const id = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** Rollen anlegen bzw. abgleichen (Passwort, Rechte). Mehrfach aufrufbar. */
export async function rollenEinrichten(db: pg.Pool, rollen: RollenAngabe[]): Promise<string[]> {
  if (!rollen.length) return [];
  const c = await db.connect();
  const erledigt: string[] = [];
  try {
    const { eigentuemer, datenbank } = (await c.query<{ eigentuemer: string; datenbank: string }>("SELECT current_user AS eigentuemer, current_database() AS datenbank")).rows[0]!;
    const tabellen = new Set((await c.query<{ t: string }>("SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public'")).rows.map((r) => r.t));
    await c.query("BEGIN");
    for (const r of rollen) {
      const n = id(r.name);
      const da = (await c.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [r.name])).rowCount;
      const pruef = scramPruefwert(r.passwort).replace(/'/g, "''");
      await c.query(`${da ? "ALTER" : "CREATE"} ROLE ${n} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT ${LIMIT[r.art]} PASSWORD '${pruef}'`);
      await c.query(`GRANT CONNECT ON DATABASE ${id(datenbank)} TO ${n}`);
      if (r.art === "backup") {
        await c.query(`GRANT pg_read_all_data TO ${n}`);
      } else {
        await c.query(`GRANT USAGE ON SCHEMA public TO ${n}`);
        await c.query(`REVOKE CREATE ON SCHEMA public FROM ${n}`);
        await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${n}`);
        await c.query(`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO ${n}`);
        // Tabellen künftiger Migrationen (vom Eigentümer angelegt) bekommen dieselben Rechte
        await c.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${id(eigentuemer)} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${n}`);
        await c.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${id(eigentuemer)} IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO ${n}`);
        if (r.art === "worker") {
          for (const t of LEEREN.filter((x) => tabellen.has(x))) await c.query(`GRANT TRUNCATE ON ${id(t)} TO ${n}`);
          for (const t of STATISTIK.filter((x) => tabellen.has(x))) await c.query(`GRANT MAINTAIN ON ${id(t)} TO ${n}`);
        }
      }
      erledigt.push(`${r.art}=${r.name}`);
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    // Fehlertext ohne Prüfwert weitergeben
    throw new Error(`Rollen einrichten fehlgeschlagen: ${(e as Error).message.replace(/SCRAM-SHA-256\$[^\s']+/g, "…")}`);
  } finally {
    c.release();
  }
  return erledigt;
}
