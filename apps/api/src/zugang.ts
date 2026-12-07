/**
 * Zugang anfragen (0049): Demo-Instanz nur mit Einladung. Besucher ohne Einladung fragen mit Zweck an,
 * Verwaltung (admin/moderator) nimmt an oder lehnt mit Grund ab. Antworten an Anfragende sind immer gleich formuliert,
 * damit niemand herausfinden kann, ob eine Adresse schon ein Konto hat.
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";

export const ZWECKE = ["ausprobieren", "pendeln", "selbst_hosten", "entwicklung", "presse", "sonstiges"] as const;
export type Zweck = (typeof ZWECKE)[number];
export const ZWECK_TEXT: Record<Zweck, string> = {
  ausprobieren: "Ausprobieren / Demo ansehen", pendeln: "Für meine täglichen Wege", selbst_hosten: "Will es selbst betreiben",
  entwicklung: "Mitentwickeln / Feedback", presse: "Presse / Blog", sonstiges: "Sonstiges",
};
export interface ZugangsAnfrage { id: string; email: string; name: string | null; zweck: Zweck; text: string | null; erstelltUm: string; status: "offen" | "angenommen" | "abgelehnt"; entschiedenUm: string | null; grund: string | null }

export class ZugangsAnfragen {
  constructor(private db: pg.Pool) {}

  /** neu | schon_offen | konto_vorhanden – die Route antwortet in allen Fällen gleich. */
  async anfragen(a: { email: string; name: string | null; zweck: Zweck; text: string | null }): Promise<"neu" | "schon_offen" | "konto_vorhanden"> {
    const konto = await this.db.query("SELECT 1 FROM konto WHERE lower(email) = lower($1)", [a.email]);
    if (konto.rowCount) return "konto_vorhanden";
    const r = await this.db.query(
      `INSERT INTO zugang_anfrage (id, email, name, zweck, text) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [randomUUID(), a.email, a.name, a.zweck, a.text]);
    return r.rowCount ? "neu" : "schon_offen";
  }

  async liste(): Promise<ZugangsAnfrage[]> {
    await this.aufraeumen();
    const r = await this.db.query<{ id: string; email: string; name: string | null; zweck: Zweck; text: string | null; erstellt_um: Date; status: ZugangsAnfrage["status"]; entschieden_um: Date | null; grund: string | null }>(
      "SELECT id, email, name, zweck, text, erstellt_um, status, entschieden_um, grund FROM zugang_anfrage ORDER BY (status = 'offen') DESC, erstellt_um DESC LIMIT 200");
    return r.rows.map((z) => ({ id: z.id, email: z.email, name: z.name, zweck: z.zweck, text: z.text, erstelltUm: z.erstellt_um.toISOString(), status: z.status, entschiedenUm: z.entschieden_um?.toISOString() ?? null, grund: z.grund }));
  }
  async offen(): Promise<number> {
    return (await this.db.query<{ n: number }>("SELECT count(*)::int n FROM zugang_anfrage WHERE status = 'offen'")).rows[0]!.n;
  }

  /** Entscheidung (nur offene). Liefert die Anfrage oder null. */
  async entscheiden(id: string, vonKonto: string, annehmen: boolean, grund: string | null): Promise<{ email: string; name: string | null } | null> {
    const r = await this.db.query<{ email: string; name: string | null }>(
      `UPDATE zugang_anfrage SET status = $3, entschieden_um = now(), entschieden_von = $2, grund = $4 WHERE id = $1 AND status = 'offen' RETURNING email, name`,
      [id, vonKonto, annehmen ? "angenommen" : "abgelehnt", grund]);
    return r.rows[0] ?? null;
  }

  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM zugang_anfrage WHERE (status <> 'offen' AND entschieden_um < now() - interval '30 days') OR (status = 'offen' AND erstellt_um < now() - interval '90 days')");
  }

  async adminAdressen(): Promise<string[]> {
    return (await this.db.query<{ email: string }>("SELECT email FROM konto WHERE rolle = 'admin'")).rows.map((z) => z.email);
  }
}
