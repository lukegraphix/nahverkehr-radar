/**
 * Losgeh-Erinnerungen (Paket 4). Die API legt sie an, ändert und widerruft sie; der Worker versendet.
 * Ohne Konto: Das Gerät erhält ein zufälliges Token (nur dessen Hash wird gespeichert).
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { losgehzeit } from "@radar/contracts";

/** Nur bekannte Web-Push-Dienste: der Server darf nicht als Weiterleitung an beliebige Adressen dienen. */
const PUSH_HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
export function pushEndpointErlaubt(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

export const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");

export interface WacheEingabe {
  fahrtId: string; haltId: string; haltName: string; linie: string;
  abfahrtGeplant: string; abfahrtErwartet?: string | null;
  gehMin: number; zugangMin: number; reserveMin: number; reiseEnde: string;
  abo: { endpoint: string; keys: { p256dh: string; auth: string } };
}

export interface WacheStatus {
  id: string;
  status: "geplant" | "versendet" | "abgebrochen" | "fehlgeschlagen" | "verpasst";
  alarmUm: string;
  /** Losgehzeit liegt bereits in der Vergangenheit: sofort in der App informieren (PLAN.md). */
  sofort: boolean;
  versendetUm: string | null;
  fehler: string | null;
  abfahrt: string;
  gehMin: number;
}

interface Zeile {
  id: string; status: WacheStatus["status"]; alarm_um: Date; versendet_um: Date | null; fehler: string | null;
  abfahrt_geplant: Date; abfahrt_erwartet: Date | null; geh_min: number; zugang_min: number; reserve_min: number; token_hash: string;
}

function status(z: Zeile, jetzt: Date): WacheStatus {
  return {
    id: z.id, status: z.status, alarmUm: z.alarm_um.toISOString(), sofort: z.status === "geplant" && z.alarm_um <= jetzt,
    versendetUm: z.versendet_um?.toISOString() ?? null, fehler: z.fehler,
    abfahrt: (z.abfahrt_erwartet ?? z.abfahrt_geplant).toISOString(), gehMin: z.geh_min,
  };
}

export class Wachen {
  constructor(private readonly db: pg.Pool, private readonly maxProEndpoint = 5) {}

  async anlegen(e: WacheEingabe, jetzt: Date): Promise<{ status: WacheStatus; token: string } | { fehler: string }> {
    if (!pushEndpointErlaubt(e.abo.endpoint)) return { fehler: "Push-Dienst wird nicht unterstützt" };
    const aktiv = await this.db.query("SELECT count(*)::int AS n FROM wache WHERE abo_endpoint = $1 AND status = 'geplant'", [e.abo.endpoint]);
    if ((aktiv.rows[0]?.n ?? 0) >= this.maxProEndpoint) return { fehler: "Zu viele aktive Erinnerungen auf diesem Gerät" };
    const abfahrt = e.abfahrtErwartet ?? e.abfahrtGeplant;
    if (Date.parse(abfahrt) < jetzt.getTime() - 60_000) return { fehler: "Die Abfahrt liegt bereits in der Vergangenheit" };
    const alarm = losgehzeit({ abfahrt, gehMin: e.gehMin, zugangMin: e.zugangMin, reserveMin: e.reserveMin });
    const token = randomBytes(24).toString("base64url");
    const id = randomUUID();
    const ende = new Date(Math.max(Date.parse(e.reiseEnde), Date.parse(abfahrt)));
    const r = await this.db.query<Zeile>(
      `INSERT INTO wache (id, token_hash, abo_endpoint, abo_p256dh, abo_auth, fahrt_id, halt_id, halt_name, linie,
         abfahrt_geplant, abfahrt_erwartet, geh_min, zugang_min, reserve_min, alarm_um, status, reise_ende, loeschen_nach)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'geplant',$16,$16::timestamptz + interval '24 hours')
       RETURNING *`,
      [id, tokenHash(token), e.abo.endpoint, e.abo.keys.p256dh, e.abo.keys.auth, e.fahrtId, e.haltId, e.haltName, e.linie,
        e.abfahrtGeplant, e.abfahrtErwartet ?? null, e.gehMin, e.zugangMin, e.reserveMin, alarm, ende]);
    return { status: status(r.rows[0]!, jetzt), token };
  }

  private async mitToken(id: string, token: string): Promise<Zeile | null> {
    const r = await this.db.query<Zeile>("SELECT * FROM wache WHERE id = $1", [id]);
    const z = r.rows[0];
    if (!z) return null;
    const a = Buffer.from(z.token_hash), b = Buffer.from(tokenHash(token));
    return a.length === b.length && (await import("node:crypto")).timingSafeEqual(a, b) ? z : null;
  }

  async lesen(id: string, token: string, jetzt: Date): Promise<WacheStatus | null> {
    const z = await this.mitToken(id, token);
    return z ? status(z, jetzt) : null;
  }

  /**
   * Neue Gehzeit vom Gerät (letzte geroutete Messung). Gilt als Messung des Nutzers selbst und darf
   * den Alarm in beide Richtungen verschieben; nur solange noch nicht versendet.
   */
  async gehzeitAendern(id: string, token: string, gehMin: number, jetzt: Date): Promise<WacheStatus | null> {
    const z = await this.mitToken(id, token);
    if (!z) return null;
    if (z.status !== "geplant") return status(z, jetzt);
    const alarm = losgehzeit({ abfahrt: (z.abfahrt_erwartet ?? z.abfahrt_geplant).toISOString(), gehMin, zugangMin: z.zugang_min, reserveMin: z.reserve_min });
    const r = await this.db.query<Zeile>(
      "UPDATE wache SET geh_min = $2, alarm_um = $3, geaendert_um = now() WHERE id = $1 AND status = 'geplant' RETURNING *", [id, gehMin, alarm]);
    return status(r.rows[0] ?? z, jetzt);
  }

  /** Widerruf: Job abbrechen und Push-Ziel sofort löschen (Opt-out löscht Subscription und Jobs, MODELL.md). */
  async abbrechen(id: string, token: string): Promise<boolean> {
    const z = await this.mitToken(id, token);
    if (!z) return false;
    await this.db.query(
      `UPDATE wache SET status = CASE WHEN status = 'geplant' THEN 'abgebrochen' ELSE status END,
         abo_endpoint = NULL, abo_p256dh = NULL, abo_auth = NULL, geaendert_um = now() WHERE id = $1`, [id]);
    return true;
  }
}
