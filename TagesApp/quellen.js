/* Woher die TagesApp ihre Daten holt. Das Handy ruft diese Stellen direkt ab, ein eigener Rechner ist nicht nötig.

   Eine weitere Nachrichtenquelle (RSS oder Atom) braucht zwei Dinge, sonst bleibt der Reiter leer:
   1. Sie muss den Abruf aus dem Browser erlauben (Kopfzeile "Access-Control-Allow-Origin"). Viele tun das nicht.
   2. Ihre Adresse muss auch in index.html bei "connect-src" stehen. */
'use strict';
const QUELLEN = {
  nachrichten: [
    { id: 'tagesschau', name: 'tagesschau', url: 'https://www.tagesschau.de/index~rss2.xml' },
    { id: 'nrw', name: 'NRW', url: 'https://www.tagesschau.de/inland/regional/nordrheinwestfalen/index~rss2.xml' },
    { id: 'wirtschaft', name: 'Wirtschaft', url: 'https://www.tagesschau.de/wirtschaft/index~rss2.xml' },
    { id: 'dw', name: 'Deutsche Welle', url: 'https://rss.dw.com/xml/rss-de-all' },
    { id: 'heise', name: 'heise online', url: 'https://www.heise.de/rss/heise-atom.xml' }
  ],
  // Fernsehprogramm: eine kleine Datei je Sender, täglich mehrmals von einem GitHub-Auftrag aus den Daten von free-epg.de erzeugt
  // (tools/tv_umsetzer.py, .github/workflows/tv.yml). Reserve: epg.pw, wenn eine Datei fehlt oder zu alt ist.
  tvDaten: 'https://raw.githubusercontent.com/snoopy-wup/einfachbusbahn-tagesapp/tvdaten/kanal/',
  tv: 'https://epg.pw/api/epg.json',
  kurse: 'https://www.alphavantage.co/query',
  isin: 'https://api.twelvedata.com/symbol_search' // nennt zu einer ISIN die Börsenkürzel, ohne Schlüssel
};
