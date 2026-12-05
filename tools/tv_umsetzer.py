"""Fernsehprogramm für die TagesApp: holt die Programmdaten von free-epg.de (XMLTV) und schreibt je Sender eine kleine JSON-Datei.

Warum: Die frühere Quelle epg.pw antwortet nicht mehr, und free-epg.de erlaubt den Abruf aus dem Browser nicht (kein CORS). Dieses Skript läuft
bei GitHub (siehe .github/workflows/tv.yml) und legt die Dateien so ab, dass die TagesApp sie direkt abrufen kann.

Aufruf:  python tools/tv_umsetzer.py [--quelle datei.xml|.xml.gz|url] [--sender TagesApp/tv-sender.js] [--ziel pfad] [--jetzt Sekunden]

Ausgabe: <ziel>/<schluessel>.json mit {"stand": ISO-Zeit, "von": "free-epg.de", "shows": [[Beginn, Ende, Titel, Beschreibung, ""], ...]} (Sekunden seit 1970)
         <ziel>/_stand.json mit der Zahl der Sender und dem Stand.
Der Schlüssel ist der Sendername wie in der App (tv-sender.js), kleingeschrieben und auf [a-z0-9äöüß+] verkürzt (wie D.channelKey in daten.js).
"""
import argparse
import gzip
import json
import os
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

QUELLE = "https://www.free-epg.de/api/epg/de.xml.gz"
VORLAUF = 6 * 3600          # Sendungen, die vor so vielen Sekunden endeten, bleiben noch drin
VORAUS = 3 * 86400          # so weit nach vorn
DESC_MAX = 400


def kanal_schluessel(name):
    """Genau wie D.channelKey in TagesApp/daten.js."""
    s = re.sub(r"^\s*DE\s*-\s*", "", str(name or ""))
    return re.sub(r"[^a-z0-9äöüß+]", "", s.lower())


def app_sender(pfad):
    """Sendernamen der App aus tv-sender.js (Zeilen der Form  "Name": 12345,)."""
    text = open(pfad, encoding="utf-8").read()
    return [m.group(1) for m in re.finditer(r'^\s*"([^"]+)"\s*:\s*\d+', text, re.M)]


def xmltv_zeit(text):
    """'20261204180000 +0100' -> Sekunden seit 1970 (oder None)."""
    m = re.match(r"^\s*(\d{14})\s*([+-]\d{4})?\s*$", text or "")
    if not m:
        return None
    t = datetime.strptime(m.group(1), "%Y%m%d%H%M%S")
    z = m.group(2) or "+0000"
    versatz = (int(z[1:3]) * 3600 + int(z[3:5]) * 60) * (1 if z[0] == "+" else -1)
    return int(t.replace(tzinfo=timezone.utc).timestamp()) - versatz


def kurz(text):
    """Beschreibung glätten und bei zu langem Text an einer Wortgrenze mit „ …“ enden lassen."""
    t = re.sub(r"\s+", " ", (text or "").strip())
    if len(t) <= DESC_MAX:
        return t
    schnitt = t[:DESC_MAX]
    stelle = schnitt.rfind(" ")
    return (schnitt[:stelle] if stelle > 0 else schnitt).rstrip(" ,;:.") + " …"


def lies(quelle):
    """XMLTV-Text aus Datei oder Adresse (.gz wird entpackt)."""
    if re.match(r"^https?://", quelle):
        req = urllib.request.Request(quelle, headers={"User-Agent": "TagesApp-Programmdaten (privat)"})
        daten = urllib.request.urlopen(req, timeout=120).read()
    else:
        daten = open(quelle, "rb").read()
    if daten[:2] == b"\x1f\x8b":
        daten = gzip.decompress(daten)
    return daten


def umsetzen(xml_bytes, sender_namen, jetzt):
    """Gibt {schluessel: [[start, ende, titel, text, ""], ...]} für die gewünschten Sender zurück."""
    wunsch = {}
    for n in sender_namen:
        wunsch.setdefault(kanal_schluessel(n), n)
    id_zu_schluessel = {}
    sendungen = {}
    for _, e in ET.iterparse(__import__("io").BytesIO(xml_bytes), events=("end",)):
        if e.tag == "channel":
            cid = e.get("id")
            namen = [d.text or "" for d in e.findall("display-name")]
            for n in namen:
                k = kanal_schluessel(n)
                if k in wunsch and k not in sendungen:
                    id_zu_schluessel[cid] = k
                    sendungen[k] = {}
                    break
            e.clear()
        elif e.tag == "programme":
            k = id_zu_schluessel.get(e.get("channel"))
            if k:
                a, b = xmltv_zeit(e.get("start")), xmltv_zeit(e.get("stop"))
                titel = (e.findtext("title") or "").strip()
                if a is not None and b is not None and titel and b >= jetzt - VORLAUF and a <= jetzt + VORAUS:
                    sendungen[k][a] = [a, max(b, a), titel, kurz(e.findtext("desc")), ""]
            e.clear()
    return {k: [v[a] for a in sorted(v)] for k, v in sendungen.items() if v}


def schreiben(ergebnis, ziel, jetzt):
    os.makedirs(ziel, exist_ok=True)
    stand = datetime.fromtimestamp(jetzt, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for k, shows in ergebnis.items():
        with open(os.path.join(ziel, k + ".json"), "w", encoding="utf-8") as f:
            json.dump({"stand": stand, "von": "free-epg.de", "shows": shows}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(ziel, "_stand.json"), "w", encoding="utf-8") as f:
        json.dump({"stand": stand, "sender": len(ergebnis)}, f, ensure_ascii=False)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--quelle", default=QUELLE)
    p.add_argument("--sender", default=os.path.join("TagesApp", "tv-sender.js"))
    p.add_argument("--ziel", default="kanal")
    p.add_argument("--jetzt", type=int, default=0)
    a = p.parse_args()
    jetzt = a.jetzt or int(time.time())
    namen = app_sender(a.sender)
    ergebnis = umsetzen(lies(a.quelle), namen, jetzt)
    # Ohne genug Sender ist etwas schiefgegangen: lieber nichts veröffentlichen als einen leeren Stand
    if len(ergebnis) < max(20, len(namen) // 3):
        print("Zu wenige Sender (%d von %d): nichts geschrieben" % (len(ergebnis), len(namen)), file=sys.stderr)
        sys.exit(1)
    schreiben(ergebnis, a.ziel, jetzt)
    print("%d von %d Sendern geschrieben nach %s" % (len(ergebnis), len(namen), a.ziel))


if __name__ == "__main__":
    main()
