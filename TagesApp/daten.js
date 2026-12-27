/* Datenabruf direkt vom Gerät: Nachrichten (RSS/Atom), Fernsehprogramm (free-epg.de über GitHub, Reserve epg.pw) und Kurse (Alpha Vantage).
   Die Reiter fragen über App.api() und bekommen immer {data, fetched, stale, error} bzw. beim Programm
   {fetched, error, channels}. Gemerkt wird der letzte Stand auf dem Gerät, damit sparsam abgefragt wird. */
'use strict';
const Daten = (function () {
  const D = {};
  /* In den Prüfungen ersetzbar */
  D.fetch = (...a) => fetch(...a);
  D.now = () => Date.now();
  D.gap = 1300; // Millisekunden zwischen zwei Kursabrufen (die Quelle erlaubt etwa einen je Sekunde)

  const store = UI.store;
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const localDay = ms => VrrApi.localInput(ms).slice(0, 10);
  const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);

  D.get = async function (url, as, failText) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 30000);
    try {
      let response, body;
      try {
        response = await D.fetch(url, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
        if (response.ok) body = as === 'json' ? await response.json() : await response.text();
      } catch (e) {
        throw new Error(navigator.onLine === false ? 'Kein Internet.' : failText);
      }
      if (!response.ok) throw new Error(failText);
      return body;
    } finally {
      clearTimeout(timer);
    }
  };

  /* ---------- Gemerkter Stand ---------- */
  const PREFIX = 'cache.d.';
  const memory = new Map(), running = new Map(), failures = new Map();
  const read = key => {
    if (!memory.has(key)) memory.set(key, store.get(PREFIX + key, null));
    return memory.get(key);
  };
  const write = (key, entry) => {
    memory.set(key, entry);
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(entry));
    } catch (e) {
      // Speicher voll: dann gilt der Stand nur bis zum Schließen der App
    }
  };
  const drop = key => {
    memory.delete(key);
    try { localStorage.removeItem(PREFIX + key); } catch (e) { /* gesperrt */ }
  };

  /** Liefert {value, fetched, stale, error}. fresh(entry) sagt, ob der gemerkte Stand noch genügt. Misslingt der Abruf,
      kommt der alte Stand mit stale = true; ohne alten Stand wird der Fehler geworfen. wait: so lange nach einem
      Fehlschlag nicht erneut fragen. */
  D.cached = async function (key, fresh, loader, wait = 0) {
    const old = read(key);
    if (old && fresh(old)) return { value: old.v, fetched: old.f, stale: false, error: '' };
    const failed = failures.get(key);
    try {
      if (failed && D.now() - failed.at < wait) throw new Error(failed.message);
      if (!running.has(key)) {
        running.set(key, loader().then(v => {
          const entry = { v, f: D.now() };
          write(key, entry);
          failures.delete(key);
          return entry;
        }, e => {
          failures.set(key, { at: D.now(), message: e.message });
          throw e;
        }).finally(() => running.delete(key)));
      }
      const entry = await running.get(key);
      return { value: entry.v, fetched: entry.f, stale: false, error: '' };
    } catch (e) {
      if (old) return { value: old.v, fetched: old.f, stale: true, error: e.message };
      throw e;
    }
  };

  /** Nach "Neu laden": Fehlschläge vergessen und sofort wieder fragen */
  D.retry = () => failures.clear();
  /** Nur für die Prüfungen */
  D.reset = () => {
    memory.clear();
    running.clear();
    failures.clear();
    payRules = null;
  };

  /* ---------- Nachrichten ---------- */
  /** Reiner Text aus einem Feld, das auch HTML enthalten darf. Nichts davon wird ausgeführt oder nachgeladen. */
  D.plainText = function (markup, limit = 280) {
    const spaced = String(markup || '').replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, '$& ');
    const doc = new DOMParser().parseFromString(spaced, 'text/html');
    doc.querySelectorAll('script, style').forEach(n => n.remove());
    const text = (doc.body ? doc.body.textContent : '').replace(/\s+/g, ' ').trim();
    if (text.length <= limit) return text;
    const cut = text.slice(0, limit), space = cut.lastIndexOf(' ');
    return (space > 0 ? cut.slice(0, space) : cut).replace(/[ ,;:.]+$/, '') + ' …';
  };

  D.parseFeed = function (xml, base = '', limit = 30) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Die Nachrichtenquelle liefert gerade nichts Lesbares.');
    const nodes = [...doc.getElementsByTagName('item'), ...doc.getElementsByTagName('entry')];
    const seen = new Set(), items = [];
    for (const node of nodes) {
      const all = name => [...node.children].filter(c => c.nodeName === name);
      const text = (...names) => {
        for (const name of names) {
          const found = all(name)[0];
          if (found && found.textContent.trim()) return found.textContent.trim();
        }
        return '';
      };
      const href = all('link').find(l => l.hasAttribute('href') && (l.getAttribute('rel') || 'alternate') === 'alternate');
      let link = href ? href.getAttribute('href').trim() : text('link');
      if (base && link.startsWith('/')) link = new URL(link, base).href; // manche Feeds nennen nur den Pfad
      const title = D.plainText(text('title'), 220);
      if (!title || !/^https?:\/\//i.test(link) || seen.has(link)) continue;
      seen.add(link);
      const date = Date.parse(text('pubDate', 'dc:date', 'published', 'updated'));
      items.push({ title, link, teaser: D.plainText(text('description', 'summary')), date: Number.isFinite(date) ? date : null });
    }
    return items.sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, limit);
  };

  /* Welche Quellen angezeigt und abgerufen werden, bleibt auf dem Gerät. Ohne eigene Wahl gelten die mit "standard". */
  const PICK = 'news.selected';
  D.newsDefault = () => NACHRICHTEN.filter(s => s.standard).map(s => s.id);
  /** Die gewählten Quellen in der Reihenfolge der Liste; Quellen, die es nicht mehr gibt, fallen weg */
  D.newsSelected = function () {
    const saved = store.get(PICK, null);
    const want = new Set(Array.isArray(saved) ? saved : D.newsDefault());
    return NACHRICHTEN.filter(s => want.has(s.id)).map(s => s.id);
  };
  D.newsSelect = function (ids) {
    const want = new Set(ids);
    const list = NACHRICHTEN.filter(s => want.has(s.id)).map(s => s.id);
    if (!store.set(PICK, list)) return false;
    // was nicht mehr gewählt ist, wird auch nicht aufgehoben
    for (const s of NACHRICHTEN) {
      if (want.has(s.id)) continue;
      drop('news.' + s.id);
      store.set('cache.news.' + s.id, null);
    }
    return true;
  };

  /** Die Datei des GitHub-Auftrags. Nur Meldungen mit Überschrift und echter Netzadresse. */
  D.newsDatei = function (answer) {
    const stand = Date.parse(answer && answer.stand);
    const items = (Array.isArray(answer && answer.items) ? answer.items : [])
      .filter(i => i && typeof i.title === 'string' && i.title && /^https?:\/\//i.test(i.link))
      .map(i => ({ title: i.title, link: i.link, teaser: typeof i.teaser === 'string' ? i.teaser : '', date: Number.isFinite(i.date) ? i.date : null }));
    return { items, stand: Number.isFinite(stand) ? stand : 0 };
  };

  async function news(id) {
    const source = NACHRICHTEN.find(s => s.id === id);
    if (!source) throw new Error('Diese Nachrichtenquelle gibt es nicht mehr.');
    if (source.art === 'seite') throw new Error('Diese Seite hat keinen Feed.');
    const fail = 'Die Nachrichtenquelle antwortet gerade nicht.';
    // höchstens alle 5 Minuten: tagesschau erlaubt höchstens 60 Abrufe je Stunde
    const r = await D.cached('news.' + id, e => D.now() - e.f < 5 * MIN, async () => {
      if (source.art === 'umweg') {
        const file = D.newsDatei(await D.get(QUELLEN.newsDaten + id + '.json', 'json',
          'Diese Quelle ist gerade nicht verfügbar. Neue Quellen brauchen bis zu einer Stunde.'));
        if (!file.items.length) throw new Error(fail);
        return file;
      }
      const items = D.parseFeed(await D.get(source.url, 'text', fail), source.url);
      if (!items.length) throw new Error(fail);
      return { items, stand: 0 };
    }, 2 * MIN);
    const value = Array.isArray(r.value) ? { items: r.value, stand: 0 } : r.value; // Stand aus einer früheren Fassung
    // beim Umweg zählt, wann GitHub den Feed geholt hat, nicht wann das Gerät die Datei las
    return { data: value.items, fetched: value.stand || r.fetched, stale: r.stale, error: r.error, relay: source.art === 'umweg' };
  }

  /* ---------- Fernsehprogramm ---------- */
  D.channelKey = n => String(n || '').replace(/^\s*DE\s*-\s*/, '').toLowerCase().replace(/[^a-z0-9äöüß+]/g, '');

  /** Bezahlsender nach bezahlsender.txt: ganzer Name, oder mit Stern am Anfang bzw. Ende. Liefert name => ja/nein. */
  D.payList = function (text) {
    const rules = [];
    for (let line of String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
      line = line.trim();
      if (!line || line.startsWith('#')) continue;
      const key = D.channelKey(line.replace(/^\*+|\*+$/g, ''));
      if (key) rules.push([line.startsWith('*'), key, line.endsWith('*')]);
    }
    return name => {
      const k = D.channelKey(name);
      return rules.some(([openStart, rule, openEnd]) => k === rule || (openEnd && k.startsWith(rule)) || (openStart && k.endsWith(rule)));
    };
  };

  let payRules = null;
  async function loadPay() {
    if (payRules) return payRules;
    try {
      payRules = D.payList(await D.get('bezahlsender.txt', 'text', 'Liste fehlt'));
      store.set('tv.paylist', TV_NAMES().filter(payRules));
    } catch (e) {
      const known = new Set(store.get('tv.paylist', []));
      return name => known.has(name); // ohne Netz: der gemerkte Stand
    }
    return payRules;
  }

  const TV_NAMES = () => Object.keys(TV_SENDER).sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
  let byKey = null;
  const channel = name => {
    if (!byKey) byKey = new Map(Object.entries(TV_SENDER).map(([n, id]) => [D.channelKey(n), { name: n, id }]));
    return byKey.get(D.channelKey(name));
  };

  const tvText = t => String(t || '').replace(/\\\//g, '/').replace(/\\n/g, '\n').trim();
  const tvDesc = t => {
    let d = tvText(t).replace(/\n{2,}/g, '\n');
    // die Quelle schneidet lange Texte mitten im Wort ab
    if (d.length >= 390 && !/[.!?"“)]$/.test(d)) d = d.slice(0, d.lastIndexOf(' ')) + ' …';
    return d;
  };

  /** Aus den Listen der Quelle (nur Anfangszeiten): [[Beginn, Ende, Titel, Beschreibung, ""]] in Sekunden */
  D.tvShows = function (lists) {
    const starts = new Map();
    for (const list of lists) {
      for (const e of list || []) {
        const start = Math.floor(Date.parse(e.start_date) / 1000), title = tvText(e.title);
        if (title && Number.isFinite(start)) starts.set(start, [start, title, tvDesc(e.desc)]);
      }
    }
    const all = [...starts.values()].sort((a, b) => a[0] - b[0]);
    return all.map(([start, title, desc], i) => {
      let stop = i + 1 < all.length ? all[i + 1][0] : start + 3600;
      if (stop - start > 8 * 3600) stop = start + 2 * 3600; // Lücke in den Daten: nicht stundenlang "läuft noch"
      return [start, stop, title, desc, ''];
    });
  };

  /** Welche Tage abzufragen sind. Eine Antwort reicht von diesem bis zum nächsten Tag (Weltzeit). */
  D.tvDays = function (now) {
    const t = VrrApi.localInput(now), today = t.slice(0, 10);
    const days = Number(t.slice(11, 13)) < 4 ? [addDays(today, -1), today] : [today];
    return days.map(d => d.replace(/-/g, ''));
  };

  /** Die Datei eines Senders (Quelle: free-epg.de über GitHub) als [[Beginn, Ende, Titel, Beschreibung, ""]] in Sekunden.
      Leer, wenn sie nicht stimmt oder zu alt ist (dann gilt die Reserve). */
  D.tvDatei = function (answer, now) {
    if (!answer || !Array.isArray(answer.shows)) return [];
    const stand = Date.parse(answer.stand);
    if (Number.isFinite(stand) && now - stand > 36 * HOUR) return []; // der Auftrag bei GitHub läuft nicht mehr
    return answer.shows.filter(s => Array.isArray(s) && Number.isFinite(s[0]) && Number.isFinite(s[1]) && typeof s[2] === 'string' && s[2])
      .map(s => [s[0], s[1], s[2], typeof s[3] === 'string' ? s[3] : '', '']);
  };

  function loadChannel(c, days) {
    const key = 'tv.' + c.id, wanted = days.join(',');
    return D.cached(key, e => e.v.days === wanted && D.now() - e.f < 3 * HOUR, async () => {
      const fail = 'Das Fernsehprogramm konnte nicht geladen werden.';
      // 1. Die Datei dieses Senders (free-epg.de über GitHub)
      try {
        const file = await D.get(QUELLEN.tvDaten + encodeURIComponent(D.channelKey(c.name)) + '.json', 'json', fail);
        const shows = D.tvDatei(file, D.now());
        if (shows.length) return { days: wanted, shows };
      } catch (e) { /* weiter mit der Reserve */ }
      // 2. Reserve: epg.pw
      const id = c.id;
      const lists = [];
      for (const date of days) {
        const url = QUELLEN.tv + '?' + new URLSearchParams({ lang: 'de', channel_id: id, date, timezone: 'Europe/Berlin' });
        const answer = await D.get(url, 'json', fail);
        if (!answer || !Array.isArray(answer.epg_list)) throw new Error(fail);
        lists.push(answer.epg_list);
      }
      const shows = D.tvShows(lists);
      if (!shows.length) throw new Error(fail);
      return { days: wanted, shows };
    }, MIN);
  }

  function guide(wanted, results, isPay) {
    const now = D.now() / 1000;
    const stands = [], errors = [];
    const channels = wanted.map((name, i) => {
      const c = channel(name), r = results[i];
      if (r && r.fetched) stands.push(r.fetched);
      if (r && r.error) errors.push(r.error);
      return {
        name, found: Boolean(c), pay: isPay(c ? c.name : name),
        shows: r && r.value ? r.value.shows.filter(s => s[1] > now - 3 * 3600) : []
      };
    });
    let error = '';
    if (errors.length) {
      error = !stands.length || errors.length === results.filter(Boolean).length ? errors[0] : 'Ein Teil des Programms konnte nicht geladen werden.';
    }
    return { fetched: stands.length ? Math.min(...stands) : 0, loading: false, error, channels };
  }

  const wantedList = channels => (Array.isArray(channels) ? channels : String(channels || '').split('|')).filter(Boolean).slice(0, 60);

  /** Der gemerkte Stand, sofort und ohne Abruf (oder null) */
  D.tvSaved = function (channels) {
    const wanted = wantedList(channels);
    const results = wanted.map(name => {
      const c = channel(name), e = c && read('tv.' + c.id);
      return e ? { value: e.v, fetched: e.f, error: '' } : null;
    });
    if (!results.some(Boolean)) return null;
    const pay = new Set(store.get('tv.paylist', []));
    return guide(wanted, results, name => pay.has(name));
  };

  async function tv(channels) {
    const wanted = wantedList(channels), days = D.tvDays(D.now());
    const isPay = await loadPay();
    const results = new Array(wanted.length).fill(null);
    let next = 0;
    const worker = async () => {
      while (next < wanted.length) {
        const i = next++, c = channel(wanted[i]);
        if (!c) continue;
        try {
          results[i] = await loadChannel(c, days);
        } catch (e) {
          results[i] = { value: null, fetched: 0, error: e.message };
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    // Programme abgewählter Sender nicht aufheben
    const keep = new Set(wanted.map(n => channel(n)).filter(Boolean).map(c => PREFIX + 'tv.' + c.id));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k.startsWith(PREFIX + 'tv.') && !keep.has(k)) drop(k.slice(PREFIX.length));
    }
    return guide(wanted, results, isPay);
  }

  async function tvChannels() {
    const isPay = await loadPay(), names = TV_NAMES();
    return { fetched: D.now(), loading: false, error: '', channels: names, pay: names.filter(isPay) };
  }

  /* ---------- Kurse (Alpha Vantage, mit dem eigenen kostenlosen Schlüssel) ---------- */
  const NO_KEY = 'Für die Kurse fehlt noch der Schlüssel.';
  const LIMIT = 'Das Tageslimit der Kursquelle ist erreicht (25 Abrufe). Später geht es weiter.';
  const NO_ANSWER = 'Die Kursquelle antwortet gerade nicht.';
  D.key = () => store.get('etf.key', '');
  D.setKey = key => {
    store.set('etf.pause', null);
    failures.clear();
    return store.set('etf.key', key || null);
  };

  /** Hinweistext der Quelle als verständliche Meldung; daily = Tageslimit erreicht */
  D.quoteError = function (note) {
    const t = String(note || '');
    let message = NO_ANSWER, daily = false;
    if (/spreading out|per second/i.test(t)) message = 'Zu viele Abrufe auf einmal. Bitte gleich noch einmal versuchen.';
    else if (/rate limit|per day/i.test(t)) { message = LIMIT; daily = true; }
    else if (/premium/i.test(t)) message = 'Dieser Abruf ist im kostenlosen Zugang nicht enthalten.';
    else if (/demo|api ?key.*(invalid|missing)|(invalid|missing).*api ?key/i.test(t)) message = 'Der Schlüssel wird nicht angenommen. Bitte prüfen.';
    else if (/invalid api call/i.test(t)) message = 'Zu diesem Kürzel gibt es bei der Quelle keine Kurse.';
    const error = new Error(message);
    error.daily = daily;
    return error;
  };

  let queue = Promise.resolve(), lastCall = 0;
  /** Ein Abruf nach dem anderen, mit Abstand */
  function ask(params) {
    const run = async () => {
      const key = D.key();
      if (!key) throw new Error(NO_KEY);
      if (D.now() < store.get('etf.pause', 0)) throw new Error(LIMIT);
      const wait = lastCall + D.gap - Date.now();
      if (wait > 0) await new Promise(done => setTimeout(done, wait));
      lastCall = Date.now();
      const data = await D.get(QUELLEN.kurse + '?' + new URLSearchParams({ ...params, apikey: key }), 'json', NO_ANSWER);
      const note = data['Error Message'] || data.Information || data.Note;
      if (note) {
        const error = D.quoteError(note);
        if (error.daily) store.set('etf.pause', D.now() + HOUR);
        throw error;
      }
      return data;
    };
    const result = queue.then(run, run);
    queue = result.catch(() => {});
    return result;
  }

  /** Kursreihe als [[Zeit in ms, Schlusskurs]], alt nach neu */
  D.parseSeries = function (data) {
    const name = Object.keys(data || {}).find(k => k.includes('Time Series'));
    const points = Object.entries((name && data[name]) || {})
      .map(([day, v]) => [Date.parse(day + 'T12:00:00Z'), Number(v['4. close'])])
      .filter(p => Number.isFinite(p[0]) && p[1] > 0)
      .sort((a, b) => a[0] - b[0]);
    if (!points.length) throw new Error('Zu diesem Kürzel gibt es bei der Quelle keine Kurse.');
    return points;
  };

  /** Der jüngste Handelstag, dessen Schlusskurs die Quelle haben sollte (Mo–Fr; Feiertage kennt die App nicht) */
  D.expectedDay = function (now) {
    const t = VrrApi.localInput(now);
    let day = t.slice(0, 10);
    if (Number(t.slice(11, 13)) < 23) day = addDays(day, -1);
    while ([0, 6].includes(new Date(day + 'T12:00:00Z').getUTCDay())) day = addDays(day, -1);
    return day;
  };

  /** Wie viele Handelstage der Kurs vom Tag "time" hinterher ist */
  D.behind = function (time, now) {
    const last = localDay(time);
    let day = D.expectedDay(now), n = 0;
    while (day > last && n < 30) {
      if (![0, 6].includes(new Date(day + 'T12:00:00Z').getUTCDay())) n++;
      day = addDays(day, -1);
    }
    return n;
  };

  function series(symbol, weekly) {
    const key = (weekly ? 'week.' : 'day.') + symbol;
    // Tageskurse: erst wieder fragen, wenn es einen neueren Schlusskurs geben kann (dann höchstens alle 6 Stunden)
    const fresh = weekly ? e => D.now() - e.f < DAY
      : e => localDay(e.v[e.v.length - 1][0]) >= D.expectedDay(D.now()) || D.now() - e.f < 6 * HOUR;
    return D.cached(key, fresh, async () => D.parseSeries(await ask({ function: weekly ? 'TIME_SERIES_WEEKLY' : 'TIME_SERIES_DAILY', symbol })), 15 * MIN);
  }

  const SPANS = { '1w': 7, '1m': 31, '3m': 92, '1y': 366, '5y': 5 * 366, max: 0 };
  const LONG = ['1y', '5y', 'max'];

  async function quote(symbol, range, currency) {
    if (!(range in SPANS)) range = '1m';
    const daily = await series(symbol, false);
    const days = daily.value, last = days[days.length - 1];
    let source = days, fetched = daily.fetched, stale = daily.stale, error = daily.error;
    if (LONG.includes(range)) {
      const weekly = await series(symbol, true);
      source = weekly.value.filter(p => p[0] < last[0] - 6 * DAY).concat([last]);
      fetched = Math.min(fetched, weekly.fetched);
      stale = stale || weekly.stale;
      error = error || weekly.error;
    }
    const from = SPANS[range] ? last[0] - SPANS[range] * DAY : 0;
    return {
      fetched, stale, error,
      data: {
        symbol, currency: D.currency(symbol, currency), price: last[1], time: last[0],
        previousClose: days.length > 1 ? days[days.length - 2][1] : null,
        points: source.filter(p => p[0] >= from)
      }
    };
  }

  /** Schlusskurs am Kaufdatum: aus den Tageskursen, bei älteren Käufen aus den Wochenkursen */
  D.closeAt = function (points, date) {
    const hit = points.find(p => localDay(p[0]) >= date);
    return hit && localDay(hit[0]) <= addDays(date, 14) ? hit : null;
  };

  async function close(symbol, date) {
    let r = await series(symbol, false), weekly = false;
    if (date < localDay(r.value[0][0])) {
      r = await series(symbol, true);
      weekly = true;
    }
    const hit = D.closeAt(r.value, date);
    return { fetched: r.fetched, stale: r.stale, error: r.error, data: hit ? { price: hit[1], time: hit[0], weekly } : { price: null } };
  }

  const EXCHANGES = { DEX: 'Xetra', FRK: 'Frankfurt', BER: 'Berlin', MUN: 'München', STU: 'Stuttgart', DUS: 'Düsseldorf', HAM: 'Hamburg', AMS: 'Amsterdam', PAR: 'Paris', MIL: 'Mailand', LON: 'London', SWX: 'Schweiz' };
  const RANK = Object.keys(EXCHANGES);
  const suffix = symbol => (symbol.split('.')[1] || '');
  D.currency = (symbol, known) => {
    if (known) return known === 'GBX' ? 'GBp' : known;
    return ['DEX', 'FRK', 'BER', 'MUN', 'STU', 'DUS', 'HAM', 'AMS', 'PAR', 'MIL'].includes(suffix(symbol)) ? 'EUR' : '';
  };

  D.parseSearch = function (data) {
    const kinds = { Equity: 'EQUITY', ETF: 'ETF', 'Mutual Fund': 'MUTUALFUND' };
    const rank = h => { const i = RANK.indexOf(suffix(h.symbol)); return i < 0 ? RANK.length : i; };
    return ((data && data.bestMatches) || []).map(m => ({
      symbol: String(m['1. symbol'] || ''), name: String(m['2. name'] || m['1. symbol'] || ''), type: kinds[m['3. type']],
      exchange: EXCHANGES[suffix(String(m['1. symbol'] || ''))] || String(m['4. region'] || ''),
      currency: D.currency(String(m['1. symbol'] || ''), m['8. currency'])
    })).filter(h => h.type && /^[A-Za-z0-9.\-]{1,20}$/.test(h.symbol)).sort((a, b) => rank(a) - rank(b));
  };

  /* ---------- ISIN: die Kursquelle kennt sie nicht, Twelve Data nennt dazu die Börsenkürzel ---------- */
  /** Die Eingabe als ISIN in Großbuchstaben, oder "" wenn sie keine sein soll. Leerzeichen dazwischen sind erlaubt;
      dann zählt sie aber nur mit richtiger Prüfziffer (sonst ist es eher ein Name wie "ishares core 1"). */
  D.isin = function (text) {
    const typed = String(text || '').trim().toUpperCase(), isin = typed.replace(/\s+/g, '');
    if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) return '';
    return isin === typed || D.isinValid(isin) ? isin : '';
  };
  /** Prüfziffer nach ISO 6166: Buchstaben werden zu Zahlen (A = 10), dann jede zweite Ziffer von rechts verdoppeln */
  D.isinValid = function (isin) {
    const digits = [...String(isin)].map(c => parseInt(c, 36)).join('');
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      const v = Number(digits[digits.length - 1 - i]) * (i % 2 ? 2 : 1);
      sum += v > 9 ? v - 9 : v;
    }
    return sum % 10 === 0;
  };

  /* Nur Börsen, deren Endung die Kursquelle kennt; in dieser Reihenfolge angezeigt */
  const VENUES = { XETR: 'DEX', XFRA: 'FRK', XAMS: 'AMS', XPAR: 'PAR', XLON: 'LON' };
  D.parseIsin = function (list) {
    const kinds = { ETF: 'ETF', 'Mutual Fund': 'MUTUALFUND', 'Common Stock': 'EQUITY' };
    const order = Object.keys(VENUES), found = new Map();
    for (const x of [...(list || [])].sort((a, b) => order.indexOf(a.mic_code) - order.indexOf(b.mic_code))) {
      const end = VENUES[x.mic_code], symbol = end && x.symbol + '.' + end;
      // "0P…" sind Fondskennungen einer Datenbank, keine Börsenkürzel
      if (!symbol || !/^[A-Za-z0-9.\-]{1,20}$/.test(symbol) || /^0P[0-9A-Z]{8}\./.test(symbol) || found.has(symbol)) continue;
      found.set(symbol, {
        symbol, name: String(x.instrument_name || x.symbol), type: kinds[x.instrument_type] || '',
        exchange: EXCHANGES[end], currency: D.currency(symbol, String(x.currency || ''))
      });
    }
    return [...found.values()];
  };

  async function searchIsin(isin) {
    if (!D.isinValid(isin)) throw new Error('Diese ISIN stimmt nicht. Bitte auf Tippfehler prüfen.');
    const fail = 'Die ISIN-Suche antwortet gerade nicht.';
    const r = await D.cached('isin.' + isin, e => D.now() - e.f < DAY, async () => {
      const answer = await D.get(QUELLEN.isin + '?' + new URLSearchParams({ symbol: isin, outputsize: '60' }), 'json', fail);
      if (!answer || !Array.isArray(answer.data)) throw new Error(fail);
      return D.parseIsin(answer.data);
    });
    return { data: r.value, fetched: r.fetched, stale: r.stale, error: r.error };
  }

  async function search(q) {
    const isin = D.isin(q);
    if (isin) return searchIsin(isin);
    const r = await D.cached('search.' + q.toLowerCase(), e => D.now() - e.f < DAY, async () => D.parseSearch(await ask({ function: 'SYMBOL_SEARCH', keywords: q })));
    return { data: r.value, fetched: r.fetched, stale: r.stale, error: r.error };
  }

  /* ---------- eine Stelle für alle Reiter ---------- */
  D.api = async function (path, p = {}) {
    if (path === 'news') return news(p.source);
    if (path === 'tv') return tv(p.channels);
    if (path === 'tv/channels') return tvChannels();
    if (path === 'quote') return quote(p.symbol, p.range, p.currency);
    if (path === 'close') return close(p.symbol, p.date);
    if (path === 'search') return search(p.q);
    throw new Error('Unbekannte Anfrage.');
  };

  return D;
})();
