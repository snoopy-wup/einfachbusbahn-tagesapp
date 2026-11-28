# EinfachBus&Bahn und TagesApp

Zwei kleine, private Web-Apps in deutscher Sprache. Ohne Anmeldung, ohne Zusatzpakete.

| App | Was sie kann | Was sie braucht |
|---|---|---|
| [**EinfachBus&Bahn**](EinfachBusBahn/) | Verbindungen und Abfahrten im VRR, Fahrt merken, Standort und 10 eigene Orte | Browser und Internet |
| [**TagesApp**](TagesApp/) | Nachrichten, ETF-Kurse, Bus & Bahn, Fernsehprogramm, für das iPhone | Python 3 auf einem PC im selben WLAN |

## Starten

**EinfachBus&Bahn:** `EinfachBusBahn/index.html` im Browser öffnen.

**TagesApp:**

```
python TagesApp/server.py --heimnetz
```

Das Fenster nennt die Adresse für das iPhone. Unter Windows genügt ein Doppelklick auf `TagesApp/TagesApp starten.cmd`.

Alles Weitere steht in der [Anleitung](TagesApp/Anleitung.md).

## Hinweise

- Kein Angebot des VRR, von Yahoo, free-epg.de oder der Nachrichtenanbieter. Es besteht keine Verbindung zu ihnen.
- **Fahrplandaten:** Bus & Bahn ist auf die „Nutzungsvereinbarung API“ des VRR ausgerichtet (siehe Anleitung). Eine Zusage des VRR liegt noch nicht vor. Wer den Code selbst nutzt, braucht eine eigene Vereinbarung.
- Für die übrigen Datenquellen sind die Nutzungsbedingungen **nicht geklärt**. Gedacht nur für den privaten Gebrauch; jede Quelle kann sich ändern oder ausfallen.
- Alle Angaben ohne Gewähr. Die Gewinnrechnung bei ETFs ist keine Anlageberatung.
- Es ist keine Lizenz zur Weiterverwendung erteilt.
