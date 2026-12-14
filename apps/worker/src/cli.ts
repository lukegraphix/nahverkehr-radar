#!/usr/bin/env -S npx tsx
/**
 * Worker-Kommandos (gleiche Codebasis wie die API).
 *
 *   radar-worker migrieren
 *   radar-worker halte-import <stand> <gtfs.zip> --profil <gtfs-profil.json> [--quelle "gtfs.de de_full"] [--lizenz "CC BY 4.0"]
 *   radar-worker bahnsteige-import <stand> <bahnsteige.geojsonseq>
 *   radar-worker ueberwege-import <ueberwege.geojsonseq>
 *   radar-worker umgebung-import <umgebung.geojsonseq>
 *   radar-worker aktivieren <stand>
 *   radar-worker aufraeumen
 *   radar-worker wecker            (Dauerbetrieb: Losgeh-Erinnerungen versenden)
 *   radar-worker vapid-schluessel  (einmalig: Schlüsselpaar für .env erzeugen)
 *   radar-worker einladung [--email a@b.de] [--rolle admin|moderator|nutzer|betreiber] [--betreiber "LVB"] [--tage 14] [--nutzungen 1]
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { migrieren, pool } from "./db.ts";
import { rollenAusUmgebung, rollenEinrichten } from "./rollen.ts";
import { aktivieren, aufraeumen, halteImportieren } from "./halte-import.ts";
import { bahnsteigeImportieren } from "./bahnsteige.ts";
import { aufraeumen as wachenAufraeumen, einladungenVersenden, faelligeVersenden, liveVersenden, prognosenAktualisieren, type PushSender } from "./wecker.ts";
import * as webpush from "web-push";
import { Konten } from "../../api/src/konten.ts";
import { ueberwegeImportieren } from "./ueberwege.ts";
import { umgebungImportieren } from "./umgebung.ts";
import { KontoFahrten } from "../../api/src/kontofahrten.ts";
import { KiezBesuche } from "../../api/src/kiezbesuch.ts";
import { Meldungen } from "../../api/src/meldungen.ts";

/** Offizielle Prognose aus dem eigenen Router (nur Echtzeitwerte, keine Planzeiten). */
async function routerPrognose(fahrtId: string, haltId: string): Promise<string | null> {
  const basis = process.env.ROUTER_BASE_URL;
  if (!basis) return null;
  const r = await fetch(new URL(`/api/v6/trip?tripId=${encodeURIComponent(fahrtId)}`, basis), { signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const d = (await r.json()) as { legs?: { realTime?: boolean; from: { stopId?: string; parentId?: string; departure?: string }; intermediateStops?: { stopId?: string; parentId?: string; departure?: string }[] }[] };
  const leg = d.legs?.[0];
  if (!leg?.realTime) return null;
  const halt = [leg.from, ...(leg.intermediateStops ?? [])].find((h) => h.stopId === haltId || h.parentId === haltId);
  return halt?.departure ?? null;
}

/**
 * Prognose aus der Bahnhofstafel der eigenen API (DB-Prognose über die eigene DBF-Instanz), wenn der Router keine
 * Echtzeit hat. Intern im Container-Netz; nur Abfahrten mit Quelle dbf zählen.
 */
async function tafelPrognose(fahrtId: string, haltId: string): Promise<string | null> {
  const basis = process.env.API_BASE_URL;
  if (!basis) return null;
  const r = await fetch(new URL(`/api/board?halt=${encodeURIComponent(haltId)}&minuten=120`, basis), { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const d = (await r.json()) as { ereignisse?: { fahrtId: string; art: string; zeit: { erwartet: string | null; quelle: string } }[] };
  const e = d.ereignisse?.find((x) => x.fahrtId === fahrtId && x.art === "abfahrt" && x.zeit.quelle === "dbf" && x.zeit.erwartet);
  return e?.zeit.erwartet ?? null;
}
const prognose = async (fahrtId: string, haltId: string) => (await routerPrognose(fahrtId, haltId).catch(() => null)) ?? tafelPrognose(fahrtId, haltId);

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { profil: { type: "string" }, quelle: { type: "string" }, lizenz: { type: "string" }, email: { type: "string" }, rolle: { type: "string" }, betreiber: { type: "string" }, tage: { type: "string" }, nutzungen: { type: "string" } },
  });
  const [cmd, ...args] = positionals;
  const db = pool();
  try {
    switch (cmd) {
      case "migrieren": {
        const neu = await migrieren(db);
        console.log(neu.length ? `angewendet: ${neu.join(", ")}` : "Schema aktuell");
        // getrennte Laufzeitrollen (nur wenn DB_*_USER/DB_*_PASSWORD gesetzt sind)
        const eigentuemer = (await db.query<{ u: string }>("SELECT current_user AS u")).rows[0]!.u;
        const rollen = await rollenEinrichten(db, rollenAusUmgebung(process.env, eigentuemer));
        console.log(rollen.length ? `Rollen: ${rollen.join(", ")}` : "Rollen: nicht getrennt (DB_*_USER nicht gesetzt)");
        break;
      }
      case "halte-import": {
        const [name, zip] = args;
        if (!name || !zip || !values.profil) throw new Error("Aufruf: halte-import <stand> <gtfs.zip> --profil <json>");
        const profil = JSON.parse(await readFile(values.profil, "utf8")) as { gueltig_von: string; gueltig_bis: string };
        await migrieren(db);
        const e = await halteImportieren(db, zip, {
          name,
          feedQuelle: values.quelle ?? "gtfs.de de_full",
          feedLizenz: values.lizenz ?? "CC BY 4.0",
          gueltigVon: profil.gueltig_von,
          gueltigBis: profil.gueltig_bis,
        });
        console.log(JSON.stringify({ stand: name, ...e }));
        break;
      }
      case "bahnsteige-import": {
        const [name, datei] = args;
        if (!name || !datei) throw new Error("Aufruf: bahnsteige-import <stand> <bahnsteige.geojsonseq>");
        await migrieren(db);
        const t0 = performance.now();
        const e = await bahnsteigeImportieren(db, name, datei);
        console.log(JSON.stringify({ stand: name, ...e, sekunden: Math.round((performance.now() - t0) / 1000) }));
        break;
      }
      case "umgebung-import": {
        if (!args[0]) throw new Error("Aufruf: umgebung-import <umgebung.geojsonseq>");
        await migrieren(db);
        const t = Date.now();
        const e = await umgebungImportieren(db, args[0]);
        console.log(JSON.stringify({ ...e, sekunden: Math.round((Date.now() - t) / 1000) }));
        break;
      }
      case "ueberwege-import": {
        if (!args[0]) throw new Error("Aufruf: ueberwege-import <ueberwege.geojsonseq>");
        await migrieren(db);
        const t0 = performance.now();
        const e = await ueberwegeImportieren(db, args[0]);
        console.log(JSON.stringify({ ...e, sekunden: Math.round((performance.now() - t0) / 1000) }));
        break;
      }
      case "aktivieren": {
        if (!args[0]) throw new Error("Aufruf: aktivieren <stand>");
        await aktivieren(db, args[0]);
        console.log(`Haltestellenindex aktiv: ${args[0]}`);
        break;
      }
      case "einladung": {
        await migrieren(db);
        const rolle = (values.rolle ?? "nutzer") as "nutzer" | "moderator" | "admin" | "betreiber";
        if (!["nutzer", "moderator", "admin", "betreiber"].includes(rolle)) throw new Error("--rolle nutzer|moderator|admin|betreiber");
        if (rolle === "betreiber" && !values.betreiber) throw new Error("--betreiber \"Name des Verkehrsunternehmens\" angeben");
        const code = await new Konten(db).einladungErstellen({ email: values.email ?? null, rolle, tage: Number(values.tage ?? 14), maxNutzungen: Number(values.nutzungen ?? 1), betreiberName: values.betreiber ?? null });
        const origin = process.env.APP_ORIGIN;
        console.log(`Einladung (${rolle}${values.email ? `, nur für ${values.email}` : ""}): ${code}`);
        if (origin) console.log(`Link: ${origin}/?einladung=${code}`);
        return;
      }
      case "vapid-schluessel": {
        const k = webpush.generateVAPIDKeys();
        console.log(`VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}`);
        return;
      }
      case "wecker": {
        const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY, subj = process.env.VAPID_SUBJECT;
        if (!pub || !priv || !subj) throw new Error("VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY und VAPID_SUBJECT setzen");
        webpush.setVapidDetails(subj, pub, priv);
        const senden: PushSender = async (abo, nutzlast, ttl) => {
          const r = await webpush.sendNotification(abo, nutzlast, { TTL: ttl, urgency: "high", timeout: 10_000 });
          return { status: r.statusCode };
        };
        await migrieren(db);
        console.log("Wecker läuft (alle 15 s)");
        let runde = 0;
        let stop = false;
        for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { stop = true; });
        while (!stop) {
          const jetzt = new Date();
          try {
            if (runde % 4 === 0) await prognosenAktualisieren(db, prognose, jetzt);
            const e = await faelligeVersenden(db, senden, jetzt);
            const l = await liveVersenden(db, senden, jetzt);
            const ei = await einladungenVersenden(db, senden, jetzt);
            if (e.versendet || e.fehlgeschlagen || e.verpasst || l.versendet || l.entfallen || ei.versendet || ei.fehlgeschlagen) console.log(JSON.stringify({ zeit: jetzt.toISOString(), ...e, live: l, einladungen: ei }));
            if (runde % 240 === 0) { await wachenAufraeumen(db, jetzt); await new Konten(db).aufraeumen(); await new Meldungen(db).aufraeumen(); await new KontoFahrten(db).aufraeumen(); await new KiezBesuche(db).aufraeumen(); }
          } catch (err) {
            console.error("Wecker-Fehler:", (err as Error).message);
          }
          runde++;
          await new Promise((r) => setTimeout(r, 15_000));
        }
        break;
      }
      case "aufraeumen":
        console.log(`entfernte Stände: ${await aufraeumen(db)}`);
        break;
      default:
        throw new Error(`unbekanntes Kommando: ${cmd ?? "(leer)"}`);
    }
  } finally {
    await db.end();
  }
}

main().catch((e: unknown) => {
  console.error((e as Error).message);
  process.exit(1);
});
