import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type pg from "pg";
import { from as copyFrom } from "pg-copy-streams";
import type { Verkehrsmittel } from "@radar/contracts";
import { gtfsZeilen, verkehrsmittelJeHalt } from "./gtfs.ts";

export interface SnapshotMeta {
  name: string;
  feedQuelle: string;
  feedLizenz: string;
  gueltigVon: string; // JJJJ-MM-TT
  gueltigBis: string;
  routerPrefix?: string;
}

export interface ImportErgebnis { halte: number; mitVerkehrsmittel: number; sekunden: number; hash: string }

async function sha256(pfad: string): Promise<string> {
  const h = createHash("sha256");
  await pipeline(createReadStream(pfad), h);
  return h.digest("hex");
}

function tsvFeld(v: string | null): string {
  if (v === null || v === "") return "\\N";
  return v.replace(/\\/g, "\\\\").replace(/\t/g, " ").replace(/\n/g, " ").replace(/\r/g, "");
}

/**
 * Importiert die Halte eines GTFS-Feeds als neuen Datenstand (Status "importiert").
 * Aktiviert wird getrennt, gemeinsam mit dem Router (aktivieren).
 */
export async function halteImportieren(db: pg.Pool, zipPfad: string, meta: SnapshotMeta, log = console.log): Promise<ImportErgebnis> {
  const t0 = performance.now();
  const hash = await sha256(zipPfad);
  log(`Verkehrsmittel je Halt aus stop_times ermitteln …`);
  const vm = await verkehrsmittelJeHalt(zipPfad, (n) => log(`  ${(n / 1e6).toFixed(0)} Mio. Halteereignisse`));

  // Stationen erben die Verkehrsmittel ihrer Steige.
  const zeilen: { id: string; parent: string | null; typ: number; name: string; steig: string | null; lat: number; lon: number }[] = [];
  for await (const s of gtfsZeilen(zipPfad, "stops.txt")) {
    const lat = Number(s.stop_lat), lon = Number(s.stop_lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    zeilen.push({ id: s.stop_id!, parent: s.parent_station || null, typ: Number(s.location_type || 0), name: s.stop_name ?? "", steig: s.platform_code || null, lat, lon });
  }
  const stationVm = new Map<string, Set<Verkehrsmittel>>();
  for (const z of zeilen) {
    if (!z.parent) continue;
    const kind = vm.get(z.id);
    if (!kind) continue;
    const ziel = stationVm.get(z.parent) ?? new Set();
    kind.forEach((v) => ziel.add(v));
    stationVm.set(z.parent, ziel);
  }

  const c = await db.connect();
  let mitVm = 0;
  try {
    await c.query("BEGIN");
    await c.query("DELETE FROM snapshot WHERE name = $1 AND status IN ('importiert', 'verworfen')", [meta.name]);
    await c.query(
      `INSERT INTO snapshot (name, feed_quelle, feed_lizenz, feed_hash, gueltig_von, gueltig_bis, router_prefix, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'importiert')`,
      [meta.name, meta.feedQuelle, meta.feedLizenz, hash, meta.gueltigVon, meta.gueltigBis, meta.routerPrefix ?? "de_"],
    );
    const copy = c.query(copyFrom("COPY stop (snapshot, stop_id, parent_id, location_type, name, steig, geom, modi) FROM STDIN"));
    const quelle = Readable.from((function* () {
      for (const z of zeilen) {
        const v = [...(z.typ === 1 ? stationVm.get(z.id) : vm.get(z.id)) ?? []];
        if (v.length) mitVm++;
        const modi = `{${v.join(",")}}`;
        yield [meta.name, z.id, z.parent, String(z.typ), z.name, z.steig, `SRID=4326;POINT(${z.lon} ${z.lat})`, modi].map(tsvFeld).join("\t") + "\n";
      }
    })());
    await pipeline(quelle, copy);
    await c.query("ANALYZE stop");
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
  return { halte: zeilen.length, mitVerkehrsmittel: mitVm, sekunden: Math.round((performance.now() - t0) / 1000), hash };
}

/** Schaltet den Haltestellenindex auf einen Stand um; der bisher aktive wird "vorher", ältere "verworfen". */
export async function aktivieren(db: pg.Pool, name: string): Promise<void> {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const s = await c.query("SELECT status FROM snapshot WHERE name = $1 FOR UPDATE", [name]);
    if (!s.rowCount) throw new Error(`Datenstand ${name} ist nicht importiert`);
    await c.query("UPDATE snapshot SET status = 'verworfen' WHERE status = 'vorher' AND name <> $1", [name]);
    await c.query("UPDATE snapshot SET status = 'vorher' WHERE status = 'aktiv' AND name <> $1", [name]);
    await c.query("UPDATE snapshot SET status = 'aktiv', aktiviert_um = now() WHERE name = $1", [name]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

/** Entfernt Halte verworfener Stände (Platz), behält aktiv und vorher. */
export async function aufraeumen(db: pg.Pool): Promise<number> {
  const r = await db.query("DELETE FROM snapshot WHERE status = 'verworfen'");
  return r.rowCount ?? 0;
}
