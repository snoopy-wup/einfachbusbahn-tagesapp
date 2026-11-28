# EinfachVRR und TagesApp

Stand: 28.11.2026. Zwei private Web-Apps, ohne Anmeldung, ohne PIN, ohne Sperren.

| App | Was sie kann | Was sie braucht |
|---|---|---|
| **EinfachVRR** (Ordner `EinfachVRR`) | Verbindungen und Abfahrten im VRR, im Browser | nur Internet |
| **TagesApp** (Ordner `TagesApp`) | Nachrichten, ETF, Bus & Bahn, Fernsehen auf dem iPhone | diesen PC, eingeschaltet, und dasselbe WLAN |

## EinfachVRR benutzen

Am PC: `EinfachVRR\index.html` doppelt anklicken.
Am iPhone (im WLAN zu Hause): die Adresse der TagesApp (unten) mit `/einfachvrr/` dahinter.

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
- **Bus & Bahn:** wie EinfachVRR.
- **TV:** Jetzt, 20:15, 22:00 oder eigene Uhrzeit, heute oder morgen. „Sender wählen“ legt Auswahl und Reihenfolge fest. Antippen zeigt Beschreibung und spätere Sendungen.
  **Bezahlsender Mit / Ohne:** „Ohne“ blendet Bezahlsender in der Liste und bei „Sender wählen“ aus; die Auswahl bleibt erhalten.
  Welche Sender als Bezahlsender gelten, steht in `TagesApp\bezahlsender.txt`. Die Liste ist von Hand erstellt und kann Fehler enthalten.

Bricht die Verbindung zum PC ab, während die App offen ist, bleibt der letzte Stand mit Hinweis stehen. Bus & Bahn fragt den VRR direkt.

## Quellen anpassen

`TagesApp\quellen.json` (nach Änderungen den Dienst neu starten): weitere Nachrichtenfeeds (RSS) mit `id`, `name`, `url`; `tv` ist die Adresse der Programmdatei (XMLTV).

## Grenzen

- **Nicht auf einem echten iPhone geprüft.** Geprüft im Browser am PC in iPhone-Größe.
- Alle Quellen sind nur für den privaten Gebrauch gedacht. Nutzungsbedingungen sind **nicht geklärt**: VRR-Auskunft (ohne Dokumentation), Yahoo Finance (Kurse verzögert), free-epg.de (Betreiber unbekannt), die Nachrichtenfeeds. Jede Quelle kann sich ändern oder ausfallen.
- Gewinnrechnung ohne Gebühren, Steuern und Ausschüttungen, nur bei Kursen in Euro.
- Eintragungen liegen nur auf dem Gerät. Wird die App vom Home-Bildschirm gelöscht, sind sie weg.
- Für den VRR-Teil führt der Browser ein Skript vom VRR-Server aus (anders erlaubt die Auskunft keinen Abruf).

## Prüfen (nach Änderungen)

```powershell
python TagesApp\test_server.py
```

Rechenlogik im Browser: im Projektordner `python -m http.server 8765 --bind 127.0.0.1` starten und `http://localhost:8765/TagesApp/test_apps.html` öffnen.
