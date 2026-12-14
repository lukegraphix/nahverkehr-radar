/**
 * Konten per E-Mail-Link (Datenmodell: docs/architektur.md):
 * - Magic Link 15 min, einmalig (atomar eingelöst), nur Hashes gespeichert
 * - Antwort auf Link-Anfragen verrät nie, ob eine Adresse registriert ist
 * - Einladungen (Code, optional an Adresse gebunden, Rolle, Nutzungen, Ablauf)
 * - Sitzungen 30 Tage, Cookie Secure/HttpOnly/SameSite=Lax; Kontolöschung entfernt alles
 */
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import type pg from "pg";

export type Rolle = "nutzer" | "moderator" | "admin" | "betreiber";
export interface Konto { id: string; email: string; rolle: Rolle; betreiberName?: string | null }

export const h = (s: string) => createHash("sha256").update(s).digest("hex");
export const zufall = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const SITZUNG_TAGE = 30;
export const LINK_MIN = 15;
export const CODE_VERSUCHE = 5;
/** Codes je Adresse und 15 Minuten (zusätzlich zur schnellen Begrenzung im Speicher). */
export const LINKS_JE_FENSTER = 3;
const codeHash = (tokenHash: string, code: string) => h(`${tokenHash}:${code}`);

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
    // Speichergrenze: nur Abgelaufenes entfernen; reicht das nicht, die ältesten Einträge. Früher wurde alles gelöscht –
    // eine Flut neuer Schlüssel hob damit auch bestehende Sperren auf (Sicherheitsprüfung 2026-12-09).
    if (this.m.size > 10_000) {
      for (const [key, ts] of this.m) if (!ts.some((t) => jetzt - t < this.fensterMs)) this.m.delete(key);
      // Zuerst nicht gesperrte Schlüssel (älteste zuerst), gesperrte nur im Notfall
      for (const [key, ts] of this.m) { if (this.m.size <= 9_000) break; if (key !== k && ts.length < this.n) this.m.delete(key); }
      for (const key of this.m.keys()) { if (this.m.size <= 9_000) break; if (key !== k) this.m.delete(key); }
    }
    return true;
  }
}

export class Konten {
  constructor(private readonly db: pg.Pool) {}

  /**
   * Erstes Verwaltungskonto aus der Umgebung (ADMIN_EMAIL): legt das Konto an bzw. gibt ihm die Rolle admin.
   * Anmelden geht danach mit Adresse und Code, ohne Einladung. Bestehende Daten des Kontos bleiben.
   */
  async adminSicherstellen(emailRoh: string): Promise<string> {
    const email = emailNormal(emailRoh);
    if (!email) throw new Error("ADMIN_EMAIL ist keine gültige Adresse");
    await this.db.query("INSERT INTO konto (id, email, rolle) VALUES ($1, $2, 'admin') ON CONFLICT (email) DO UPDATE SET rolle = 'admin'",
      [randomUUID(), email]);
    return email;
  }

  async einladungErstellen(o: { email?: string | null; rolle?: Rolle; tage?: number; maxNutzungen?: number; von?: string | null; betreiberName?: string | null }): Promise<string> {
    const code = zufall(12);
    await this.db.query(
      `INSERT INTO einladung (code_hash, email, rolle, erstellt_von, max_nutzungen, ablauf, betreiber_name) VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6), $7)`,
      [h(code), o.email ? emailNormal(o.email) : null, o.rolle ?? "nutzer", o.von ?? null, o.maxNutzungen ?? 1, o.tage ?? 14, o.betreiberName ?? null]);
    return code;
  }

  /**
   * Link anfordern. Gibt das Klartext-Token nur zurück, wenn ein Link verschickt werden darf
   * (bestehendes Konto, gültige Einladung oder freie Registrierung). Der Aufrufer antwortet in allen Fällen gleich.
   */
  async linkAnfordern(emailRoh: string, einladung: string | null, frei = false): Promise<{ token: string; code: string; email: string } | null> {
    const email = emailNormal(emailRoh);
    if (!email) return null;
    // Je Adresse höchstens 3 Codes in 15 Minuten – in der Datenbank, also auch nach Neustart und über mehrere Prozesse
    const juengst = (await this.db.query<{ n: number }>("SELECT count(*)::int n FROM login_token WHERE email = $1 AND erstellt_um > now() - make_interval(mins => $2)", [email, LINK_MIN])).rows[0]!.n;
    if (juengst >= LINKS_JE_FENSTER) return null;
    const konto = await this.db.query("SELECT 1 FROM konto WHERE email = $1", [email]);
    let einladungHash: string | null = null;
    if (!konto.rowCount) {
      const z = einladung ? (await this.db.query<{ email: string | null }>(
        "SELECT email FROM einladung WHERE code_hash = $1 AND ablauf > now() AND nutzungen < max_nutzungen", [h(einladung)])).rows[0] : undefined;
      if (einladung && z && (!z.email || z.email === email)) einladungHash = h(einladung);
      else if (!frei) return null; // ohne gültige Einladung nur bei freier Registrierung
    }
    const token = zufall(32);
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    // Ältere offene Links/Codes derselben Adresse verfallen – es gilt immer nur der neueste Code
    await this.db.query("UPDATE login_token SET verbraucht_um = now() WHERE email = $1 AND verbraucht_um IS NULL", [email]);
    await this.db.query("INSERT INTO login_token (token_hash, email, einladung, ablauf, code_hash) VALUES ($1, $2, $3, now() + make_interval(mins => $4), $5)",
      [h(token), email, einladungHash, LINK_MIN, codeHash(h(token), code)]);
    return { token, code, email };
  }

  /** Link einlösen: atomar, einmalig; legt bei Einladung das Konto an. Liefert Sitzungs-Token. */
  async einloesen(token: string, frei = false): Promise<{ konto: Konto; sitzung: string } | null> {
    return this.abschliessen(h(token), frei);
  }

  /**
   * 6-stelliger Code aus der Mail (für die Home-Bildschirm-App). Nur der neueste offene Code der Adresse zählt,
   * höchstens 5 Fehlversuche, danach ist er verbraucht.
   */
  async einloesenCode(emailRoh: string, code: string, frei = false): Promise<{ konto: Konto; sitzung: string } | null> {
    const email = emailNormal(emailRoh);
    if (!email || !/^\d{6}$/.test(code)) return null;
    const t = (await this.db.query<{ token_hash: string; code_hash: string | null }>(
      "SELECT token_hash, code_hash FROM login_token WHERE email = $1 AND verbraucht_um IS NULL AND ablauf > now() AND versuche < $2 ORDER BY erstellt_um DESC LIMIT 1",
      [email, CODE_VERSUCHE])).rows[0];
    if (!t?.code_hash) return null;
    // Versuch zuerst atomar verbuchen, dann vergleichen: so prüfen auch gleichzeitige Anfragen höchstens 5 Codes
    // (vorher wurde erst nach dem Vergleich gezählt – 20 parallele Versuche ergaben 10 Prüfungen, Sicherheitsprüfung 2026-12-09).
    const v = (await this.db.query<{ versuche: number }>(
      "UPDATE login_token SET versuche = versuche + 1 WHERE token_hash = $1 AND verbraucht_um IS NULL AND versuche < $2 RETURNING versuche",
      [t.token_hash, CODE_VERSUCHE])).rows[0];
    if (!v) return null;
    if (codeHash(t.token_hash, code) !== t.code_hash) {
      if (v.versuche >= CODE_VERSUCHE) await this.db.query("UPDATE login_token SET verbraucht_um = now() WHERE token_hash = $1 AND verbraucht_um IS NULL", [t.token_hash]);
      return null;
    }
    return this.abschliessen(t.token_hash, frei);
  }

  /** frei: freie Registrierung ist beim Einlösen (noch) erlaubt – neues Konto ohne Einladung mit Rolle nutzer. */
  private async abschliessen(tokenHash: string, frei = false): Promise<{ konto: Konto; sitzung: string } | null> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      const t = (await c.query<{ email: string; einladung: string | null }>(
        "UPDATE login_token SET verbraucht_um = now() WHERE token_hash = $1 AND verbraucht_um IS NULL AND ablauf > now() RETURNING email, einladung", [tokenHash])).rows[0];
      if (!t) { await c.query("ROLLBACK"); return null; }
      let konto = (await c.query<Konto>(`SELECT id, email, rolle, betreiber_name AS "betreiberName" FROM konto WHERE email = $1`, [t.email])).rows[0];
      if (!konto) {
        const e = t.einladung ? (await c.query<{ rolle: Rolle; betreiber_name: string | null }>(
          "UPDATE einladung SET nutzungen = nutzungen + 1 WHERE code_hash = $1 AND ablauf > now() AND nutzungen < max_nutzungen RETURNING rolle, betreiber_name", [t.einladung])).rows[0]
          : frei ? { rolle: "nutzer" as Rolle, betreiber_name: null } : undefined;
        if (!e) { await c.query("ROLLBACK"); return null; }
        konto = (await c.query<Konto>(`INSERT INTO konto (id, email, rolle, betreiber_name) VALUES ($1, $2, $3, $4) RETURNING id, email, rolle, betreiber_name AS "betreiberName"`,
          [randomUUID(), t.email, e.rolle, e.betreiber_name])).rows[0]!;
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
      `SELECT k.id, k.email, k.rolle, k.betreiber_name AS "betreiberName" FROM sitzung s JOIN konto k ON k.id = s.konto_id WHERE s.id_hash = $1 AND s.ablauf > now()`, [h(sitzung)]);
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
