"""Tests für apps/worker/scripts/gtfs_profil.py mit dem synthetischen Feed tests/fixtures/gtfs-mini.

Aufruf aus dem Repo-Wurzelverzeichnis:  python3 -I -m unittest discover -s tests/worker -v
"""
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
import zipfile

REPO = pathlib.Path(__file__).resolve().parents[2]
FIXTURE = REPO / "tests/fixtures/gtfs-mini"
SKRIPT = REPO / "apps/worker/scripts/gtfs_profil.py"


class GtfsProfilTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        zip_pfad = pathlib.Path(cls.tmp.name) / "mini.zip"
        with zipfile.ZipFile(zip_pfad, "w") as z:
            for f in sorted(FIXTURE.glob("*.txt")):
                z.write(f, f.name)
        json_pfad = pathlib.Path(cls.tmp.name) / "profil.json"
        # Über den normalen Einstiegspunkt (Kommandozeile) aufrufen.
        subprocess.run([sys.executable, "-I", str(SKRIPT), str(zip_pfad), "--json", str(json_pfad)],
                       check=True, capture_output=True)
        cls.p = json.loads(json_pfad.read_text(encoding="utf-8"))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_zaehlungen(self):
        self.assertEqual(self.p["betreiber_anzahl"], 2)
        self.assertEqual(self.p["stops"], {"1": 2, "0": 3})
        self.assertEqual(self.p["trips_anzahl"], 2)
        self.assertEqual(self.p["stop_times_anzahl"], 5)
        self.assertEqual(self.p["trips_ohne_stop_times"], 0)

    def test_verkehrsarten_und_fernverkehr(self):
        self.assertEqual(self.p["routes_nach_typ"], {"Bus": 1, "Bahn": 1})
        self.assertEqual(self.p["fern_routes_nach_gattung"], {"ICE": 1})

    def test_betriebstage_mit_ausnahmen(self):
        # Mo 30.11. bis Fr 11.12. = 10 Werktage, minus 08.12., plus Sa 12.12.
        tage = self.p["fahrten_pro_tag"]
        self.assertEqual(self.p["gueltig_von"], "2026-11-30")
        self.assertEqual(self.p["gueltig_bis"], "2026-12-12")
        self.assertEqual(len(tage), 10)
        self.assertNotIn("2026-12-08", tage)
        self.assertNotIn("2026-12-05", tage)  # Samstag ohne Ausnahme
        self.assertEqual(tage["2026-12-12"], 2)

    def test_zeiten_nach_mitternacht(self):
        # Halt 23:59, Folgehalt 24:12 gehört zum selben Betriebstag
        self.assertEqual(self.p["max_zeit_nach_mitternacht"], "24:12")

    def _pruefe(self, *args):
        json_pfad = pathlib.Path(self.tmp.name) / "profil.json"
        return subprocess.run([sys.executable, "-I", str(REPO / "apps/worker/scripts/stand_pruefen.py"),
                               str(json_pfad), *args], capture_output=True, text=True)

    def test_pruefung_mini_bestanden(self):
        r = self._pruefe("--mini", "--heute", "2026-12-01")
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_pruefung_deutschlandschwellen_lehnen_mini_ab(self):
        r = self._pruefe("--heute", "2026-12-01")
        self.assertEqual(r.returncode, 1)
        self.assertIn("FEHL Betreiber", r.stdout)

    def test_pruefung_abgelaufener_stand(self):
        r = self._pruefe("--mini", "--heute", "2026-12-13")
        self.assertEqual(r.returncode, 1)
        self.assertIn("FEHL Resttage", r.stdout)


if __name__ == "__main__":
    unittest.main()
