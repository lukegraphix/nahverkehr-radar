#!/usr/bin/env python3
"""Unzuverlässige Bus-/Tramsteige vor dem Router-Import auf die Haltestellenmitte legen (0054).

Aufruf:  python3 -I apps/worker/scripts/steige_korrigieren.py <feed.zip> <ausgabe.zip> [--max-m 30] [--json bericht.json]

Im DELFI-Feed liegen viele Bus-/Tramsteige weit neben der Haltestelle (Wohnblock, Hof, 180 m vom Busbahnhof).
Der Router legt Linienverläufe und Fußwege dann zu diesen Punkten. Ortskundig geprüft: Die Haltestellenmitte stimmt.
Regel wie in der API (apps/api/src/steiglage.ts): Ein Steig (location_type 0 mit parent_station), der nur von
Straßenverkehrsmitteln (Bus, Tram, Obus, Fernbus) bedient wird und mehr als --max-m von seiner Mitte liegt, bekommt
die Koordinaten der Mitte. Bahnsteige, Fähranleger und Steige mit Bahnverkehr bleiben unverändert.
Nur stops.txt wird neu geschrieben, alle anderen Dateien werden unverändert übernommen. Nur Standardbibliothek.
"""
import argparse
import csv
import io
import json
import math
import sys
import time
import zipfile


def lese(z, name):
    with z.open(name) as roh:
        yield from csv.DictReader(io.TextIOWrapper(roh, encoding="utf-8-sig", newline=""))


def strasse(route_type):
    """Bus, Tram, Obus, Fernbus (GTFS und erweiterte Typen)."""
    try:
        n = int(route_type)
    except ValueError:
        return False
    if n in (0, 3, 11):
        return True
    return 200 <= n < 300 or 700 <= n < 1000


def meter(lat1, lon1, lat2, lon2):
    dx = (lon2 - lon1) * 111_320 * math.cos(math.radians((lat1 + lat2) / 2))
    dy = (lat2 - lat1) * 110_540
    return math.hypot(dx, dy)


def korrigieren(ein, aus, max_m=30.0):
    t0 = time.time()
    z = zipfile.ZipFile(ein)
    typ = {r["route_id"]: r["route_type"] for r in lese(z, "routes.txt")}
    trip_strasse = {t["trip_id"]: strasse(typ.get(t["route_id"], "")) for t in lese(z, "trips.txt")}
    nur_strasse, anders = set(), set()
    for st in lese(z, "stop_times.txt"):
        (nur_strasse if trip_strasse.get(st["trip_id"], False) else anders).add(st["stop_id"])
    nur_strasse -= anders

    with z.open("stops.txt") as roh:
        leser = csv.DictReader(io.TextIOWrapper(roh, encoding="utf-8-sig", newline=""))
        felder = leser.fieldnames
        zeilen = list(leser)
    mitte = {r["stop_id"]: (float(r["stop_lat"]), float(r["stop_lon"])) for r in zeilen if r.get("location_type") == "1"}
    bericht = {"steige": 0, "geprueft": 0, "korrigiert": 0, "max_m": max_m, "beispiele": []}
    for r in zeilen:
        if r.get("location_type", "") not in ("", "0") or not r.get("parent_station"):
            continue
        bericht["steige"] += 1
        p = mitte.get(r["parent_station"])
        if not p or r["stop_id"] not in nur_strasse:
            continue
        bericht["geprueft"] += 1
        d = meter(float(r["stop_lat"]), float(r["stop_lon"]), p[0], p[1])
        if d > max_m:
            r["stop_lat"], r["stop_lon"] = f"{p[0]:.6f}", f"{p[1]:.6f}"
            bericht["korrigiert"] += 1
            if len(bericht["beispiele"]) < 5:
                bericht["beispiele"].append({"stop_id": r["stop_id"], "m": round(d)})

    puffer = io.StringIO()
    w = csv.DictWriter(puffer, fieldnames=felder, lineterminator="\n")
    w.writeheader()
    w.writerows(zeilen)
    with zipfile.ZipFile(aus, "w", zipfile.ZIP_DEFLATED) as o:
        for info in z.infolist():
            if info.filename == "stops.txt":
                o.writestr("stops.txt", puffer.getvalue().encode("utf-8"))
            else:
                with z.open(info) as quelle, o.open(info.filename, "w", force_zip64=True) as ziel:
                    while block := quelle.read(1 << 20):
                        ziel.write(block)
    bericht["sekunden"] = round(time.time() - t0, 1)
    return bericht


def main():
    a = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    a.add_argument("ein")
    a.add_argument("aus")
    a.add_argument("--max-m", type=float, default=30.0)
    a.add_argument("--json")
    o = a.parse_args()
    b = korrigieren(o.ein, o.aus, o.max_m)
    if o.json:
        with open(o.json, "w", encoding="utf-8") as f:
            json.dump(b, f, ensure_ascii=False, indent=1)
    print(f"Steige {b['steige']}, nur Straße {b['geprueft']}, auf die Mitte gelegt {b['korrigiert']} (> {b['max_m']:.0f} m), {b['sekunden']} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
