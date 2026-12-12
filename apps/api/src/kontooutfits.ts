import type pg from "pg";
import { z } from "zod";

/** Höchstens 10 Outfits je Konto; sind alle belegt, überschreibt die App einen gewählten Eintrag (0067). */
export const OUTFIT_LIMIT = 10;
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const farbe = z.number().int().min(0).max(31);
const schluessel = z.string().max(48).regex(/^[a-z][a-z0-9.-]*$/);
const optionalerArtikel = (art: string) => schluessel.refine((id) => id.startsWith(art + ".")).nullable().optional();
const aussehen = z.object({
  haut: farbe, frisur: schluessel, haarfarbe: farbe,
  kopf: z.enum(["muetze", "cap", "kopftuch", "keins"]), kopffarbe: farbe,
  oberteil: farbe, unten: z.enum(["hose", "rock", "kleid"]), untenfarbe: farbe,
  schal: z.boolean(), schalfarbe: farbe, brille: z.boolean(),
  bart: z.enum(["keiner", "stoppel", "voll", "schnurrbart"]), ohrringe: z.boolean(),
  anstecker: z.enum(["keiner", "regenbogen", "trans", "nichtbinaer", "bi"]),
  eigene: z.object({ haut: hex.optional(), haar: hex.optional(), oberteil: hex.optional(), unten: hex.optional(), kopf: hex.optional(), schal: hex.optional() }).strict().optional(),
  hut: optionalerArtikel("hut"), umhang: optionalerArtikel("umhang"), begleiter: optionalerArtikel("begleiter"),
  kleidung: optionalerArtikel("oberteil"),
  spitzen: hex.nullable().optional(), schalMuster: z.enum(["uni", "fan"]).optional(),
}).strict();
export const outfitAnfrage = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(40).regex(/^[^\p{Cc}\p{Cf}]+$/u),
  aussehen,
}).strict();

type Outfit = z.infer<typeof outfitAnfrage>;

export class KontoOutfits {
  constructor(private readonly db: pg.Pool) {}

  async liste(konto: string): Promise<Outfit[]> {
    const r = await this.db.query<Outfit>(
      "SELECT id, name, aussehen FROM konto_outfit WHERE konto_id = $1 ORDER BY erstellt DESC, id", [konto],
    );
    return r.rows;
  }

  async anlegen(konto: string, outfit: Outfit): Promise<Outfit | null> {
    const client = await this.db.connect();
    try {
      await client.query("BEGIN");
      // Pro Konto serialisieren. Der Zähler und das Einfügen verwenden denselben Kontostand.
      await client.query("SELECT id FROM konto WHERE id = $1 FOR UPDATE", [konto]);
      const vorhanden = await client.query<Outfit>(
        "SELECT id, name, aussehen FROM konto_outfit WHERE konto_id = $1 AND id = $2", [konto, outfit.id],
      );
      let eintrag = vorhanden.rows[0];
      if (eintrag) {
        // Gleiche Kennung = Überschreiben (z. B. wenn alle Plätze belegt sind); zählt nicht gegen die Grenze
        eintrag = (await client.query<Outfit>(
          `UPDATE konto_outfit SET name = $3, aussehen = $4, erstellt = now() WHERE konto_id = $1 AND id = $2 RETURNING id, name, aussehen`,
          [konto, outfit.id, outfit.name, outfit.aussehen])).rows[0];
      } else {
        const r = await client.query<Outfit>(
          `INSERT INTO konto_outfit (konto_id, id, name, aussehen)
           SELECT $1, $2, $3, $4 WHERE (SELECT count(*) FROM konto_outfit WHERE konto_id = $1) < $5
           RETURNING id, name, aussehen`, [konto, outfit.id, outfit.name, outfit.aussehen, OUTFIT_LIMIT],
        );
        eintrag = r.rows[0];
      }
      await client.query("COMMIT");
      return eintrag ?? null;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally { client.release(); }
  }

  async entfernen(konto: string, id: string): Promise<void> {
    await this.db.query("DELETE FROM konto_outfit WHERE konto_id = $1 AND id = $2", [konto, id]);
  }
}
