#!/usr/bin/env python3
"""Unzuverlässige Bus-/Tramsteige vor dem Router-Import auf die Haltestellenmitte legen (0054).

Aufruf:  python3 -I apps/worker/scripts/steige_korrigieren.py <feed.zip> <ausgabe.zip> [--max-m 30] [--json bericht.json]

Im DELFI-Feed liegen viele Bus-/Tramsteige weit neben der Haltestelle (Wohnblock, Hof, 180 m vom Busbahnhof).
Der Router legt Linienverläufe und Fußwege dann zu diesen Punkten. Ortskundig geprüft: Die Haltestellenmitte stimmt.
Regel wie in der API (apps/api/src/steiglage.ts): Ein Steig (location_type 0 mit parent_station), der nur von
Straßenverkehrsmitteln (Bus, Tram, Obus, Fernbus) bedient wird und mehr als --max-m von seiner Mitte liegt, bekommt
die Koordinaten der Mitte. Bahnsteige, Fähranleger und Steige mit Bahnverkehr bleiben unverändert.
DELFI direkt (0065): Mit --zhv werden Steige ohne parent_station über ihre DHID (de:KKKKK:NNNN::SS → de:KKKKK:NNNN)
ihrer Haltestelle zugeordnet; fehlt die Haltestelle im Fahrplan, wird sie aus dem zHV angelegt (amtlicher Name und
Lage). Steignummern ohne platform_code kommen aus dem zHV („Steig 01“ → „1“). Fernverkehrs- und Flix-Linien ohne
Gattung bekommen sie (DB Fernverkehr „21“ → „ICE 21“/„IC 61“, FlixBus „001“ → „FLX 001“, FlixTrain „FLX10“ → „FLX 10“).
Nur stops.txt und routes.txt werden neu geschrieben, alle anderen Dateien unverändert übernommen. Nur Standardbibliothek.
"""
import argparse
import csv
import io
import json
import math
import re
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


def zhv_lesen(pfad):
    """zHV (ZIP mit CSV oder CSV): Haltestellen (Typ S) mit Name/Lage, Steignamen (Typ Q)."""
    roh = zipfile.ZipFile(pfad).open(next(n for n in zipfile.ZipFile(pfad).namelist() if n.lower().endswith(".csv"))) if pfad.lower().endswith(".zip") else open(pfad, "rb")
    text = io.TextIOWrapper(roh, encoding="utf-8-sig", newline="")
    kopf = text.readline()
    trenner = ";" if kopf.count(";") > kopf.count(",") else ","
    spalten = next(csv.reader([kopf], delimiter=trenner))
    halte, steige = {}, {}
    zahl = lambda v: float(v.replace(",", ".")) if v else None
    for zeile in csv.reader(text, delimiter=trenner):
        z = dict(zip(spalten, zeile))
        typ, dhid = z.get("Type", ""), z.get("DHID", "")
        if typ == "S":
            lat, lon = zahl(z.get("Latitude", "")), zahl(z.get("Longitude", ""))
            if lat and lon:
                halte[dhid] = {"name": (z.get("DelfiName") or "").strip("- ") or z.get("Name", ""), "lat": lat, "lon": lon}
        elif typ == "Q":
            steige[dhid] = z.get("Name", "")
    return halte, steige


def halt_von(stop_id):
    """DHID eines Steigs → DHID der Haltestelle (die ersten drei Teile), sonst None."""
    teile = stop_id.split(":")
    return ":".join(teile[:3]) if len(teile) >= 4 and teile[0].isalpha() and teile[2] else None


STEIGNAME = re.compile(r"(?i)^(?:steig|gleis|bahnsteig|bstg\.?|mast|bussteig|haltepunkt)?\s*([a-z]?\d{1,3}[a-z]?)$")


def steignummer(name):
    m = STEIGNAME.match((name or "").strip())
    if not m:
        return None
    n = m.group(1)
    return n.lstrip("0") or n if n.isdigit() else n.upper()


def hierarchie(zeilen, felder, halte, steige):
    """Steige ohne Eltern ihrer Haltestelle zuordnen; fehlende Haltestellen aus dem zHV bzw. aus den Steigen anlegen."""
    vorhanden = {r["stop_id"]: r for r in zeilen}
    stationen = {k for k, r in vorhanden.items() if r.get("location_type") == "1"}
    bericht = {"zugeordnet": 0, "angelegt_zhv": 0, "angelegt_steige": 0, "steignummern": 0}
    ohne_zhv = {}
    for r in zeilen:
        if r.get("location_type", "") not in ("", "0"):
            continue
        if not r.get("platform_code") and r["stop_id"] in steige:
            n = steignummer(steige[r["stop_id"]])
            if n:
                r["platform_code"] = n
                bericht["steignummern"] += 1
        if r.get("parent_station"):
            continue
        h = halt_von(r["stop_id"])
        if not h or h == r["stop_id"] or (h in vorhanden and vorhanden[h].get("location_type") not in ("1",)):
            continue
        if h not in stationen:
            if h in halte:
                neu = {f: "" for f in felder}
                neu.update({"stop_id": h, "stop_name": halte[h]["name"] or r["stop_name"], "stop_lat": f"{halte[h]['lat']:.6f}", "stop_lon": f"{halte[h]['lon']:.6f}", "location_type": "1"})
                zeilen.append(neu); vorhanden[h] = neu; stationen.add(h); bericht["angelegt_zhv"] += 1
            else:
                ohne_zhv.setdefault(h, []).append(r)
                continue
        r["parent_station"] = h
        bericht["zugeordnet"] += 1
    # Nicht im zHV: Haltestelle aus der Mitte ihrer Steige (Name des ersten Steigs), nur ab zwei Steigen
    for h, kinder in ohne_zhv.items():
        if len(kinder) < 2:
            continue
        neu = {f: "" for f in felder}
        neu.update({"stop_id": h, "stop_name": kinder[0]["stop_name"], "location_type": "1",
                    "stop_lat": f"{sum(float(k['stop_lat']) for k in kinder) / len(kinder):.6f}", "stop_lon": f"{sum(float(k['stop_lon']) for k in kinder) / len(kinder):.6f}"})
        zeilen.append(neu); stationen.add(h); bericht["angelegt_steige"] += 1
        for k in kinder:
            k["parent_station"] = h; bericht["zugeordnet"] += 1
    return bericht


def linien_benennen(routen, agenturen):
    """Gattung ergänzen, wo der Feed nur eine Nummer liefert. Liefert Anzahl geänderter Linien."""
    n = 0
    for r in routen:
        name, ag, typ = r.get("route_short_name", ""), agenturen.get(r.get("agency_id", ""), ""), r.get("route_type", "")
        neu = None
        if ag.startswith("DB Fernverkehr") and name.isdigit():
            neu = f"ICE {name}" if typ == "101" else f"IC {name}" if typ in ("102", "2", "100") else None
        elif ag.startswith("FlixBus") and re.fullmatch(r"N?\d{1,4}", name):
            neu = f"FLX {name}"
        elif ag.startswith("FlixTrain") and re.fullmatch(r"FLX\d{1,4}", name):
            neu = f"FLX {name[3:]}"
        if neu:
            r["route_short_name"] = neu; n += 1
    return n


def korrigieren(ein, aus, max_m=30.0, zhv=None):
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
    bericht = {"steige": 0, "geprueft": 0, "korrigiert": 0, "max_m": max_m, "beispiele": []}
    if zhv:
        halte, steige = zhv_lesen(zhv)
        bericht["hierarchie"] = hierarchie(zeilen, felder, halte, steige)
    mitte = {r["stop_id"]: (float(r["stop_lat"]), float(r["stop_lon"])) for r in zeilen if r.get("location_type") == "1"}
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
    agenturen = {a["agency_id"]: a.get("agency_name", "") for a in lese(z, "agency.txt")} if "agency.txt" in z.namelist() else {}
    routen = list(lese(z, "routes.txt"))
    rfelder = list(routen[0].keys()) if routen else []
    bericht["linien_benannt"] = linien_benennen(routen, agenturen)
    rpuffer = io.StringIO()
    rw = csv.DictWriter(rpuffer, fieldnames=rfelder, lineterminator="\n")
    rw.writeheader()
    rw.writerows(routen)
    with zipfile.ZipFile(aus, "w", zipfile.ZIP_DEFLATED) as o:
        for info in z.infolist():
            if info.filename == "stops.txt":
                o.writestr("stops.txt", puffer.getvalue().encode("utf-8"))
            elif info.filename == "routes.txt" and bericht["linien_benannt"]:
                o.writestr("routes.txt", rpuffer.getvalue().encode("utf-8"))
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
    a.add_argument("--zhv", help="zHV als ZIP/CSV: Haltestellen-Hierarchie für DELFI-Feeds ergänzen")
    o = a.parse_args()
    b = korrigieren(o.ein, o.aus, o.max_m, o.zhv)
    if o.json:
        with open(o.json, "w", encoding="utf-8") as f:
            json.dump(b, f, ensure_ascii=False, indent=1)
    h = b.get("hierarchie")
    print(f"Steige {b['steige']}, nur Straße {b['geprueft']}, auf die Mitte gelegt {b['korrigiert']} (> {b['max_m']:.0f} m), Linien benannt {b['linien_benannt']}"
          + (f", Hierarchie: {h['zugeordnet']} zugeordnet, {h['angelegt_zhv']}+{h['angelegt_steige']} Haltestellen angelegt, {h['steignummern']} Steignummern" if h else "") + f", {b['sekunden']} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
