/* Alle wählbaren Nachrichtenquellen. Welche davon angezeigt und abgerufen werden, wählt man in der App unter „Quellen“.

   art: "direkt"  das Gerät ruft den Feed selbst ab (die Adresse muss dafür auch in index.html bei "connect-src" stehen)
        "umweg"   der Feed erlaubt das nicht: ein GitHub-Auftrag holt ihn (tools/news_umsetzer.py, .github/workflows/news.yml)
        "seite"   es gibt keinen Feed, oder er ist von GitHub aus nicht erreichbar: die App zeigt nur eine Taste, die die Webseite öffnet

   Zwischen den Marken steht reines JSON (der GitHub-Auftrag liest es): doppelte Anführungszeichen, kein Komma am Ende, keine Kommentare. */
'use strict';
const NACHRICHTEN = /*ANFANG*/[
  {"id": "tagesschau", "gruppe": "Allgemein", "name": "tagesschau", "art": "direkt", "standard": true, "url": "https://www.tagesschau.de/index~rss2.xml"},
  {"id": "nrw", "gruppe": "Allgemein", "name": "NRW", "art": "direkt", "standard": true, "url": "https://www.tagesschau.de/inland/regional/nordrheinwestfalen/index~rss2.xml"},
  {"id": "dw", "gruppe": "Allgemein", "name": "Deutsche Welle", "art": "direkt", "standard": true, "url": "https://rss.dw.com/xml/rss-de-all"},
  {"id": "dlf", "gruppe": "Allgemein", "name": "Deutschlandfunk", "art": "umweg", "feedordnung": true, "url": "https://www.deutschlandfunk.de/nachrichten-100.rss"},
  {"id": "zeit", "gruppe": "Allgemein", "name": "ZEIT Online", "art": "umweg", "url": "https://newsfeed.zeit.de/index"},

  {"id": "wirtschaft", "gruppe": "Wirtschaft", "name": "Wirtschaft", "art": "direkt", "standard": true, "url": "https://www.tagesschau.de/wirtschaft/index~rss2.xml"},
  {"id": "handelsblatt", "gruppe": "Wirtschaft", "name": "Handelsblatt", "art": "umweg", "url": "https://www.handelsblatt.com/contentexport/feed/top-themen"},
  {"id": "destatis", "gruppe": "Wirtschaft", "name": "Destatis", "art": "umweg", "url": "https://www.destatis.de/SiteGlobals/Functions/RSSFeed/DE/RSSNewsfeed/Aktuell.xml"},
  {"id": "bundesbank", "gruppe": "Wirtschaft", "name": "Bundesbank", "art": "umweg", "url": "https://www.bundesbank.de/service/rss/de/633286/feed.rss"},

  {"id": "heise", "gruppe": "IT & Technik", "name": "heise online", "art": "direkt", "standard": true, "url": "https://www.heise.de/rss/heise-atom.xml"},
  {"id": "golem", "gruppe": "IT & Technik", "name": "Golem", "art": "umweg", "url": "https://rss.golem.de/rss.php?feed=RSS2.0"},
  {"id": "computerbase", "gruppe": "IT & Technik", "name": "ComputerBase", "art": "direkt", "url": "https://www.computerbase.de/rss/news.xml"},

  {"id": "openai", "gruppe": "Künstliche Intelligenz", "name": "OpenAI", "art": "umweg", "hinweis": "englisch", "url": "https://openai.com/news/rss.xml"},
  {"id": "anthropic", "gruppe": "Künstliche Intelligenz", "name": "Anthropic", "art": "seite", "hinweis": "englisch", "url": "https://www.anthropic.com/news"},
  {"id": "huggingface", "gruppe": "Künstliche Intelligenz", "name": "Hugging Face", "art": "umweg", "hinweis": "englisch", "url": "https://huggingface.co/blog/feed.xml"},
  {"id": "msai", "gruppe": "Künstliche Intelligenz", "name": "Microsoft AI", "art": "umweg", "hinweis": "englisch", "url": "https://news.microsoft.com/source/topics/ai/feed/"},
  {"id": "ollama", "gruppe": "Künstliche Intelligenz", "name": "Ollama", "art": "umweg", "hinweis": "englisch", "url": "https://ollama.com/blog/rss.xml"},

  {"id": "synology", "gruppe": "Synology & Homelab", "name": "Synology Blog", "art": "umweg", "url": "https://blog.synology.com/feed/"},
  {"id": "synology-sicherheit", "gruppe": "Synology & Homelab", "name": "Synology Sicherheit", "art": "umweg", "hinweis": "englisch", "url": "https://www.synology.com/api/rssfeed/security/en-global"},
  {"id": "homeassistant", "gruppe": "Synology & Homelab", "name": "Home Assistant", "art": "umweg", "hinweis": "englisch", "url": "https://www.home-assistant.io/atom.xml"},

  {"id": "docker", "gruppe": "Docker & Automatisierung", "name": "Docker Blog", "art": "umweg", "hinweis": "englisch", "url": "https://www.docker.com/feed/"},
  {"id": "docker-releases", "gruppe": "Docker & Automatisierung", "name": "Docker Releases", "art": "umweg", "hinweis": "neue Versionen (moby)", "url": "https://github.com/moby/moby/releases.atom"},
  {"id": "n8n", "gruppe": "Docker & Automatisierung", "name": "n8n", "art": "umweg", "hinweis": "englisch", "url": "https://blog.n8n.io/rss/"},

  {"id": "bsi", "gruppe": "IT-Sicherheit", "name": "BSI", "art": "umweg", "url": "https://www.bsi.bund.de/SiteGlobals/Functions/RSSFeed/RSSNewsfeed/RSSNewsfeed_Presse_Veranstaltungen.xml"},
  {"id": "certbund", "gruppe": "IT-Sicherheit", "name": "CERT-Bund", "art": "umweg", "hinweis": "Schwachstellen für Fachleute", "url": "https://wid.cert-bund.de/content/public/securityAdvisory/rss"},
  {"id": "buergercert", "gruppe": "IT-Sicherheit", "name": "Bürger-CERT", "art": "umweg", "hinweis": "Schwachstellen für alle", "url": "https://wid.cert-bund.de/content/public/buergercert/rss"},

  {"id": "finanztip", "gruppe": "Finanzen & ETF", "name": "Finanztip", "art": "seite", "url": "https://www.finanztip.de/"},
  {"id": "justetf", "gruppe": "Finanzen & ETF", "name": "justETF Magazin", "art": "seite", "url": "https://www.justetf.com/de/news/"},

  {"id": "github", "gruppe": "Open Source & Entwicklung", "name": "GitHub Blog", "art": "umweg", "hinweis": "englisch", "url": "https://github.blog/feed/"},
  {"id": "gitlab", "gruppe": "Open Source & Entwicklung", "name": "GitLab Blog", "art": "umweg", "hinweis": "englisch", "url": "https://about.gitlab.com/atom.xml"},
  {"id": "python", "gruppe": "Open Source & Entwicklung", "name": "Python (PSF)", "art": "umweg", "hinweis": "englisch", "url": "https://pyfound.blogspot.com/feeds/posts/default"},

  {"id": "m365", "gruppe": "Microsoft & Cloud", "name": "Microsoft 365", "art": "umweg", "hinweis": "englisch", "url": "https://www.microsoft.com/en-us/microsoft-365/blog/feed/"},
  {"id": "azure", "gruppe": "Microsoft & Cloud", "name": "Azure", "art": "umweg", "hinweis": "englisch", "url": "https://azure.microsoft.com/en-us/blog/feed/"},
  {"id": "mssicherheit", "gruppe": "Microsoft & Cloud", "name": "Microsoft Security", "art": "umweg", "hinweis": "englisch", "url": "https://www.microsoft.com/en-us/security/blog/feed/"},

  {"id": "dguv", "gruppe": "Arbeits- & Betriebssicherheit", "name": "DGUV", "art": "umweg", "url": "https://www.dguv.de/de/index.xml.jsp"},
  {"id": "baua", "gruppe": "Arbeits- & Betriebssicherheit", "name": "BAuA Aktuelles", "art": "umweg", "url": "https://www.baua.de/DE/Angebote/Aktuelles/RSS/BAuA-Aktuell-RSS-Feed.xml"},
  {"id": "reach", "gruppe": "Arbeits- & Betriebssicherheit", "name": "REACH-CLP-Biozid", "art": "seite", "url": "https://www.reach-clp-biozid-helpdesk.de/"},
  {"id": "lasi", "gruppe": "Arbeits- & Betriebssicherheit", "name": "LASI", "art": "seite", "url": "https://lasi-info.com/"},
  {"id": "lasi-aktuelles", "gruppe": "Arbeits- & Betriebssicherheit", "name": "LASI Aktuelles", "art": "seite", "url": "https://lasi-info.com/aktuelles"},
  {"id": "gda", "gruppe": "Arbeits- & Betriebssicherheit", "name": "GDA Portal", "art": "seite", "url": "https://www.gda-portal.de/"},
  {"id": "gda-aufsicht", "gruppe": "Arbeits- & Betriebssicherheit", "name": "GDA Aufsichtshandeln", "art": "seite", "url": "https://www.gda-portal.de/DE/Aufsichtshandeln"},

  {"id": "trbs-baua", "gruppe": "Technische Regeln", "name": "TRBS Übersicht", "art": "seite", "hinweis": "BAuA", "url": "https://www.baua.de/DE/Angebote/Regelwerk/TRBS"},
  {"id": "trbs-verzeichnis", "gruppe": "Technische Regeln", "name": "TRBS Verzeichnis", "art": "seite", "hinweis": "BAuA", "url": "https://www.baua.de/DE/Angebote/Regelwerk/TRBS/TRBS"},
  {"id": "trbs-bgbau", "gruppe": "Technische Regeln", "name": "TRBS BG BAU", "art": "seite", "url": "https://www.bgbau.de/service/haeufig-nachgefragt/unfallversicherung-a-z/technische-regeln-fuer-betriebssicherheit-trbs"},
  {"id": "trgs-baua", "gruppe": "Technische Regeln", "name": "TRGS Übersicht", "art": "seite", "hinweis": "BAuA", "url": "https://www.baua.de/DE/Angebote/Regelwerk/TRGS"},
  {"id": "trgs-verzeichnis", "gruppe": "Technische Regeln", "name": "TRGS Verzeichnis", "art": "seite", "hinweis": "BAuA", "url": "https://www.baua.de/DE/Angebote/Regelwerk/TRGS/TRGS"},
  {"id": "trgs-bgbau", "gruppe": "Technische Regeln", "name": "TRGS BG BAU", "art": "seite", "url": "https://www.bgbau.de/service/haeufig-nachgefragt/unfallversicherung-a-z/technische-regeln-fuer-gefahrstoffe-trgs"},

  {"id": "arbeitsschutz-nrw", "gruppe": "Arbeitsschutz NRW", "name": "Arbeitsschutz NRW", "art": "seite", "url": "https://www.arbeitsschutz.nrw.de/"},
  {"id": "mags", "gruppe": "Arbeitsschutz NRW", "name": "MAGS NRW", "art": "seite", "url": "https://www.mags.nrw/arbeitsschutzverwaltung-nrw"},
  {"id": "bezreg-koeln-as", "gruppe": "Arbeitsschutz NRW", "name": "BR Köln Arbeitsschutz", "art": "seite", "url": "https://www.bezreg-koeln.nrw.de/themen/arbeitsschutz"},
  {"id": "bezreg-koeln", "gruppe": "Arbeitsschutz NRW", "name": "BR Köln Presse", "art": "seite", "url": "https://www.bezreg-koeln.nrw.de/pressemitteilungen-und-pressedatenbank"},

  {"id": "polizei-w", "gruppe": "Wuppertal: Behörden & Wirtschaft", "name": "Polizei Wuppertal", "art": "umweg", "url": "https://www.presseportal.de/rss/polizei/r/wuppertal.rss2"},
  {"id": "stadt-presse", "gruppe": "Wuppertal: Behörden & Wirtschaft", "name": "Stadt Wuppertal Presse", "art": "seite", "url": "https://www.wuppertal.de/rathaus-buergerservice/verwaltung/pressebereich/index.php"},
  {"id": "wuppertal-aktuell", "gruppe": "Wuppertal: Behörden & Wirtschaft", "name": "Wuppertal Aktuell", "art": "seite", "url": "https://www.wuppertal.de/vv/produkte/000.5/Wuppertal_aktuell.php"},
  {"id": "brd", "gruppe": "Wuppertal: Behörden & Wirtschaft", "name": "BR Düsseldorf", "art": "seite", "url": "https://www.brd.nrw.de/presse/pressemitteilungen"},
  {"id": "ihk", "gruppe": "Wuppertal: Behörden & Wirtschaft", "name": "Bergische IHK", "art": "direkt", "url": "https://www.ihk.de/blueprint/servlet/feed/1406628"},
  {"id": "wifoe", "gruppe": "Wuppertal: Behörden & Wirtschaft", "name": "Wirtschaftsförderung", "art": "seite", "url": "https://www.wf-wuppertal.de/index.php"},
  {"id": "wifoe-meldungen", "gruppe": "Wuppertal: Behörden & Wirtschaft", "name": "WiFö Meldungen", "art": "seite", "url": "https://www.wuppertal.de/microsite/WiFoe/aktuelles/News-WiFoe.php"},

  {"id": "rundschau", "gruppe": "Wuppertal & Bergisches Land", "name": "Rundschau", "art": "umweg", "url": "https://www.wuppertaler-rundschau.de/feed.rss"},
  {"id": "rundschau-lokales", "gruppe": "Wuppertal & Bergisches Land", "name": "Rundschau Lokales", "art": "umweg", "url": "https://www.wuppertaler-rundschau.de/lokales/feed.rss"},
  {"id": "rundschau-region", "gruppe": "Wuppertal & Bergisches Land", "name": "Rundschau Region", "art": "umweg", "url": "https://www.wuppertaler-rundschau.de/bergisches-land-und-region/feed.rss"},
  {"id": "wz", "gruppe": "Wuppertal & Bergisches Land", "name": "WZ Wuppertal", "art": "umweg", "url": "https://www.wz.de/nrw/wuppertal/feed.rss"},
  {"id": "wupperinst", "gruppe": "Wuppertal & Bergisches Land", "name": "Wuppertal Institut", "art": "umweg", "url": "https://wupperinst.org/rss_news.php"},
  {"id": "wupperinst-termine", "gruppe": "Wuppertal & Bergisches Land", "name": "WI Termine", "art": "umweg", "url": "https://wupperinst.org/rss_termine.php"}
]/*ENDE*/;
