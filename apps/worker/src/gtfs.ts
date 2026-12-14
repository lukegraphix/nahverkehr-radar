import { parse } from "csv-parse";
import type { Readable } from "node:stream";
import yauzl from "yauzl";
import { verkehrsmittelAus, type Verkehrsmittel } from "@radar/contracts";

/** Liest eine Datei aus einem GTFS-ZIP zeilenweise als Objekte (gestreamt, auch für 2,6 GB stop_times). */
export async function* gtfsZeilen(zipPfad: string, datei: string): AsyncGenerator<Record<string, string>> {
  const stream = await oeffneEintrag(zipPfad, datei);
  if (!stream) return;
  const parser = stream.pipe(parse({ columns: true, bom: true, relax_quotes: true, skip_empty_lines: true }));
  for await (const zeile of parser) yield zeile as Record<string, string>;
}

export async function hatDatei(zipPfad: string, datei: string): Promise<boolean> {
  const s = await oeffneEintrag(zipPfad, datei);
  s?.destroy();
  return s !== null;
}

function oeffneEintrag(zipPfad: string, datei: string): Promise<Readable | null> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPfad, { lazyEntries: true, autoClose: false }, (err, zip) => {
      if (err || !zip) return reject(err);
      zip.on("entry", (e: yauzl.Entry) => {
        if (e.fileName !== datei) return zip.readEntry();
        zip.openReadStream(e, (err2, s) => {
          if (err2 || !s) return reject(err2);
          s.on("end", () => zip.close());
          resolve(s);
        });
      });
      zip.on("end", () => { zip.close(); resolve(null); });
      zip.on("error", reject);
      zip.readEntry();
    });
  });
}

/** GTFS route_type (Basis und erweiterte Typen) -> Router-Modus wie MOTIS ihn meldet. */
export function routerModus(routeType: number): string {
  const basis: Record<number, string> = {
    0: "TRAM", 1: "SUBWAY", 2: "REGIONAL_RAIL", 3: "BUS", 4: "FERRY", 5: "TRAM", 6: "AERIAL_LIFT",
    7: "FUNICULAR", 11: "BUS", 12: "REGIONAL_RAIL",
  };
  if (routeType in basis) return basis[routeType]!;
  const gruppe = Math.floor(routeType / 100);
  const erweitert: Record<number, string> = {
    1: "REGIONAL_RAIL", 2: "COACH", 4: "SUBWAY", 7: "BUS", 8: "BUS", 9: "TRAM", 10: "FERRY", 12: "FERRY", 13: "AERIAL_LIFT", 14: "FUNICULAR",
  };
  if (routeType === 101 || routeType === 102) return "LONG_DISTANCE";
  if (routeType === 109) return "SUBURBAN";
  return erweitert[gruppe] ?? "OTHER";
}

/** Verkehrsmittel je Halt (Steig) aus routes + trips + stop_times. */
export async function verkehrsmittelJeHalt(zipPfad: string, fortschritt?: (n: number) => void): Promise<Map<string, Set<Verkehrsmittel>>> {
  const routeVm = new Map<string, Verkehrsmittel>();
  for await (const r of gtfsZeilen(zipPfad, "routes.txt")) {
    routeVm.set(r.route_id!, verkehrsmittelAus(routerModus(Number(r.route_type)), r.route_short_name || r.route_long_name || ""));
  }
  const vmIndex = [...new Set(routeVm.values())];
  const tripVm = new Map<string, number>();
  for await (const t of gtfsZeilen(zipPfad, "trips.txt")) {
    const vm = routeVm.get(t.route_id!);
    if (vm) tripVm.set(t.trip_id!, vmIndex.indexOf(vm));
  }
  const jeHalt = new Map<string, number>(); // Bitmaske über vmIndex
  let n = 0;
  for await (const st of gtfsZeilen(zipPfad, "stop_times.txt")) {
    const i = tripVm.get(st.trip_id!);
    if (i !== undefined) jeHalt.set(st.stop_id!, (jeHalt.get(st.stop_id!) ?? 0) | (1 << i));
    if (++n % 5_000_000 === 0) fortschritt?.(n);
  }
  const erg = new Map<string, Set<Verkehrsmittel>>();
  for (const [halt, maske] of jeHalt) {
    erg.set(halt, new Set(vmIndex.filter((_, i) => maske & (1 << i))));
  }
  return erg;
}
