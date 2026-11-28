/* Reiter Nachrichten: Quelle wählen, Überschrift antippen öffnet die Meldung beim Anbieter */
'use strict';
App.tabs.news = function (root) {
  const { h, store } = UI;
  let sources = App.keep.get('sources') || [];
  let source = store.get('news.source', 'tagesschau');
  let shown = null, error = '', run = 0;

  const chips = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Quelle' });
  const out = h('div', { 'aria-live': 'polite' });
  root.append(chips, out);

  function when(ms) {
    if (!ms) return '';
    const minutes = Math.floor((Date.now() - ms) / 60000);
    if (minutes >= 0 && minutes < 60) return minutes < 1 ? 'gerade eben' : 'vor ' + minutes + ' Min';
    const day = t => VrrApi.localInput(t).slice(0, 10);
    if (day(ms) === day(Date.now())) return 'heute ' + VrrApi.hm(ms);
    if (day(ms) === day(Date.now() - 86400000)) return 'gestern ' + VrrApi.hm(ms);
    return day(ms).slice(8, 10) + '.' + day(ms).slice(5, 7) + '. ' + VrrApi.hm(ms);
  }

  function paintChips() {
    chips.replaceChildren(...sources.map(s => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(s.id === source),
      onclick: () => {
        source = s.id;
        store.set('news.source', source);
        shown = App.keep.get('news.' + source);
        error = '';
        paintChips();
        paint();
        load();
        window.scrollTo(0, 0);
      }
    }, s.name)));
  }

  function paint() {
    if (!shown) {
      out.replaceChildren(error ? UI.empty(error, () => { Daten.retry(); load(); }) : UI.spinner('Lade Nachrichten …'));
      return;
    }
    const read = new Set(store.get('news.read', []));
    const card = item => {
      const a = h('a', { class: 'card news' + (read.has(item.link) ? ' read' : ''), href: item.link, target: '_blank', rel: 'noopener noreferrer' },
        h('span', { class: 'news-title' }, item.title),
        item.teaser ? h('span', { class: 'news-teaser' }, item.teaser) : null,
        h('span', { class: 'news-when' }, when(item.date)));
      a.addEventListener('click', () => {
        store.set('news.read', [item.link, ...store.get('news.read', []).filter(x => x !== item.link)].slice(0, 300));
        a.classList.add('read');
      });
      return a;
    };
    out.replaceChildren(
      App.standRow(App.stand(shown.fetched), () => { Daten.retry(); load(); }),
      ...shown.data.map(card));
  }

  async function load() {
    const me = ++run, id = source;
    if (!shown) {
      error = '';
      paint();
    }
    try {
      if (!sources.length) {
        sources = (await App.api('sources')).news;
        App.keep.set('sources', sources);
        if (!sources.some(s => s.id === source) && sources.length) source = sources[0].id;
        paintChips();
        return load();
      }
      const data = await App.api('news', { source: id });
      if (me !== run) return;
      shown = data;
      error = '';
      App.keep.set('news.' + id, data);
    } catch (e) {
      if (me !== run) return;
      error = e.message;
    }
    paint();
    UI.checkFresh();
  }

  App.watch(root, () => shown || error ? {
    at: shown ? shown.fetched : 0, error: error || (shown && shown.stale ? shown.error || 'Die Nachrichtenquelle antwortet gerade nicht.' : ''),
    maxAge: 12 * 60000, retry: () => { Daten.retry(); load(); }
  } : null);

  /* Die Quellenliste kann sich mit einer neuen Fassung der App ändern (quellen.js) */
  App.api('sources').then(d => {
    if (JSON.stringify(d.news) === JSON.stringify(sources)) return;
    sources = d.news;
    App.keep.set('sources', sources);
    if (!sources.some(s => s.id === source) && sources.length) {
      source = sources[0].id;
      shown = null;
      load();
    }
    paintChips();
  }).catch(() => {});

  shown = App.keep.get('news.' + source);
  paintChips();
  paint();

  return {
    show: load,
    tick() { if (!shown || error || Date.now() - shown.fetched > 5 * 60000) load(); },
    interval: 60000
  };
};
