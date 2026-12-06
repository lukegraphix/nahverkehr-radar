/**
 * Fahrgastmeldungen (Paket 5, MODELL.md „Meldungen zusammenführen“):
 * - Kategorien statt Freitext; optionaler Grund ≤ 140 Zeichen (Hinweis gegen Personendaten in der App)
 * - Wiederholungen eines Autors zählen einmal (gleiche Fahrt/Halt/Kategorie wird aktualisiert)
 * - mehrere unabhängige, aktuelle Meldungen -> „mehrfach gemeldet“, nie als amtlich ausgegeben
 * - eine Stimme je Konto und Meldung; Autor-ID nie öffentlich
 * - Ablauf: 30 min (Umleitung/Überfüllung 60 min), Rohdaten 7 Tage, Moderation 30 Tage
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { textPruefen } from "@radar/contracts";

export const KATEGORIEN = ["wartezeit", "abweichung", "ausfall_anzeige", "halt_entfaellt", "umleitung", "ueberfuellung", "puenktlich"] as const;
export type Kategorie = (typeof KATEGORIEN)[number];
export const KATEGORIE_TEXT: Record<Kategorie, string> = {
  wartezeit: "Ich warte seit … Minuten", abweichung: "Fuhr später/früher als geplant", ausfall_anzeige: "Ausfall laut Anzeige",
  halt_entfaellt: "Halt entfällt", umleitung: "Umleitung", ueberfuellung: "Überfüllt", puenktlich: "Läuft pünktlich",
};

export interface MeldungEingabe {
  idempotenz: string; fahrtId: string; haltId: string; haltName: string; linie: string; richtung?: string | null;
  kategorie: Kategorie; minuten?: number | null; grund?: string | null; beobachtetUm?: string | null;
}

export interface MeldungsGruppe {
  kategorie: Kategorie;
  text: string;
  /** Anzahl unabhängiger Konten mit aktiver Meldung. */
  personen: number;
  /** Median der gemeldeten Minuten (Wartezeit/Abweichung), sonst null. */
  minutenMedian: number | null;
  letzteUm: string;
  zustimmung: number;
  widerspruch: number;
  bewertung: "unbestaetigt" | "mehrfach_gemeldet" | "umstritten";
  /** IDs der Meldungen zum Abstimmen (ohne Autor). */
  meldungIds: string[];
  eigene: boolean;
  eigeneStimme: -1 | 0 | 1;
  /** Antworten von Verkehrsunternehmen (Rolle „betreiber“) auf Meldungen dieser Gruppe. */
  antworten: { absender: string; text: string; um: string }[];
  /** Kommentare (Grund) – nur eigene und die von Freunden (0039). */
  kommentare: { von: string; text: string; um: string }[];
}

/**
 * Missbrauchsschutz für den freien Grund (MODELL.md: keine Personendaten): E-Mail, Links, Telefonnummern,
 * Kfz-Kennzeichen und @-Namen werden abgelehnt. Liefert eine verständliche Begründung oder null.
 */
export function grundPruefen(g: string | null | undefined): string | null {
  if (!g) return null;
  const wort = textPruefen(g); // Wortfilter (0039): Beleidigungen, Schimpfwörter, strafbare Parolen
  if (wort) return wort;
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(g)) return "Bitte keine E-Mail-Adressen angeben.";
  if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(de|com|net|org|info|io)\b)/i.test(g)) return "Bitte keine Links angeben.";
  if (/(\+?\d[\d\s/()-]{7,}\d)/.test(g)) return "Bitte keine Telefonnummern angeben.";
  if (/\b[A-ZÄÖÜ]{1,3}[- ][A-Z]{1,2}[- ]?\d{1,4}[EH]?\b/.test(g)) return "Bitte keine Kennzeichen angeben.";
  if (/(^|\s)@\w{2,}/.test(g)) return "Bitte keine Namen oder Profile nennen.";
  return null;
}

const median = (l: number[]) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2); };

export function bewerten(personen: number, zu: number, wider: number): MeldungsGruppe["bewertung"] {
  if (wider > zu + personen - 1) return "umstritten";
  return personen + zu >= 2 ? "mehrfach_gemeldet" : "unbestaetigt";
}

export class Meldungen {
  constructor(private readonly db: pg.Pool) {}

  async melden(kontoId: string, e: MeldungEingabe, jetzt: Date): Promise<{ id: string; neu: boolean }> {
    const beobachtet = e.beobachtetUm && Math.abs(Date.parse(e.beobachtetUm) - jetzt.getTime()) < 3 * 3_600_000 ? new Date(e.beobachtetUm) : jetzt;
    const dauer = e.kategorie === "umleitung" || e.kategorie === "ueberfuellung" ? 60 : 30;
    const ablauf = new Date(beobachtet.getTime() + dauer * 60_000);
    const doppelt = await this.db.query<{ id: string }>("SELECT id FROM meldung WHERE konto_id = $1 AND idempotenz = $2", [kontoId, e.idempotenz]);
    if (doppelt.rows[0]) return { id: doppelt.rows[0].id, neu: false };
    // Wiederholung desselben Autors (gleiche Fahrt, Halt, Kategorie, noch aktiv) -> aktualisieren statt neu zählen
    const wieder = await this.db.query<{ id: string }>(
      "UPDATE meldung SET minuten = $5, grund = $6, beobachtet_um = $7, ablauf = $8 WHERE konto_id = $1 AND fahrt_id = $2 AND halt_id = $3 AND kategorie = $4 AND status = 'aktiv' AND ablauf > $9 RETURNING id",
      [kontoId, e.fahrtId, e.haltId, e.kategorie, e.minuten ?? null, e.grund ?? null, beobachtet, ablauf, jetzt]);
    if (wieder.rows[0]) return { id: wieder.rows[0].id, neu: false };
    const id = randomUUID();
    await this.db.query(
      `INSERT INTO meldung (id, konto_id, idempotenz, fahrt_id, halt_id, halt_name, linie, richtung, kategorie, minuten, grund, beobachtet_um, ablauf)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT (konto_id, idempotenz) DO NOTHING`,
      [id, kontoId, e.idempotenz, e.fahrtId, e.haltId, e.haltName, e.linie, e.richtung ?? null, e.kategorie, e.minuten ?? null, e.grund ?? null, beobachtet, ablauf]);
    return { id, neu: true };
  }

  async abstimmen(kontoId: string, meldungId: string, wert: 1 | -1): Promise<"ok" | "nicht_gefunden" | "eigene"> {
    const m = (await this.db.query<{ konto_id: string }>("SELECT konto_id FROM meldung WHERE id = $1 AND status = 'aktiv'", [meldungId])).rows[0];
    if (!m) return "nicht_gefunden";
    if (m.konto_id === kontoId) return "eigene";
    await this.db.query("INSERT INTO meldung_stimme (meldung_id, konto_id, wert) VALUES ($1, $2, $3) ON CONFLICT (meldung_id, konto_id) DO UPDATE SET wert = EXCLUDED.wert, erstellt_um = now()",
      [meldungId, kontoId, wert]);
    return "ok";
  }

  /** Öffentliche Zusammenfassung je Kategorie für eine Fahrt (optional an einem Halt) – ohne Autor-IDs. */
  async zusammenfassung(f: { fahrtId?: string; haltId?: string }, kontoId: string | null, jetzt: Date, freundIds: string[] = []): Promise<MeldungsGruppe[]> {
    const r = await this.db.query<{ id: string; konto_id: string; kategorie: Kategorie; minuten: number | null; grund: string | null; beobachtet_um: Date; zu: number; wider: number; eigene_stimme: number | null }>(
      `SELECT m.id, m.konto_id, m.kategorie, m.minuten, m.grund, m.beobachtet_um,
              count(s.*) FILTER (WHERE s.wert = 1)::int AS zu, count(s.*) FILTER (WHERE s.wert = -1)::int AS wider,
              max(s.wert) FILTER (WHERE s.konto_id = $4) AS eigene_stimme
         FROM meldung m LEFT JOIN meldung_stimme s ON s.meldung_id = m.id
        WHERE m.status = 'aktiv' AND m.ablauf > $3 AND ($1::text IS NULL OR m.fahrt_id = $1) AND ($2::text IS NULL OR m.halt_id = $2)
        GROUP BY m.id`, [f.fahrtId ?? null, f.haltId ?? null, jetzt, kontoId]);
    const antw = r.rows.length ? (await this.db.query<{ meldung_id: string; absender: string; text: string; erstellt_um: Date }>(
      "SELECT meldung_id, absender, text, erstellt_um FROM meldung_antwort WHERE meldung_id = ANY($1) ORDER BY erstellt_um", [r.rows.map((z) => z.id)])).rows : [];
    // Kommentare (Grund) nur von dir selbst und deinen Freunden – mit Spitzname (0039); öffentlich nie
    const sichtbar = new Set([...(kontoId ? [kontoId] : []), ...freundIds]);
    const namen = new Map<string, string>();
    // Alte, vor einer Filter-Erweiterung gespeicherte Texte werden beim Ausliefern ebenfalls geprüft (0041)
    const mitGrund = r.rows.filter((z) => z.grund && sichtbar.has(z.konto_id) && !textPruefen(z.grund));
    if (mitGrund.length) for (const z of (await this.db.query<{ konto_id: string; spitzname: string }>("SELECT konto_id, spitzname FROM konto_profil WHERE konto_id = ANY($1)", [[...new Set(mitGrund.map((x) => x.konto_id))]])).rows) namen.set(z.konto_id, z.spitzname);
    const gruppen = new Map<Kategorie, typeof r.rows>();
    for (const z of r.rows) gruppen.set(z.kategorie, [...(gruppen.get(z.kategorie) ?? []), z]);
    return [...gruppen.entries()].map(([kategorie, l]) => {
      const personen = new Set(l.map((x) => x.konto_id)).size;
      const zu = l.reduce((s, x) => s + x.zu, 0), wider = l.reduce((s, x) => s + x.wider, 0);
      const min = l.map((x) => x.minuten).filter((x): x is number => x !== null);
      return {
        kategorie, text: KATEGORIE_TEXT[kategorie], personen, minutenMedian: median(min),
        letzteUm: new Date(Math.max(...l.map((x) => x.beobachtet_um.getTime()))).toISOString(),
        zustimmung: zu, widerspruch: wider, bewertung: bewerten(personen, zu, wider),
        meldungIds: l.map((x) => x.id), eigene: kontoId !== null && l.some((x) => x.konto_id === kontoId),
        eigeneStimme: (l.map((x) => x.eigene_stimme).find((x) => x !== null) ?? 0) as -1 | 0 | 1,
        antworten: antw.filter((a) => l.some((x) => x.id === a.meldung_id)).map((a) => ({ absender: a.absender, text: a.text, um: a.erstellt_um.toISOString() })),
        kommentare: l.filter((x) => x.grund && sichtbar.has(x.konto_id) && !textPruefen(x.grund)).map((x) => ({ von: x.konto_id === kontoId ? "Du" : namen.get(x.konto_id) ?? "Freund", text: x.grund!, um: x.beobachtet_um.toISOString() })),
      };
    }).sort((a, b) => b.personen - a.personen);
  }

  /** Kurzübersicht für Listen: je Fahrt die stärkste Kategorie (ohne Autoren, ohne IDs). */
  async uebersicht(fahrtIds: string[], jetzt: Date): Promise<Record<string, { kategorie: Kategorie; text: string; personen: number; minutenMedian: number | null; bewertung: MeldungsGruppe["bewertung"]; weitere: number }>> {
    if (!fahrtIds.length) return {};
    const r = await this.db.query<{ fahrt_id: string; kategorie: Kategorie; personen: number; minuten: number[] | null; zu: number; wider: number }>(
      `SELECT m.fahrt_id, m.kategorie, count(DISTINCT m.konto_id)::int AS personen, array_remove(array_agg(m.minuten), NULL) AS minuten,
              count(s.*) FILTER (WHERE s.wert = 1)::int AS zu, count(s.*) FILTER (WHERE s.wert = -1)::int AS wider
         FROM meldung m LEFT JOIN meldung_stimme s ON s.meldung_id = m.id
        WHERE m.status = 'aktiv' AND m.ablauf > $2 AND m.fahrt_id = ANY($1)
        GROUP BY m.fahrt_id, m.kategorie`, [fahrtIds, jetzt]);
    const aus: Awaited<ReturnType<Meldungen["uebersicht"]>> = {};
    const anzahl = new Map<string, number>();
    for (const z of r.rows) anzahl.set(z.fahrt_id, (anzahl.get(z.fahrt_id) ?? 0) + 1);
    for (const z of [...r.rows].sort((a, b) => b.personen - a.personen)) {
      if (aus[z.fahrt_id]) continue;
      aus[z.fahrt_id] = { kategorie: z.kategorie, text: KATEGORIE_TEXT[z.kategorie], personen: z.personen, minutenMedian: median(z.minuten ?? []),
        bewertung: bewerten(z.personen, z.zu, z.wider), weitere: (anzahl.get(z.fahrt_id) ?? 1) - 1 };
    }
    return aus;
  }

  /** Antwort eines Verkehrsunternehmens (oder der Verwaltung) auf eine aktive Meldung. */
  async antworten(kontoId: string, absender: string, meldungId: string, text: string): Promise<boolean> {
    const m = await this.db.query("SELECT 1 FROM meldung WHERE id = $1 AND status = 'aktiv'", [meldungId]);
    if (!m.rowCount) return false;
    await this.db.query("INSERT INTO meldung_antwort (id, meldung_id, konto_id, absender, text) VALUES ($1, $2, $3, $4, $5)", [randomUUID(), meldungId, kontoId, absender, text]);
    return true;
  }

  async moderationListe(): Promise<{ id: string; kategorie: string; linie: string; haltName: string; minuten: number | null; grund: string | null; status: string; beobachtetUm: string; autor: string; stimmen: string }[]> {
    const r = await this.db.query(
      `SELECT m.id, m.kategorie, m.linie, m.halt_name, m.minuten, m.grund, m.status, m.beobachtet_um, left(md5(m.konto_id::text), 8) AS autor,
              coalesce(sum(s.wert), 0)::int AS saldo, count(s.*)::int AS anzahl
         FROM meldung m LEFT JOIN meldung_stimme s ON s.meldung_id = m.id
        WHERE m.erstellt_um > now() - interval '7 days' GROUP BY m.id ORDER BY m.erstellt_um DESC LIMIT 200`);
    return r.rows.map((z) => ({ id: z.id, kategorie: z.kategorie, linie: z.linie, haltName: z.halt_name, minuten: z.minuten, grund: z.grund, status: z.status,
      beobachtetUm: z.beobachtet_um.toISOString(), autor: z.autor, stimmen: `${z.saldo >= 0 ? "+" : ""}${z.saldo} (${z.anzahl})` }));
  }

  async moderieren(moderatorId: string, meldungId: string, aktion: "ausblenden" | "einblenden", grund: string | null): Promise<boolean> {
    const r = await this.db.query("UPDATE meldung SET status = $2 WHERE id = $1 RETURNING id", [meldungId, aktion === "ausblenden" ? "ausgeblendet" : "aktiv"]);
    if (!r.rowCount) return false;
    await this.db.query("INSERT INTO moderation (meldung_id, moderator_id, aktion, grund) VALUES ($1, $2, $3, $4)", [meldungId, moderatorId, aktion, grund]);
    return true;
  }

  /** Aufbewahrung (MODELL.md): Rohmeldungen 7 Tage, Moderationsereignisse 30 Tage. */
  async aufraeumen(): Promise<void> {
    await this.db.query("DELETE FROM meldung WHERE erstellt_um < now() - interval '7 days'");
    await this.db.query("DELETE FROM moderation WHERE erstellt_um < now() - interval '30 days'");
  }
}
