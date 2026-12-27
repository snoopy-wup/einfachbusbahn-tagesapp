/* Woher die TagesApp ihre Daten holt. Das Handy ruft diese Stellen direkt ab, ein eigener Rechner ist nicht nötig.
   Die Nachrichtenquellen stehen in nachrichten.js. */
'use strict';
const QUELLEN = {
  // Feeds, die der Browser nicht selbst abrufen darf: von einem GitHub-Auftrag geholt (tools/news_umsetzer.py, .github/workflows/news.yml)
  newsDaten: 'https://raw.githubusercontent.com/snoopy-wup/einfachbusbahn-tagesapp/newsdaten/quelle/',
  // Fernsehprogramm: eine kleine Datei je Sender, täglich mehrmals von einem GitHub-Auftrag aus den Daten von free-epg.de erzeugt
  // (tools/tv_umsetzer.py, .github/workflows/tv.yml). Reserve: epg.pw, wenn eine Datei fehlt oder zu alt ist.
  tvDaten: 'https://raw.githubusercontent.com/snoopy-wup/einfachbusbahn-tagesapp/tvdaten/kanal/',
  tv: 'https://epg.pw/api/epg.json',
  kurse: 'https://www.alphavantage.co/query',
  isin: 'https://api.twelvedata.com/symbol_search' // nennt zu einer ISIN die Börsenkürzel, ohne Schlüssel
};
