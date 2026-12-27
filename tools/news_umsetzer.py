"""Nachrichten für die TagesApp: holt die Feeds, die der Browser nicht selbst abrufen darf, und schreibt je Quelle eine kleine JSON-Datei.

Läuft bei GitHub (siehe .github/workflows/news.yml). Welche Quellen es sind, steht in TagesApp/nachrichten.js (art "umweg").

Aufruf:  python tools/news_umsetzer.py [--liste TagesApp/nachrichten.js] [--ziel pfad] [--alt pfad-des-letzten-Stands] [--jetzt Sekunden]

Ausgabe: <ziel>/<id>.json mit {"stand": ISO-Zeit, "items": [{"title", "link", "teaser", "date"}]} (date in Millisekunden oder null)
         <ziel>/_stand.json mit Stand und den Quellen, die diesmal nicht geantwortet haben.
Antwortet eine Quelle nicht, bleibt ihre Datei vom letzten Mal stehen (mit ihrem alten Stand, die App warnt dann).
"""
import argparse
import concurrent.futures
import email.utils
import gzip
import html
import json
import os
import re
import shutil
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from urllib.parse import urljoin

AGENT = "TagesApp-Nachrichten (privat)"
MAX_BYTES = 10 * 1024 * 1024
ANZAHL = 30
TITEL_MAX = 220
TEXT_MAX = 200  # nur ein kurzer Anriss: die ganze Meldung liest man beim Anbieter


def quellen(pfad):
    """Die Liste aus nachrichten.js (reines JSON zwischen den Marken)."""
    with open(pfad, encoding="utf-8") as f:
        text = f.read()
    m = re.search(r"/\*ANFANG\*/(.*)/\*ENDE\*/", text, re.S)
    if not m:
        raise ValueError("Marken /*ANFANG*/ … /*ENDE*/ fehlen in " + pfad)
    return json.loads(m.group(1))


def rein(markup, grenze):
    """Reiner Text aus einem Feld, das auch HTML enthalten darf."""
    t = re.sub(r"(?is)<(script|style)\b.*?</\1\s*>", " ", markup or "")
    t = re.sub(r"(?i)</(p|div|li|h\d)\s*>|<br\s*/?>", r"\g<0> ", t)
    t = re.sub(r"<[a-zA-Z/!][^>]*>", "", t)
    t = re.sub(r"\s+", " ", html.unescape(t)).strip()
    if len(t) <= grenze:
        return t
    schnitt = t[:grenze]
    stelle = schnitt.rfind(" ")
    return (schnitt[:stelle] if stelle > 0 else schnitt).rstrip(" ,;:.") + " …"


def zeit(text):
    """RFC-822- oder ISO-Zeit in Millisekunden seit 1970, sonst None."""
    t = (text or "").strip()
    if not t:
        return None
    try:
        d = email.utils.parsedate_to_datetime(t)
    except (TypeError, ValueError, IndexError):
        try:
            d = datetime.fromisoformat(t.replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return int(d.timestamp() * 1000)


def name(element):
    return element.tag.rsplit("}", 1)[-1]


def meldungen(xml_bytes, feedordnung=False, basis=""):
    """Die Meldungen eines RSS- oder Atom-Feeds, neueste zuerst (feedordnung: Reihenfolge des Feeds behalten)."""
    wurzel = ET.fromstring(xml_bytes.lstrip())
    ergebnis, gesehen = [], set()
    for eintrag in wurzel.iter():
        if name(eintrag) not in ("item", "entry"):
            continue
        felder, link = {}, ""
        for kind in eintrag:
            k = name(kind)
            if k == "link" and kind.get("href") is not None:
                if kind.get("rel", "alternate") == "alternate" and not link:
                    link = kind.get("href").strip()
                continue
            wert = "".join(kind.itertext()).strip()
            if wert and k not in felder:
                felder[k] = wert
        link = link or felder.get("link", "")
        if basis and link.startswith("/"):  # manche Feeds nennen nur den Pfad
            link = urljoin(basis, link)
        titel = rein(felder.get("title"), TITEL_MAX)
        if not titel or not re.match(r"(?i)^https?://", link) or link in gesehen:
            continue
        gesehen.add(link)
        datum = next((z for z in (zeit(felder.get(k)) for k in ("pubDate", "date", "published", "updated")) if z is not None), None)
        ergebnis.append({"title": titel, "link": link, "teaser": rein(felder.get("description") or felder.get("summary"), TEXT_MAX), "date": datum})
    if not feedordnung:
        ergebnis.sort(key=lambda m: m["date"] or 0, reverse=True)
    return ergebnis[:ANZAHL]


def lade(url):
    anfrage = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Encoding": "gzip",
                                                   "Accept": "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5"})
    with urllib.request.urlopen(anfrage, timeout=30) as antwort:
        daten = antwort.read(MAX_BYTES + 1)
        if antwort.headers.get("Content-Encoding") == "gzip":
            daten = gzip.decompress(daten)
    if len(daten) > MAX_BYTES:
        raise ValueError("Antwort zu groß")
    return daten


def umsetzen(liste, ziel, alt, jetzt, holen=lade):
    """Schreibt die Dateien; gibt (Zahl der frisch geholten, Liste der gescheiterten ids) zurück."""
    os.makedirs(ziel, exist_ok=True)
    stand = datetime.fromtimestamp(jetzt, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    wunsch = [q for q in liste if q.get("art") == "umweg"]

    def eine(q):
        try:
            items = meldungen(holen(q["url"]), q.get("feedordnung", False), q["url"])
            if not items:
                raise ValueError("keine Meldungen")
            return q, items, None
        except Exception as e:  # eine kaputte Quelle darf die anderen nicht aufhalten
            return q, None, "%s: %s" % (type(e).__name__, e)

    frisch, fehler = 0, []
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for q, items, grund in pool.map(eine, wunsch):
            datei = q["id"] + ".json"
            if items:
                with open(os.path.join(ziel, datei), "w", encoding="utf-8") as f:
                    json.dump({"stand": stand, "items": items}, f, ensure_ascii=False, separators=(",", ":"))
                frisch += 1
                continue
            fehler.append(q["id"])
            print("nicht geholt: %s (%s)" % (q["id"], grund), file=sys.stderr)
            vorher = os.path.join(alt, datei) if alt else ""
            if vorher and os.path.isfile(vorher):
                shutil.copyfile(vorher, os.path.join(ziel, datei))
    with open(os.path.join(ziel, "_stand.json"), "w", encoding="utf-8") as f:
        json.dump({"stand": stand, "frisch": frisch, "fehler": fehler}, f, ensure_ascii=False)
    return frisch, fehler


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--liste", default=os.path.join("TagesApp", "nachrichten.js"))
    p.add_argument("--ziel", default="quelle")
    p.add_argument("--alt", default="")
    p.add_argument("--jetzt", type=int, default=0)
    a = p.parse_args()
    liste = quellen(a.liste)
    frisch, fehler = umsetzen(liste, a.ziel, a.alt, a.jetzt or int(time.time()))
    print("%d Quellen geholt, %d ohne Antwort" % (frisch, len(fehler)))
    # Antwortet fast nichts, stimmt etwas Grundsätzliches nicht: dann nichts ablegen
    if frisch < (frisch + len(fehler)) // 3:
        sys.exit(1)


if __name__ == "__main__":
    main()
