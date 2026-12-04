#!/usr/bin/env -S npx tsx
/**
 * Worker-Kommandos (gleiche Codebasis wie die API, PLAN.md).
 *
 *   radar-worker migrieren
 *   radar-worker halte-import <stand> <gtfs.zip> --profil <gtfs-profil.json> [--quelle "gtfs.de de_full"] [--lizenz "CC BY 4.0"]
 *   radar-worker bahnsteige-import <stand> <bahnsteige.geojsonseq>
 *   radar-worker aktivieren <stand>
 *   radar-worker aufraeumen
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { migrieren, pool } from "./db.ts";
import { aktivieren, aufraeumen, halteImportieren } from "./halte-import.ts";
import { bahnsteigeImportieren } from "./bahnsteige.ts";

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { profil: { type: "string" }, quelle: { type: "string" }, lizenz: { type: "string" } },
  });
  const [cmd, ...args] = positionals;
  const db = pool();
  try {
    switch (cmd) {
      case "migrieren": {
        const neu = await migrieren(db);
        console.log(neu.length ? `angewendet: ${neu.join(", ")}` : "Schema aktuell");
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
      case "aktivieren": {
        if (!args[0]) throw new Error("Aufruf: aktivieren <stand>");
        await aktivieren(db, args[0]);
        console.log(`Haltestellenindex aktiv: ${args[0]}`);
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
