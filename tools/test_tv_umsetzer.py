"""Prüfungen für tv_umsetzer.py:  python tools/test_tv_umsetzer.py"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tv_umsetzer as t

XML = """<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <channel id="3sat.de"><display-name>DE - 3sat</display-name></channel>
  <channel id="zdf.de"><display-name>DE - ZDF HD</display-name><display-name>DE - ZDF</display-name></channel>
  <channel id="x.de"><display-name>DE - Unbekannt</display-name></channel>
  <programme start="20261205190000 +0100" stop="20261205200000 +0100" channel="3sat.de"><title lang="de">Doku &amp; mehr</title><desc lang="de">Ein langer Text.</desc></programme>
  <programme start="20261205200000 +0100" stop="20261205213000 +0100" channel="3sat.de"><title lang="de">Film</title></programme>
  <programme start="20261201100000 +0100" stop="20261201110000 +0100" channel="3sat.de"><title lang="de">Alt</title></programme>
  <programme start="20261230100000 +0100" stop="20261230110000 +0100" channel="3sat.de"><title lang="de">Zu weit</title></programme>
  <programme start="20261205190000 +0100" stop="20261205193000 +0100" channel="zdf.de"><title lang="de">heute</title></programme>
  <programme start="20261205190000 +0100" stop="20261205193000 +0100" channel="x.de"><title lang="de">egal</title></programme>
  <programme start="20261205200000 +0100" stop="20261205200000 +0100" channel="zdf.de"><title lang="de"></title></programme>
</tv>
""".encode("utf-8")
JETZT = t.xmltv_zeit("20261205190500 +0100")


class Pruefungen(unittest.TestCase):
    def test_schluessel(self):
        self.assertEqual(t.kanal_schluessel("DE - 3sat"), "3sat")
        self.assertEqual(t.kanal_schluessel("Fix & Foxi"), "fixfoxi")
        self.assertEqual(t.kanal_schluessel("ARD alpha"), "ardalpha")
        self.assertEqual(t.kanal_schluessel("Münchner TV"), "münchnertv")
        self.assertEqual(t.kanal_schluessel("ANIXE+"), "anixe+")

    def test_zeit(self):
        self.assertEqual(t.xmltv_zeit("20261205190000 +0100"), t.xmltv_zeit("20261205180000 +0000"))
        self.assertEqual(t.xmltv_zeit("20261205190000 -0500"), t.xmltv_zeit("20261206000000 +0000"))
        self.assertIsNone(t.xmltv_zeit("kaputt"))
        self.assertIsNone(t.xmltv_zeit(None))

    def test_kurz(self):
        self.assertEqual(t.kurz("  a   b \n c "), "a b c")
        lang = ("Wort " * 200).strip()
        k = t.kurz(lang)
        self.assertTrue(k.endswith(" …") and len(k) <= t.DESC_MAX + 3 and not k.endswith("Wo …"))

    def test_umsetzen(self):
        r = t.umsetzen(XML, ["3sat", "ZDF", "Gibtsnicht"], JETZT)
        self.assertEqual(sorted(r), ["3sat", "zdf"])
        titel = [s[2] for s in r["3sat"]]
        self.assertEqual(titel, ["Doku & mehr", "Film"])           # alt und zu weit entfallen, Reihenfolge nach Beginn
        self.assertEqual(r["3sat"][0][3], "Ein langer Text.")
        self.assertEqual(r["3sat"][1][3], "")
        self.assertEqual(r["3sat"][0][0], t.xmltv_zeit("20261205190000 +0100"))
        self.assertEqual(len(r["zdf"]), 1)                        # Sendung ohne Titel entfällt; zweiter Anzeigename "ZDF" passt

    def test_schreiben_und_form(self):
        r = t.umsetzen(XML, ["3sat"], JETZT)
        with tempfile.TemporaryDirectory() as d:
            t.schreiben(r, d, JETZT)
            import json
            j = json.load(open(os.path.join(d, "3sat.json"), encoding="utf-8"))
            self.assertEqual(j["von"], "free-epg.de")
            self.assertEqual(len(j["shows"][0]), 5)
            self.assertEqual(json.load(open(os.path.join(d, "_stand.json")))["sender"], 1)

    def test_sender_der_app(self):
        pfad = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "TagesApp", "tv-sender.js")
        namen = t.app_sender(pfad)
        self.assertGreater(len(namen), 200)
        self.assertIn("3sat", namen)


if __name__ == "__main__":
    unittest.main(verbosity=2)
