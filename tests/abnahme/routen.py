#!/usr/bin/env python3
"""Abnahme: echte Verbindungen über die laufende API (Ortssuche + Verbindungssuche).

Aufruf:  python3 -I tests/abnahme/routen.py [--api http://127.0.0.1:4310] [--zeit 2026-12-07T07:00:00Z] [--json out.json]

Der Fall "nicht mehr erreichbarer Anschluss" braucht eine Verspätung; ohne freigegebene Echtzeit
wird er mit synthetischen Daten geprüft (apps/api/src/reise.test.ts).
"""
import argparse
import json
import sys
import time
import urllib.parse
import urllib.request

FAELLE = [
    # Name, Start-Suche, Ziel-Suche, max. Dauer (min), Pflicht-Verkehrsmittel (eins davon), max. Umstiege
    ("Stadtfahrt Leipzig (Tram)", "Leipzig, Augustusplatz", "Leipzig, Connewitzer Kreuz", 30, {"tram"}, 1),
    ("Fernfahrt mit Zubringer", "Weißenfels, Busbahnhof", "Marienplatz München", 7 * 60, {"fernzug"}, 5),
    ("Regionalfahrt mit Fußweg: Naumburg -> Weißenfels", "Naumburg(Saale)Hbf", "Weißenfels, Busbahnhof", 60, {"regionalzug", "s_bahn"}, 2),
    ("Adresse -> Bahnhof", "Karl-Liebknecht-Straße 50 Leipzig", "Leipzig Hbf", 30, {"tram", "bus", "s_bahn"}, 2),
    ("S-Bahn/Regionalverkehr: Halle -> Leipzig", "Halle (Saale) Hbf", "Leipzig Hbf", 60, {"s_bahn", "regionalzug", "fernzug"}, 1),
    ("Fernverkehr: Hamburg -> Berlin", "Hamburg Hbf", "S+U Berlin Hauptbahnhof", 3 * 60, {"fernzug"}, 2),
    ("Burgenlandkreis: Zeitz -> Naumburg", "Zeitz", "Naumburg (Saale) Hbf", 90, {"bus", "regionalzug"}, 3),
]


def anfrage(api, pfad, body=None, **q):
    url = f"{api}{pfad}" + (f"?{urllib.parse.urlencode(q)}" if q else "")
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={"content-type": "application/json"} if body else {})
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.load(r), round((time.perf_counter() - t0) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, json.load(e), round((time.perf_counter() - t0) * 1000)


def wegpunkt(api, text):
    code, b, ms = anfrage(api, "/api/orte", q=text)
    if code != 200 or not b["orte"]:
        return None, None
    o = b["orte"][0]
    return ({"haltId": o["haltId"]} if o["haltId"] else {"lat": o["lat"], "lon": o["lon"]}), f'{o["name"]}{", " + o["zusatz"] if o["zusatz"] else ""}'



def morgen_frueh():
    """Morgen 07:00 Uhr deutscher Zeit (06:00 UTC im Winter, 05:00 UTC im Sommer) – liegt immer im aktuellen Fahrplanstand."""
    from datetime import datetime, timedelta, timezone
    from zoneinfo import ZoneInfo
    morgen = datetime.now(ZoneInfo("Europe/Berlin")).date() + timedelta(days=1)
    return datetime(morgen.year, morgen.month, morgen.day, 7, tzinfo=ZoneInfo("Europe/Berlin")).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:4310")
    ap.add_argument("--zeit", default=morgen_frueh())
    ap.add_argument("--json")
    a = ap.parse_args()
    erg, fehler = [], []
    for name, von_t, nach_t, max_min, pflicht, max_umst in FAELLE:
        von, von_n = wegpunkt(a.api, von_t)
        nach, nach_n = wegpunkt(a.api, nach_t)
        if not von or not nach:
            fehler.append(f"{name}: Ort nicht gefunden"); continue
        code, b, ms = anfrage(a.api, "/api/reisen/suche", {"von": von, "nach": nach, "zeit": a.zeit})
        if code != 200 or not b["reisen"]:
            fehler.append(f"{name}: keine Verbindung (HTTP {code})"); continue
        beste = min(b["reisen"], key=lambda r: (r["ende"], r["umstiege"]))
        vms = {x["verkehrsmittel"] for x in beste["abschnitte"] if x["art"] == "fahrt"}
        kette = " → ".join(x["linie"] if x["art"] == "fahrt" else f'🚶{x["dauerMin"]}' for x in beste["abschnitte"])
        r = {"fall": name, "von": von_n, "nach": nach_n, "ms": ms, "verbindungen": len(b["reisen"]), "dauer_min": beste["dauerMin"],
             "umstiege": beste["umstiege"], "kette": kette, "bewertung": beste["bewertung"],
             "umstiegspuffer": [u["pufferMin"] for u in beste["umstiegsbewertung"]],
             "verlauf": [x["verlauf"].get("herkunft", "fuss") for x in beste["abschnitte"] if x["art"] == "fahrt"]}
        erg.append(r)
        if beste["dauerMin"] > max_min: fehler.append(f"{name}: {beste['dauerMin']} min > {max_min}")
        if not vms & pflicht: fehler.append(f"{name}: erwartet {pflicht}, gefunden {vms}")
        if beste["umstiege"] > max_umst: fehler.append(f"{name}: {beste['umstiege']} Umstiege > {max_umst}")
    print(json.dumps({"zeit": a.zeit, "ergebnisse": erg, "fehler": fehler}, ensure_ascii=False, indent=1))
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump({"zeit": a.zeit, "ergebnisse": erg, "fehler": fehler}, f, ensure_ascii=False, indent=1)
    print("ERGEBNIS:", "bestanden" if not fehler else f"{len(fehler)} Fehler")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
