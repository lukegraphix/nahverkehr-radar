#!/usr/bin/env python3
"""Abnahme: echte Beispiele aus mehreren Regionen gegen die laufende API.

Aufruf:  python3 -I tests/abnahme/regionen.py [--api http://127.0.0.1:4310] [--json out.json] [--ohne-dbf]

Je Region: /api/nearby (1 km, 30 min) und für den Bahnhof /api/board (60 min, mit DBF-Abgleich).
Gibt Kennzahlen aus, keine kompletten Rohantworten. DBF wird je Station genau einmal abgefragt.
"""
import argparse
import collections
import json
import sys
import time
import urllib.parse
import urllib.request

REGIONEN = [
    # (Name, Zentrum lat, lon, Bahnhofssuche per Schlüssel-Präfix oder None)
    ("Weißenfels (Sachsen-Anhalt)", 51.1974, 11.9706, "Weißenfels"),
    ("Leipzig Augustusplatz (Sachsen)", 51.3397, 12.3810, None),
    ("Berlin Alexanderplatz", 52.5219, 13.4132, None),
    ("München Marienplatz (Bayern)", 48.1374, 11.5755, None),
    ("Schönecken, Eifel (Rheinland-Pfalz, ländlich)", 50.1580, 6.4690, None),
    ("Leipzig Hbf (Fernverkehr)", 51.3455, 12.3821, "Leipzig Hbf"),
    ("Halle (Saale) Hbf (S-Bahn, Fernverkehr)", 51.4776, 11.9870, "Halle (Saale) Hbf"),
    ("Hamburg Hbf (Norddeutschland)", 53.5530, 10.0067, "Hamburg Hbf"),
    ("Naumburg (Saale) Hbf (Burgenlandkreis)", 51.1636, 11.7980, "Naumburg (Saale) Hbf"),
    ("Zeitz (Burgenlandkreis, Bus)", 51.0478, 12.1383, None),
]


def hole(api, pfad, **p):
    url = f"{api}{pfad}?{urllib.parse.urlencode(p)}"
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            body, code = json.load(r), r.status
    except urllib.error.HTTPError as e:
        body, code = json.load(e), e.code
    return code, body, round((time.perf_counter() - t0) * 1000)


def kurz(ereignisse):
    vm = collections.Counter(e["verkehrsmittel"] for e in ereignisse)
    typen = collections.Counter(e["zeit"]["typ"] + "/" + e["zeit"]["quelle"] for e in ereignisse)
    return {
        "ereignisse": len(ereignisse),
        "zeitspanne": f'{min(e["zeit"]["geplant"] for e in ereignisse)[11:16]}–{max(e["zeit"]["geplant"] for e in ereignisse)[11:16]}Z' if ereignisse else None,
        "verkehrsmittel": dict(vm.most_common()),
        "zeittypen": dict(typen),
        "mit_steig": sum(1 for e in ereignisse if e["halt"]["steig"]),
        "ausfall": sum(1 for e in ereignisse if e["ausfall"]),
        "halt_entfaellt": sum(1 for e in ereignisse if e["haltEntfaellt"]),
        "beispiele": [f'{e["linie"]} → {e["richtung"]} {e["zeit"]["geplant"][11:16]}Z {e["halt"]["name"]}'
                      + (f' Gl. {e["halt"]["steig"]}' if e["halt"]["steig"] else "")
                      + (f' (erw. {e["zeit"]["erwartet"][11:16]}Z, {e["zeit"]["quelle"]})' if e["zeit"]["erwartet"] else "")
                      for e in ereignisse[:5]],
    }



def morgen_frueh():
    """Morgen 07:00 Uhr deutscher Zeit (06:00 UTC im Winter, 05:00 UTC im Sommer) – liegt immer im aktuellen Fahrplanstand."""
    from datetime import datetime, timedelta, timezone
    from zoneinfo import ZoneInfo
    morgen = datetime.now(ZoneInfo("Europe/Berlin")).date() + timedelta(days=1)
    return datetime(morgen.year, morgen.month, morgen.day, 7, tzinfo=ZoneInfo("Europe/Berlin")).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:4310")
    ap.add_argument("--json")
    ap.add_argument("--ohne-dbf", action="store_true")
    ap.add_argument("--zeit", default=morgen_frueh(), help="Abfragezeit für /api/nearby (Standard morgen 07:00 Uhr deutscher Zeit, damit ländliche Halte nachts nicht leer sind); 'jetzt' = aktuelle Zeit")
    a = ap.parse_args()
    erg, fehler = [], []
    for name, lat, lon, bahnhof in REGIONEN:
        code, b, ms = hole(a.api, "/api/nearby", lat=lat, lon=lon, **({} if a.zeit == "jetzt" else {"zeit": a.zeit}))
        r = {"region": name, "nearby_http": code, "nearby_ms": ms}
        if code != 200:
            fehler.append(f"{name}: nearby HTTP {code}")
        else:
            r.update({"halte": len(b["halte"]), "naechster_halt": b["halte"][0]["name"] if b["halte"] else None, **kurz(b["ereignisse"])})
            if not b["ereignisse"]:
                fehler.append(f"{name}: keine Ereignisse")
            if bahnhof and not a.ohne_dbf:
                h = next((x for x in b["halte"] if x["name"] == bahnhof), None)
                if not h:
                    fehler.append(f"{name}: Bahnhof {bahnhof} nicht im Umkreis")
                else:
                    code2, bb, ms2 = hole(a.api, "/api/board", halt=h["id"])
                    r["board"] = {"http": code2, "ms": ms2, **kurz(bb.get("ereignisse", [])),
                                  "dbf": next((q for q in bb.get("quellen", []) if q["id"] == "dbf"), None)}
                    # Datenschutz/Schlüssel: stabiler Schlüssel muss wieder denselben Halt liefern
                    code3, bs, _ = hole(a.api, "/api/board", schluessel=h["schluessel"])
                    r["schluessel_ok"] = code3 == 200 and bs["halt"]["id"] == h["id"]
                    if not r["schluessel_ok"]:
                        fehler.append(f"{name}: Schlüssel nicht auflösbar")
        erg.append(r)
    # Fahrtdetail an einem Beispiel (erste Bahnfahrt in Leipzig Hbf)
    lpz = next((r for r in erg if r["region"].startswith("Leipzig Hbf")), None)
    code, b, _ = hole(a.api, "/api/nearby", lat=51.3455, lon=12.3821, radius=300, vm="fernzug,regionalzug,s_bahn")
    if code == 200 and b["ereignisse"]:
        fid = b["ereignisse"][0]["fahrtId"]
        code, f, ms = hole(a.api, f"/api/trips/{urllib.parse.quote(fid, safe='')}")
        if code == 200:
            erg.append({"fahrtdetail": f'{f["linie"]} → {f["richtung"]}', "halte": len(f["halte"]), "verlauf": f["verlauf"]["herkunft"],
                        "polyline_zeichen": len(f["verlauf"]["polyline"]), "ms": ms})
        else:
            fehler.append(f"Fahrtdetail HTTP {code}")
    out = {"ergebnisse": erg, "fehler": fehler}
    print(json.dumps(out, ensure_ascii=False, indent=1))
    if a.json:
        with open(a.json, "w", encoding="utf-8") as fh:
            json.dump(out, fh, ensure_ascii=False, indent=1)
    print("ERGEBNIS:", "bestanden" if not fehler else f"{len(fehler)} Fehler")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
