"""Prüfungen für den TagesApp-Dienst, ohne Internet.  Aufruf: python test_server.py"""
import gzip
import io
import json
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import server

NOW = server.tv_time("20261128120000 +0100")

FEED = """<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:rp="http://rp-online/rss/namespace"><channel><title>x</title>
<item><title>Alt &amp; gut</title><link>https://example.org/a</link><pubDate>Sat, 28 Nov 2026 08:00:00 +0100</pubDate>
 <description><![CDATA[<img src="x.jpg" alt="Bild"><p>Erster   Absatz &uuml;ber Wuppertal.</p>]]></description></item>
<item><title>Neu</title><link>https://example.org/b</link><pubDate>Sat, 28 Nov 2026 10:00:00 +0100</pubDate>
 <rp:description>Reiner Text</rp:description><description>&lt;b&gt;Mit Bild&lt;/b&gt;</description></item>
<item><title>Böse</title><link>javascript:alert(1)</link></item>
<item><title></title><link>https://example.org/c</link></item>
<item><title>Doppelt</title><link>https://example.org/a</link></item>
</channel></rss>""".encode()


def programme(channel, start, stop, title, extra=""):
    return f'<programme start="{start} +0100" stop="{stop} +0100" channel="{channel}"><title>{title}</title>{extra}</programme>'


XMLTV = ("<tv>"
         '<channel id="ZDF.de"><display-name>DE - ZDF</display-name></channel>'
         '<channel id="76627"><display-name>ZDF</display-name></channel>'
         '<channel id="neo"><display-name>DE - zdf_neo</display-name></channel>'
         '<channel id="orf"><display-name>ORF 1</display-name></channel>'
         '<channel id="leer"><display-name>DE - Ohne Programm</display-name></channel>'
         + programme("ZDF.de", "20261128201500", "20261128214500", "Krimi 1\\/2", "<sub-title>Folge 3</sub-title><desc>Lang</desc><category>Krimi</category>")
         + programme("ZDF.de", "20261128110000", "20261128120000", "Mittag")
         + programme("76627", "20261128201500", "20261128214500", "Andere Fassung")
         + programme("neo", "20261128201500", "20261128214500", "Neo")
         + programme("orf", "20261128201500", "20261128214500", "ORF")
         + programme("ZDF.de", "20261120201500", "20261120214500", "Lange her")
         + programme("ZDF.de", "20261210201500", "20261210214500", "Weit weg")
         + programme("ZDF.de", "20261128230000", "20261128220000", "Ende vor Beginn")
         + "</tv>").encode()


def chart_json(**meta):
    base = {"currency": "EUR", "symbol": "EUNL.DE", "longName": "Welt", "regularMarketPrice": 127.2,
            "chartPreviousClose": 125.8, "regularMarketTime": 1000}
    base.update(meta)
    return json.dumps({"chart": {"result": [{"meta": base, "timestamp": [10, 20, 30, 40],
                                             "indicators": {"quote": [{"close": [100.0, None, 0, 101.5]}]}}]}})


class News(unittest.TestCase):
    def test_feed(self):
        items = server.parse_feed(FEED)
        self.assertEqual([i["title"] for i in items], ["Neu", "Alt & gut"])
        self.assertEqual(items[0]["teaser"], "Reiner Text")
        self.assertEqual(items[1]["teaser"], "Erster Absatz über Wuppertal.")
        self.assertEqual(items[0]["date"], server.news_time("Sat, 28 Nov 2026 09:00:00 +0000"))

    def test_order_kept(self):
        self.assertEqual([i["title"] for i in server.parse_feed(FEED, keep_order=True)], ["Alt & gut", "Neu"])

    def test_teaser_short(self):
        t = server.plain_text("<script>weg()</script>" + "Wort " * 200)
        self.assertTrue(t.endswith("…") and len(t) <= 283 and "weg" not in t)

    def test_time(self):
        self.assertIsNone(server.news_time("irgendwann"))
        self.assertIsNone(server.news_time(None))
        self.assertEqual(server.news_time("2026-11-28T09:00:00Z"), server.news_time("Sat, 28 Nov 2026 10:00:00 +0100"))


class Quotes(unittest.TestCase):
    def test_chart(self):
        c = server.parse_chart(chart_json())
        self.assertEqual(c["points"], [[10000, 100.0], [40000, 101.5]])  # Lücken und Nullen fallen weg
        self.assertEqual((c["price"], c["previousClose"], c["exchange"]), (127.2, 125.8, "Xetra"))

    def test_chart_without_price(self):
        c = server.parse_chart(chart_json(regularMarketPrice=None, previousClose=99.0))
        self.assertEqual((c["price"], c["previousClose"]), (101.5, 99.0))

    def test_close(self):
        self.assertEqual(server.parse_close(chart_json(), 15)["price"], 101.5)
        self.assertIsNone(server.parse_close(chart_json(), 50)["price"])

    def test_symbols(self):
        for good in ("EUNL.DE", "^GDAXI", "BTC-EUR", "EURUSD=X"):
            self.assertTrue(server.SYMBOL.match(good), good)
        for bad in ("", "a/b", "..", "A..B", "x?y", "a b", "X" * 21):
            self.assertFalse(server.SYMBOL.match(bad), bad)

    def test_search_adds_german_listing(self):
        calls = []

        def fetch(q):
            calls.append(q)
            if len(calls) == 1:
                return [{"symbol": "IWDA.L", "name": "iShares Core MSCI World UCITS ETF"}]
            return [{"symbol": "EUNL.DE", "name": "iShares Core"}, {"symbol": "IWDA.L", "name": "x"}]

        hits = server.load_search("IE00B4L5Y983", fetch)
        self.assertEqual([h["symbol"] for h in hits], ["EUNL.DE", "IWDA.L"])
        self.assertEqual(calls[1], "iShares Core MSCI World")

    def test_search_filter(self):
        data = json.dumps({"quotes": [{"symbol": "A.DE", "quoteType": "ETF", "longname": "A"},
                                      {"symbol": "B", "quoteType": "FUTURE"}, {"symbol": "../x", "quoteType": "ETF"}]})
        self.assertEqual([h["symbol"] for h in server.parse_search(data)], ["A.DE"])


class Tv(unittest.TestCase):
    def test_time(self):
        self.assertEqual(server.tv_time("20261128201500 +0100"), server.tv_time("202611281915 +0000"))
        self.assertEqual(server.tv_time("20261128191500 Z"), server.tv_time("20261128201500 +0100"))
        for bad in ("", "abc", "2026", "20261341000000 +0100", None):
            self.assertIsNone(server.tv_time(bad))

    def test_parse(self):
        c = server.parse_xmltv(io.BytesIO(XMLTV), NOW)
        self.assertEqual(sorted(c), ["orf1", "zdf", "zdfneo"])
        self.assertEqual(c["zdf"]["name"], "ZDF")
        self.assertEqual([s[2] for s in c["zdf"]["shows"]], ["Mittag", "Krimi 1/2"])  # DE-Fassung, sortiert, Fenster
        self.assertEqual(c["zdf"]["shows"][1][3:], ["Folge 3\nLang", "Krimi"])

    def test_unpack_plain_once_twice(self):
        for data in (XMLTV, gzip.compress(XMLTV), gzip.compress(gzip.compress(XMLTV))):
            self.assertEqual(server.unpack(data).read(4), b"<tv>")

    def test_channel_key(self):
        self.assertEqual(server.channel_key("DE - zdf_neo"), server.channel_key("ZDFneo"))
        self.assertNotEqual(server.channel_key("SPORT1"), server.channel_key("SPORT1+"))

    def test_pay_rules(self):
        pay = server.PayList(["# Kommentar", "", "Sky*", "*myTeamTV", "SPORT1+", "MTV Live"])
        for name in ("Sky Cinema Action", "SkyKrimi", "DE - Sky One", "Sport 3 - myTeamTV", "SPORT1+", "mtv live"):
            self.assertIn(name, pay)
        for name in ("SPORT1", "MTV", "ZDF", "Kommentar", ""):
            self.assertNotIn(name, pay)

    def test_pay_file(self):
        pay = server.PayList.load(server.PAY_FILE)
        free = ("Das Erste", "ZDF", "zdf_neo", "ZDFinfo", "WDR", "WDR Wuppertal", "3sat", "ARTE", "KiKA", "phoenix", "ONE",
                "RTL", "RTLZWEI", "RTLup", "VOX", "VOXup", "NITRO", "Super RTL", "SAT.1", "SAT.1 GOLD", "ProSieben",
                "ProSieben MAXX", "Kabel Eins", "Kabel Eins Doku", "sixx", "DMAX", "TLC", "Tele 5", "SPORT1", "Eurosport 1",
                "Comedy Central", "Nick", "Disney Channel", "MTV", "WELT", "n-tv", "N24 Doku", "HGTV", "QVC", "BR", "NDR")
        paid = ("Sky Cinema Action", "Sky Sport News", "SkyAtlantic", "DAZN 1", "DAZN 25 Live", "Warner TV Serie",
                "13th Street Universal", "Eurosport 2", "SPORT1+", "RTL Crime", "RTL+ LIVE 2", "MTV 80s", "Nat Geo HD",
                "National Geographic WILD", "1. FC Heidenheim", "VFL Bochum", "Sport Free - myTeamTV", "Canal+ Cinéma",
                "Cartoon Network", "HISTORY", "The HISTORY Channel", "AXN White", "MOTORVISION.TV", "auto motor und sport")
        self.assertEqual([n for n in free if n in pay], [])
        self.assertEqual([n for n in paid if n not in pay], [])

    def test_pay_flag_in_answers(self):
        store = server.TvStore("", Path("gibt-es-nicht"), server.PayList(["Sky*"]))
        store.channels = {"zdf": {"name": "ZDF", "shows": []}, "skyone": {"name": "Sky One", "shows": []}}
        self.assertEqual(store.names()["pay"], ["Sky One"])
        self.assertEqual([c["pay"] for c in store.program(["ZDF", "sky one", "Sky Neu"])["channels"]], [False, True, True])

    def test_store(self):
        with tempfile.TemporaryDirectory() as d:
            file = Path(d) / "tv.json.gz"
            store = server.TvStore("https://example.invalid/tv", file)
            original, now = server.download, int(time.time())
            stamp = lambda t: time.strftime("%Y%m%d%H%M%S +0000", time.gmtime(t))
            xml = (f'<tv><channel id="z"><display-name>DE - ZDF</display-name></channel><programme start="{stamp(now - 60)}" '
                   f'stop="{stamp(now + 600)}" channel="z"><title>Live</title></programme></tv>').encode()
            try:
                server.download = lambda *a, **k: gzip.compress(xml)
                store._load()
                program = store.program(["zdf", "Gibt es nicht"])
                self.assertEqual([(c["name"], c["found"], len(c["shows"])) for c in program["channels"]],
                                 [("zdf", True, 1), ("Gibt es nicht", False, 0)])
                # Neustart: Stand kommt aus der Datei
                self.assertEqual(server.TvStore("https://example.invalid/tv", file).names()["channels"], ["ZDF"])
                # Fehler: alter Stand bleibt
                def broken(*a, **k):
                    raise OSError("kein Netz")
                server.download = broken
                store._load()
                self.assertTrue(store.error and store.channels and not store.loading)
            finally:
                server.download = original


class Caching(unittest.TestCase):
    def test_cache_and_stale(self):
        cache, calls = server.Cache(size=2), []
        load = lambda: calls.append(1) or len(calls)
        self.assertEqual(cache.get("a", 60, load)[0], 1)
        self.assertEqual(cache.get("a", 60, load)[0], 1)
        def broken():
            raise OSError("weg")
        value, _, stale = cache.get("a", 0, broken)
        self.assertEqual((value, stale), (1, True))
        with self.assertRaises(OSError):
            cache.get("neu", 60, broken)
        cache.get("b", 60, load)
        cache.get("c", 60, load)
        self.assertLessEqual(len(cache.data), 2)


class HomeNetwork(unittest.TestCase):
    def test_addresses(self):
        for good in ("127.0.0.1", "192.168.0.23", "10.1.2.3", "172.16.0.1", "172.31.255.254", "169.254.3.4"):
            self.assertTrue(server.home_address(good), good)
        for bad in ("8.8.8.8", "172.32.0.1", "100.64.0.1","193.168.0.1", "", "localhost"):
            self.assertFalse(server.home_address(bad), bad)

    def test_only_home_clients(self):
        s = server.Server.__new__(server.Server)  # ohne Netzanschluss
        s.home_only = True
        self.assertTrue(s.verify_request(None, ("192.168.0.50", 1)))
        self.assertFalse(s.verify_request(None, ("93.184.216.34", 1)))
        s.home_only = False
        self.assertTrue(s.verify_request(None, ("93.184.216.34", 1)))


class Web(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        class FakeTv:
            def update(self): pass
            def names(self): return {"channels": ["ZDF"]}
            def program(self, wanted): return {"channels": wanted}

        app = server.App({"nachrichten": [{"id": "x", "name": "X", "url": "https://example.invalid/feed"}]}, server.Cache(), FakeTv())
        cls.server = server.Server(("127.0.0.1", 0), server.make_handler(app))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def get(self, path, headers=None):
        try:
            with urllib.request.urlopen(urllib.request.Request(self.base + path, headers=headers or {}), timeout=10) as r:
                return r.status, r.headers, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers, e.read()

    def test_pages(self):
        for path in ("/", "/app.js", "/vrr/vrr.js", "/einfachbusbahn/", "/einfachbusbahn/index.html", "/manifest.webmanifest", "/icon-180.png"):
            self.assertEqual(self.get(path)[0], 200, path)
        self.assertIn("script-src 'self' https://efa.vrr.de", self.get("/")[1]["Content-Security-Policy"])

    def test_gzip(self):
        code, headers, body = self.get("/app.js", {"Accept-Encoding": "gzip"})
        self.assertEqual(headers["Content-Encoding"], "gzip")
        self.assertIn(b"App.tabs", gzip.decompress(body))

    def test_nothing_else_is_served(self):
        for path in ("/server.py", "/quellen.json", "/cache/tv.json.gz", "/../server.py", "/..%2fserver.py",
                     "/%2e%2e/server.py", "/vrr/..%2f..%2fTagesApp%2fserver.py", "/vrr/%5c..%5cTagesApp%5cserver.py",
                     "//C:/Windows/win.ini", "/vrr/C:/Windows/win.ini", "//server/share/x.js", "/%00.js", "/.claude/x.json"):
            self.assertEqual(self.get(path)[0], 404, path)

    def test_api(self):
        self.assertEqual(json.loads(self.get("/api/ping")[2]), {"ok": True})
        self.assertEqual(json.loads(self.get("/api/sources")[2]), {"news": [{"id": "x", "name": "X"}]})
        self.assertEqual(json.loads(self.get("/api/tv?channels=ZDF%7CWDR")[2])["channels"], ["ZDF", "WDR"])
        for path in ("/api/news", "/api/news?source=y", "/api/quote?symbol=a%2Fb&range=1d", "/api/quote?symbol=A&range=2d",
                     "/api/close?symbol=A&date=2099-01-01", "/api/close?symbol=A&date=2026-02-30", "/api/search?q=",
                     "/api/search?q=" + "a" * 200, "/api/tv"):
            self.assertEqual(self.get(path)[0], 400, path)
        self.assertEqual(self.get("/api/nix")[0], 404)
        code, _, body = self.get("/api/news?source=x")  # Quelle nicht erreichbar, nichts gemerkt
        self.assertEqual(code, 502)
        self.assertIn("error", json.loads(body))


if __name__ == "__main__":
    unittest.main()
