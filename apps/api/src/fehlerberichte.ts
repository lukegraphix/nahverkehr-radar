/**
 * Fehler melden (0050). Schutz: höchstens 1 Bericht je Stunde je Konto und je IP, 30 je Stunde insgesamt,
 * Honigtopf + Mindest-Ausfüllzeit (in der Route), Wortfilter. IPs nur als gesalzener Hash.
 * Sperren (Konto oder IP-Hash, 30 Tage) per signiertem Link aus der Mail oder in der Moderation.
 */
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type pg from "pg";

export const FEHLER_GRENZEN = { jeStunde: 1, gesamtJeStunde: 30, sperrTage: 30, minSekunden: 3 } as const;

export class Fehlerberichte {
  private geheim: string | null = null;
  constructor(private db: pg.Pool) {}

  private async schluessel(): Promise<string> {
    if (this.geheim) return this.geheim;
    await this.db.query("INSERT INTO app_geheimnis (name, wert) VALUES ('fehler', $1) ON CONFLICT DO NOTHING", [randomBytes(32).toString("hex")]);
    this.geheim = (await this.db.query<{ wert: string }>("SELECT wert FROM app_geheimnis WHERE name = 'fehler'")).rows[0]!.wert;
    return this.geheim;
  }
  async ipHash(ip: string): Promise<string> { return createHash("sha256").update(`${await this.schluessel()}|${ip}`).digest("hex").slice(0, 32); }

  async gesperrt(kontoId: string | null, ipHash: string): Promise<boolean> {
    const r = await this.db.query("SELECT 1 FROM sperre WHERE bis > now() AND ((art = 'ip' AND wert = $1) OR (art = 'konto' AND wert = $2)) LIMIT 1", [ipHash, kontoId ?? ""]);
    return Boolean(r.rowCount);
  }

  /** ok | zu_oft | voll | gesperrt (gesperrt wird der Person nicht verraten). */
  async melden(kontoId: string | null, ipHash: string, text: string, kontext: unknown): Promise<{ art: "ok"; id: string } | { art: "zu_oft" | "voll" | "gesperrt" }> {
    if (await this.gesperrt(kontoId, ipHash)) return { art: "gesperrt" };
    const z = (await this.db.query<{ alle: number; eigene: number }>(
      `SELECT count(*)::int alle, count(*) FILTER (WHERE ip_hash = $1 OR (konto_id IS NOT NULL AND konto_id = $2))::int eigene
         FROM fehlerbericht WHERE erstellt_um > now() - interval '1 hour'`, [ipHash, kontoId])).rows[0]!;
    if (z.eigene >= FEHLER_GRENZEN.jeStunde) return { art: "zu_oft" };
    if (z.alle >= FEHLER_GRENZEN.gesamtJeStunde) return { art: "voll" };
    const id = randomUUID();
    await this.db.query("INSERT INTO fehlerbericht (id, konto_id, ip_hash, text, kontext) VALUES ($1, $2, $3, $4, $5)", [id, kontoId, ipHash, text, JSON.stringify(kontext ?? null)]);
    return { art: "ok", id };
  }

  async liste(): Promise<{ id: string; text: string; kontext: unknown; erstelltUm: string; status: string; konto: string | null; kontoGesperrt: boolean; ipGesperrt: boolean }[]> {
    await this.db.query("DELETE FROM fehlerbericht WHERE erstellt_um < now() - interval '90 days'");
    const r = await this.db.query<{ id: string; text: string; kontext: unknown; erstellt_um: Date; status: string; email: string | null; konto_id: string | null; kg: boolean; ig: boolean }>(
      `SELECT f.id, f.text, f.kontext, f.erstellt_um, f.status, k.email, f.konto_id,
              EXISTS (SELECT 1 FROM sperre s WHERE s.art = 'konto' AND s.wert = f.konto_id::text AND s.bis > now()) kg,
              EXISTS (SELECT 1 FROM sperre s WHERE s.art = 'ip' AND s.wert = f.ip_hash AND s.bis > now()) ig
         FROM fehlerbericht f LEFT JOIN konto k ON k.id = f.konto_id ORDER BY (f.status = 'offen') DESC, f.erstellt_um DESC LIMIT 200`);
    return r.rows.map((z) => ({ id: z.id, text: z.text, kontext: z.kontext, erstelltUm: z.erstellt_um.toISOString(), status: z.status, konto: z.email, kontoGesperrt: z.kg, ipGesperrt: z.ig }));
  }
  async erledigt(id: string): Promise<boolean> {
    return Boolean((await this.db.query("UPDATE fehlerbericht SET status = 'erledigt' WHERE id = $1", [id])).rowCount);
  }

  /** Sperrt Konto oder IP des Berichts (30 Tage) bzw. hebt die Sperre auf. */
  async sperren(berichtId: string, art: "konto" | "ip", aufheben = false): Promise<boolean> {
    const b = (await this.db.query<{ konto_id: string | null; ip_hash: string }>("SELECT konto_id, ip_hash FROM fehlerbericht WHERE id = $1", [berichtId])).rows[0];
    if (!b) return false;
    const wert = art === "konto" ? b.konto_id : b.ip_hash;
    if (!wert) return false;
    if (aufheben) { await this.db.query("DELETE FROM sperre WHERE art = $1 AND wert = $2", [art, wert]); return true; }
    await this.db.query(
      `INSERT INTO sperre (art, wert, bis, grund) VALUES ($1, $2, now() + make_interval(days => $3), 'Fehlerbericht')
       ON CONFLICT (art, wert) DO UPDATE SET bis = EXCLUDED.bis`, [art, wert, FEHLER_GRENZEN.sperrTage]);
    return true;
  }

  /** Signierter Link für die Mail (7 Tage gültig). */
  async token(berichtId: string, art: "konto" | "ip"): Promise<string> {
    const bis = Date.now() + 7 * 86_400_000;
    const sig = createHmac("sha256", await this.schluessel()).update(`${berichtId}|${art}|${bis}`).digest("base64url");
    return `${berichtId}.${art}.${bis}.${sig}`;
  }
  async tokenPruefen(t: string): Promise<{ berichtId: string; art: "konto" | "ip" } | null> {
    const [id, art, bis, sig] = t.split(".");
    if (!id || (art !== "konto" && art !== "ip") || !bis || !sig || Number(bis) < Date.now()) return null;
    const soll = createHmac("sha256", await this.schluessel()).update(`${id}|${art}|${bis}`).digest("base64url");
    const a = Buffer.from(sig), b = Buffer.from(soll);
    return a.length === b.length && timingSafeEqual(a, b) ? { berichtId: id, art } : null;
  }
}
