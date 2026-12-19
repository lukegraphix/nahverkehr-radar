/**
 * Extras: einmalige Willkommenspakete der Ko-fi-Mitgliedschaft und Vergabe durch die Verwaltung.
 * - Ko-fi meldet Zahlungen per Webhook mit Verification Token. Zugeordnet wird über die E-Mail-Adresse des Kontos.
 * - Jede Stufe schaltet ihre Teile einmalig und dauerhaft frei. Upgrade: nur fehlende Teile, erneuter Beitritt: nichts doppelt.
 * - Gibt es (noch) kein Konto mit der Adresse, wartet der Eingang und wird beim nächsten Abruf des Kontos zugeordnet.
 */
import { timingSafeEqual } from "node:crypto";
import type pg from "pg";

export const EXTRAS = ["hut.linienmuetze", "oberteil.weichenjacke", "umhang.linienumhang", "begleiter.fiete", "frisur-kupferstraehne", "kulisse.kanallichter"] as const;
export type Extra = (typeof EXTRAS)[number];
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

  async vergeben(kontoId: string, gegenstaende: readonly string[], quelle: "kofi" | "verwaltung"): Promise<number> {
    const gueltig = gegenstaende.filter((g): g is Extra => (EXTRAS as readonly string[]).includes(g));
    if (!gueltig.length) return 0;
    const r = await this.db.query("INSERT INTO extra_freischaltung (konto_id, gegenstand, quelle) SELECT $1, unnest($2::text[]), $3 ON CONFLICT DO NOTHING", [kontoId, gueltig, quelle]);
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

  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM kofi_eingang WHERE um < now() - interval '365 days'");
  }
}
