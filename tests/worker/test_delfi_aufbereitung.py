"""Tests der DELFI-Aufbereitung: Haltestellen-Hierarchie aus dem zHV und Gattungen in Liniennamen.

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


class ZugnummernTest(unittest.TestCase):
    """Fernzüge heißen wie bei der Bahn nach Zugnummer („ICE 1553“), nicht nach Liniennummer („ICE 50“)."""

    def setUp(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("steige_korrigieren", SKRIPT)
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.ag = {"FV": "DB Fernverkehr AG", "OE": "Österreichische Bundesbahnen", "HZ": "HZPP", "SN": "SNCF", "AX": "alex - Die Länderbahn GmbH DB", "FT": "FlixTrain-de", "RV": "Regionalbus"}
        self.routen = [
            {"route_id": "ICE50", "agency_id": "FV", "route_short_name": "50", "route_type": "101"},
            {"route_id": "IC55", "agency_id": "FV", "route_short_name": "55", "route_type": "102"},
            {"route_id": "OE90", "agency_id": "OE", "route_short_name": "90", "route_type": "102"},
            {"route_id": "OERJX", "agency_id": "OE", "route_short_name": "RJX", "route_type": "102"},
            {"route_id": "OE20N", "agency_id": "OE", "route_short_name": "20N", "route_type": "102"},
            {"route_id": "HZ62N", "agency_id": "HZ", "route_short_name": "62N", "route_type": "102"},
            {"route_id": "SN82", "agency_id": "SN", "route_short_name": "82", "route_type": "101"},
            {"route_id": "AXRE", "agency_id": "AX", "route_short_name": "RE25", "route_type": "101"},
            {"route_id": "FLX", "agency_id": "FT", "route_short_name": "FLX10", "route_type": "102"},
            {"route_id": "BUS", "agency_id": "RV", "route_short_name": "42", "route_type": "3"},
            {"route_id": "FVBUS", "agency_id": "FV", "route_short_name": "EBU", "route_type": "3"},
            {"route_id": "FVSCH", "agency_id": "FV", "route_short_name": "SCH", "route_type": "4"},
        ]
        self.trips = [
            {"trip_id": "a", "route_id": "ICE50", "trip_short_name": "001553"}, {"trip_id": "a2", "route_id": "ICE50", "trip_short_name": "001553"},
            {"trip_id": "b", "route_id": "IC55", "trip_short_name": "002446"},
            {"trip_id": "c", "route_id": "OE90", "trip_short_name": "000061"}, {"trip_id": "d", "route_id": "OERJX", "trip_short_name": "000061"},
            {"trip_id": "e", "route_id": "OE20N", "trip_short_name": "000470"}, {"trip_id": "f", "route_id": "HZ62N", "trip_short_name": "040237"},
            {"trip_id": "g", "route_id": "SN82", "trip_short_name": "009568"}, {"trip_id": "h", "route_id": "AXRE", "trip_short_name": "000360"},
            {"trip_id": "i", "route_id": "FLX", "trip_short_name": ""}, {"trip_id": "j", "route_id": "BUS", "trip_short_name": "2100005"},
            {"trip_id": "k", "route_id": "FVBUS", "trip_short_name": "010097"}, {"trip_id": "l", "route_id": "FVSCH", "trip_short_name": "071123"},
        ]

    def namen(self):
        self.m.linien_benennen(self.routen, self.ag)  # wie im Import: erst Gattung an Liniennummern, dann Zugnummern
        self.m.zuege_benennen(self.routen, self.trips, self.ag)
        r = {x["route_id"]: x["route_short_name"] for x in self.routen}
        return {t["trip_id"]: r[t["route_id"]] for t in self.trips}

    def test_zugnummer_statt_liniennummer(self):
        n = self.namen()
        self.assertEqual(n["a"], "ICE 1553")
        self.assertEqual(n["a2"], "ICE 1553")
        self.assertEqual(n["b"], "IC 2446")

    def test_gattung_aus_benannter_linie_desselben_zuges(self):
        n = self.namen()
        self.assertEqual((n["c"], n["d"]), ("RJX 61", "RJX 61"))

    def test_nachtzuege_und_tgv(self):
        n = self.namen()
        self.assertEqual((n["e"], n["f"], n["g"]), ("NJ 470", "EN 40237", "TGV 9568"))

    def test_regional_flixtrain_bus_unveraendert(self):
        n = self.namen()
        self.assertEqual((n["h"], n["i"], n["j"]), ("RE25", "FLX 10", "42"))
        self.assertEqual((n["k"], n["l"]), ("EBU", "SCH"))  # Busse und Schiffe von DB Fernverkehr bleiben

    def test_eine_linie_je_zug_alte_linien_entfernt(self):
        self.namen()
        ids = {x["route_id"] for x in self.routen}
        self.assertIn("ICE50~1553", ids)
        self.assertNotIn("ICE50", ids)
        self.assertEqual(sum(1 for t in self.trips if t["route_id"] == "ICE50~1553"), 2)
        self.assertIn("BUS", ids)


class SteigBuchstabenTest(unittest.TestCase):
    """Steige mit Buchstaben (Leipzig Hbf Tram/Bus: Steig A–D, K) und Haltestelle, die selbst ein Halt ist."""

    def setUp(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("steige_korrigieren", SKRIPT)
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)

    def test_steignummern(self):
        n = self.m.steignummer
        self.assertEqual([n("Steig A"), n("Steig K"), n("Gleis 05"), n("Steig 12a"), n("Bussteig B"), n("Gleis A"), n("Ausgang")], ["A", "K", "5", "12A", "B", None, None])

    def test_klammer_ueber_halt_mit_eigenen_steigen(self):
        felder = ["stop_id", "stop_name", "stop_lat", "stop_lon", "location_type", "parent_station", "platform_code"]
        z = [dict(zip(felder, x)) for x in [
            ("de:14713:13000", "Leipzig, Hauptbahnhof (Tram/Bus)", "51.343961", "12.380330", "0", "", ""),
            ("de:14713:13000::01", "Leipzig, Hauptbahnhof (Tram/Bus)", "51.344279", "12.379840", "0", "", ""),
            ("de:14713:13000::05", "Leipzig, Hauptbahnhof (Tram/Bus)", "51.344033", "12.380852", "0", "", ""),
        ]]
        halte = {"de:14713:13000": {"name": "Leipzig, Hauptbahnhof (Tram/Bus)", "lat": 51.343958, "lon": 12.38034}}
        steige = {"de:14713:13000::01": "Steig A", "de:14713:13000::05": "Steig K"}
        b = self.m.hierarchie(z, felder, halte, steige)
        s = {r["stop_id"]: r for r in z}
        k = "de:14713:13000~H"
        self.assertEqual(s[k]["location_type"], "1")
        self.assertEqual(s[k]["stop_name"], "Leipzig, Hauptbahnhof (Tram/Bus)")
        self.assertEqual(s["de:14713:13000"]["parent_station"], k)       # der Halt selbst bleibt anfahrbar (location_type 0)
        self.assertEqual(s["de:14713:13000"]["location_type"], "0")
        self.assertEqual((s["de:14713:13000::01"]["parent_station"], s["de:14713:13000::01"]["platform_code"]), (k, "A"))
        self.assertEqual((s["de:14713:13000::05"]["parent_station"], s["de:14713:13000::05"]["platform_code"]), (k, "K"))
        self.assertEqual(b["klammern"], 1)

    def test_klammer_gruppen_behalten_steiglage(self):
        # Ganzer Ablauf: Steig A liegt 40 m neben der Mitte und wird nur von Trams/Bussen angefahren – Lage bleibt
        d = pathlib.Path(tempfile.mkdtemp())
        ein, aus, zhv = d / "e.zip", d / "a.zip", d / "z.zip"
        with zipfile.ZipFile(ein, "w") as z:
            z.writestr("agency.txt", "agency_id,agency_name,agency_url,agency_timezone\nL,LVB,https://example.org,Europe/Berlin\n")
            z.writestr("routes.txt", "route_id,agency_id,route_short_name,route_long_name,route_type\nT,L,7,,0\n")
            z.writestr("trips.txt", "route_id,service_id,trip_id\nT,WT,X\n")
            z.writestr("stops.txt", "stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station,platform_code\n"
                       "de:14713:13000,Hbf,51.343961,12.380330,0,,\nde:14713:13000::01,Hbf,51.344279,12.379840,0,,\n")
            z.writestr("stop_times.txt", "trip_id,arrival_time,departure_time,stop_id,stop_sequence\nX,08:00:00,08:00:00,de:14713:13000::01,0\nX,08:02:00,08:02:00,de:14713:13000,1\n")
        with zipfile.ZipFile(zhv, "w") as z:
            z.writestr("z.csv", ("\"SeqNo\";\"Type\";\"DHID\";\"Parent\";\"Name\";\"Latitude\";\"Longitude\";\"DelfiName\"\n"
                                 "1;S;de:14713:13000;de:14713:13000;Hbf;51,343958;12,38034;Hbf\n2;Q;de:14713:13000::01;de:14713:13000;Steig A;51,344279;12,37984;-\n").encode())
        subprocess.run([sys.executable, "-I", str(SKRIPT), str(ein), str(aus), "--zhv", str(zhv)], check=True, capture_output=True)
        with zipfile.ZipFile(aus) as z:
            s = {r["stop_id"]: r for r in csv.DictReader(io.StringIO(z.read("stops.txt").decode("utf-8")))}
        self.assertEqual((s["de:14713:13000::01"]["stop_lat"], s["de:14713:13000::01"]["platform_code"]), ("51.344279", "A"))
