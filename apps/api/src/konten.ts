/**
 * Konten per E-Mail-Link (Paket 5, MODELL.md):
 * - Magic Link 15 min, einmalig (atomar eingelöst), nur Hashes gespeichert
 * - Antwort auf Link-Anfragen verrät nie, ob eine Adresse registriert ist
 * - Einladungen (Code, optional an Adresse gebunden, Rolle, Nutzungen, Ablauf)
 * - Sitzungen 30 Tage, Cookie Secure/HttpOnly/SameSite=Lax; Kontolöschung entfernt alles
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";

export type Rolle = "nutzer" | "moderator" | "admin";
export interface Konto { id: string; email: string; rolle: Rolle }

export const h = (s: string) => createHash("sha256").update(s).digest("hex");
export const zufall = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const SITZUNG_TAGE = 30;
export const LINK_MIN = 15;

export function emailNormal(e: string): string | null {
  const x = e.trim().toLowerCase();
  return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(x) ? x : null;
}

/** Einfache gleitende Begrenzung im Speicher (je Schlüssel n Ereignisse pro Fenster). */
export class Begrenzer {
  private m = new Map<string, number[]>();
  constructor(private readonly n: number, private readonly fensterMs: number) {}
  erlaubt(k: string, jetzt = Date.now()): boolean {
    const l = (this.m.get(k) ?? []).filter((t) => jetzt - t < this.fensterMs);
    if (l.length >= this.n) { this.m.set(k, l); return false; }
    l.push(jetzt); this.m.set(k, l);
    if (this.m.size > 10_000) this.m.clear();
    return true;
  }
}

export class Konten {
  constructor(private readonly db: pg.Pool) {}

  async einladungErstellen(o: { email?: string | null; rolle?: Rolle; tage?: number; maxNutzungen?: number; von?: string | null }): Promise<string> {
    const code = zufall(12);
    await this.db.query(
      `INSERT INTO einladung (code_hash, email, rolle, erstellt_von, max_nutzungen, ablauf) VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6))`,
      [h(code), o.email ? emailNormal(o.email) : null, o.rolle ?? "nutzer", o.von ?? null, o.maxNutzungen ?? 1, o.tage ?? 14]);
    return code;
  }

  /**
   * Link anfordern. Gibt das Klartext-Token nur zurück, wenn ein Link verschickt werden darf
   * (bestehendes Konto oder gültige Einladung). Der Aufrufer antwortet in beiden Fällen gleich.
   */
  async linkAnfordern(emailRoh: string, einladung: string | null): Promise<{ token: string; email: string } | null> {
    const email = emailNormal(emailRoh);
    if (!email) return null;
    const konto = await this.db.query("SELECT 1 FROM konto WHERE email = $1", [email]);
    let einladungHash: string | null = null;
    if (!konto.rowCount) {
      if (!einladung) return null;
      const e = await this.db.query<{ email: string | null }>(
        "SELECT email FROM einladung WHERE code_hash = $1 AND ablauf > now() AND nutzungen < max_nutzungen", [h(einladung)]);
      const z = e.rows[0];
      if (!z || (z.email && z.email !== email)) return null;
      einladungHash = h(einladung);
    }
    const token = zufall(32);
    await this.db.query("INSERT INTO login_token (token_hash, email, einladung, ablauf) VALUES ($1, $2, $3, now() + make_interval(mins => $4))",
      [h(token), email, einladungHash, LINK_MIN]);
    return { token, email };
  }

  /** Link einlösen: atomar, einmalig; legt bei Einladung das Konto an. Liefert Sitzungs-Token. */
  async einloesen(token: string): Promise<{ konto: Konto; sitzung: string } | null> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      const t = (await c.query<{ email: string; einladung: string | null }>(
        "UPDATE login_token SET verbraucht_um = now() WHERE token_hash = $1 AND verbraucht_um IS NULL AND ablauf > now() RETURNING email, einladung", [h(token)])).rows[0];
      if (!t) { await c.query("ROLLBACK"); return null; }
      let konto = (await c.query<Konto>("SELECT id, email, rolle FROM konto WHERE email = $1", [t.email])).rows[0];
      if (!konto) {
        if (!t.einladung) { await c.query("ROLLBACK"); return null; }
        const e = (await c.query<{ rolle: Rolle }>(
          "UPDATE einladung SET nutzungen = nutzungen + 1 WHERE code_hash = $1 AND ablauf > now() AND nutzungen < max_nutzungen RETURNING rolle", [t.einladung])).rows[0];
        if (!e) { await c.query("ROLLBACK"); return null; }
        konto = (await c.query<Konto>("INSERT INTO konto (id, email, rolle) VALUES ($1, $2, $3) RETURNING id, email, rolle", [randomUUID(), t.email, e.rolle])).rows[0]!;
      }
      const sitzung = zufall(32);
      await c.query("INSERT INTO sitzung (id_hash, konto_id, ablauf) VALUES ($1, $2, now() + make_interval(days => $3))", [h(sitzung), konto.id, SITZUNG_TAGE]);
      await c.query("UPDATE konto SET zuletzt_um = now() WHERE id = $1", [konto.id]);
      await c.query("COMMIT");
      return { konto, sitzung };
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }

  async ausSitzung(sitzung: string | undefined): Promise<Konto | null> {
    if (!sitzung || sitzung.length > 100) return null;
    const r = await this.db.query<Konto>(
      "SELECT k.id, k.email, k.rolle FROM sitzung s JOIN konto k ON k.id = s.konto_id WHERE s.id_hash = $1 AND s.ablauf > now()", [h(sitzung)]);
    return r.rows[0] ?? null;
  }

  async abmelden(sitzung: string): Promise<void> {
    await this.db.query("DELETE FROM sitzung WHERE id_hash = $1", [h(sitzung)]);
  }

  /** Kontolöschung: Anmeldedaten, Sitzungen, Meldungen und Stimmen (ON DELETE CASCADE). */
  async loeschen(kontoId: string): Promise<void> {
    const k = (await this.db.query<{ email: string }>("SELECT email FROM konto WHERE id = $1", [kontoId])).rows[0];
    await this.db.query("DELETE FROM konto WHERE id = $1", [kontoId]);
    if (k) await this.db.query("DELETE FROM login_token WHERE email = $1", [k.email]);
  }

  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM login_token WHERE ablauf < now() - interval '1 day'");
    await this.db.query("DELETE FROM sitzung WHERE ablauf < now()");
    await this.db.query("DELETE FROM einladung WHERE ablauf < now() - interval '30 days'");
  }
}
