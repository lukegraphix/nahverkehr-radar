/**
 * Versand der Losgeh-Erinnerungen.
 * - genau einmal je Erinnerung (Versandschlüssel UNIQUE, Zeilensperre mit SKIP LOCKED)
 * - offizielle Prognosen (Router-Echtzeit) passen die Zeit an; ohne Prognose gilt der Plan
 * - abgelaufene/ungültige Push-Abos werden gelöscht; Daten spätestens 24 h nach Reiseende entfernt
 * - Sperrbildschirmtext neutral (docs/architektur.md): keine Linie, kein Halt, kein Ziel
 */
import type pg from "pg";
import { alarmAnpassen, losgehzeit } from "@radar/contracts";

export interface PushAbo { endpoint: string; keys: { p256dh: string; auth: string } }
export type PushSender = (abo: PushAbo, nutzlast: string, ttlSek: number) => Promise<{ status: number }>;
/** Offizielle Prognose der Abfahrt am Einstiegshalt (ISO) oder null, wenn keine vorliegt. */
export type Prognose = (fahrtId: string, haltId: string) => Promise<string | null>;

interface Faellig {
  id: string; abo_endpoint: string | null; abo_p256dh: string | null; abo_auth: string | null;
  abfahrt_geplant: Date; abfahrt_erwartet: Date | null; alarm_um: Date;
}

export const NEUTRALER_TEXT = { titel: "Nahverkehr-Radar", text: "Zeit zum Losgehen." };

export async function prognosenAktualisieren(db: pg.Pool, prognose: Prognose, jetzt: Date, vorlaufMin = 45): Promise<number> {
  const r = await db.query<{ id: string; fahrt_id: string; halt_id: string; abfahrt_geplant: Date; abfahrt_erwartet: Date | null;
    geh_min: number; zugang_min: number; reserve_min: number; alarm_um: Date }>(
    `SELECT id, fahrt_id, halt_id, abfahrt_geplant, abfahrt_erwartet, geh_min, zugang_min, reserve_min, alarm_um
       FROM wache WHERE status = 'geplant' AND alarm_um <= $1::timestamptz + make_interval(mins => $2)`, [jetzt, vorlaufMin]);
  let geaendert = 0;
  for (const w of r.rows) {
    let erwartet: string | null;
    try { erwartet = await prognose(w.fahrt_id, w.halt_id); } catch { continue; }
    if (!erwartet || Date.parse(erwartet) === (w.abfahrt_erwartet ?? w.abfahrt_geplant).getTime()) continue;
    const neu = losgehzeit({ abfahrt: erwartet, gehMin: w.geh_min, zugangMin: w.zugang_min, reserveMin: w.reserve_min });
    const alarm = alarmAnpassen(w.alarm_um, neu, true); // Router-Echtzeit ist eine offizielle Quelle
    await db.query("UPDATE wache SET abfahrt_erwartet = $2, prognose_quelle = 'echtzeit', alarm_um = $3, geaendert_um = now() WHERE id = $1 AND status = 'geplant'",
      [w.id, erwartet, alarm]);
    geaendert++;
  }
  return geaendert;
}

export async function faelligeVersenden(db: pg.Pool, senden: PushSender, jetzt: Date): Promise<{ versendet: number; fehlgeschlagen: number; verpasst: number }> {
  const erg = { versendet: 0, fehlgeschlagen: 0, verpasst: 0 };
  for (;;) {
    const c = await db.connect();
    let w: Faellig | undefined;
    try {
      await c.query("BEGIN");
      w = (await c.query<Faellig>(
        `SELECT id, abo_endpoint, abo_p256dh, abo_auth, abfahrt_geplant, abfahrt_erwartet, alarm_um FROM wache
          WHERE status = 'geplant' AND alarm_um <= $1 ORDER BY alarm_um LIMIT 1 FOR UPDATE SKIP LOCKED`, [jetzt])).rows[0];
      if (!w) { await c.query("COMMIT"); break; }
      const abfahrt = w.abfahrt_erwartet ?? w.abfahrt_geplant;
      if (abfahrt.getTime() < jetzt.getTime()) {
        // Abfahrt schon vorbei (z. B. Worker lag still): nicht mehr wecken, Zustand sichtbar machen
        await c.query("UPDATE wache SET status = 'verpasst', fehler = 'Abfahrt bereits vorbei', geaendert_um = now() WHERE id = $1", [w.id]);
        await c.query("COMMIT");
        erg.verpasst++;
        continue;
      }
      const schluessel = `${w.id}@${w.alarm_um.toISOString()}`;
      await c.query("UPDATE wache SET versand_schluessel = $2 WHERE id = $1", [w.id, schluessel]);
      let status = "versendet", fehler: string | null = null, aboLoeschen = false;
      if (!w.abo_endpoint || !w.abo_p256dh || !w.abo_auth) {
        status = "fehlgeschlagen"; fehler = "kein Push-Abo";
      } else {
        try {
          const ttl = Math.max(60, Math.round((abfahrt.getTime() - jetzt.getTime()) / 1000));
          const r = await senden({ endpoint: w.abo_endpoint, keys: { p256dh: w.abo_p256dh, auth: w.abo_auth } },
            JSON.stringify({ ...NEUTRALER_TEXT, url: "/?begleitung=1", tag: `wache-${w.id}` }), ttl);
          if (r.status === 404 || r.status === 410) { status = "fehlgeschlagen"; fehler = "Push-Abo abgelaufen"; aboLoeschen = true; }
          else if (r.status >= 400) { status = "fehlgeschlagen"; fehler = `Push-Dienst antwortet ${r.status}`; }
        } catch (e) {
          const sc = (e as { statusCode?: number }).statusCode;
          status = "fehlgeschlagen";
          fehler = sc === 404 || sc === 410 ? "Push-Abo abgelaufen" : `Versand fehlgeschlagen${sc ? ` (${sc})` : ""}`;
          aboLoeschen = sc === 404 || sc === 410;
        }
      }
      await c.query(
        `UPDATE wache SET status = $2, versendet_um = CASE WHEN $2 = 'versendet' THEN now() ELSE NULL END, fehler = $3,
           abo_endpoint = CASE WHEN $4 THEN NULL ELSE abo_endpoint END, abo_p256dh = CASE WHEN $4 THEN NULL ELSE abo_p256dh END,
           abo_auth = CASE WHEN $4 THEN NULL ELSE abo_auth END, geaendert_um = now() WHERE id = $1`, [w.id, status, fehler, aboLoeschen]);
      await c.query("COMMIT");
      if (status === "versendet") erg.versendet++; else erg.fehlgeschlagen++;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
  return erg;
}

/** Löscht Erinnerungen samt Push-Ziel spätestens 24 h nach Reiseende (Datenmodell: Fahrtalarm Ende der Reise + max. 24 h). */
export async function aufraeumen(db: pg.Pool, jetzt: Date): Promise<number> {
  const r = await db.query("DELETE FROM wache WHERE loeschen_nach < $1", [jetzt]);
  // Push-Ziele nach der Reise nicht länger als nötig aufbewahren (Live-Updates brauchen sie bis Reiseende)
  await db.query("UPDATE wache SET abo_endpoint = NULL, abo_p256dh = NULL, abo_auth = NULL WHERE abo_endpoint IS NOT NULL AND reise_ende < $1::timestamptz - interval '30 minutes'", [jetzt]);
  return r.rowCount ?? 0;
}

/**
 * Live-Updates versenden (Opt-in): gleiches tag je Reise, damit jede Mitteilung die vorige ersetzt.
 * Schritte, deren Zeit mehr als 3 min vorbei ist (Worker lag still), entfallen statt verspätet zu kommen.
 */
export async function liveVersenden(db: pg.Pool, senden: PushSender, jetzt: Date): Promise<{ versendet: number; entfallen: number }> {
  const erg = { versendet: 0, entfallen: 0 };
  for (;;) {
    const c = await db.connect();
    try {
      await c.query("BEGIN");
      const l = (await c.query<{ wache_id: string; nr: number; zeit: Date; titel: string; text: string; abo_endpoint: string | null; abo_p256dh: string | null; abo_auth: string | null; status: string; reise_ende: Date }>(
        `SELECT l.wache_id, l.nr, l.zeit, l.titel, l.text, w.abo_endpoint, w.abo_p256dh, w.abo_auth, w.status, w.reise_ende
           FROM wache_live l JOIN wache w ON w.id = l.wache_id
          WHERE l.status = 'geplant' AND l.zeit <= $1 ORDER BY l.zeit LIMIT 1 FOR UPDATE OF l SKIP LOCKED`, [jetzt])).rows[0];
      if (!l) { await c.query("COMMIT"); break; }
      const zuSpaet = jetzt.getTime() - l.zeit.getTime() > 3 * 60_000;
      if (zuSpaet || w_ohneAbo(l) || l.status === "abgebrochen") {
        await c.query("UPDATE wache_live SET status = 'entfallen' WHERE wache_id = $1 AND nr = $2", [l.wache_id, l.nr]);
        await c.query("COMMIT");
        erg.entfallen++;
        continue;
      }
      let status = "versendet";
      try {
        const ttl = Math.max(60, Math.round((l.reise_ende.getTime() - jetzt.getTime()) / 1000) + 600);
        const r = await senden({ endpoint: l.abo_endpoint!, keys: { p256dh: l.abo_p256dh!, auth: l.abo_auth! } },
          JSON.stringify({ titel: l.titel, text: l.text, url: "/?begleitung=1", tag: `live-${l.wache_id}`, leise: true }), ttl);
        if (r.status >= 400) status = "fehlgeschlagen";
      } catch {
        status = "fehlgeschlagen";
      }
      await c.query("UPDATE wache_live SET status = $3, versendet_um = CASE WHEN $3 = 'versendet' THEN now() END WHERE wache_id = $1 AND nr = $2", [l.wache_id, l.nr, status]);
      await c.query("COMMIT");
      if (status === "versendet") erg.versendet++;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
  return erg;
}

function w_ohneAbo(l: { abo_endpoint: string | null; abo_p256dh: string | null; abo_auth: string | null }) {
  return !l.abo_endpoint || !l.abo_p256dh || !l.abo_auth;
}

/** neutraler Sperrbildschirmtext für Einladungen – kein Name, keine Linie, kein Ziel. */
export const EINLADUNG_TEXT = { titel: "Nahverkehr-Radar", text: "Du hast eine Einladung zu einer gemeinsamen Fahrt." };

/**
 * Einladungen zu gemeinsamen Fahrten als Mitteilung (eigene Einwilligung je Gerät über konto_push).
 * Genau einmal je Einladung (Zeilensperre, Status), an alle eingetragenen Geräte des Eingeladenen; abgelaufene
 * Abos (404/410) werden gelöscht. Ohne Abo bleibt es bei der Anzeige in der App ('kein_abo').
 */
export async function einladungenVersenden(db: pg.Pool, senden: PushSender, jetzt: Date): Promise<{ versendet: number; ohneAbo: number; fehlgeschlagen: number }> {
  const erg = { versendet: 0, ohneAbo: 0, fehlgeschlagen: 0 };
  for (;;) {
    const c = await db.connect();
    try {
      await c.query("BEGIN");
      const g = (await c.query<{ id: string; an: string; ende: Date; angenommen: boolean }>(
        `SELECT id, an, ende, angenommen FROM fahrt_geteilt WHERE push_status = 'offen' ORDER BY erstellt LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
      if (!g) { await c.query("COMMIT"); break; }
      let status: string;
      if (g.angenommen || g.ende.getTime() <= jetzt.getTime()) status = "entfallen";
      else {
        const abos = (await c.query<{ endpoint: string; p256dh: string; auth: string }>("SELECT endpoint, p256dh, auth FROM konto_push WHERE konto_id = $1", [g.an])).rows;
        if (!abos.length) status = "kein_abo";
        else {
          let ok = 0;
          const ttl = Math.max(60, Math.min(6 * 3600, Math.round((g.ende.getTime() - jetzt.getTime()) / 1000)));
          for (const a of abos) {
            let sc = 0;
            try { sc = (await senden({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify({ ...EINLADUNG_TEXT, url: "/?fahrten=einladungen", tag: `einladung-${g.id}` }), ttl)).status; }
            catch (e) { sc = (e as { statusCode?: number }).statusCode ?? 599; }
            if (sc === 404 || sc === 410) await c.query("DELETE FROM konto_push WHERE endpoint = $1", [a.endpoint]);
            else if (sc < 400) ok++;
          }
          status = ok ? "versendet" : "fehlgeschlagen";
        }
      }
      await c.query("UPDATE fahrt_geteilt SET push_status = $2 WHERE id = $1", [g.id, status]);
      await c.query("COMMIT");
      if (status === "versendet") erg.versendet++; else if (status === "kein_abo") erg.ohneAbo++; else if (status === "fehlgeschlagen") erg.fehlgeschlagen++;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
  return erg;
}
