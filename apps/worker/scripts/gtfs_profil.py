#!/usr/bin/env python3
"""Profil eines GTFS-Datenstands (nur Standardbibliothek, streamt das ZIP).

Aufruf:  python3 -I apps/worker/scripts/gtfs_profil.py <feed.zip> [--json out.json]

Liefert Kennzahlen für das Messprotokoll und die Prüfung vor der Aktivierung:
Dateigrößen, Zeilenzahlen, Betreiber, Verkehrsarten, Fernverkehrsnachweis,
Gültigkeitszeitraum, Fahrten pro Betriebstag und fehlende Pflichtfelder.
Gibt keine Rohdaten aus, nur Aggregate und wenige Beispielnamen.
"""
import argparse
import collections
import csv
import datetime as dt
import io
import json
import re
import sys
import zipfile

ROUTE_TYPE_NAMEN = {
    0: "Tram", 1: "U-Bahn", 2: "Bahn", 3: "Bus", 4: "Fähre", 5: "Seilbahn",
    6: "Luftseilbahn", 7: "Standseilbahn", 11: "Obus", 12: "Einschienenbahn",
}
FERN_RE = re.compile(r"^(ICE|IC|EC|ECE|EN|NJ|RJ|RJX|TGV|FLX|ES)\b")


def lese(z, name):
    with z.open(name) as roh:
        yield from csv.DictReader(io.TextIOWrapper(roh, encoding="utf-8-sig", newline=""))


def datum(s):
    return dt.date(int(s[:4]), int(s[4:6]), int(s[6:8]))


def sekunden(t):
    h, m, s = t.split(":")
    return int(h) * 3600 + int(m) * 60 + int(s)


def route_typ_name(rt):
    try:
        n = int(rt)
    except ValueError:
        return f"unbekannt({rt})"
    if n in ROUTE_TYPE_NAMEN:
        return ROUTE_TYPE_NAMEN[n]
    basis = {1: "Bahn", 2: "Bahn", 4: "Bus", 7: "Bus", 9: "Tram", 10: "Tram", 12: "Fähre"}  # erweiterte Typen
    return basis.get(n // 100, f"erweitert({n})")


def profil(pfad):
    z = zipfile.ZipFile(pfad)
    p = {"datei": pfad, "dateien": {i.filename: i.file_size for i in z.infolist()}}

    agencies = {a["agency_id"]: a["agency_name"] for a in lese(z, "agency.txt")}
    p["betreiber_anzahl"] = len(agencies)

    stops = collections.Counter()
    stop_felder = None
    bbox = [90, 180, -90, -180]
    ausserhalb_de = 0
    for s in lese(z, "stops.txt"):
        stop_felder = stop_felder or list(s.keys())
        stops[s.get("location_type") or "0"] += 1
        try:
            la, lo = float(s["stop_lat"]), float(s["stop_lon"])
        except (TypeError, ValueError):
            stops["ohne_koordinate"] += 1
            continue
        bbox = [min(bbox[0], la), min(bbox[1], lo), max(bbox[2], la), max(bbox[3], lo)]
        if not (47.2 <= la <= 55.1 and 5.8 <= lo <= 15.1):
            ausserhalb_de += 1
    p["stops"] = dict(stops)
    p["stop_felder"] = stop_felder
    p["stops_bbox"] = bbox
    p["stops_ausserhalb_de_bbox"] = ausserhalb_de

    routes = {}
    typen = collections.Counter()
    fern = collections.Counter()
    fern_betreiber = collections.Counter()
    for r in lese(z, "routes.txt"):
        name = r.get("route_short_name") or r.get("route_long_name") or ""
        routes[r["route_id"]] = (r.get("agency_id", ""), route_typ_name(r["route_type"]), name)
        typen[route_typ_name(r["route_type"])] += 1
        m = FERN_RE.match(name)
        if m:
            fern[m.group(1)] += 1
            fern_betreiber[agencies.get(r.get("agency_id"), "?")] += 1
    p["routes_anzahl"] = len(routes)
    p["routes_nach_typ"] = dict(typen.most_common())
    p["fern_routes_nach_gattung"] = dict(fern.most_common())
    p["fern_routes_betreiber"] = dict(fern_betreiber.most_common(10))

    # Betriebstage je service_id
    tage = collections.defaultdict(set)
    wd = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    if "calendar.txt" in z.namelist():
        for c in lese(z, "calendar.txt"):
            d, e = datum(c["start_date"]), datum(c["end_date"])
            while d <= e:
                if c[wd[d.weekday()]] == "1":
                    tage[c["service_id"]].add(d)
                d += dt.timedelta(days=1)
    if "calendar_dates.txt" in z.namelist():
        for c in lese(z, "calendar_dates.txt"):
            d = datum(c["date"])
            (tage[c["service_id"]].add if c["exception_type"] == "1" else tage[c["service_id"]].discard)(d)

    trip_route = {}
    trips_pro_tag = collections.Counter()
    trips_typ = collections.Counter()
    trip_felder = None
    trips_ohne_tage = 0
    for t in lese(z, "trips.txt"):
        trip_felder = trip_felder or list(t.keys())
        trip_route[t["trip_id"]] = t["route_id"]
        trips_typ[routes.get(t["route_id"], ("", "?", ""))[1]] += 1
        st = tage.get(t["service_id"])
        if not st:
            trips_ohne_tage += 1
            continue
        for d in st:
            trips_pro_tag[d] += 1
    p["trips_anzahl"] = len(trip_route)
    p["trip_felder"] = trip_felder
    p["trips_nach_typ"] = dict(trips_typ.most_common())
    p["trips_ohne_betriebstag"] = trips_ohne_tage
    if trips_pro_tag:
        alle = sorted(trips_pro_tag)
        p["gueltig_von"] = alle[0].isoformat()
        p["gueltig_bis"] = alle[-1].isoformat()
        p["fahrten_pro_tag"] = {d.isoformat(): trips_pro_tag[d] for d in alle}

    n = 0
    max_t = 0
    trips_in_st = set()
    ohne_zeit = 0
    for s in lese(z, "stop_times.txt"):
        n += 1
        trips_in_st.add(s["trip_id"])
        t = s.get("departure_time") or s.get("arrival_time")
        if t:
            max_t = max(max_t, sekunden(t))
        else:
            ohne_zeit += 1
    p["stop_times_anzahl"] = n
    p["stop_times_ohne_zeit"] = ohne_zeit
    p["max_zeit_nach_mitternacht"] = f"{max_t // 3600:02d}:{max_t % 3600 // 60:02d}"
    p["trips_ohne_stop_times"] = len(set(trip_route) - trips_in_st)
    return p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("feed")
    ap.add_argument("--json")
    a = ap.parse_args()
    p = profil(a.feed)
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump(p, f, ensure_ascii=False, indent=1)
    kurz = {k: v for k, v in p.items() if k != "fahrten_pro_tag"}
    json.dump(kurz, sys.stdout, ensure_ascii=False, indent=1)
    if "fahrten_pro_tag" in p:
        werte = list(p["fahrten_pro_tag"].items())
        print("\nFahrten pro Tag (erste/letzte 3):", werte[:3], werte[-3:])


if __name__ == "__main__":
    main()
