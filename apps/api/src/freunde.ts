/**
 * Freunde, Beziehungsstatus, Standort teilen und gemeinsam fahren.
 * - Hinzufügen nur per Einmal-Code (8 Zeichen, 24 h, gehasht) – keine Suche nach Namen oder E-Mail.
 * - Partner: eine Seite schlägt vor, die andere bestätigt; höchstens ein Partner je Konto.
 * - Standort: jede Seite gibt frei (Ende oder bis auf Widerruf). Sichtbar nur, wenn BEIDE teilen.
 *   Gespeichert wird nur die letzte Position; älter als 15 min oder ohne beidseitige Freigabe wird sie gelöscht.
 * - Gemeinsam fahren: Verbindung an einen Freund schicken; er kann sie übernehmen und selbst begleiten.
 */
import { createHash, randomInt, randomUUID } from "node:crypto";
import type pg from "pg";

export const FREUNDE_GRENZEN = { maxFreunde: 50, maxCodes: 5, codeStunden: 24, positionMin: 15, maxOffeneFahrten: 20 } as const;
const ZEICHEN = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ohne 0/O/1/I
const h = (s: string) => createHash("sha256").update(`freund|${s}`).digest("hex");
/** „bis auf Widerruf“ als ferner Zeitpunkt (statt infinity, das der Treiber nicht als Datum liefert). */
const DAUERHAFT = new Date("9999-01-01T00:00:00Z");
const paar = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);

export interface FreundEintrag {
  id: string; spitzname: string; figur: unknown | null; seit: string;
  beziehung: "freunde" | "partner"; partnerAnfrage: "ich" | "freund" | null;
  /** seit wann Partner (ISO) */
  partnerSeit?: string | null;
  ichTeileBis: string | null; freundTeiltBis: string | null;
  /** nur wenn beide teilen und die Position frisch ist */
  standort: { lat: number; lon: number; genauigkeitM: number; um: string } | null;
}

/** Drei Spitznamen-Änderungen ohne Wartezeit, danach eine je 30 Tage. */
export const SPITZNAME_FREI = 3;
export const SPITZNAME_SPERRE_MS = 30 * 86_400_000;

export class Freunde {
  constructor(private db: pg.Pool) {}

  /**
   * Profil für Freunde: Figur aktualisieren. Der Spitzname wird nur beim ersten Anlegen übernommen (eindeutig);
   * Änderungen laufen über spitznameSetzen mit den Änderungsregeln.
   */
  async profilSetzen(kontoId: string, spitzname: string, figur: unknown | null): Promise<"ok" | "vergeben"> {
    const f = figur === null ? null : JSON.stringify(figur);
    const r = await this.db.query("UPDATE konto_profil SET figur = $2, geaendert = now() WHERE konto_id = $1", [kontoId, f]);
    if (r.rowCount) return "ok";
    if (!(await this.spitznameFrei(spitzname, kontoId))) return "vergeben";
    try {
      await this.db.query("INSERT INTO konto_profil (konto_id, spitzname, figur) VALUES ($1, $2, $3) ON CONFLICT (konto_id) DO UPDATE SET figur = EXCLUDED.figur, geaendert = now()", [kontoId, spitzname, f]);
    } catch (e) { if ((e as { code?: string }).code === "23505") return "vergeben"; throw e; }
    return "ok";
  }
  async spitznameFrei(name: string, kontoId: string | null): Promise<boolean> {
    const r = await this.db.query("SELECT 1 FROM konto_profil WHERE lower(spitzname) = lower($1) AND konto_id IS DISTINCT FROM $2", [name.trim(), kontoId]);
    return !r.rowCount;
  }
  /** Eigener Spitzname mit Änderungsstand: drei Änderungen frei, danach eine je 30 Tage. */
  async spitznameStand(kontoId: string, jetzt: Date): Promise<{ spitzname: string | null; aenderungen: number; freiOhneWarten: number; naechsteAb: string | null }> {
    const z = (await this.db.query<{ spitzname: string; n: number; seit: Date | null }>("SELECT spitzname, spitzname_aenderungen AS n, spitzname_seit AS seit FROM konto_profil WHERE konto_id = $1", [kontoId])).rows[0];
    if (!z) return { spitzname: null, aenderungen: 0, freiOhneWarten: SPITZNAME_FREI, naechsteAb: null };
    const ab = z.n >= SPITZNAME_FREI && z.seit ? new Date(z.seit.getTime() + SPITZNAME_SPERRE_MS) : null;
    return { spitzname: z.spitzname, aenderungen: z.n, freiOhneWarten: Math.max(0, SPITZNAME_FREI - z.n), naechsteAb: ab && ab > jetzt ? ab.toISOString() : null };
  }
  async spitznameSetzen(kontoId: string, name: string, jetzt: Date): Promise<"ok" | "gleich" | "vergeben" | { gesperrtBis: string }> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      const z = (await c.query<{ spitzname: string; n: number; seit: Date | null }>("SELECT spitzname, spitzname_aenderungen AS n, spitzname_seit AS seit FROM konto_profil WHERE konto_id = $1 FOR UPDATE", [kontoId])).rows[0];
      if (z && z.spitzname === name) { await c.query("ROLLBACK"); return "gleich"; }
      const anderer = await c.query("SELECT 1 FROM konto_profil WHERE lower(spitzname) = lower($1) AND konto_id <> $2", [name, kontoId]);
      if (anderer.rowCount) { await c.query("ROLLBACK"); return "vergeben"; }
      if (!z) await c.query("INSERT INTO konto_profil (konto_id, spitzname) VALUES ($1, $2)", [kontoId, name]);
      else if (z.spitzname.toLowerCase() === name.toLowerCase()) await c.query("UPDATE konto_profil SET spitzname = $2, geaendert = now() WHERE konto_id = $1", [kontoId, name]); // nur Schreibweise
      else {
        if (z.n >= SPITZNAME_FREI && z.seit && jetzt.getTime() - z.seit.getTime() < SPITZNAME_SPERRE_MS) {
          await c.query("ROLLBACK"); return { gesperrtBis: new Date(z.seit.getTime() + SPITZNAME_SPERRE_MS).toISOString() };
        }
        await c.query("UPDATE konto_profil SET spitzname = $2, spitzname_aenderungen = spitzname_aenderungen + 1, spitzname_seit = $3, geaendert = now() WHERE konto_id = $1", [kontoId, name, jetzt]);
        // öffentlicher Kiez zeigt sofort den neuen Namen
        await c.query("UPDATE kiez_oeffentlich SET spitzname = $2 WHERE konto_id = $1", [kontoId, name]);
      }
      await c.query("COMMIT");
      return "ok";
    } catch (e) { await c.query("ROLLBACK").catch(() => {}); if ((e as { code?: string }).code === "23505") return "vergeben"; throw e; } finally { c.release(); }
  }
  async profil(kontoId: string): Promise<{ spitzname: string; figur: unknown | null } | null> {
    const r = await this.db.query<{ spitzname: string; figur: unknown }>("SELECT spitzname, figur FROM konto_profil WHERE konto_id = $1", [kontoId]);
    return r.rows[0] ?? null;
  }

  /** Neuer Einmal-Code (höchstens 5 gleichzeitig gültige). */
  async codeErzeugen(kontoId: string, jetzt: Date): Promise<{ code: string; ablauf: string } | "kein_profil" | "zu_viele"> {
    if (!(await this.profil(kontoId))) return "kein_profil";
    await this.db.query("DELETE FROM freund_code WHERE ablauf < $1", [jetzt]);
    const n = (await this.db.query<{ n: number }>("SELECT count(*)::int n FROM freund_code WHERE konto_id = $1", [kontoId])).rows[0]!.n;
    if (n >= FREUNDE_GRENZEN.maxCodes) return "zu_viele";
    const code = Array.from({ length: 8 }, () => ZEICHEN[randomInt(ZEICHEN.length)]).join("");
    const ablauf = new Date(jetzt.getTime() + FREUNDE_GRENZEN.codeStunden * 3_600_000);
    await this.db.query("INSERT INTO freund_code (code_hash, konto_id, ablauf) VALUES ($1, $2, $3)", [h(code), kontoId, ablauf]);
    return { code, ablauf: ablauf.toISOString() };
  }

  /** Code einlösen: beide sind danach befreundet, der Code ist verbraucht. */
  async codeEinloesen(kontoId: string, code: string, jetzt: Date): Promise<{ ok: true; spitzname: string } | { ok: false; grund: string }> {
    const norm = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!(await this.profil(kontoId))) return { ok: false, grund: "Lege zuerst deinen Spitznamen fest (Figur gestalten)." };
    const c = await this.db.query<{ konto_id: string }>("DELETE FROM freund_code WHERE code_hash = $1 AND ablauf > $2 RETURNING konto_id", [h(norm), jetzt]);
    const von = c.rows[0]?.konto_id;
    if (!von) return { ok: false, grund: "Der Code ist ungültig oder abgelaufen." };
    if (von === kontoId) return { ok: false, grund: "Das ist dein eigener Code." };
    for (const k of [kontoId, von]) {
      const n = (await this.db.query<{ n: number }>("SELECT count(*)::int n FROM freundschaft WHERE a = $1 OR b = $1", [k])).rows[0]!.n;
      if (n >= FREUNDE_GRENZEN.maxFreunde) return { ok: false, grund: "Es sind schon zu viele Freunde (höchstens 50)." };
    }
    const [a, b] = paar(kontoId, von);
    await this.db.query("INSERT INTO freundschaft (a, b) VALUES ($1, $2) ON CONFLICT DO NOTHING", [a, b]);
    return { ok: true, spitzname: (await this.profil(von))?.spitzname ?? "Freund" };
  }

  private async zeile(kontoId: string, freundId: string) {
    const [a, b] = paar(kontoId, freundId);
    const r = await this.db.query<{ a: string; b: string; beziehung: "freunde" | "partner"; partner_anfrage: string | null; standort_a_bis: Date | null; standort_b_bis: Date | null }>(
      "SELECT a, b, beziehung, partner_anfrage, standort_a_bis, standort_b_bis FROM freundschaft WHERE a = $1 AND b = $2", [a, b]);
    return r.rows[0] ? { ...r.rows[0], ichBinA: kontoId === a } : null;
  }

  async liste(kontoId: string, jetzt: Date): Promise<FreundEintrag[]> {
    await this.aufraeumen(jetzt);
    const r = await this.db.query<{ freund: string; seit: Date; beziehung: "freunde" | "partner"; partner_anfrage: string | null; partner_seit: Date | null; ich_bis: Date | null; er_bis: Date | null; spitzname: string | null; figur: unknown; lat: number | null; lon: number | null; genauigkeit: number | null; um: Date | null }>(
      `SELECT x.freund, x.seit, x.beziehung, x.partner_anfrage, x.partner_seit, x.ich_bis, x.er_bis, p.spitzname, p.figur, s.lat, s.lon, s.genauigkeit, s.um
         FROM (SELECT CASE WHEN a = $1 THEN b ELSE a END AS freund, seit, beziehung, partner_anfrage, partner_seit,
                      CASE WHEN a = $1 THEN standort_a_bis ELSE standort_b_bis END AS ich_bis,
                      CASE WHEN a = $1 THEN standort_b_bis ELSE standort_a_bis END AS er_bis
                 FROM freundschaft WHERE a = $1 OR b = $1) x
         LEFT JOIN konto_profil p ON p.konto_id = x.freund
         LEFT JOIN standort_live s ON s.konto_id = x.freund AND s.um > $2
        ORDER BY (x.beziehung = 'partner') DESC, p.spitzname`, [kontoId, new Date(jetzt.getTime() - FREUNDE_GRENZEN.positionMin * 60_000)]);
    const aktiv = (d: Date | null) => d !== null && d.getTime() > jetzt.getTime();
    const iso = (d: Date | null) => (d === null ? null : d.getTime() >= DAUERHAFT.getTime() ? "dauerhaft" : d.toISOString());
    return r.rows.map((z) => ({
      id: z.freund, spitzname: z.spitzname ?? "Freund", figur: z.figur ?? null, seit: z.seit.toISOString(), beziehung: z.beziehung,
      partnerSeit: z.beziehung === "partner" && z.partner_seit ? z.partner_seit.toISOString() : null,
      partnerAnfrage: z.partner_anfrage === null ? null : z.partner_anfrage === kontoId ? "ich" : "freund",
      ichTeileBis: aktiv(z.ich_bis) ? iso(z.ich_bis) : null, freundTeiltBis: aktiv(z.er_bis) ? iso(z.er_bis) : null,
      standort: aktiv(z.ich_bis) && aktiv(z.er_bis) && z.lat !== null && z.lon !== null && z.um
        ? { lat: z.lat, lon: z.lon, genauigkeitM: z.genauigkeit ?? 50, um: z.um.toISOString() } : null,
    }));
  }

  /** Partner vorschlagen oder bestätigen. */
  async partner(kontoId: string, freundId: string): Promise<"vorgeschlagen" | "partner" | "nicht_befreundet" | "schon_vergeben"> {
    const z = await this.zeile(kontoId, freundId);
    if (!z) return "nicht_befreundet";
    if (z.beziehung === "partner") return "partner";
    const vergeben = await this.db.query("SELECT 1 FROM freundschaft WHERE beziehung = 'partner' AND (a = ANY($1) OR b = ANY($1))", [[kontoId, freundId]]);
    if (vergeben.rowCount) return "schon_vergeben";
    const [a, b] = paar(kontoId, freundId);
    if (z.partner_anfrage === freundId) {
      await this.db.query("UPDATE freundschaft SET beziehung = 'partner', partner_anfrage = NULL, partner_seit = now() WHERE a = $1 AND b = $2", [a, b]);
      return "partner";
    }
    await this.db.query("UPDATE freundschaft SET partner_anfrage = $3 WHERE a = $1 AND b = $2", [a, b, kontoId]);
    return "vorgeschlagen";
  }
  /** Partnerschaft beenden oder Vorschlag zurückziehen/ablehnen – jede Seite allein. */
  async partnerBeenden(kontoId: string, freundId: string): Promise<boolean> {
    const [a, b] = paar(kontoId, freundId);
    return Boolean((await this.db.query("UPDATE freundschaft SET beziehung = 'freunde', partner_anfrage = NULL, partner_seit = NULL WHERE a = $1 AND b = $2", [a, b])).rowCount);
  }
  async entfernen(kontoId: string, freundId: string, jetzt: Date): Promise<boolean> {
    const [a, b] = paar(kontoId, freundId);
    const r = await this.db.query("DELETE FROM freundschaft WHERE a = $1 AND b = $2", [a, b]);
    await this.db.query("DELETE FROM fahrt_geteilt WHERE (von = $1 AND an = $2) OR (von = $2 AND an = $1)", [kontoId, freundId]);
    await this.aufraeumen(jetzt);
    return Boolean(r.rowCount);
  }

  /** Eigene Freigabe für einen Freund: bis (Zeitpunkt), "dauerhaft" oder null (aus). */
  async standortFreigabe(kontoId: string, freundId: string, bis: Date | "dauerhaft" | null, jetzt: Date): Promise<boolean> {
    const z = await this.zeile(kontoId, freundId);
    if (!z) return false;
    const [a, b] = paar(kontoId, freundId);
    const wert = bis === "dauerhaft" ? DAUERHAFT : bis;
    await this.db.query(`UPDATE freundschaft SET ${z.ichBinA ? "standort_a_bis" : "standort_b_bis"} = $3 WHERE a = $1 AND b = $2`, [a, b, wert]);
    await this.aufraeumen(jetzt);
    return true;
  }

  /** Teilt dieses Konto gerade beidseitig mit mindestens einem Freund? Nur dann wird eine Position angenommen. */
  async teiltBeidseitig(kontoId: string, jetzt: Date): Promise<boolean> {
    const r = await this.db.query(
      "SELECT 1 FROM freundschaft WHERE (a = $1 OR b = $1) AND standort_a_bis > $2 AND standort_b_bis > $2 LIMIT 1", [kontoId, jetzt]);
    return Boolean(r.rowCount);
  }
  async standortMelden(kontoId: string, p: { lat: number; lon: number; genauigkeitM: number }, jetzt: Date): Promise<boolean> {
    if (!(await this.teiltBeidseitig(kontoId, jetzt))) { await this.db.query("DELETE FROM standort_live WHERE konto_id = $1", [kontoId]); return false; }
    await this.db.query(
      `INSERT INTO standort_live (konto_id, lat, lon, genauigkeit, um) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (konto_id) DO UPDATE SET lat = EXCLUDED.lat, lon = EXCLUDED.lon, genauigkeit = EXCLUDED.genauigkeit, um = EXCLUDED.um`,
      [kontoId, p.lat, p.lon, Math.round(p.genauigkeitM), jetzt]);
    return true;
  }
  async standortLoeschen(kontoId: string): Promise<void> { await this.db.query("DELETE FROM standort_live WHERE konto_id = $1", [kontoId]); }

  async fahrtTeilen(kontoId: string, freundId: string, reise: unknown, ende: Date, jetzt: Date): Promise<string | "nicht_befreundet" | "zu_viele"> {
    if (!(await this.zeile(kontoId, freundId))) return "nicht_befreundet";
    const n = (await this.db.query<{ n: number }>("SELECT count(*)::int n FROM fahrt_geteilt WHERE von = $1 AND ende > $2", [kontoId, jetzt])).rows[0]!.n;
    if (n >= FREUNDE_GRENZEN.maxOffeneFahrten) return "zu_viele";
    const id = randomUUID();
    await this.db.query("INSERT INTO fahrt_geteilt (id, von, an, reise, ende, push_status) VALUES ($1, $2, $3, $4, $5, 'offen')", [id, kontoId, freundId, JSON.stringify(reise), ende]);
    return id;
  }
  /**
   * Geteilte Fahrten: an mich (Einladungen) und von mir (ausgehend), bis 1 h nach Ende.
   * freundAktiv = der andere begleitet die Fahrt gerade (gesetzt beim Start, gelöscht beim Stopp, endet mit der Fahrt).
   */
  async geteilteFahrten(kontoId: string, jetzt: Date): Promise<{ id: string; richtung: "an_mich" | "von_mir"; von: string; freund: string; spitzname: string; reise: unknown; ende: string; angenommen: boolean; freundAktiv: boolean }[]> {
    const r = await this.db.query<{ id: string; von: string; an: string; spitzname: string | null; reise: unknown; ende: Date; angenommen: boolean; aktiv: boolean }>(
      `SELECT g.id, g.von, g.an, p.spitzname, g.reise, g.ende, g.angenommen,
              COALESCE(CASE WHEN g.an = $1 THEN g.von_aktiv_bis ELSE g.an_aktiv_bis END > $3, false) AS aktiv
         FROM fahrt_geteilt g
         JOIN freundschaft f ON (f.a = LEAST(g.von, g.an) AND f.b = GREATEST(g.von, g.an))
         LEFT JOIN konto_profil p ON p.konto_id = CASE WHEN g.an = $1 THEN g.von ELSE g.an END
        WHERE (g.an = $1 OR g.von = $1) AND g.ende > $2 ORDER BY g.ende`, [kontoId, new Date(jetzt.getTime() - 3_600_000), jetzt]);
    return r.rows.map((z) => {
      const anMich = z.an === kontoId;
      return { id: z.id, richtung: anMich ? "an_mich" : "von_mir", von: z.von, freund: anMich ? z.von : z.an, spitzname: z.spitzname ?? "Freund", reise: z.reise,
        ende: z.ende.toISOString(), angenommen: z.angenommen, freundAktiv: z.aktiv };
    });
  }
  /** Mitteilungen für Einladungen auf diesem Gerät an (je Konto höchstens 10 Geräte, älteste fallen weg). */
  async pushSetzen(kontoId: string, abo: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<void> {
    await this.db.query(
      `INSERT INTO konto_push (endpoint, konto_id, p256dh, auth) VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO UPDATE SET konto_id = EXCLUDED.konto_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, erstellt = now()`,
      [abo.endpoint, kontoId, abo.keys.p256dh, abo.keys.auth]);
    await this.db.query(
      `DELETE FROM konto_push WHERE konto_id = $1 AND endpoint NOT IN (SELECT endpoint FROM konto_push WHERE konto_id = $1 ORDER BY erstellt DESC LIMIT 10)`, [kontoId]);
  }
  async pushLoeschen(kontoId: string, endpoint: string): Promise<void> {
    await this.db.query("DELETE FROM konto_push WHERE konto_id = $1 AND endpoint = $2", [kontoId, endpoint]);
  }
  /** Ich begleite diese geteilte Fahrt gerade (bis Fahrtende) bzw. nicht mehr. Nur Beteiligte; Eingeladene erst nach Annahme. */
  async fahrtAktiv(kontoId: string, id: string, aktiv: boolean): Promise<boolean> {
    const r = await this.db.query(
      `UPDATE fahrt_geteilt SET
         von_aktiv_bis = CASE WHEN von = $2 THEN (CASE WHEN $3 THEN ende ELSE NULL END) ELSE von_aktiv_bis END,
         an_aktiv_bis  = CASE WHEN an = $2 THEN (CASE WHEN $3 THEN ende ELSE NULL END) ELSE an_aktiv_bis END
        WHERE id = $1 AND (von = $2 OR (an = $2 AND angenommen))`, [id, kontoId, aktiv]);
    return Boolean(r.rowCount);
  }
  async fahrtAntwort(kontoId: string, id: string, annehmen: boolean): Promise<boolean> {
    const r = annehmen
      ? await this.db.query("UPDATE fahrt_geteilt SET angenommen = true WHERE id = $1 AND an = $2", [id, kontoId])
      : await this.db.query("DELETE FROM fahrt_geteilt WHERE id = $1 AND an = $2", [id, kontoId]);
    return Boolean(r.rowCount);
  }

  /** IDs aller Freunde (für Kommentare an Meldungen). */
  async freundIds(kontoId: string): Promise<string[]> {
    const r = await this.db.query<{ f: string }>("SELECT CASE WHEN a = $1 THEN b ELSE a END AS f FROM freundschaft WHERE a = $1 OR b = $1", [kontoId]);
    return r.rows.map((z) => z.f);
  }

  /**
   * Gemeinsam gefahren: Fahrt mit per GPS erkanntem Einstieg melden; zurück kommen Freunde, die dieselbe Fahrt
   * in den letzten 12 Stunden gemeldet haben (auch frühere Meldungen werden so nachträglich gefunden).
   */
  async gemeinsamMelden(kontoId: string, fahrtId: string | null): Promise<{ freund: string; spitzname: string; partner: boolean; fahrtId: string }[]> {
    if (fahrtId) await this.db.query("INSERT INTO gemeinsam_fahrt (konto_id, fahrt_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [kontoId, fahrtId]);
    const r = await this.db.query<{ freund: string; spitzname: string | null; beziehung: string; fahrt_id: string }>(
      `SELECT o.konto_id AS freund, p.spitzname, f.beziehung, ich.fahrt_id
         FROM gemeinsam_fahrt ich
         JOIN gemeinsam_fahrt o ON o.fahrt_id = ich.fahrt_id AND o.konto_id <> ich.konto_id AND o.um > now() - interval '12 hours'
         JOIN freundschaft f ON (f.a = ich.konto_id AND f.b = o.konto_id) OR (f.b = ich.konto_id AND f.a = o.konto_id)
         LEFT JOIN konto_profil p ON p.konto_id = o.konto_id
        WHERE ich.konto_id = $1 AND ich.um > now() - interval '12 hours'`, [kontoId]);
    return r.rows.map((z) => ({ freund: z.freund, spitzname: z.spitzname ?? "Freund", partner: z.beziehung === "partner", fahrtId: z.fahrt_id }));
  }

  /**
   * Kiez eines Freundes nur lesend ansehen: nur bei bestehender Freundschaft und nur, wenn der Freund ihn
   * geöffnet hat (und er nicht gesperrt ist). Ohne Koordinaten – der Haltname steht ohnehin am geöffneten Kiez.
   */
  async kiezVonFreund(kontoId: string, freundId: string): Promise<{ haltName: string; spitzname: string; figur: unknown; teile: string[] } | "nicht_befreundet" | "kein_kiez"> {
    const f = await this.db.query("SELECT 1 FROM freundschaft WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1)", [kontoId, freundId]);
    if (!f.rowCount) return "nicht_befreundet";
    const r = await this.db.query<{ halt_name: string; spitzname: string; figur: unknown; teile: string[] }>(
      "SELECT halt_name, spitzname, figur, teile FROM kiez_oeffentlich WHERE konto_id = $1 AND NOT gesperrt ORDER BY aktualisiert DESC LIMIT 1", [freundId]);
    const z = r.rows[0];
    return z ? { haltName: z.halt_name, spitzname: z.spitzname, figur: z.figur, teile: z.teile } : "kein_kiez";
  }

  /** Abgelaufenes löschen: Codes, alte Positionen, Positionen ohne beidseitige Freigabe, alte geteilte Fahrten. */
  async aufraeumen(jetzt: Date): Promise<void> {
    await this.db.query("DELETE FROM gemeinsam_fahrt WHERE um < now() - interval '2 days'");
    await this.db.query("DELETE FROM freund_code WHERE ablauf < $1", [jetzt]);
    await this.db.query("UPDATE freundschaft SET standort_a_bis = NULL WHERE standort_a_bis <= $1", [jetzt]);
    await this.db.query("UPDATE freundschaft SET standort_b_bis = NULL WHERE standort_b_bis <= $1", [jetzt]);
    await this.db.query(
      `DELETE FROM standort_live s WHERE s.um < $2 OR NOT EXISTS (
         SELECT 1 FROM freundschaft f WHERE (f.a = s.konto_id OR f.b = s.konto_id) AND f.standort_a_bis > $1 AND f.standort_b_bis > $1)`,
      [jetzt, new Date(jetzt.getTime() - FREUNDE_GRENZEN.positionMin * 60_000)]);
    await this.db.query("DELETE FROM fahrt_geteilt WHERE ende < $1", [new Date(jetzt.getTime() - 86_400_000)]);
  }
}
