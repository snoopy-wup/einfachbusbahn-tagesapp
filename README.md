# EinfachVRR und TagesApp

Zwei kleine, private Web-Apps in deutscher Sprache. Ohne Anmeldung, ohne Zusatzpakete.

| App | Was sie kann | Was sie braucht |
|---|---|---|
| [**EinfachVRR**](EinfachVRR/) | Verbindungen und Abfahrten im VRR, Fahrt merken, Standort und 10 eigene Orte | Browser und Internet |
| [**TagesApp**](TagesApp/) | Nachrichten, ETF-Kurse, Bus & Bahn, Fernsehprogramm, für das iPhone | Python 3 auf einem PC im selben WLAN |

## Starten

**EinfachVRR:** `EinfachVRR/index.html` im Browser öffnen.

**TagesApp:**

```
python TagesApp/server.py --heimnetz
```

Das Fenster nennt die Adresse für das iPhone. Unter Windows genügt ein Doppelklick auf `TagesApp/TagesApp starten.cmd`.

Alles Weitere steht in der [Anleitung](TagesApp/Anleitung.md).

## Hinweise

- Kein Angebot des VRR, von Yahoo, free-epg.de oder der Nachrichtenanbieter. Es besteht keine Verbindung zu ihnen.
- Die Nutzungsbedingungen der Datenquellen sind **nicht geklärt**. Gedacht nur für den privaten Gebrauch; jede Quelle kann sich ändern oder ausfallen.
- Alle Angaben ohne Gewähr. Die Gewinnrechnung bei ETFs ist keine Anlageberatung.
- Es ist keine Lizenz zur Weiterverwendung erteilt.
