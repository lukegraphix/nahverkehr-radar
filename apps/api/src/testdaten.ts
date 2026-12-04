/** Synthetische Router-Antworten für Tests (keine echten Feeddaten im Repo, DATEN.md). */
import type { MotisLeg, MotisStopTime } from "./motis.ts";

export function stopTime(p: Partial<MotisStopTime> & { zeit: string; linie: string; modus?: string; halt?: string }): MotisStopTime {
  const { zeit, linie, modus, halt, ...rest } = p;
  return {
    place: { name: "Testhausen Bahnhof", stopId: halt ?? "de_S2g1", parentId: "de_S2", lat: 51.2051, lon: 11.9801, scheduledDeparture: zeit, departure: zeit },
    mode: modus ?? "REGIONAL_RAIL",
    realTime: false,
    headsign: "Beispielstadt Hbf",
    tripId: `20261207_${zeit}_de_${linie.replace(/\s/g, "")}`,
    agencyName: "Testbahn",
    routeShortName: linie,
    ...rest,
  };
}

export const FAHRT: MotisLeg = {
  mode: "REGIONAL_RAIL",
  tripId: "20261207_08:00_de_T2",
  routeShortName: "ICE 1",
  agencyName: "Testbahn Fern",
  headsign: "Beispielstadt Hbf",
  realTime: false,
  from: { name: "Testhausen Bahnhof", stopId: "de_S2g1", parentId: "de_S2", lat: 51.2051, lon: 11.9801, scheduledDeparture: "2026-12-07T07:01:00Z", departure: "2026-12-07T07:01:00Z", scheduledArrival: "2026-12-07T07:00:00Z" },
  intermediateStops: [
    { name: "Mitteldorf", stopId: "de_M1", lat: 51.25, lon: 12.1, scheduledArrival: "2026-12-07T07:10:00Z", scheduledDeparture: "2026-12-07T07:11:00Z", cancelled: true },
  ],
  to: { name: "Beispielstadt Hbf", stopId: "de_S3", lat: 51.34, lon: 12.38, scheduledArrival: "2026-12-07T07:30:00Z", arrival: "2026-12-07T07:30:00Z", scheduledDeparture: "2026-12-07T07:31:00Z" },
  legGeometry: { points: "_p~iF~ps|U_ulLnnqC_mqNvxq`@", precision: 5, length: 40 },
};
