"""Prüfungen zum Nachrichten-Umsetzer (ohne Netz):  python tools/test_news_umsetzer.py"""
import json
import os
import sys
import tempfile
import unittest
from urllib.parse import urlsplit

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import news_umsetzer as n  # noqa: E402

APP = os.path.join(HIER, "..", "TagesApp")

RSS = """<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Alt &amp;amp; gut</title><link>https://example.org/a</link><description>&lt;p&gt;Ein &lt;b&gt;Satz&lt;/b&gt;.&lt;/p&gt;&lt;p&gt;Zwei.&lt;/p&gt;&lt;script&gt;x()&lt;/script&gt;</description><pubDate>Fri, 27 Nov 2026 10:00:00 +0100</pubDate></item>
<item><title>Neu</title><link>https://example.org/b</link><pubDate>Sat, 28 Nov 2026 10:00:00 +0100</pubDate></item>
<item><title>Doppelt</title><link>https://example.org/b</link></item>
<item><title>Böse</title><link>javascript:alert(1)</link></item>
</channel></rss>""".encode()

ATOM = """<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Titel</title>
<link rel="self" href="https://example.org/self"/><link href="https://example.org/x"/><updated>2026-11-28T14:35:00+01:00</updated>
<summary type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml">Kurz <b>und</b> gut</div></summary></entry></feed>""".encode()


class Lesen(unittest.TestCase):
    def test_rss(self):
        m = n.meldungen(RSS)
        self.assertEqual([x["title"] for x in m], ["Neu", "Alt & gut"])
        self.assertEqual(m[1]["teaser"], "Ein Satz. Zwei.")
        self.assertEqual(m[1]["date"], 1795770000000)

    def test_feedordnung(self):
        self.assertEqual([x["title"] for x in n.meldungen(RSS, True)], ["Alt & gut", "Neu"])

    def test_atom(self):
        m = n.meldungen(ATOM)
        self.assertEqual((m[0]["title"], m[0]["link"], m[0]["teaser"]), ("Titel", "https://example.org/x", "Kurz und gut"))

    def test_nur_pfad(self):
        xml = b"<rss><channel><item><title>A</title><link>/x/y</link></item></channel></rss>"
        self.assertEqual(n.meldungen(xml, False, "https://example.org/feed/1")[0]["link"], "https://example.org/x/y")
        self.assertEqual(n.meldungen(xml), [])

    def test_kurz(self):
        self.assertEqual(n.rein("Wort " * 100, 20), "Wort Wort Wort Wort …")


class Liste(unittest.TestCase):
    def setUp(self):
        self.liste = n.quellen(os.path.join(APP, "nachrichten.js"))

    def test_angaben(self):
        ids = [q["id"] for q in self.liste]
        self.assertEqual(len(ids), len(set(ids)), "doppelte id")
        for q in self.liste:
            self.assertRegex(q["id"], r"^[a-z0-9-]+$")
            self.assertIn(q["art"], ("direkt", "umweg", "seite"))
            self.assertTrue(q["name"] and q["gruppe"])
            self.assertTrue(q["url"].startswith("https://"), q["id"])

    def test_direkte_quellen_stehen_in_der_csp(self):
        with open(os.path.join(APP, "index.html"), encoding="utf-8") as f:
            seite = f.read()
        erlaubt = seite.split("connect-src ")[1].split(";")[0].split()
        for q in self.liste:
            if q["art"] == "direkt":
                self.assertIn("https://" + urlsplit(q["url"]).netloc, erlaubt, q["id"])


class Ablegen(unittest.TestCase):
    def test_alter_stand_bleibt_bei_stoerung(self):
        liste = [{"id": "gut", "art": "umweg", "url": "g"}, {"id": "kaputt", "art": "umweg", "url": "k"},
                 {"id": "selbst", "art": "direkt", "url": "s"}]

        def holen(url):
            if url == "g":
                return RSS
            raise OSError("weg")

        with tempfile.TemporaryDirectory() as d:
            alt, ziel = os.path.join(d, "alt"), os.path.join(d, "neu")
            os.makedirs(alt)
            with open(os.path.join(alt, "kaputt.json"), "w", encoding="utf-8") as f:
                f.write('{"stand":"2026-11-01T00:00:00Z","items":[]}')
            frisch, fehler = n.umsetzen(liste, ziel, alt, 1795856400, holen)
            self.assertEqual((frisch, fehler), (1, ["kaputt"]))
            self.assertEqual(sorted(os.listdir(ziel)), ["_stand.json", "gut.json", "kaputt.json"])
            gut = json.load(open(os.path.join(ziel, "gut.json"), encoding="utf-8"))
            self.assertEqual((gut["stand"], len(gut["items"])), ("2026-11-28T09:00:00Z", 2))
            self.assertIn("2026-11-01", open(os.path.join(ziel, "kaputt.json"), encoding="utf-8").read())


if __name__ == "__main__":
    unittest.main()
