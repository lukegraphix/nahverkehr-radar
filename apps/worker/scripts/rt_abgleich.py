#!/usr/bin/env python3
"""Abgleich eines GTFS-RT-Schnappschusses (als JSON aus `motis pb2json -p`) mit einem GTFS-Sollstand.

Aufruf:  python3 -I apps/worker/scripts/rt_abgleich.py <feed.zip> <rt.json>

Misst, wie viele TripUpdates auf Fahrten des Sollstands passen, aufgeteilt nach
Verkehrsart und Betreiber, sowie Alter und Art der Meldungen. Gibt nur Aggregate aus.
"""
import collections
import csv
import datetime as dt
import io
import json
import sys
import zipfile

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from gtfs_profil import route_typ_name  # noqa: E402


def lese(z, name):
    with z.open(name) as roh:
        yield from csv.DictReader(io.TextIOWrapper(roh, encoding="utf-8-sig", newline=""))


def main(feed, rt_pfad):
    z = zipfile.ZipFile(feed)
    agencies = {a["agency_id"]: a["agency_name"] for a in lese(z, "agency.txt")}
    routes = {r["route_id"]: (r.get("agency_id", ""), route_typ_name(r["route_type"])) for r in lese(z, "routes.txt")}
    trips = {t["trip_id"]: t["route_id"] for t in lese(z, "trips.txt")}
    stops = {s["stop_id"] for s in lese(z, "stops.txt")}

    with open(rt_pfad, encoding="utf-8") as f:
        rt = json.load(f)
    ts = int(rt["header"]["timestamp"])
    out = {"rt_zeitstempel_utc": dt.datetime.fromtimestamp(ts, dt.timezone.utc).isoformat()}

    gesamt = passend = 0
    stops_ok = stops_alle = 0
    beziehung = collections.Counter()
    nach_typ = collections.Counter()
    nach_betreiber = collections.Counter()
    delays = collections.Counter()
    alerts = 0
    for e in rt["entity"]:
        if "alert" in e:
            alerts += 1
            continue
        tu = e.get("tripUpdate")
        if not tu:
            continue
        gesamt += 1
        trip = tu.get("trip", {})
        beziehung[trip.get("scheduleRelationship", "SCHEDULED")] += 1
        rid = trips.get(trip.get("tripId"))
        if rid is None:
            continue
        passend += 1
        ag, typ = routes.get(rid, ("", "?"))
        nach_typ[typ] += 1
        nach_betreiber[agencies.get(ag, "?")] += 1
        for s in tu.get("stopTimeUpdate", []):
            stops_alle += 1
            if s.get("stopId") in stops:
                stops_ok += 1
            ev = s.get("departure") or s.get("arrival") or {}
            if "delay" in ev:
                m = int(ev["delay"]) // 60
                delays["<0" if m < 0 else "0" if m == 0 else "1-5" if m <= 5 else "6-15" if m <= 15 else ">15"] += 1
            if s.get("scheduleRelationship") == "SKIPPED":
                delays["SKIPPED"] += 1

    out.update({
        "trip_updates": gesamt,
        "alerts": alerts,
        "trip_id_passend": passend,
        "trip_id_passend_anteil": round(passend / gesamt, 4) if gesamt else None,
        "schedule_relationship": dict(beziehung),
        "stop_id_passend_anteil": round(stops_ok / stops_alle, 4) if stops_alle else None,
        "passend_nach_typ": dict(nach_typ.most_common()),
        "betreiber_mit_echtzeit": len(nach_betreiber),
        "betreiber_mit_echtzeit_top15": dict(nach_betreiber.most_common(15)),
        "verspaetung_minuten_verteilung": dict(delays),
    })
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)
    print()


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
