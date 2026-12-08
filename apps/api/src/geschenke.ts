/**
 * Funken-Geschenke der Verwaltung (0061): Admins schenken Freunden oder per E-Mail Funken.
 * Die App des Beschenkten löst jedes Geschenk genau einmal ein (atomar); eingelöste Geschenke erlauben bei der
 * Konto-Sicherung entsprechend mehr Funkenzuwachs als die Tagesgrenze.
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";

export const GESCHENK_GRENZEN = { maxJeGeschenk: 500, maxJeTag: 2000 } as const;

export class Geschenke {
  constructor(private readonly db: pg.Pool) {}

  /** Empfänger: Freund der schenkenden Person (Konto-ID) oder bestehendes Konto per E-Mail-Adresse. */
  async empfaenger(von: string, an: { freund?: string; email?: string }): Promise<{ id: string; email: string } | null> {
    if (an.freund) {
      const r = await this.db.query<{ id: string; email: string }>(
        `SELECT k.id, k.email FROM konto k JOIN freundschaft f ON (f.a = $1 AND f.b = k.id) OR (f.b = $1 AND f.a = k.id) WHERE k.id = $2`, [von, an.freund]);
      return r.rows[0] ?? null;
    }
    if (an.email) {
      const r = await this.db.query<{ id: string; email: string }>("SELECT id, email FROM konto WHERE email = lower(trim($1))", [an.email]);
      return r.rows[0] ?? null;
    }
    return null;
  }

  async schenken(von: string, an: string, anzahl: number, grund: string | null): Promise<string | "tagesgrenze"> {
    const heute = (await this.db.query<{ s: number }>("SELECT coalesce(sum(anzahl), 0)::int s FROM funken_geschenk WHERE von = $1 AND erstellt_um > now() - interval '24 hours'", [von])).rows[0]!.s;
    if (heute + anzahl > GESCHENK_GRENZEN.maxJeTag) return "tagesgrenze";
    const id = randomUUID();
    await this.db.query("INSERT INTO funken_geschenk (id, an, von, anzahl, grund) VALUES ($1, $2, $3, $4, $5)", [id, an, von, anzahl, grund]);
    return id;
  }

  async offene(an: string): Promise<{ id: string; anzahl: number; grund: string | null; von: string | null; um: string }[]> {
    const r = await this.db.query<{ id: string; anzahl: number; grund: string | null; von: string | null; um: Date }>(
      `SELECT g.id, g.anzahl, g.grund, p.spitzname AS von, g.erstellt_um AS um FROM funken_geschenk g LEFT JOIN konto_profil p ON p.konto_id = g.von
        WHERE g.an = $1 AND g.eingeloest_um IS NULL ORDER BY g.erstellt_um`, [an]);
    return r.rows.map((z) => ({ ...z, um: z.um.toISOString() }));
  }

  /** Genau einmal: liefert das Geschenk nur beim ersten Einlösen. */
  async einloesen(an: string, id: string): Promise<{ anzahl: number; grund: string | null } | null> {
    const r = await this.db.query<{ anzahl: number; grund: string | null }>(
      "UPDATE funken_geschenk SET eingeloest_um = now() WHERE id = $1 AND an = $2 AND eingeloest_um IS NULL RETURNING anzahl, grund", [id, an]);
    return r.rows[0] ?? null;
  }

  /** Summe der seit `seit` eingelösten Geschenke (für die Plausibilität der Konto-Sicherung). */
  async eingeloestSeit(an: string, seit: Date): Promise<number> {
    return (await this.db.query<{ s: number }>("SELECT coalesce(sum(anzahl), 0)::int s FROM funken_geschenk WHERE an = $1 AND eingeloest_um > $2", [an, seit])).rows[0]!.s;
  }

  async liste(von: string): Promise<{ an: string; anzahl: number; grund: string | null; um: string; eingeloest: boolean }[]> {
    const r = await this.db.query<{ an: string; anzahl: number; grund: string | null; um: Date; eingeloest: boolean }>(
      `SELECT coalesce(p.spitzname, k.email) AS an, g.anzahl, g.grund, g.erstellt_um AS um, g.eingeloest_um IS NOT NULL AS eingeloest
         FROM funken_geschenk g JOIN konto k ON k.id = g.an LEFT JOIN konto_profil p ON p.konto_id = g.an
        WHERE g.von = $1 ORDER BY g.erstellt_um DESC LIMIT 20`, [von]);
    return r.rows.map((z) => ({ ...z, um: z.um.toISOString() }));
  }
}
