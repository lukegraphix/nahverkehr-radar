#!/usr/bin/env python3
"""Prüft ein GTFS-Profil (aus gtfs_profil.py) gegen Mindestwerte, bevor ein Datenstand gebaut/aktiviert wird.

Aufruf:  python3 -I apps/worker/scripts/stand_pruefen.py <profil.json> [--heute JJJJ-MM-TT] [--mini]
Exitcode 0 = bestanden, 1 = abgelehnt. Gibt jede Prüfung mit Ist/Soll aus.

Die Deutschland-Schwellen liegen bei rund 75 % der Werte des ersten gemessenen Stands
(gtfs.de de_full vom 28.11.2026, Messprotokoll des Deutschlandimports). Ein deutlich
kleinerer Feed ist eher ein Lieferfehler als echte Fahrplanänderung.
"""
import argparse
import datetime as dt
import json
import sys

DEUTSCHLAND = {
    "betreiber_min": 400,          # gemessen 548
    "halte_min": 330_000,          # Steige (location_type 0), gemessen 443.063
    "fahrten_min": 1_800_000,      # gemessen 2.383.157
    "fahrten_werktag_min": 600_000,  # gemessen ~855.000 (Mo 30.11.)
    "fern_gattungen": ["ICE", "IC"],
    "rest_tage_min": 7,
}
MINI = {"betreiber_min": 1, "halte_min": 1, "fahrten_min": 1, "fahrten_werktag_min": 1,
        "fern_gattungen": [], "rest_tage_min": 0}


def pruefe(p, heute, s):
    erg = []
    def check(name, ok, ist, soll):
        erg.append((name, bool(ok), ist, soll))

    check("Betreiber", p["betreiber_anzahl"] >= s["betreiber_min"], p["betreiber_anzahl"], f">= {s['betreiber_min']}")
    halte = p["stops"].get("0", 0)
    check("Halte/Steige", halte >= s["halte_min"], halte, f">= {s['halte_min']}")
    check("Fahrten", p["trips_anzahl"] >= s["fahrten_min"], p["trips_anzahl"], f">= {s['fahrten_min']}")
    tage = p.get("fahrten_pro_tag", {})
    werktage = [v for d, v in tage.items() if dt.date.fromisoformat(d).weekday() < 5]
    max_wt = max(werktage, default=0)
    check("Fahrten am stärksten Werktag", max_wt >= s["fahrten_werktag_min"], max_wt, f">= {s['fahrten_werktag_min']}")
    for g in s["fern_gattungen"]:
        n = p["fern_routes_nach_gattung"].get(g, 0)
        check(f"Fernverkehr {g}", n > 0, n, "> 0")
    bis = dt.date.fromisoformat(p["gueltig_bis"]) if "gueltig_bis" in p else heute
    rest = (bis - heute).days
    check("Resttage Gültigkeit", rest >= s["rest_tage_min"], f"{rest} (bis {bis})", f">= {s['rest_tage_min']}")
    check("Fahrten ohne Halte", p["trips_ohne_stop_times"] == 0, p["trips_ohne_stop_times"], "0")
    check("Fahrten ohne Betriebstag", p["trips_ohne_betriebstag"] == 0, p["trips_ohne_betriebstag"], "0")
    return erg


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("profil")
    ap.add_argument("--heute", type=dt.date.fromisoformat, default=dt.date.today())
    ap.add_argument("--mini", action="store_true", help="Schwellen für synthetische Testfeeds")
    a = ap.parse_args()
    with open(a.profil, encoding="utf-8") as f:
        p = json.load(f)
    erg = pruefe(p, a.heute, MINI if a.mini else DEUTSCHLAND)
    for name, ok, ist, soll in erg:
        print(f"{'OK  ' if ok else 'FEHL'} {name}: {ist} (Soll {soll})")
    alle_ok = all(ok for _, ok, _, _ in erg)
    print("ERGEBNIS:", "bestanden" if alle_ok else "abgelehnt")
    sys.exit(0 if alle_ok else 1)


if __name__ == "__main__":
    main()
