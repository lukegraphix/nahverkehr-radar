/**
 * Extras: einmalige Willkommenspakete der Ko-fi-Mitgliedschaft und Vergabe durch die Verwaltung.
 * - Ko-fi meldet Zahlungen per Webhook mit Verification Token. Zugeordnet wird über die E-Mail-Adresse des Kontos.
 * - Jede Stufe schaltet ihre Teile einmalig und dauerhaft frei. Upgrade: nur fehlende Teile, erneuter Beitritt: nichts doppelt.
 * - Gibt es (noch) kein Konto mit der Adresse, wartet der Eingang und wird beim nächsten Abruf des Kontos zugeordnet.
 */
import { timingSafeEqual } from "node:crypto";
import type pg from "pg";
import { KOLLEKTION_TEILE, kollektion, tagBerlin, vergabePruefen } from "@radar/contracts";

export const EXTRAS = ["hut.linienmuetze", "oberteil.weichenjacke", "umhang.linienumhang", "begleiter.fiete", "frisur-kupferstraehne", "kulisse.kanallichter"] as const;
export type Extra = (typeof EXTRAS)[number];
/** Alle vergebbaren Teile: Ko-fi-Extras und Gegenstände aus Kollektionen. */
export const ALLE_EXTRAS: readonly string[] = [...new Set<string>([...EXTRAS, ...KOLLEKTION_TEILE])];
export const STUFEN: Record<"fruehschicht" | "liniencrew" | "kiezatelier", readonly Extra[]> = {
  fruehschicht: ["hut.linienmuetze", "oberteil.weichenjacke"],
  liniencrew: ["hut.linienmuetze", "oberteil.weichenjacke", "umhang.linienumhang", "begleiter.fiete"],
  kiezatelier: EXTRAS,
};
export type Stufe = keyof typeof STUFEN;

/** Ko-fi-Stufenname → Stufe (Groß/Klein, Umlaute und Leerzeichen egal). */
export function stufeAus(name: unknown): Stufe | null {
  if (typeof name !== "string") return null;
  const n = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "").replace("fruh", "frueh");
  return (Object.keys(STUFEN) as Stufe[]).find((s) => s === n) ?? null;
}

export function tokenGleich(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export class Extras {
  constructor(private readonly db: pg.Pool) {}

  async vergeben(kontoId: string, gegenstaende: readonly string[], quelle: "kofi" | "verwaltung" | "kollektion", db: Pick<pg.Pool, "query"> = this.db): Promise<number> {
    const gueltig = gegenstaende.filter((g) => ALLE_EXTRAS.includes(g));
    if (!gueltig.length) return 0;
    const r = await db.query("INSERT INTO extra_freischaltung (konto_id, gegenstand, quelle) SELECT $1, unnest($2::text[]), $3 ON CONFLICT DO NOTHING", [kontoId, gueltig, quelle]);
    return r.rowCount ?? 0;
  }

  /** Ko-fi-Eingang: sofort zuordnen, wenn es ein Konto mit der Adresse gibt; sonst merken. Doppelte Nachrichten: nichts. */
  async kofiEingang(nachrichtId: string, email: string, stufe: Stufe): Promise<"zugeordnet" | "wartet" | "doppelt"> {
    const adresse = email.trim().toLowerCase();
    const neu = await this.db.query("INSERT INTO kofi_eingang (nachricht_id, email, stufe) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [nachrichtId, adresse, stufe]);
    if (!neu.rowCount) return "doppelt";
    const k = (await this.db.query<{ id: string }>("SELECT id FROM konto WHERE email = $1", [adresse])).rows[0];
    if (!k) return "wartet";
    await this.zuordnen(k.id, adresse);
    return "zugeordnet";
  }

  /** Wartende Ko-fi-Eingänge dieser Adresse freischalten und danach löschen. */
  async zuordnen(kontoId: string, email: string): Promise<void> {
    const r = await this.db.query<{ stufe: Stufe }>("DELETE FROM kofi_eingang WHERE email = $1 RETURNING stufe", [email.trim().toLowerCase()]);
    for (const z of r.rows) if (STUFEN[z.stufe]) await this.vergeben(kontoId, STUFEN[z.stufe], "kofi");
  }

  async liste(kontoId: string, email: string, stufenAktiv = true): Promise<string[]> {
    if (stufenAktiv) await this.zuordnen(kontoId, email);
    return (await this.db.query<{ gegenstand: string }>("SELECT gegenstand FROM extra_freischaltung WHERE konto_id = $1 ORDER BY um", [kontoId])).rows.map((z) => z.gegenstand);
  }

  /** (nur Admin, eigenes Konto): alle Freischaltungen und wartenden Ko-fi-Eingänge entfernen – zum erneuten Testen. */
  async entfernen(kontoId: string, email: string): Promise<number> {
    await this.db.query("DELETE FROM kofi_eingang WHERE email = $1", [email.trim().toLowerCase()]);
    return (await this.db.query("DELETE FROM extra_freischaltung WHERE konto_id = $1", [kontoId])).rowCount ?? 0;
  }

  /** Vergebene Etappen des Kontos (für den Abgleich der App). */
  async etappen(kontoId: string): Promise<{ kollektion: string; etappe: number; start: string; tag: string }[]> {
    return (await this.db.query<{ kollektion: string; etappe: number; start: string; tag: string }>(
      "SELECT kollektion, etappe, to_char(start, 'YYYY-MM-DD') AS start, to_char(tag, 'YYYY-MM-DD') AS tag FROM kollektion_etappe WHERE konto_id = $1 ORDER BY kollektion, etappe", [kontoId])).rows;
  }

  /**
   * Etappe vergeben: Zeitregeln prüfen, Etappe und Teile in einer Transaktion eintragen. Wiederholte oder parallele
   * Anfragen (zweites Gerät) ergeben „schon“ ohne zweite Buchung; vorhandene Teile werden nicht doppelt eingetragen.
   */
  async etappeVergeben(kontoId: string, id: string, etappe: number, start: string, tag: string, jetzt = new Date()):
    Promise<{ ergebnis: "neu" | "schon"; teile: string[]; neu: number } | { fehler: string }> {
    const k = kollektion(id); if (!k) return { fehler: "Kollektion unbekannt" };
    const c = await (this.db as pg.Pool).connect();
    try {
      await c.query("BEGIN");
      // Konto sperren: konkurrierende Anfragen desselben Kontos laufen nacheinander
      await c.query("SELECT 1 FROM konto WHERE id = $1 FOR UPDATE", [kontoId]);
      const da = (await c.query<{ etappe: number; start: string; tag: string }>(
        "SELECT etappe, to_char(start, 'YYYY-MM-DD') AS start, to_char(tag, 'YYYY-MM-DD') AS tag FROM kollektion_etappe WHERE konto_id = $1 AND kollektion = $2", [kontoId, id])).rows;
      if (da.some((x) => x.etappe === etappe)) { await c.query("ROLLBACK"); return { ergebnis: "schon", teile: k.etappen[etappe]?.teile ?? [], neu: 0 }; }
      const vorher = da.find((x) => x.etappe === etappe - 1) ?? null;
      const f = vergabePruefen(k, etappe, start, tag, vorher, tagBerlin(jetzt));
      if (f) { await c.query("ROLLBACK"); return { fehler: f }; }
      await c.query("INSERT INTO kollektion_etappe (konto_id, kollektion, etappe, start, tag, regeln) VALUES ($1, $2, $3, $4, $5, $6)", [kontoId, id, etappe, start, tag, k.regeln]);
      const teile = k.etappen[etappe]!.teile;
      const neu = await this.vergeben(kontoId, teile, "kollektion", c);
      await c.query("COMMIT");
      return { ergebnis: "neu", teile, neu };
    } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); }
  }

  async mailKollektion(kontoId: string): Promise<boolean> {
    return Boolean((await this.db.query<{ m: boolean }>("SELECT mail_kollektion AS m FROM konto WHERE id = $1", [kontoId])).rows[0]?.m);
  }
  async mailKollektionSetzen(kontoId: string, an: boolean): Promise<void> {
    await this.db.query("UPDATE konto SET mail_kollektion = $2 WHERE id = $1", [kontoId, an]);
  }

  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM kofi_eingang WHERE um < now() - interval '365 days'");
  }
}
