"""Tests der DELFI-Aufbereitung (0065): Haltestellen-Hierarchie aus dem zHV und Gattungen in Liniennamen.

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

# DELFI-artig: Steige ohne parent_station, Haltestellen fehlen im Fahrplan; Kennungen sind DHIDs (synthetisch)
DATEIEN = {
    "agency.txt": "agency_id,agency_name,agency_url,agency_timezone\nFV,DB Fernverkehr AG,https://example.org,Europe/Berlin\n"
                  "FB,FlixBus-de,https://example.org,Europe/Berlin\nFT,FlixTrain-de,https://example.org,Europe/Berlin\nRV,Regionalbus Test,https://example.org,Europe/Berlin\n",
    "routes.txt": "route_id,agency_id,route_short_name,route_long_name,route_type\n"
                  "R1,FV,21,,101\nR2,FV,61,,102\nR3,FV,12N,,101\nR4,FB,001,,201\nR5,FT,FLX10,,102\nR6,RV,42,,3\n",
    "trips.txt": "route_id,service_id,trip_id\nR6,WT,T1\nR1,WT,T2\n",
    "stops.txt": (
        "stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station,platform_code\n"
        # Haltestelle X im zHV, zwei Bussteige ohne Eltern; Steig 02 liegt 125 m daneben
        "de:00001:1000::01,Testort Markt,50.100000,8.700000,0,,\n"
        "de:00001:1000::02,Testort Markt,50.101120,8.700000,0,,\n"
        # Haltestelle Y fehlt im zHV: zwei Steige -> Haltestelle aus der Mitte
        "de:00001:2000:1:1,Testort Bad,50.200000,8.700000,0,,\n"
        "de:00001:2000:1:2,Testort Bad,50.200100,8.700100,0,,\n"
        # Einzelner Halt ohne Steigteil bleibt wie er ist
        "de:00001:3000,Testort Feld,50.300000,8.700000,0,,\n"
        # Bahnhof bereits als Station vorhanden
        "de:00001:4000,Testbahnhof,50.400000,8.700000,1,,\n"
        "de:00001:4000:2:5,Testbahnhof,50.400300,8.700000,0,,\n"
    ),
    "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,stop_sequence\n"
                      "T1,08:00:00,08:00:00,de:00001:1000::01,0\nT1,08:05:00,08:05:00,de:00001:1000::02,1\nT1,08:09:00,08:09:00,de:00001:2000:1:1,2\n"
                      "T2,09:00:00,09:00:00,de:00001:4000:2:5,0\n",
}
ZHV = ("\"SeqNo\";\"Type\";\"DHID\";\"Parent\";\"Name\";\"Latitude\";\"Longitude\";\"MunicipalityCode\";\"Municipality\";\"DelfiName\"\n"
       "1;S;de:00001:1000;de:00001:1000;Testort, Markt;50,100500;8,700100;00001;Testort;Testort, Markt\n"
       "2;Q;de:00001:1000::01;de:00001:1000;Steig 01;50,100000;8,700000;00001;Testort;-\n"
       "3;Q;de:00001:1000::02;de:00001:1000;Steig 02;50,101120;8,700000;00001;Testort;-\n"
       "4;Q;de:00001:4000:2:5;de:00001:4000;Gleis 5;50,400300;8,700000;00001;Testort;-\n")


class DelfiAufbereitungTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        d = pathlib.Path(cls.tmp.name)
        ein, aus, zhv, js = d / "ein.zip", d / "aus.zip", d / "zhv.zip", d / "b.json"
        with zipfile.ZipFile(ein, "w") as z:
            for n, t in DATEIEN.items():
                z.writestr(n, t)
        with zipfile.ZipFile(zhv, "w") as z:
            z.writestr("zHV_aktuell_csv.test.csv", ZHV.encode("utf-8"))
        cls.ausgabe = subprocess.run([sys.executable, "-I", str(SKRIPT), str(ein), str(aus), "--zhv", str(zhv), "--json", str(js)],
                                     check=True, capture_output=True, text=True).stdout
        with zipfile.ZipFile(aus) as z:
            cls.stops = {r["stop_id"]: r for r in csv.DictReader(io.StringIO(z.read("stops.txt").decode("utf-8")))}
            cls.routes = {r["route_id"]: r for r in csv.DictReader(io.StringIO(z.read("routes.txt").decode("utf-8")))}
        cls.bericht = json.loads(js.read_text(encoding="utf-8"))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_haltestelle_aus_zhv_angelegt_und_zugeordnet(self):
        h = self.stops["de:00001:1000"]
        self.assertEqual((h["location_type"], h["stop_name"], h["stop_lat"]), ("1", "Testort, Markt", "50.100500"))
        self.assertEqual(self.stops["de:00001:1000::01"]["parent_station"], "de:00001:1000")
        self.assertEqual(self.stops["de:00001:1000::01"]["platform_code"], "1")

    def test_steigkorrektur_greift_auf_der_neuen_hierarchie(self):
        # Steig 02 lag 125 m neben der zHV-Mitte (nur Bus) -> auf die Mitte gelegt
        self.assertEqual((self.stops["de:00001:1000::02"]["stop_lat"], self.stops["de:00001:1000::02"]["stop_lon"]), ("50.100500", "8.700100"))

    def test_ohne_zhv_mitte_der_steige(self):
        h = self.stops["de:00001:2000"]
        self.assertEqual(h["location_type"], "1")
        self.assertAlmostEqual(float(h["stop_lat"]), 50.20005, places=5)
        self.assertEqual(self.stops["de:00001:2000:1:2"]["parent_station"], "de:00001:2000")

    def test_vorhandene_station_und_einzelhalt(self):
        self.assertEqual(self.stops["de:00001:4000:2:5"]["parent_station"], "de:00001:4000")
        self.assertEqual(self.stops["de:00001:4000:2:5"]["platform_code"], "5")
        self.assertEqual(self.stops["de:00001:3000"]["parent_station"], "")
        self.assertEqual(sum(1 for s in self.stops.values() if s["location_type"] == "1"), 3)

    def test_liniennamen(self):
        namen = {k: r["route_short_name"] for k, r in self.routes.items()}
        self.assertEqual(namen, {"R1": "ICE 21", "R2": "IC 61", "R3": "12N", "R4": "FLX 001", "R5": "FLX 10", "R6": "42"})
        self.assertEqual(self.bericht["linien_benannt"], 4)
        self.assertEqual(self.bericht["hierarchie"]["angelegt_zhv"], 1)
        self.assertEqual(self.bericht["hierarchie"]["angelegt_steige"], 1)


if __name__ == "__main__":
    unittest.main()
