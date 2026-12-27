/* Reiter Nachrichten: eine der gewählten Quellen antippen, Überschrift antippen öffnet die Meldung beim Anbieter.
   Unter "Quellen" wählt man, welche angezeigt und abgerufen werden (Liste in nachrichten.js). */
'use strict';
App.tabs.news = function (root) {
  const { h, store, icon } = UI;
  const byId = new Map(NACHRICHTEN.map(s => [s.id, s]));
  let ids = Daten.newsSelected();
  let source = store.get('news.source', 'tagesschau');
  if (!ids.includes(source)) source = ids[0] || '';
  let shown = null, error = '', run = 0, busy = false;
  store.set('cache.sources', null); // Liste aus einer früheren Fassung

  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Quelle' });
  const out = h('div', { 'aria-live': 'polite' });
  root.append(chips, out);

  function when(ms) {
    if (!ms) return '';
    const minutes = Math.floor((Date.now() - ms) / 60000);
    if (minutes >= 0 && minutes < 60) return minutes < 1 ? 'gerade eben' : 'vor ' + minutes + ' Min';
    const day = t => VrrApi.localInput(t).slice(0, 10);
    if (day(ms) === day(Date.now())) return 'heute ' + VrrApi.hm(ms);
    if (day(ms) === day(Date.now() - 86400000)) return 'gestern ' + VrrApi.hm(ms);
    const date = day(ms).slice(8, 10) + '.' + day(ms).slice(5, 7) + '.';
    return VrrApi.hm(ms) === '00:00' ? date : date + ' ' + VrrApi.hm(ms); // manche Quellen nennen nur den Tag
  }

  const chooseButton = () => h('button', { type: 'button', class: 'btn', onclick: choose }, icon('list'), 'Quellen');
  const current = () => byId.get(source);

  function paintChips() {
    // wenige Quellen: alle sichtbar; viele: eine Zeile zum Wischen
    chips.classList.toggle('wrap', ids.length <= 8);
    chips.replaceChildren(...ids.map(id => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(id === source),
      onclick: () => open(id)
    }, byId.get(id).name)));
    const on = chips.querySelector('[aria-pressed="true"]');
    if (on && ids.length > 8) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - 40;
  }

  function open(id) {
    source = id;
    store.set('news.source', id);
    shown = App.keep.get('news.' + id);
    error = '';
    busy = false;
    run++;
    paintChips();
    paint();
    load();
    window.scrollTo(0, 0);
  }

  function paint() {
    const s = current();
    if (!s) {
      out.replaceChildren(h('div', { class: 'empty' }, h('p', {}, 'Keine Quelle ausgewählt.'),
        h('button', { type: 'button', class: 'btn primary', onclick: choose }, 'Quellen wählen')));
      return;
    }
    const bar = text => h('div', { class: 'stand' }, h('span', {}, text), h('span', { class: 'standtools' }, chooseButton(),
      s.art === 'seite' ? null : h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Aktualisieren', disabled: busy, onclick: reload }, icon('refresh'))));
    if (s.art === 'seite') {
      out.replaceChildren(bar(s.gruppe), h('div', { class: 'card' },
        h('p', { class: 'news-title' }, s.name),
        h('p', { class: 'muted' }, 'Diese Quelle lässt sich hier nicht als Nachrichtenliste laden. Du kannst sie im Browser öffnen.'),
        h('a', { class: 'btn primary wide', href: s.url, target: '_blank', rel: 'noopener noreferrer', onclick: () => UI.toast(s.name + ' wird im Browser geöffnet …') }, 'Seite öffnen')));
      return;
    }
    if (!shown) {
      out.replaceChildren(bar(error ? 'Nicht geladen' : 'Wird geladen …'),
        error ? UI.empty(error, reload) : UI.spinner('Lade ' + s.name + ' …'));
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
      bar(busy ? 'Wird geladen …' : App.stand(shown.fetched)),
      ...shown.data.map(card));
  }

  /** "Neu laden" von Hand: immer sagen, was daraus geworden ist */
  async function reload() {
    if (busy) return UI.toast('Wird schon geladen …');
    const before = shown && shown.fetched, name = current().name;
    Daten.retry();
    UI.toast(name + ' wird neu geladen …');
    const me = await load(true);
    if (me !== run) return;
    if (error) UI.toast('Nicht neu geladen: ' + error);
    else if (shown.stale) UI.toast('Nicht neu geladen: ' + (shown.error || 'Die Quelle antwortet gerade nicht.'));
    else if (shown.fetched !== before) UI.toast(name + ' ist geladen.');
    else UI.toast(shown.relay ? 'Schon aktuell. Diese Quelle wird etwa alle 30 Minuten geholt.' : 'Schon aktuell. Neu geholt wird höchstens alle 5 Minuten.');
  }

  /** Lädt die gewählte Quelle; liefert die Nummer des Laufs (zum Vergleich mit run) */
  async function load(manual) {
    const s = current(), me = ++run;
    if (!s || s.art === 'seite') {
      busy = false;
      paint();
      return me;
    }
    if (manual || !shown) {
      busy = true;
      if (!shown) error = '';
      paint();
    }
    try {
      const data = await App.api('news', { source: s.id });
      if (me !== run) return me;
      shown = data;
      error = '';
      App.keep.set('news.' + s.id, data);
    } catch (e) {
      if (me !== run) return me;
      error = e.message;
    }
    busy = false;
    paint();
    UI.checkFresh();
    return me;
  }

  /* ---------- Quellen wählen ---------- */
  function choose() {
    const o = UI.open('Quellen wählen');
    const before = ids.join();
    const count = h('p', { class: 'picked strong', role: 'status' });
    const list = h('div', {});
    const chosen = () => new Set(Daten.newsSelected());
    const paintCount = () => {
      const n = chosen().size;
      count.textContent = n + ' von ' + NACHRICHTEN.length + ' Quellen ausgewählt';
    };
    const note = s => [s.hinweis, s.art === 'seite' ? 'öffnet nur die Webseite' : s.art === 'umweg' ? 'etwa alle 30 Minuten neu' : ''].filter(Boolean).join(' · ');

    function row(s, on) {
      const box = h('input', { type: 'checkbox' });
      box.checked = on;
      box.addEventListener('change', () => {
        const set = chosen();
        if (box.checked) set.add(s.id); else set.delete(s.id);
        if (!Daten.newsSelect([...set])) {
          box.checked = !box.checked;
          return;
        }
        paintCount();
        UI.toast(s.name + (box.checked ? ' ausgewählt' : ' abgewählt'));
      });
      return h('label', { class: 'row check source-row' }, box,
        h('span', { class: 'grow' }, h('span', { class: 'strong' }, s.name), note(s) ? h('span', { class: 'sub' }, note(s)) : null));
    }
    function paintList() {
      const set = chosen(), groups = [...new Set(NACHRICHTEN.map(s => s.gruppe))];
      list.replaceChildren(...groups.flatMap(g => [
        h('h3', { class: 'section' }, g),
        h('div', { class: 'card flush list' }, NACHRICHTEN.filter(s => s.gruppe === g).map(s => row(s, set.has(s.id))))
      ]));
      paintCount();
    }
    const standard = h('button', {
      type: 'button', class: 'btn wide', onclick: () => {
        if (!Daten.newsSelect(Daten.newsDefault())) return;
        paintList();
        UI.toast('Die Standardquellen sind wieder ausgewählt.');
      }
    }, 'Nur die Standardquellen');

    o.body.append(count, h('p', { class: 'muted small' }, 'Nur ausgewählte Quellen werden angezeigt und auf diesem Gerät abgerufen.'), standard, list,
      h('button', { type: 'button', class: 'btn primary wide big', onclick: () => UI.close(1) }, 'Fertig'));
    o.cleanup.push(() => {
      ids = Daten.newsSelected();
      if (ids.join() === before) return;
      UI.toast('Auswahl gespeichert: ' + (ids.length === 1 ? '1 Quelle' : ids.length + ' Quellen'));
      if (!ids.includes(source)) open(ids[0] || '');
      else {
        paintChips();
        paint();
      }
    });
    paintList();
  }

  App.watch(root, () => {
    const s = current();
    if (!s || s.art === 'seite' || !(shown || error)) return null;
    return {
      at: shown ? shown.fetched : 0, error: error || (shown && shown.stale ? shown.error || 'Die Nachrichtenquelle antwortet gerade nicht.' : ''),
      // beim Umweg holt GitHub nur etwa alle halbe Stunde, oft später
      maxAge: s.art === 'umweg' ? 3 * 3600000 : 12 * 60000, retry: reload
    };
  });

  shown = source ? App.keep.get('news.' + source) : null;
  paintChips();
  paint();

  return {
    show() {
      paintChips();
      load();
    },
    tick() {
      const s = current();
      if (s && s.art !== 'seite' && (!shown || error || Date.now() - shown.fetched > 5 * 60000)) load();
    },
    interval: 60000
  };
};
