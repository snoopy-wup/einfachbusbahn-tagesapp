# EinfachBus&Bahn und TagesApp

Stand: 28.11.2026. Zwei private Web-Apps, ohne Anmeldung, ohne PIN, ohne Sperren.

| App | Was sie kann | Was sie braucht |
|---|---|---|
| **EinfachBus&Bahn** (Ordner `EinfachBusBahn`) | Verbindungen und Abfahrten im VRR, im Browser | nur Internet |
| **TagesApp** (Ordner `TagesApp`) | Nachrichten, ETF, Bus & Bahn, Fernsehen auf dem iPhone | diesen PC, eingeschaltet, und dasselbe WLAN |

## EinfachBus&Bahn benutzen

Am PC: `EinfachBusBahn\index.html` doppelt anklicken.
Am iPhone (im WLAN zu Hause): die Adresse der TagesApp (unten) mit `/einfachbusbahn/` dahinter.

- **Verbindung:** „Von“ und „Nach“ antippen und lostippen. Sobald beides gewählt ist, wird gesucht.
- **Jetzt / Abfahrt / Ankunft:** für eine eigene Zeit Datum und Uhrzeit wählen, dann „Verbindung suchen“.
- Eine Verbindung antippen zeigt Gleise, Zwischenhalte und Umsteigezeit. **„Diese Fahrt merken“** hält sie oben fest und zeigt den nächsten Schritt.
- **Abfahrten:** Haltestelle wählen oder „Haltestellen in der Nähe“.

### Meine Orte (Standort und 10 eigene Plätze)

Beim Antippen von „Von“ oder „Nach“ stehen große Tasten bereit: **Mein Standort** und die **Plätze 1 bis 10**.
Darüber tippt man wie bisher frei eine Haltestelle, Straße oder ein Ziel ein.

- Einen leeren Platz antippen → Ort wählen, auf Wunsch einen Namen vergeben („Zuhause“, „Arbeit“) → Speichern.
- Oder bei der Suche den **Stern** antippen: Der Ort kommt auf den nächsten freien Platz.
- **„Meine Orte“** (unter der Suche): ändern, umbenennen, leeren, Reihenfolge.
- Bei den Abfahrten erscheinen die gespeicherten Haltestellen als Schnellwahl.
- Die Orte liegen auf dem Gerät. „Mein Standort“ geht nur, wenn die App über `https` (oder direkt am PC) läuft.
- Der Stern bei „Meine Strecken“ merkt wie bisher ganze Strecken.

## TagesApp auf das iPhone bringen

### 1. Am PC starten

`TagesApp\TagesApp starten.cmd` doppelt anklicken. Das Fenster offen lassen. Es nennt die Adresse für das iPhone.
Probe am PC: <http://localhost:8780>

### 2. Am iPhone öffnen

1. Das iPhone muss im **gleichen WLAN** wie der PC sein.
2. In **Safari** eine der beiden Adressen aus dem Fenster öffnen: `http://<Name-des-PCs>.local:8780`
   oder, wenn das nicht lädt, die Zahlen-Adresse.
3. Teilen-Taste → **Zum Home-Bildschirm** → Hinzufügen. Ab jetzt startet die TagesApp wie eine App.

**Bei einer Adresse bleiben:** Das iPhone speichert ETFs, Sender und Haltestellen je Adresse. Bei einer anderen Adresse trägt man sie neu ein.
Wer die Zahlen-Adresse nutzt, sollte dem PC im Router eine feste Adresse geben.

**Firewall:** Fragt Windows beim Start, nur „Private Netzwerke“ erlauben.

**Wer kann zugreifen?** Jedes Gerät im eigenen Netz kann die Seite öffnen. Der Dienst gibt nur öffentliche Daten aus, deine Eintragungen bleiben auf dem iPhone.
Anfragen von außerhalb privater Netze weist er ab.

### Was zu Hause im WLAN nicht geht

Die Adresse beginnt mit `http`. Deshalb:

- **Unterwegs** lässt sich die TagesApp nicht nutzen.
- Ohne laufenden PC **startet sie nicht**.
- „Mein Standort“ geht nicht, „Haltestellen in der Nähe“ fehlt (das iPhone gibt den Standort nur an `https`-Seiten).

### 3. Dauerbetrieb

Die TagesApp braucht den PC eingeschaltet (nicht im Ruhezustand) und den laufenden Dienst. Start mit Windows:
Windows-Taste + R, `shell:startup` eingeben, dort eine neue Verknüpfung anlegen mit diesem Ziel:

```
"<Ordner>\TagesApp\TagesApp starten.cmd"
```

In den Eigenschaften der Verknüpfung bei **Ausführen** „Minimiert“ wählen.

## TagesApp benutzen

- **Nachrichten:** oben die Quelle wählen. Antippen öffnet die ganze Meldung beim Anbieter.
- **ETF:** „ETF hinzufügen“, am besten mit der ISIN suchen und **Xetra** wählen. Betrag, Kaufdatum und Kaufkurs sind freiwillig; mit ihnen zeigt die App Wert und Gewinn. Antippen zeigt das Diagramm (1 Tag bis gesamte Zeit); mit dem Finger darüberfahren zeigt einzelne Werte.
- **Bus & Bahn:** wie EinfachBus&Bahn.
- **TV:** Jetzt, 20:15, 22:00 oder eigene Uhrzeit, heute oder morgen. „Sender wählen“ legt Auswahl und Reihenfolge fest. Antippen zeigt Beschreibung und spätere Sendungen.
  **Bezahlsender Mit / Ohne:** „Ohne“ blendet Bezahlsender in der Liste und bei „Sender wählen“ aus; die Auswahl bleibt erhalten.
  Welche Sender als Bezahlsender gelten, steht in `TagesApp\bezahlsender.txt`. Die Liste ist von Hand erstellt und kann Fehler enthalten.

Bus & Bahn fragt den VRR direkt.

### Warnung „Keine Aktualisierung“

Wird nicht mehr aktualisiert, erscheint **oben auf der angezeigten Seite** ein brauner Balken mit dem Grund, dem Stand der Anzeige und „Neu laden“:

| Fall | Warnung |
|---|---|
| Handy ohne Netz | sofort: „Kein Datenempfang“ |
| PC nicht erreichbar | nach spätestens etwa 30 Sekunden (Nachrichten, ETF, TV) |
| Quelle oder VRR antwortet nicht | beim nächsten misslungenen Abruf |
| lange nichts Neues | Bus & Bahn 3 Minuten, ETF 10 Minuten, Nachrichten 12 Minuten, TV 8 Stunden |
| Liste, die nicht von selbst lädt (nach „Früher“/„Später“ oder für eine spätere Zeit) | nach 10 Minuten |

Sobald wieder Daten kommen, verschwindet der Balken.

## VRR-Nutzungsvereinbarung (gilt für Bus & Bahn in beiden Apps)

Ausgerichtet auf die [„Nutzungsvereinbarung API“](https://www.opendata-oepnv.de/ht/en/standards/nutzungsvereinbarung-api) (Version 1.0, 16.04.2018). **Eine Zusage des VRR liegt noch nicht vor**; den Zugang beantragt man per Mail mit Projektbeschreibung an `opendata-oepnv@vrr.de`.

| Vorgabe | So macht es die App |
|---|---|
| § 3.1 Live-Abfragen | Aktuelle Zeiten und Abfahrten werden nicht gespeichert. Von „Meine Fahrt“ bleiben nur die geplanten Angaben auf dem Gerät. Angezeigtes lädt von selbst nach (vom VRR noch zu bestätigen) |
| § 4.3 Quellenangabe | Unter Suchtreffern, Verbindungen, Abfahrten und Fahrt: der vorgeschriebene Satz und ein Link zum VRR |
| § 6.2 gegen Massenabruf | Suche erst ab 3 Zeichen; höchstens 30 Anfragen je Minute und 600 je Stunde pro Gerät |
| §§ 6.2, 7.3 Abschalten, Löschen | Abschalter: Die Fahrplanauskunft stoppt und löscht die gespeicherten Fahrplandaten (auch „Meine Orte“), sobald das Gerät die neue Einstellung geladen hat |

**Einstellungen** stehen in `EinfachBusBahn\config.js`:

| Eintrag | Bedeutung |
|---|---|
| `server` | Server der Auskunft, zurzeit `https://efa.vrr.de/standard/`. Testserver: `https://openservice-test.vrr.de/openservice/` (laut VRR nicht für den Produktivbetrieb) |
| `quelle` | Ziel des Quellen-Links; der VRR benennt die Seite noch |
| `aktiv` | `false` schaltet ab und löscht |
| `proMinute`, `proStunde` | Abrufgrenzen |

Noch offen: zugewiesener Server, ob der Browser direkt abfragen darf (§ 3.2; sonst ist ein eigener Zwischenserver nötig), Logo und Link des VRR.

## Quellen anpassen

`TagesApp\quellen.json` (nach Änderungen den Dienst neu starten): weitere Nachrichtenfeeds (RSS) mit `id`, `name`, `url`; `tv` ist die Adresse der Programmdatei (XMLTV).

## Grenzen

- **Nicht auf einem echten iPhone geprüft.** Geprüft im Browser am PC in iPhone-Größe.
- Alle Quellen sind nur für den privaten Gebrauch gedacht. Für den VRR siehe oben. Für Yahoo Finance (Kurse verzögert), free-epg.de (Betreiber unbekannt) und die Nachrichtenfeeds sind die Nutzungsbedingungen **nicht geklärt**. Jede Quelle kann sich ändern oder ausfallen.
- Gewinnrechnung ohne Gebühren, Steuern und Ausschüttungen, nur bei Kursen in Euro.
- Eintragungen liegen nur auf dem Gerät. Wird die App vom Home-Bildschirm gelöscht, sind sie weg.
- Für den VRR-Teil führt der Browser ein Skript vom VRR-Server aus (anders erlaubt die Auskunft keinen Abruf).

## Prüfen (nach Änderungen)

```powershell
python TagesApp\test_server.py
```

Rechenlogik im Browser: im Projektordner `python -m http.server 8765 --bind 127.0.0.1` starten und `http://localhost:8765/TagesApp/test_apps.html` öffnen.
