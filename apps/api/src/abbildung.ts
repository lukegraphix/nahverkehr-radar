/** Reine Abbildung Router-Antwort -> Vertrag. Ohne I/O, damit sie mit synthetischen Beispielen testbar ist. */
import { anzeigeName, verkehrsmittelAus, type Ereignis, type FahrtDetail, type FahrtHalt, type QuellenId, type Zeitwert } from "@radar/contracts";
import type { MotisLeg, MotisPlace, MotisStopTime } from "./motis.ts";
import { verlaufBereinigen } from "./geometrie.ts";

/** Verläufe von Bus und Tram werden von Stichwegen bereinigt. */
export const ohneStichwege = (vm: string) => vm === "bus" || vm === "tram";

/** Steig je (Router-)Halt-ID aus dem eigenen Index; MOTIS liefert für diesen Feed keinen track. */
export type SteigLookup = (stopId: string) => string | null;

export function zeitwert(geplant: string, erwartet: string | undefined, echtzeit: boolean, jetzt: Date): Zeitwert {
  if (echtzeit && erwartet) {
    return { geplant, erwartet, typ: "prognose", quelle: "echtzeit", beobachtetUm: jetzt.toISOString(), gueltigBis: null };
  }
  return { geplant, erwartet: null, typ: "soll", quelle: "fahrplan", beobachtetUm: null, gueltigBis: null };
}

/**
 * Kennung der Station hinter einer Halt-ID: Steig (`::01`), Ersatzhalt (`_G`) und Klammer (`~H`) fallen weg.
 * Der Router liefert für einen Halt auch die Abfahrten benachbarter, verknüpfter Stationen (z. B. Leipzig Hbf,
 * Leipzig Hbf tief und Hauptbahnhof Tram/Bus gemeinsam); die Bahnhofstafel zeigt nur die eigene Station.
 */
export function stationsKern(id: string): string {
  return id.replace(/~H$/, "").replace(/_G$/, "").replace(/::.*$/, "");
}

/** Nur Ereignisse der angefragten Station; bleibt dabei nichts übrig, alle (Halt ohne DHID-Struktur). */
export function nurEigeneStation<T extends { halt: { id: string } }>(haltId: string, ereignisse: T[]): T[] {
  const kern = stationsKern(haltId);
  const eigene = ereignisse.filter((e) => stationsKern(e.halt.id) === kern);
  return eigene.length ? eigene : ereignisse;
}

export function ereignisAus(st: MotisStopTime, art: "abfahrt" | "ankunft", steig: SteigLookup, jetzt: Date): Ereignis | null {
  const p = st.place;
  const geplant = art === "abfahrt" ? p.scheduledDeparture : p.scheduledArrival;
  if (!geplant) return null;
  const erwartet = art === "abfahrt" ? p.departure : p.arrival;
  const linie = st.routeShortName || st.displayName || "";
  const quellen: QuellenId[] = st.realTime ? ["fahrplan", "echtzeit"] : ["fahrplan"];
  const stopId = p.stopId ?? "";
  return {
    fahrtId: st.tripId,
    art,
    halt: { id: p.parentId ?? stopId, name: anzeigeName(p.name), steig: p.track ?? steig(stopId), steigGeplant: p.scheduledTrack ?? steig(stopId) },
    linie,
    verkehrsmittel: verkehrsmittelAus(st.mode, linie),
    richtung: st.headsign,
    betreiber: st.agencyName,
    zeit: zeitwert(geplant, erwartet, st.realTime, jetzt),
    ...(st.tripTo && Number.isFinite(st.tripTo.lat) ? { zielPunkt: { lat: st.tripTo.lat, lon: st.tripTo.lon } } : {}),
    ausfall: Boolean(st.tripCancelled),
    haltEntfaellt: Boolean(p.cancelled ?? st.cancelled) && !st.tripCancelled,
    quellen,
  };
}

/** Sortiert chronologisch und entfernt Doppelungen (gleiche Fahrt am gleichen Halt, z. B. über Eltern- und Kindhalt). */
export function zusammenfuehren(ereignisse: Ereignis[], max = 2000): Ereignis[] {
  const gesehen = new Set<string>();
  const erg: Ereignis[] = [];
  for (const e of [...ereignisse].sort((a, b) => a.zeit.geplant.localeCompare(b.zeit.geplant) || a.linie.localeCompare(b.linie))) {
    const k = `${e.fahrtId}|${e.halt.id}|${e.art}`;
    if (gesehen.has(k)) continue;
    gesehen.add(k);
    erg.push(e);
    if (erg.length >= max) break;
  }
  return erg;
}

/**
 * Radar-Übersicht: je Halt, Linie und Richtung nur die nächsten n Abfahrten, damit dichte Innenstädte
 * das ganze Zeitfenster zeigen statt nur der ersten Minuten (Messung: Berlin 300 Ereignisse = 5 min).
 */
export function jeRichtungBegrenzen(ereignisse: Ereignis[], n = 3): Ereignis[] {
  const zaehler = new Map<string, number>();
  return ereignisse.filter((e) => {
    const k = `${e.halt.id}|${e.linie}|${e.richtung}`;
    const z = (zaehler.get(k) ?? 0) + 1;
    zaehler.set(k, z);
    return z <= n;
  });
}

function fahrtHalt(p: MotisPlace, steig: SteigLookup, jetzt: Date, echtzeit: boolean): FahrtHalt {
  return {
    halt: { id: p.parentId ?? p.stopId ?? "", name: anzeigeName(p.name), lat: p.lat, lon: p.lon, ...(p.mitte ? { mitte: p.mitte } : {}), steig: p.track ?? steig(p.stopId ?? "") },
    ankunft: p.scheduledArrival ? zeitwert(p.scheduledArrival, p.arrival, echtzeit, jetzt) : null,
    abfahrt: p.scheduledDeparture ? zeitwert(p.scheduledDeparture, p.departure, echtzeit, jetzt) : null,
    haltEntfaellt: Boolean(p.cancelled),
  };
}

export function fahrtAus(leg: MotisLeg, steig: SteigLookup, jetzt: Date): Omit<FahrtDetail, "vertrag" | "datenstand" | "quellen"> {
  const halte = [leg.from, ...(leg.intermediateStops ?? []), leg.to].map((p) => fahrtHalt(p, steig, jetzt, leg.realTime));
  // Start hat keine Ankunft, Ende keine Abfahrt.
  if (halte[0]) halte[0].ankunft = null;
  const letzter = halte.at(-1);
  if (letzter) letzter.abfahrt = null;
  const linie = leg.routeShortName || leg.displayName || "";
  // Ein gerouteter Verlauf hat deutlich mehr Punkte als Halte (Messung: S6 698 Punkte / 12 Halte).
  const herkunft = leg.legGeometry.length > halte.length * 2 ? "geroutet" : "schematisch";
  const vm = verkehrsmittelAus(leg.mode, linie);
  const bereinigt = verlaufBereinigen(leg.legGeometry.points, leg.legGeometry.precision, herkunft === "geroutet" && ohneStichwege(vm),
    halte.map((h) => [h.halt.lon, h.halt.lat] as [number, number]));
  return {
    fahrtId: leg.tripId ?? "",
    linie,
    verkehrsmittel: vm,
    richtung: anzeigeName(leg.headsign ?? leg.to.name),
    betreiber: leg.agencyName ?? "",
    ausfall: Boolean(leg.cancelled),
    halte,
    verlauf: { polyline: bereinigt.polyline, praezision: leg.legGeometry.precision, herkunft },
  };
}
