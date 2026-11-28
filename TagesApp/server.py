#!/usr/bin/env python3
"""TagesApp: kleiner Dienst auf dem PC für die iPhone-App (nur Python, keine Zusatzpakete).

Er liefert die App aus und holt, was der Browser nicht selbst abrufen darf: Nachrichten (RSS), ETF-Kurse (Yahoo Finance)
und das Fernsehprogramm (XMLTV). Der VRR wird direkt vom Handy abgefragt. Gespeicherte ETFs, Sender und Haltestellen
liegen nur auf dem Handy; an die Kursquelle geht nur das Börsenkürzel bzw. das Suchwort.

Start:  python server.py              (nur auf diesem PC erreichbar, http://localhost:8780)
        python server.py --heimnetz   (auch für das iPhone im gleichen WLAN; siehe Anleitung.md)
"""
import argparse
import datetime as dt
import gzip
import html
import io
import ipaddress
import json
import os
import re
import socket
import sys
import threading
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE / "web"
VRR = HERE.parent / "EinfachBusBahn"
CACHE_DIR = HERE / "cache"
SOURCES_FILE = HERE / "quellen.json"
PAY_FILE = HERE / "bezahlsender.txt"

DEFAULT_SOURCES = {
    "nachrichten": [
        {"id": "tagesschau", "name": "tagesschau", "url": "https://www.tagesschau.de/index~rss2.xml"},
        # Die Zeiten dieses Feeds sind unzuverlässig: Reihenfolge des Feeds behalten
        {"id": "dlf", "name": "Deutschlandfunk", "url": "https://www.deutschlandfunk.de/nachrichten-100.rss", "feedordnung": True},
        {"id": "zdf", "name": "ZDFheute", "url": "https://www.zdfheute.de/rss/zdf/nachrichten"},
        {"id": "wz", "name": "WZ Wuppertal", "url": "https://www.wz.de/nrw/wuppertal/feed.rss"},
    ],
    "tv": "https://www.free-epg.de/api/epg/de.xml.gz",
}

USER_AGENT = "Mozilla/5.0 (TagesApp; private)"


def log(*parts):
    if sys.stderr:  # mit pythonw gibt es keine Ausgabe
        print(time.strftime("%H:%M:%S"), *parts, file=sys.stderr, flush=True)


def download(url, limit=8 * 1024 * 1024, timeout=25, headers=None):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Antwort zu groß")
        if r.headers.get("Content-Encoding", "").lower() == "gzip":
            data = gzip.GzipFile(fileobj=io.BytesIO(data)).read(limit * 4)
        return data


# ---------------------------------------------------------------- Zwischenspeicher

class Cache:
    """Holt Werte höchstens alle ttl Sekunden neu. Klappt das nicht, kommt der alte Stand mit dem Vermerk "alt"."""

    def __init__(self, size=600):
        self.size = size
        self.data = {}
        self.locks = {}
        self.guard = threading.Lock()

    def get(self, key, ttl, loader):
        with self.guard:
            lock = self.locks.setdefault(key, threading.Lock())
        with lock:
            hit = self.data.get(key)
            if hit and time.time() - hit[1] < ttl:
                return hit[0], hit[1], False
            try:
                value = loader()
            except Exception as e:
                log("Abruf fehlgeschlagen:", key, "-", type(e).__name__, e)
                if hit:
                    return hit[0], hit[1], True
                raise
            now = time.time()
            with self.guard:
                self.data[key] = (value, now)
                while len(self.data) > self.size:
                    oldest = min(self.data, key=lambda k: self.data[k][1])
                    self.data.pop(oldest, None)
                    self.locks.pop(oldest, None)
            return value, now, False


CACHE = Cache()


# ---------------------------------------------------------------- Nachrichten

def plain_text(markup, limit=280):
    text = re.sub(r"(?s)<(script|style)\b.*?</\1>", " ", markup or "")
    text = re.sub(r"<[^>]*>", " ", text)
    text = re.sub(r"\s+", " ", html.unescape(text)).strip()
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(" ,;:.") + " …"


def news_time(text):
    if not text:
        return None
    try:
        d = parsedate_to_datetime(text.strip())
    except (TypeError, ValueError, IndexError):
        try:
            d = dt.datetime.fromisoformat(text.strip().replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return int(d.timestamp() * 1000)


def parse_feed(xml, keep_order=False, limit=30):
    root = ET.fromstring(xml)
    items, seen = [], set()
    for item in root.iter("item"):
        title = plain_text(item.findtext("title"), 220)
        link = (item.findtext("link") or "").strip()
        if not title or not link.lower().startswith(("https://", "http://")) or link in seen:
            continue
        seen.add(link)
        # manche Feeds (WZ) führen den reinen Text in einem eigenen Feld
        teaser = item.findtext("{http://rp-online/rss/namespace}description") or item.findtext("description")
        items.append({"title": title, "link": link, "teaser": plain_text(teaser), "date": news_time(item.findtext("pubDate"))})
    if not keep_order:
        items.sort(key=lambda i: i["date"] or 0, reverse=True)
    return items[:limit]


def load_news(source):
    items = parse_feed(download(source["url"]), source.get("feedordnung", False))
    if not items:
        raise ValueError("keine Meldungen")
    return items


# ---------------------------------------------------------------- ETF-Kurse

YAHOO = "https://query1.finance.yahoo.com"
RANGES = {"1d": ("1d", "5m", 60), "1w": ("5d", "15m", 180), "1m": ("1mo", "1d", 900),
          "1y": ("1y", "1d", 1800), "5y": ("5y", "1wk", 3600), "max": ("max", "1mo", 3600)}
SYMBOL = re.compile(r"^(?!.*\.\.)[A-Za-z0-9^=.\-]{1,20}$")
EXCHANGES = [(".DE", "Xetra"), (".F", "Frankfurt"), (".DU", "Düsseldorf"), (".MU", "München"), (".SG", "Stuttgart"),
             (".HM", "Hamburg"), (".HA", "Hannover"), (".BE", "Berlin"), (".AS", "Amsterdam"), (".PA", "Paris"),
             (".MI", "Mailand"), (".VI", "Wien"), (".L", "London"), (".SW", "Schweiz")]


def exchange_rank(symbol):
    for i, (suffix, _) in enumerate(EXCHANGES[:12]):
        if symbol.endswith(suffix):
            return i
    return 12


def exchange_name(symbol, fallback=""):
    for suffix, name in EXCHANGES:
        if symbol.endswith(suffix):
            return name
    return fallback or ""


def number(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0 else None


def parse_chart(data):
    result = json.loads(data)["chart"]["result"][0]
    meta = result["meta"]
    times = result.get("timestamp") or []
    quote = (result.get("indicators", {}).get("quote") or [{}])[0]
    closes = quote.get("close") or []
    points = [[t * 1000, round(v, 5)] for t, v in zip(times, closes) if number(v)]
    price = number(meta.get("regularMarketPrice")) or (points[-1][1] if points else None)
    if not price:
        raise ValueError("kein Kurs")
    return {
        "symbol": meta.get("symbol", ""),
        "name": meta.get("longName") or meta.get("shortName") or meta.get("symbol", ""),
        "exchange": exchange_name(meta.get("symbol", ""), meta.get("fullExchangeName", "")),
        "currency": meta.get("currency", ""),
        "price": price,
        "previousClose": number(meta.get("previousClose")) or number(meta.get("chartPreviousClose")),
        "time": int(meta.get("regularMarketTime") or 0) * 1000,
        "points": points,
    }


def chart_url(symbol, query):
    return f"{YAHOO}/v8/finance/chart/{urllib.parse.quote(symbol, safe='')}?{query}"


def load_chart(symbol, key):
    span, interval, _ = RANGES[key]
    return parse_chart(download(chart_url(symbol, f"range={span}&interval={interval}")))


def day_start(text):
    """Beginn eines Tages "JJJJ-MM-TT" in Sekunden (UTC reicht, gesucht wird der nächste Handelstag)."""
    d = dt.date.fromisoformat(text)
    return int(dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc).timestamp()) - 2 * 3600


def parse_close(data, since):
    result = json.loads(data)["chart"]["result"][0]
    closes = (result.get("indicators", {}).get("quote") or [{}])[0].get("close") or []
    for t, v in zip(result.get("timestamp") or [], closes):
        if t >= since and number(v):
            return {"price": round(v, 5), "time": t * 1000, "currency": result["meta"].get("currency", "")}
    return {"price": None}


def load_close(symbol, date):
    since = day_start(date)
    return parse_close(download(chart_url(symbol, f"period1={since}&period2={since + 15 * 86400}&interval=1d")), since)


def parse_search(data):
    hits = []
    for q in json.loads(data).get("quotes", []):
        symbol = q.get("symbol", "")
        if SYMBOL.match(symbol) and q.get("quoteType") in ("ETF", "MUTUALFUND", "EQUITY"):
            hits.append({"symbol": symbol, "name": q.get("longname") or q.get("shortname") or symbol,
                         "type": q.get("quoteType"), "exchange": exchange_name(symbol, q.get("exchDisp") or q.get("exchange", ""))})
    return hits


def search_url(text):
    return f"{YAHOO}/v1/finance/search?quotesCount=15&newsCount=0&q={urllib.parse.quote(text, safe='')}"


def load_search(text, fetch=None):
    fetch = fetch or (lambda q: parse_search(download(search_url(q))))
    found = {h["symbol"]: h for h in fetch(text)}
    # Zu einer ISIN nennt die Quelle oft nur einen Platz im Ausland: dann auch nach dem Namen suchen
    if found and not any(s.endswith(".DE") for s in found):
        name = " ".join(next(iter(found.values()))["name"].split()[:4])
        try:
            for h in fetch(name):
                found.setdefault(h["symbol"], h)
        except Exception as e:  # die erste Trefferliste reicht
            log("Zweitsuche fehlgeschlagen:", e)
    return sorted(found.values(), key=lambda h: exchange_rank(h["symbol"]))


# ---------------------------------------------------------------- Fernsehprogramm

def channel_key(name):
    return re.sub(r"[^a-z0-9äöüß+]", "", re.sub(r"^\s*DE\s*-\s*", "", name or "").lower())


def tv_time(text):
    """XMLTV-Zeit "20261125201500 +0100" als Sekunden seit 1970, sonst None."""
    m = re.match(r"^\s*(\d{12}(?:\d\d)?)\s*(Z|[+-]\d{4})?\s*$", text or "")
    if not m:
        return None
    digits, zone = m.group(1), m.group(2)
    try:
        d = dt.datetime.strptime(digits.ljust(14, "0"), "%Y%m%d%H%M%S")
    except ValueError:
        return None
    if zone and zone != "Z":
        offset = dt.timedelta(hours=int(zone[1:3]), minutes=int(zone[3:5]))
        d = d.replace(tzinfo=dt.timezone(offset if zone[0] == "+" else -offset))
    elif zone == "Z":
        d = d.replace(tzinfo=dt.timezone.utc)
    # ohne Zone: Ortszeit des PCs
    return int(d.timestamp())


class PayList:
    """Bezahlsender nach bezahlsender.txt: ganzer Name, oder mit Stern am Anfang bzw. Ende."""

    def __init__(self, lines=()):
        self.rules = []
        for line in lines:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            key = channel_key(line.strip("*"))
            if key:
                self.rules.append((line.startswith("*"), key, line.endswith("*")))

    @classmethod
    def load(cls, file):
        try:
            return cls(file.read_text(encoding="utf-8-sig").splitlines())
        except (OSError, UnicodeDecodeError) as e:
            log(f"{file.name} nicht lesbar, kein Sender gilt als Bezahlsender:", e)
            return cls()

    def __contains__(self, name):
        key = channel_key(name)
        return any(key == rule or (open_end and key.startswith(rule)) or (open_start and key.endswith(rule))
                   for open_start, rule, open_end in self.rules)


def tv_text(text):
    return (text or "").replace("\\/", "/").strip()  # manche Einträge der Quelle enthalten "1\/2"


class Limited:
    """Bricht ab, wenn eine entpackte Datei unerwartet riesig ist."""

    def __init__(self, raw, limit):
        self.raw, self.left = raw, limit

    def read(self, n=-1):
        data = self.raw.read(n if n and n > 0 else 65536)
        self.left -= len(data)
        if self.left < 0:
            raise ValueError("Programmdatei zu groß")
        return data


def unpack(data):
    stream = io.BytesIO(data)
    for _ in range(2):  # die Quelle packt je nach Abruf einmal oder zweimal
        head = stream.read(2)
        stream.seek(0)
        if head != b"\x1f\x8b":
            break
        inner = gzip.GzipFile(fileobj=stream)
        first = inner.read(2)
        inner.seek(0)
        if first != b"\x1f\x8b":
            return inner
        stream = io.BytesIO(inner.read(100 * 1024 * 1024))
    return stream


def parse_xmltv(stream, now, past=6 * 3600, future=60 * 3600):
    """{Schlüssel: {"name": …, "shows": [[Beginn, Ende, Titel, Beschreibung, Art]]}} für das Zeitfenster um now."""
    names, shows = {}, {}
    for _, el in ET.iterparse(Limited(stream, 400 * 1024 * 1024)):
        if el.tag == "channel":
            name = (el.findtext("display-name") or "").strip()
            if name:
                names[el.get("id")] = name
            el.clear()
        elif el.tag == "programme":
            start, stop = tv_time(el.get("start")), tv_time(el.get("stop"))
            title = tv_text(el.findtext("title"))
            if title and start is not None and stop is not None and stop > start and stop > now - past and start < now + future:
                sub = tv_text(el.findtext("sub-title"))
                desc = tv_text(el.findtext("desc"))
                if len(desc) > 700:
                    desc = desc[:700].rsplit(" ", 1)[0] + " …"
                desc = "\n".join(x for x in (sub, desc) if x)
                shows.setdefault(el.get("channel"), []).append([start, stop, title, desc, (el.findtext("category") or "").strip()])
            el.clear()
    # Ein Sender kommt oft doppelt vor: die Fassung "DE - …" mit den meisten Sendungen gewinnt
    best = {}
    for cid, name in names.items():
        mine = shows.get(cid)
        key = channel_key(name)
        if not mine or not key:
            continue
        rank = (name.startswith("DE - "), len(mine))
        if key not in best or rank > best[key][0]:
            best[key] = (rank, re.sub(r"^DE - ", "", name), mine)
    return {key: {"name": name, "shows": sorted(mine, key=lambda s: s[0])} for key, (_, name, mine) in best.items()}


class TvStore:
    EVERY = 3 * 3600
    RETRY = 10 * 60

    def __init__(self, url, cache_file, pay=None):
        self.url, self.file = url, cache_file
        self.pay = pay or PayList()
        self.channels, self.fetched, self.error, self.loading = {}, 0, "", False
        self.tried = 0
        self.lock = threading.Lock()
        try:
            saved = json.loads(gzip.decompress(cache_file.read_bytes()))
            if saved.get("url") == url:
                self.channels, self.fetched = saved["channels"], saved["fetched"]
        except (OSError, ValueError, KeyError):
            pass

    def update(self):
        """Startet bei Bedarf das Laden im Hintergrund."""
        with self.lock:
            now = time.time()
            if self.loading or now - self.fetched < self.EVERY or now - self.tried < (self.RETRY if self.error else 0):
                return
            self.loading, self.tried = True, now
        threading.Thread(target=self._load, daemon=True).start()

    def _load(self):
        try:
            log("TV-Programm wird geladen …")
            data = download(self.url, limit=120 * 1024 * 1024, timeout=90) if self.url else b""
            channels = parse_xmltv(unpack(data), time.time())
            if not channels:
                raise ValueError("kein Programm gefunden")
            self.channels, self.fetched, self.error = channels, time.time(), ""
            self.file.parent.mkdir(parents=True, exist_ok=True)
            part = self.file.with_suffix(".part")
            part.write_bytes(gzip.compress(json.dumps({"url": self.url, "fetched": self.fetched, "channels": channels}).encode(), 5))
            os.replace(part, self.file)
            log("TV-Programm geladen:", len(channels), "Sender")
        except Exception as e:
            self.error = "Das Fernsehprogramm konnte nicht geladen werden."
            log("TV-Fehler:", type(e).__name__, e)
        finally:
            self.loading = False

    def state(self):
        return {"fetched": int(self.fetched * 1000), "loading": self.loading, "error": self.error}

    def names(self):
        names = sorted((c["name"] for c in self.channels.values()), key=str.casefold)
        return {**self.state(), "channels": names, "pay": [n for n in names if n in self.pay]}

    def program(self, wanted, now=None):
        now = now or time.time()
        out = []
        for name in wanted[:60]:
            c = self.channels.get(channel_key(name))
            out.append({"name": name, "found": bool(c), "pay": (c["name"] if c else name) in self.pay,
                        "shows": [s for s in c["shows"] if s[1] > now - 3 * 3600] if c else []})
        return {**self.state(), "channels": out}


# ---------------------------------------------------------------- Webserver

TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json; charset=utf-8"}
# Fahrplanauskunft: die Server, die in EinfachBusBahn/config.js eingetragen werden können
VRR_SERVERS = "https://efa.vrr.de https://openservice-test.vrr.de https://openservice.vrr.de"
CSP = (f"default-src 'self'; script-src 'self' {VRR_SERVERS}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")


class BadRequest(Exception):
    pass


def static_file(path):
    """Datei zu einem Pfad der Adresse oder None. Nur die beiden App-Ordner, nur bekannte Dateiarten."""
    for prefix, base in (("/vrr/", VRR), ("/einfachbusbahn/", VRR), ("/", WEB)):
        if path.startswith(prefix):
            rest = path[len(prefix):] or "index.html"
            if any(part.startswith(".") for part in rest.split("/")) or "\\" in rest or ":" in rest or "\0" in rest:
                return None
            file = (base / rest).resolve()
            if file.suffix in TYPES and file.is_file() and file.is_relative_to(base.resolve()):
                return file
            return None
    return None


class App:
    def __init__(self, sources, cache=CACHE, tv=None):
        self.news = {s["id"]: s for s in sources.get("nachrichten", [])}
        self.cache = cache
        self.tv = tv or TvStore(sources.get("tv", ""), CACHE_DIR / "tv.json.gz", PayList.load(PAY_FILE))

    def cached(self, key, ttl, loader):
        value, fetched, stale = self.cache.get(key, ttl, loader)
        return {"data": value, "fetched": int(fetched * 1000), "stale": stale}

    def api(self, path, query):
        def one(name, pattern=None, limit=80):
            v = (query.get(name) or [""])[0].strip()
            if not v or len(v) > limit or (pattern and not pattern.match(v)):
                raise BadRequest(name)
            return v

        if path == "/api/ping":  # die App sieht damit nach, ob der PC noch erreichbar ist
            return {"ok": True}
        if path == "/api/sources":
            return {"news": [{"id": s["id"], "name": s["name"]} for s in self.news.values()]}
        if path == "/api/news":
            source = self.news.get(one("source"))
            if not source:
                raise BadRequest("source")
            return self.cached("news:" + source["id"], 300, lambda: load_news(source))
        if path == "/api/quote":
            symbol, key = one("symbol", SYMBOL), one("range")
            if key not in RANGES:
                raise BadRequest("range")
            return self.cached(f"quote:{symbol}:{key}", RANGES[key][2], lambda: load_chart(symbol, key))
        if path == "/api/search":
            text = one("q")
            return self.cached("search:" + text.lower(), 3600, lambda: load_search(text))
        if path == "/api/close":
            symbol, date = one("symbol", SYMBOL), one("date", re.compile(r"^\d{4}-\d\d-\d\d$"))
            try:
                day = dt.date.fromisoformat(date)
            except ValueError:
                raise BadRequest("date") from None
            if not 1970 <= day.year <= dt.date.today().year + 1 or day > dt.date.today():
                raise BadRequest("date")
            return self.cached(f"close:{symbol}:{date}", 3600, lambda: load_close(symbol, date))
        if path == "/api/tv/channels":
            self.tv.update()
            return self.tv.names()
        if path == "/api/tv":
            self.tv.update()
            return self.tv.program([n for n in one("channels", limit=2000).split("|") if n])
        return None


def make_handler(app):
    class Handler(BaseHTTPRequestHandler):
        server_version = "TagesApp"
        sys_version = ""
        timeout = 60

        def do_GET(self):
            url = urllib.parse.urlsplit(self.path)
            path = urllib.parse.unquote(url.path)
            if path.startswith("/api/"):
                return self.serve_api(path, urllib.parse.parse_qs(url.query))
            if path in ("/einfachbusbahn", "/vrr"):
                return self.send(301, b"", "text/plain", {"Location": path[1:] + "/"})
            file = static_file(path)
            if not file:
                return self.send(404, "Nicht gefunden".encode(), "text/plain; charset=utf-8")
            self.send(200, file.read_bytes(), TYPES[file.suffix], {"Cache-Control": "no-cache", "Content-Security-Policy": CSP})

        do_HEAD = do_GET

        def serve_api(self, path, query):
            try:
                result, code = app.api(path, query), 200
                if result is None:
                    result, code = {"error": "Unbekannte Anfrage."}, 404
            except BadRequest as e:
                result, code = {"error": f"Ungültige Angabe: {e}"}, 400
            except Exception as e:
                log("Fehler bei", path, "-", type(e).__name__, e)
                result, code = {"error": "Die Datenquelle antwortet gerade nicht."}, 502
            body = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode()
            self.send(code, body, "application/json; charset=utf-8", {"Cache-Control": "no-store"})

        def send(self, code, body, ctype, headers=None):
            headers = dict(headers or {})
            if len(body) > 1400 and not ctype.startswith("image/") and "gzip" in self.headers.get("Accept-Encoding", ""):
                body = gzip.compress(body, 5)
                headers["Content-Encoding"] = "gzip"
            try:
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Referrer-Policy", "no-referrer")
                for k, v in headers.items():
                    self.send_header(k, v)
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)
            except (ConnectionError, TimeoutError):
                pass  # das Handy hat die Verbindung beendet

        def log_message(self, fmt, *args):
            pass

    return Handler


HOME_NETS = [ipaddress.ip_network(n) for n in
             ("127.0.0.0/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16")]


def home_address(text):
    """Gehört die Adresse zu diesem PC oder einem privaten Heimnetz?"""
    try:
        ip = ipaddress.ip_address(text)
    except ValueError:
        return False
    return any(ip in net for net in HOME_NETS)


def lan_address():
    """Adresse dieses PCs im Heimnetz (es wird nichts verschickt) oder ""."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            ip = s.getsockname()[0]
    except OSError:
        return ""
    return ip if home_address(ip) and not ip.startswith(("127.", "169.254.")) else ""


class Server(ThreadingHTTPServer):
    daemon_threads = True
    # Unter Windows dürften sonst zwei Dienste denselben Anschluss belegen
    allow_reuse_address = os.name != "nt"
    home_only = False

    def verify_request(self, request, client_address):
        # im Heimnetz-Betrieb: Anfragen von außerhalb privater Netze gar nicht erst annehmen
        return not self.home_only or home_address(client_address[0])


def load_sources(file=SOURCES_FILE):
    if not file.exists():
        file.write_text(json.dumps(DEFAULT_SOURCES, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    sources = json.loads(file.read_text(encoding="utf-8"))
    for s in sources.get("nachrichten", []):
        if not all(isinstance(s.get(k), str) and s[k] for k in ("id", "name", "url")) or not s["url"].startswith("http"):
            raise SystemExit(f"{file.name}: Jede Nachrichtenquelle braucht id, name und eine url mit http(s).")
    return sources


def main():
    parser = argparse.ArgumentParser(description="TagesApp-Dienst")
    parser.add_argument("--heimnetz", action="store_true", help="auch für Geräte im eigenen WLAN/LAN erreichbar")
    parser.add_argument("--port", type=int, default=8780)
    args = parser.parse_args()
    host = "0.0.0.0" if args.heimnetz else "127.0.0.1"
    app = App(load_sources())
    try:
        server = Server((host, args.port), make_handler(app))
    except OSError as e:
        raise SystemExit(f"Anschluss {args.port} ist nicht frei (läuft die TagesApp schon?): {e}")
    server.home_only = args.heimnetz
    app.tv.update()

    def keep_fresh():
        while True:
            time.sleep(600)
            app.tv.update()

    threading.Thread(target=keep_fresh, daemon=True).start()
    log(f"TagesApp läuft. Auf diesem PC: http://localhost:{args.port}  (Ende mit Strg+C)")
    if args.heimnetz:
        log("Am iPhone (gleiches WLAN) in Safari öffnen:")
        log(f"    http://{socket.gethostname().lower()}.local:{args.port}")
        ip = lan_address()
        if ip:
            log(f"    oder  http://{ip}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
