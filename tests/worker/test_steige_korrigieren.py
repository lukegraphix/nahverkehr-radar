"""Tests für apps/worker/scripts/steige_korrigieren.py (0054) mit einem kleinen synthetischen Feed.

Aufruf aus dem Repo-Wurzelverzeichnis:  python3 -I -m unittest discover -s tests/worker -v
"""
import csv
import io
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
import zipfile

REPO = pathlib.Path(__file__).resolve().parents[2]
SKRIPT = REPO / "apps/worker/scripts/steige_korrigieren.py"

DATEIEN = {
    "agency.txt": "agency_id,agency_name,agency_url,agency_timezone\nA1,Test,https://example.org,Europe/Berlin\n",
    "routes.txt": "route_id,agency_id,route_short_name,route_long_name,route_type\nBUS,A1,42,,3\nTRAM,A1,1,,900\nZUG,A1,RE1,,2\n",
    "trips.txt": "route_id,service_id,trip_id\nBUS,WT,T1\nTRAM,WT,T2\nZUG,WT,T3\n",
    # A: Bus-Steig 129 m daneben; B: Bus-Steig 15 m; C: Tramsteig 60 m; H: Bahnsteig 150 m; M: Steig von Bus und Zug 80 m
    "stops.txt": (
        "stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station,platform_code\n"
        "A,Halt A,50.109880,8.688690,1,,\n"
        "A1,Halt A,50.108933,8.689752,0,A,1\n"
        "B,Halt B,50.110000,8.700000,1,,\n"
        "B1,Halt B,50.110100,8.700150,0,B,1\n"
        "C,Halt C,50.120000,8.700000,1,,\n"
        "C1,Halt C,50.120540,8.700000,,C,2\n"
        "H,Bahnhof,50.130000,8.700000,1,,\n"
        "H1,Bahnhof,50.131350,8.700000,0,H,4\n"
        "M,Mischhalt,50.140000,8.700000,1,,\n"
        "M1,Mischhalt,50.140720,8.700000,0,M,1\n"
        "E,Einzeln,50.150000,8.700000,0,,\n"
    ),
    "stop_times.txt": (
        "trip_id,arrival_time,departure_time,stop_id,stop_sequence\n"
        "T1,08:00:00,08:00:00,A1,0\nT1,08:05:00,08:05:00,B1,1\nT1,08:09:00,08:09:00,M1,2\nT1,08:12:00,08:12:00,E,3\n"
        "T2,09:00:00,09:00:00,C1,0\nT2,09:05:00,09:05:00,B1,1\n"
        "T3,10:00:00,10:00:00,H1,0\nT3,10:30:00,10:30:00,M1,1\n"
    ),
}


class SteigeKorrigierenTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        d = pathlib.Path(cls.tmp.name)
        cls.ein, cls.aus, cls.json = d / "ein.zip", d / "aus.zip", d / "bericht.json"
        with zipfile.ZipFile(cls.ein, "w") as z:
            for n, t in DATEIEN.items():
                z.writestr(n, t)
        # Über den normalen Einstiegspunkt (Kommandozeile) aufrufen.
        cls.ausgabe = subprocess.run([sys.executable, "-I", str(SKRIPT), str(cls.ein), str(cls.aus), "--json", str(cls.json)],
                                     check=True, capture_output=True, text=True).stdout
        with zipfile.ZipFile(cls.aus) as z:
            cls.stops = {r["stop_id"]: r for r in csv.DictReader(io.StringIO(z.read("stops.txt").decode("utf-8")))}
            cls.namen = sorted(z.namelist())
            cls.stop_times = z.read("stop_times.txt").decode("utf-8")
        cls.bericht = json.loads(cls.json.read_text(encoding="utf-8"))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def lage(self, sid):
        return (self.stops[sid]["stop_lat"], self.stops[sid]["stop_lon"])

    def test_bus_und_tram_weit_weg_auf_die_mitte(self):
        self.assertEqual(self.lage("A1"), ("50.109880", "8.688690"))
        self.assertEqual(self.lage("C1"), ("50.120000", "8.700000"))

    def test_nahe_steige_bahn_und_gemischt_bleiben(self):
        self.assertEqual(self.lage("B1"), ("50.110100", "8.700150"))
        self.assertEqual(self.lage("H1"), ("50.131350", "8.700000"))
        self.assertEqual(self.lage("M1"), ("50.140720", "8.700000"))
        self.assertEqual(self.lage("E"), ("50.150000", "8.700000"))

    def test_rest_unveraendert_und_bericht(self):
        self.assertEqual(self.namen, sorted(DATEIEN))
        self.assertEqual(self.stop_times, DATEIEN["stop_times.txt"])
        self.assertEqual(self.stops["A1"]["platform_code"], "1")
        self.assertEqual(self.bericht["korrigiert"], 2)
        self.assertEqual(self.bericht["steige"], 5)
        self.assertIn("auf die Mitte gelegt 2", self.ausgabe)


if __name__ == "__main__":
    unittest.main()
