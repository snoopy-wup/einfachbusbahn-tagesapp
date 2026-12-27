# EinfachBus&Bahn und TagesApp

Stand: 28.11.2026. Zwei Web-Apps ohne Anmeldung, ohne PIN, ohne Sperren. **Beide laufen ohne eigenen PC:** Die Seiten liegen bei GitHub Pages, das iPhone holt die Daten selbst bei den Quellen.

| App | Was sie kann | Adresse |
|---|---|---|
| **TagesApp** | Nachrichten, ETF, Bus & Bahn, Fernsehen | <https://snoopy-wup.github.io/einfachbusbahn-tagesapp/TagesApp/> |
| **EinfachBus&Bahn** | Verbindungen und Abfahrten im VRR | <https://snoopy-wup.github.io/einfachbusbahn-tagesapp/EinfachBusBahn/> |

Beide zur Auswahl: <https://snoopy-wup.github.io/einfachbusbahn-tagesapp/>

## Auf das iPhone bringen

1. Die Adresse in **Safari** öffnen.
2. Teilen-Taste → **Zum Home-Bildschirm** → Hinzufügen.
3. Ab jetzt die App **über das neue Symbol** starten und dort alles eintragen. Das iPhone speichert für das Symbol getrennt von Safari.

Es geht im WLAN und unterwegs. Ohne Netz startet die TagesApp mit dem letzten Stand und zeigt die Warnung „Keine Aktualisierung“.
Wer früher die Fassung vom PC genutzt hat, trägt ETFs, Sender und Orte neu ein (neue Adresse).

## ETF-Kurse einrichten (einmalig)

Die Kurse kommen von **Alpha Vantage**. Dafür braucht es einen eigenen kostenlosen Schlüssel:

1. Im Reiter **ETF** auf „Kostenlosen Schlüssel holen“ tippen und das Formular beim Anbieter ausfüllen.
2. Den angezeigten Schlüssel kopieren, in der App einfügen, **Speichern**.

Der Schlüssel bleibt auf dem iPhone und geht nur an Alpha Vantage. Bitte nicht in die Dateien auf GitHub schreiben.

Was diese Quelle kann und was nicht:

- **Schlusskurse**, einer je Handelstag. Keine Kurse im Tagesverlauf, kein Diagramm „1 Tag“.
- **25 Abrufe am Tag.** Je ETF etwa einer pro Handelstag, die Zeiträume 1 Jahr und länger je ETF einer zusätzlich pro Tag, jede Suche einer.
- Mit einem echten Schlüssel am 28.11.2026 bestätigt: Kurse für Xetra-ETFs kommen an. Nicht jeder ETF ist einzeln geprüft.

### ETF suchen

- Am sichersten mit der **ISIN** aus der Abrechnung (z. B. `IE00B4L5Y983`; `IE` heißt nur, dass der Fonds in Irland sitzt). Die App fragt dazu bei **Twelve Data** nach den Börsenkürzeln, ohne Schlüssel und ohne einen der 25 Abrufe zu verbrauchen.
- Angeboten werden Xetra, Frankfurt, Amsterdam, Paris und London. Am besten **Xetra** wählen.
- **Name oder Börsenkürzel** (z. B. `EUNL`) gehen auch. Unter „Direkt versuchen“ lässt sich ein Xetra-Kürzel auch ohne Treffer hinzufügen.
- Fonds, die nicht an der Börse gehandelt werden, findet die App meist nicht.

## EinfachBus&Bahn benutzen

Dasselbe steht in der TagesApp im Reiter **Bus & Bahn**.

- **Verbindung:** „Von“ und „Nach“ antippen und lostippen. Sobald beides gewählt ist, wird gesucht.
- **Jetzt / Abfahrt / Ankunft:** für eine eigene Zeit Datum und Uhrzeit wählen, dann „Verbindung suchen“.
- Eine Verbindung antippen zeigt Gleise, Zwischenhalte und Umsteigezeit. **„Diese Fahrt merken“** hält sie oben fest und zeigt den nächsten Schritt.
- **Abfahrten:** Haltestelle wählen oder „Haltestellen in der Nähe“.
- **Meldungen:** Betrifft eine Störung, Umleitung, Sperrung oder ein Teilausfall eine Fahrt, zeigt die App ein Warnzeichen mit dem Text des VRR: in der Verbindungsliste („1 Meldung“), bei den Abfahrten unter der Zeile und bei „Meine Fahrt“. Antippen klappt den ganzen Text auf. Die App kennt nur, was der VRR meldet; kommt eine Meldung dort spät, erscheint sie auch hier spät.

### Meine Orte (Standort und 10 eigene Plätze)

Beim Antippen von „Von“ oder „Nach“ stehen große Tasten bereit: **Mein Standort** und die **Plätze 1 bis 10**.
Darüber tippt man wie bisher frei eine Haltestelle, Straße oder ein Ziel ein.

- Einen leeren Platz antippen → Ort wählen, auf Wunsch einen Namen vergeben („Zuhause“, „Arbeit“) → Speichern.
- Oder bei der Suche den **Stern** antippen: Der Ort kommt auf den nächsten freien Platz.
- **„Meine Orte“** (unter der Suche): ändern, umbenennen, leeren, Reihenfolge.
- Bei den Abfahrten erscheinen die gespeicherten Haltestellen als Schnellwahl.
- Die Orte liegen auf dem Gerät. Für „Mein Standort“ fragt das iPhone nach der Erlaubnis.
- Der Stern bei „Meine Strecken“ merkt wie bisher ganze Strecken.

## TagesApp benutzen

- **Nachrichten:** oben die Quelle antippen; eine Meldung antippen öffnet sie beim Anbieter. Bei mehr als acht Quellen lässt sich die obere Zeile seitlich wischen.
  **„Quellen“** (neben dem Stand) öffnet die Auswahl mit 64 Einträgen nach Themen: ankreuzen, dann „Fertig“. Nur Angekreuztes wird angezeigt und vom iPhone abgerufen; die Wahl bleibt auf dem Gerät. Ohne eigene Wahl sind es tagesschau, NRW, Deutsche Welle, Wirtschaft und heise online.
  Drei Arten von Einträgen: Die meisten Feeds holt ein Auftrag bei GitHub etwa alle 30 Minuten (oft mit Verspätung), wenige holt das iPhone selbst, und Einträge „öffnet nur die Webseite“ haben keine Meldungsliste in der App.
- **ETF:** „ETF hinzufügen“, suchen und möglichst **Xetra** wählen. Betrag, Kaufdatum und Kaufkurs sind freiwillig; mit ihnen zeigt die App Wert und Gewinn. Antippen zeigt das Diagramm (1 Woche bis gesamte Zeit); mit dem Finger darüberfahren zeigt einzelne Werte.
- **TV:** Jetzt, 20:15, 22:00 oder eigene Uhrzeit, heute oder morgen. „Sender wählen“ legt Auswahl und Reihenfolge fest. Antippen zeigt Beschreibung und spätere Sendungen.
  **Bezahlsender Mit / Ohne:** „Ohne“ blendet Bezahlsender in der Liste und bei „Sender wählen“ aus; die Auswahl bleibt erhalten.
  Welche Sender als Bezahlsender gelten, steht in `TagesApp/bezahlsender.txt`. Die Liste ist von Hand erstellt und kann Fehler enthalten.

### Warnung „Keine Aktualisierung“

Wird nicht mehr aktualisiert, erscheint **oben auf der angezeigten Seite** ein brauner Balken mit dem Grund, dem Stand der Anzeige und „Neu laden“:

| Fall | Warnung |
|---|---|
| Handy ohne Netz | sofort: „Kein Datenempfang“ |
| Quelle oder VRR antwortet nicht | beim nächsten misslungenen Abruf |
| lange nichts Neues | Bus & Bahn 3 Minuten, Nachrichten 12 Minuten (über GitHub geholte Quellen 3 Stunden), TV 8 Stunden |
| ETF: mehr als zwei Handelstage kein neuer Kurs, oder Tageslimit erreicht | mit Datum bzw. Hinweis |
| Bus-&-Bahn-Liste, die nicht von selbst lädt (nach „Früher“/„Später“ oder für eine spätere Zeit) | nach 10 Minuten |

Sobald wieder Daten kommen, verschwindet der Balken.

## Datenquellen

| Wofür | Quelle | Abruf | Was dazu bekannt ist |
|---|---|---|---|
| Nachrichten | tagesschau.de | höchstens alle 5 Minuten je Ausgabe | Laut Beschreibung eines Gemeinschaftsprojekts privat und nicht kommerziell erlaubt, Veröffentlichen nicht, höchstens 60 Abrufe je Stunde |
| Nachrichten | dw.com, heise.de, computerbase.de, ihk.de | höchstens alle 5 Minuten | Bedingungen nicht geprüft |
| Nachrichten | weitere Feeds (Liste in `TagesApp/nachrichten.js`) | GitHub-Auftrag etwa alle 30 Minuten | Der Auftrag legt Überschrift, Anriss (höchstens 200 Zeichen) und Link **öffentlich** auf dem Zweig `newsdaten` ab. Bedingungen der Anbieter nicht geprüft |
| Fernsehen | free-epg.de, von einem GitHub-Auftrag in kleine Dateien je Sender umgesetzt (`raw.githubusercontent.com`, Zweig `tvdaten`); Reserve epg.pw | je Sender alle 3 Stunden; die Dateien erneuert GitHub alle 3 Stunden | Nur persönlicher Gebrauch. free-epg.de nennt keine Nutzungsbedingungen. epg.pw antwortet seit dem 04.12.2026 nicht mehr (Cloudflare-Fehler 522) |
| ETF-Kurse | alphavantage.co | siehe oben | eigener Schlüssel, Bedingungen des Anbieters |
| ISIN nachschlagen | twelvedata.com | je ISIN höchstens einmal am Tag | Kostenloser Zugang laut Anbieter nicht für gewerbliche Nutzung |
| Bus & Bahn | VRR | laufend, mit Grenze | siehe unten |

Die frühere Fassung nutzte weitere Quellen (Deutschlandfunk, ZDFheute, WZ, Yahoo Finance, free-epg.de). Sie erlauben den Abruf direkt aus dem Browser nicht.

**Was nach außen geht:** Jede Quelle sieht die Netzadresse des iPhones. Alpha Vantage bekommt außerdem Börsenkürzel, Suchwort und Schlüssel, Twelve Data eine gesuchte ISIN, GitHub (raw.githubusercontent.com) den Namen der gewählten Sender, epg.pw nur als Reserve deren Nummern, der VRR die Suchen. Beträge, gemerkte Orte und Listen bleiben auf dem Gerät. GitHub liefert die Seiten aus.

## VRR-Nutzungsvereinbarung (gilt für Bus & Bahn in beiden Apps)

Ausgerichtet auf die [„Nutzungsvereinbarung API“](https://www.opendata-oepnv.de/ht/en/standards/nutzungsvereinbarung-api) (Version 1.0, 16.04.2018). **Eine Zusage des VRR liegt noch nicht vor**, die Seiten sind aber öffentlich erreichbar. Den Zugang beantragt man per Mail mit Projektbeschreibung an `opendata-oepnv@vrr.de`.

| Vorgabe | So macht es die App |
|---|---|
| § 3.1 Live-Abfragen | Aktuelle Zeiten, Abfahrten und Störungsmeldungen werden nicht gespeichert. Von „Meine Fahrt“ bleiben nur die geplanten Angaben auf dem Gerät. Angezeigtes lädt von selbst nach (vom VRR noch zu bestätigen) |
| § 4.3 Quellenangabe | Unter Suchtreffern, Verbindungen, Abfahrten und Fahrt: der vorgeschriebene Satz und ein Link zum VRR |
| § 6.2 gegen Massenabruf | Suche erst ab 3 Zeichen; höchstens 30 Anfragen je Minute und 600 je Stunde pro Gerät |
| §§ 6.2, 7.3 Abschalten, Löschen | Abschalter: Die Fahrplanauskunft stoppt und löscht die gespeicherten Fahrplandaten (auch „Meine Orte“), sobald das Gerät die neue Einstellung geladen hat |

**Einstellungen** stehen in `EinfachBusBahn/config.js`:

| Eintrag | Bedeutung |
|---|---|
| `server` | Server der Auskunft, zurzeit `https://efa.vrr.de/standard/`. Testserver: `https://openservice-test.vrr.de/openservice/` (laut VRR nicht für den Produktivbetrieb) |
| `quelle` | Ziel des Quellen-Links; der VRR benennt die Seite noch |
| `aktiv` | `false` schaltet ab und löscht |
| `proMinute`, `proStunde` | Abrufgrenzen |

Noch offen: zugewiesener Server, ob der Browser direkt abfragen darf (§ 3.2; sonst ist ein eigener Zwischenserver nötig), Logo und Link des VRR.

## Ändern und abschalten

- Eine Änderung, die auf GitHub im Zweig `main` ankommt, ist nach wenigen Minuten online.
- `TagesApp/nachrichten.js`: die wählbaren Nachrichtenquellen. Neue Feeds bekommen `"art": "umweg"`; nach dem Hochladen holt der GitHub-Auftrag sie. `"direkt"` nur, wenn der Anbieter den Abruf aus dem Browser erlaubt (Adresse dann auch in `TagesApp/index.html`).
- Bleiben Nachrichten oder Fernsehprogramm stehen: bei GitHub unter **Actions** nachsehen. GitHub pausiert zeitgesteuerte Aufträge, wenn sich im Projekt 60 Tage nichts ändert; dort lassen sie sich wieder einschalten.
- `TagesApp/tv-sender.js`: Sender und ihre Nummern bei epg.pw.
- Alles offline nehmen: bei GitHub im Projekt unter **Settings → Pages** die Veröffentlichung beenden.

## Grenzen

- **Nicht auf einem echten iPhone geprüft.** Geprüft im Browser am PC in iPhone-Größe.
- Alle Quellen sind nur für den privaten Gebrauch gedacht. Jede kann sich ändern oder ausfallen.
- Das Programm von epg.pw kann Lücken oder falsche Zeiten haben. Die große Gesamtdatei der Quelle war am 28.11.2026 um 8 Stunden verschoben; die App nutzt deshalb den Abruf je Sender, dessen Zeiten dabei stimmten.
- Gewinnrechnung ohne Gebühren, Steuern und Ausschüttungen, nur bei Kursen in Euro.
- Eintragungen liegen nur auf dem Gerät. Wird die App vom Home-Bildschirm gelöscht, sind sie weg.
- Für den VRR-Teil führt der Browser ein Skript vom VRR-Server aus (anders erlaubt die Auskunft keinen Abruf).

## Am PC ansehen und prüfen (nach Änderungen)

Im Projektordner:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

- App: <http://localhost:8765/TagesApp/>
- Prüfungen: <http://localhost:8765/TagesApp/test_apps.html> (müssen alle bestehen)
