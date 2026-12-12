#!/usr/bin/env python3
"""Smoke-Test eines laufenden MOTIS-Datenstands gegen die Abnahmefälle (docs/ABNAHME.md).

Aufruf:  python3 -I infra/router/smoke.py [--base http://127.0.0.1:8091] [--zeit 2026-12-07T07:00:00Z] [--json out.json]

Sucht Halte über ihren Namen (keine fest verdrahteten IDs, die sich je Feedstand ändern),
prüft Abfahrten je Verkehrsmittel, zwei Routen und ob Linienverläufe echte Geometrie haben.
Misst Antwortzeiten (jeweils 2. Aufruf = warm). Exitcode 1, wenn ein Pflichtfall fehlschlägt.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HALTE = {
    # Schlüssel: (Suchtext, Namensteil, erwartetes Verkehrsmittel an diesem Halt)
    "weissenfels_bf": ("Weißenfels", "Weißenfels", "REGIONAL_RAIL"),
    "weissenfels_bus": ("Weißenfels, Markt", "Markt", "BUS"),
    "leipzig_tram": ("Leipzig, Augustusplatz", "Augustusplatz", "TRAM"),
    "leipzig_hbf": ("Leipzig Hbf", "Leipzig Hbf", "REGIONAL_RAIL"),
    "berlin_alex": ("Berlin Alexanderplatz", "Alexanderplatz", "SUBWAY"),
    "muenchen_marienplatz": ("München Marienplatz", "Marienplatz", "SUBWAY"),
    "muenchen_hbf": ("München Hbf", "München Hbf", "REGIONAL_RAIL"),
    "eifel_bus": ("Schönecken, Busbahnhof", "Schönecken", "BUS"),  # ländlicher Bus außerhalb Mitteldeutschlands
}
ROUTEN = [
    ("weissenfels_bf", "leipzig_hbf", "Regionalfahrt", 60 * 60),
    ("berlin_alex", "muenchen_marienplatz", "Fernfahrt mit Zubringer", 8 * 60 * 60),
]
FERN = ("ICE", "IC", "EC", "ECE")


def hole(base, pfad, **params):
    url = f"{base}{pfad}?{urllib.parse.urlencode(params)}"
    dauer = None
    for _ in range(2):  # zweiter Aufruf = warm
        t0 = time.perf_counter()
        with urllib.request.urlopen(url, timeout=60) as r:
            daten = json.load(r)
        dauer = time.perf_counter() - t0
    return daten, round(dauer * 1000)


def naechster_montag():
    """Nächster Montag 08:00 Europe/Berlin als UTC – liegt immer im geladenen Fahrplanfenster (ab heute, 31 Tage).
    Vorher fest 2026-12-07: nach dem Ende dieses Tages schlug jede Prüfung mit HTTP 400 fehl."""
    from datetime import datetime, timedelta, timezone
    from zoneinfo import ZoneInfo
    berlin = ZoneInfo("Europe/Berlin")
    jetzt = datetime.now(berlin)
    tag = jetzt + timedelta(days=(7 - jetzt.weekday()) % 7 or 7)
    return tag.replace(hour=8, minute=0, second=0, microsecond=0).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def iso_sek(s):
    from datetime import datetime
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8091")
    ap.add_argument("--zeit", default=naechster_montag(), help="Abfragezeitpunkt UTC (Standard: nächster Montag 08:00 Ortszeit)")
    ap.add_argument("--json")
    a = ap.parse_args()
    erg = {"zeit": a.zeit, "halte": {}, "abfahrten": {}, "routen": {}, "fehler": []}

    ids = {}
    for key, (text, teil, _) in HALTE.items():
        treffer, ms = hole(a.base, "/api/v1/geocode", text=text, type="STOP")
        passend = [t for t in treffer if teil in t["name"]]
        if not passend:
            erg["fehler"].append(f"Halt nicht gefunden: {text}")
            continue
        ids[key] = passend[0]["id"]
        erg["halte"][key] = {"name": passend[0]["name"], "modes": passend[0].get("modes"), "ms": ms}

    for key, (_, _, modus) in HALTE.items():
        if key not in ids:
            continue
        try:
            d, ms = hole(a.base, "/api/v6/stoptimes", stopId=ids[key], time=a.zeit, n=40)
        except urllib.error.HTTPError as e:
            erg["fehler"].append(f"{key}: Abfahrten HTTP {e.code}")
            continue
        st = d.get("stopTimes", [])
        modes = sorted({s["mode"] for s in st})
        linien = sorted({s.get("routeShortName", "") for s in st})[:12]
        erg["abfahrten"][key] = {"anzahl": len(st), "modes": modes, "linien": linien, "ms": ms,
                                 "erste": st[0]["place"].get("scheduledDeparture") if st else None}
        if modus not in modes:
            erg["fehler"].append(f"{key}: erwartet {modus}, gefunden {modes}")

    for von, nach, name, max_dauer in ROUTEN:
        if von not in ids or nach not in ids:
            continue
        try:
            d, ms = hole(a.base, "/api/v6/plan", fromPlace=ids[von], toPlace=ids[nach], time=a.zeit)
        except urllib.error.HTTPError as e:
            erg["fehler"].append(f"{name}: Router antwortet HTTP {e.code}")
            continue
        its = d.get("itineraries", [])
        if not its:
            erg["fehler"].append(f"{name}: keine Verbindung")
            continue
        beste = min(its, key=lambda i: iso_sek(i["endTime"]))
        dauer = iso_sek(beste["endTime"]) - iso_sek(beste["startTime"])
        legs = [l for l in beste["legs"] if l["mode"] != "WALK"]
        form = []
        for l in legs:
            halte = len(l.get("intermediateStops") or []) + 2
            pkt = l["legGeometry"]["length"]
            form.append({"linie": l.get("routeShortName"), "mode": l["mode"], "halte": halte,
                         "geometriepunkte": pkt, "verlauf": "geroutet" if pkt > halte * 2 else "schematisch"})
        fern = [f["linie"] for f in form if (f["linie"] or "").split(" ")[0] in FERN]
        erg["routen"][name] = {"verbindungen": len(its), "beste_dauer_min": round(dauer / 60),
                               "umstiege": beste["transfers"], "abschnitte": form, "fernzuege": fern, "ms": ms}
        if dauer > max_dauer:
            erg["fehler"].append(f"{name}: {dauer / 60:.0f} min > {max_dauer / 60:.0f} min")
        if name.startswith("Fern") and not fern:
            erg["fehler"].append(f"{name}: kein ICE/IC in der besten Verbindung")

    json.dump(erg, sys.stdout, ensure_ascii=False, indent=1)
    print()
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump(erg, f, ensure_ascii=False, indent=1)
    print("ERGEBNIS:", "bestanden" if not erg["fehler"] else f"{len(erg['fehler'])} Fehler")
    sys.exit(1 if erg["fehler"] else 0)


if __name__ == "__main__":
    main()
