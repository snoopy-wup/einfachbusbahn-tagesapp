/* Kleine Hilfen für beide Apps (EinfachBus&Bahn und TagesApp): Elemente bauen, speichern, Unterseiten, Hinweise.
   Fremde Texte (Fahrplan, Nachrichten, Programm) werden nur als Text eingesetzt, nie als HTML. */
'use strict';
(function (global) {
  const UI = {};

  /** Element bauen: h('button', {class:'x', onclick: f}, 'Text', kind) */
  UI.h = function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
    return el;
  };
  const h = UI.h;

  /* Feste Symbole (eigene Zeichnungen, 24er Raster) */
  const ICONS = {
    back: 'M15 5l-7 7 7 7',
    swap: 'M8 4v14M8 4L4.5 7.5M8 4l3.5 3.5M16 20V6M16 20l-3.5-3.5M16 20l3.5-3.5',
    star: 'M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z',
    search: 'M10.5 4a6.5 6.5 0 110 13 6.5 6.5 0 010-13zM15.5 15.5L20 20',
    here: 'M12 8.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM12 2v3M12 19v3M2 12h3M19 12h3',
    walk: 'M13 3.5a1.6 1.6 0 11-.01 0M12.5 8l-2 5.5 3 3L14 21M10.5 13.5L8 20M12.5 8l2.5 3.5 3 1M12.5 8L9 9.5l-1 3.5',
    close: 'M6 6l12 12M18 6L6 18',
    refresh: 'M20 12a8 8 0 11-2.3-5.6M20 4v4.5h-4.5',
    news: 'M4 5h13v14H5.5A1.5 1.5 0 014 17.500zM17 9h3v8.5a1.5 1.5 0 01-3 0M7 9h7M7 12.500h7M7 16h4',
    chart: 'M4 4v16h16M7.5 15l3.500-4 3 2.500L19 7.500',
    bus: 'M6 4h12a2 2 0 012 2v11H4V6a2 2 0 012-2zM4 11h16M7.500 17v2.500M16.500 17v2.500M7.500 14h.01M16.500 14h.01',
    tv: 'M4 7h16v12H4zM8.500 3L12 7l3.500-4',
    plus: 'M12 5v14M5 12h14',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    up: 'M6 15l6-6 6 6',
    down: 'M6 9l6 6 6-6',
    chevron: 'M9 5l7 7-7 7',
    trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10 11v5.500M14 11v5.500',
    alert: 'M12 4l9 16H3zM12 10v4.500M12 17.500h.01',
    info: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 11v5.500M12 7.500h.01'
  };
  UI.icon = function (name) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'icon icon-' + name);
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', ICONS[name] || '');
    s.append(p);
    return s;
  };

  /** Speichern auf dem Gerät (nur dort, nichts wird verschickt). */
  UI.store = {
    get(key, def) {
      try {
        const v = localStorage.getItem(key);
        return v === null ? def : JSON.parse(v);
      } catch (e) {
        return def;
      }
    },
    set(key, value) {
      try {
        if (value === null || value === undefined) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        UI.toast('Konnte nicht gespeichert werden (Speicher voll oder gesperrt).');
        return false;
      }
    }
  };

  UI.debounce = function (fn, ms) {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  let toastTimer;
  UI.toast = function (text) {
    let el = document.getElementById('toast');
    if (!el) {
      el = h('div', { id: 'toast', role: 'status' });
      document.body.append(el);
    }
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
  };

  /* ---------- Unterseiten: liegen über der Seite, "Zurück" (auch die Wischgeste/Browser-Taste) schließt sie ---------- */
  const stack = [];
  let afterPop = null;
  const depth = () => (history.state && history.state.ui) || 0;
  if (depth() > 0) history.replaceState({ ui: 0 }, ''); // neu geladen, während eine Unterseite offen war

  window.addEventListener('popstate', () => {
    const d = depth();
    while (stack.length > d) stack.pop().destroy();
    document.documentElement.classList.toggle('ov-open', stack.length > 0);
    const f = afterPop;
    afterPop = null;
    if (f) f();
  });

  UI.open = function (title) {
    const body = h('div', { class: 'ov-body' });
    const actions = h('div', { class: 'ov-actions' });
    const heading = h('h2', {}, title);
    const root = h('section', { class: 'ov', role: 'dialog', 'aria-label': title },
      h('header', { class: 'ov-head' },
        h('button', { class: 'ov-back', type: 'button', onclick: () => history.back() }, UI.icon('back'), h('span', {}, 'Zurück')),
        heading, actions),
      body);
    const o = {
      root, body, actions, heading, cleanup: [], closed: false,
      destroy() {
        this.closed = true;
        root.remove();
        this.cleanup.forEach(f => f());
      }
    };
    stack.push(o);
    document.body.append(root);
    document.documentElement.classList.add('ov-open');
    history.pushState({ ui: stack.length }, '');
    return o;
  };

  /** Die obersten n Unterseiten schließen, danach then() aufrufen. */
  UI.close = function (n = 1, then) {
    n = Math.min(n, stack.length);
    if (n <= 0) {
      if (then) then();
      return;
    }
    afterPop = then || null;
    history.go(-n);
  };

  /* ---------- Warnung oben auf der Seite, wenn nicht mehr aktualisiert wird ---------- */
  const watched = new Set();
  let calmUntil = Date.now() + 12000; // nach Start oder Pause erst einmal laden lassen
  let banner = null, bannerText = '';
  const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
  const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' });
  const since = ms => (date.format(ms) === date.format(Date.now()) ? '' : date.format(ms) + ', ') + clock.format(ms) + ' Uhr';
  const ago = ms => {
    const m = Math.floor(ms / 60000);
    return m < 60 ? m + ' Minuten' : m < 120 ? 'über einer Stunde' : 'über ' + Math.floor(m / 60) + ' Stunden';
  };

  /** Daten überwachen. el: Element, das sie zeigt. state() liefert null oder
      {at: letzter Erfolg in ms, error: Grund oder "", maxAge: ms, frozen: lädt nicht von selbst, retry: Funktion}.
      Liefert eine Funktion, die die Überwachung beendet. */
  UI.watch = function (el, state) {
    const entry = { el, state };
    watched.add(entry);
    return () => {
      watched.delete(entry);
      UI.checkFresh();
    };
  };
  /** Für kurze Zeit nicht wegen des Alters warnen (die Seite lädt gerade neu) */
  UI.calm = function (ms = 10000) {
    calmUntil = Math.max(calmUntil, Date.now() + ms);
  };

  function problem() {
    const top = stack.length ? stack[stack.length - 1].root : null;
    const visible = [...watched].filter(w => w.el.isConnected && w.el.getClientRects().length > 0 && (!top || top.contains(w.el)))
      .map(w => w.state()).filter(Boolean);
    const stand = s => s && s.at ? ' Angezeigt wird der Stand von ' + since(s.at) + '.' : '';
    if (navigator.onLine === false) {
      const oldest = visible.filter(s => s.at).sort((a, b) => a.at - b.at)[0];
      return { text: 'Kein Datenempfang.' + stand(oldest), states: visible };
    }
    const failed = visible.find(s => s.error);
    if (failed) return { text: failed.error + stand(failed), states: visible };
    if (Date.now() < calmUntil) return null;
    const old = visible.find(s => s.at && Date.now() - s.at > s.maxAge);
    if (!old) return null;
    return {
      text: (old.frozen ? 'Diese Anzeige aktualisiert sich nicht von selbst.' : 'Seit ' + ago(Date.now() - old.at) + ' nicht aktualisiert.') + stand(old),
      states: visible
    };
  }

  UI.checkFresh = function () {
    const p = problem();
    const root = document.documentElement;
    if (!p) {
      if (banner) banner.remove();
      banner = null;
      bannerText = '';
      root.classList.remove('has-stale');
      return;
    }
    if (!banner) {
      const text = h('span', {});
      const button = h('button', { type: 'button' }, 'Neu laden');
      button.addEventListener('click', () => {
        const current = problem();
        const retries = new Set((current ? current.states : []).map(s => s.retry).filter(Boolean));
        if (!retries.size) UI.toast('Sobald wieder Empfang da ist, wird neu geladen.');
        retries.forEach(f => f());
      });
      banner = h('div', { id: 'stale', role: 'alert' }, h('span', { class: 'stale-text' }, h('strong', {}, '⚠ Keine Aktualisierung'), text), button);
      document.body.append(banner);
      root.classList.add('has-stale');
    }
    if (p.text !== bannerText) {
      bannerText = p.text;
      banner.querySelector('.stale-text > span').textContent = p.text;
    }
    root.style.setProperty('--stale-h', banner.offsetHeight + 'px');
  };
  setInterval(() => { if (document.visibilityState === 'visible') UI.checkFresh(); }, 2000);
  window.addEventListener('offline', () => UI.checkFresh());
  window.addEventListener('online', () => {
    UI.calm();
    const p = [...watched].filter(w => w.el.isConnected && w.el.getClientRects().length > 0).map(w => w.state()).filter(Boolean);
    new Set(p.map(s => s.retry).filter(Boolean)).forEach(f => f());
    UI.checkFresh();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') UI.calm(12000); });

  /** Alle ms Millisekunden aufrufen, aber nur während die Seite sichtbar ist; beim Zurückkehren sofort. Liefert stop(). */
  UI.poll = function (fn, ms) {
    let last = Date.now();
    const run = () => {
      if (document.visibilityState === 'visible' && Date.now() - last >= ms - 500) {
        last = Date.now();
        fn();
      }
    };
    const t = setInterval(run, Math.min(ms, 5000));
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', run);
    };
  };

  /** Umschalter mit mehreren Tasten. items: [[wert, Text]] */
  UI.segmented = function (items, value, onChange, label) {
    const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    const set = v => {
      for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(v)));
    };
    for (const [v, text] of items) {
      box.append(h('button', { type: 'button', 'data-v': v, onclick: () => { set(v); onChange(v); } }, text));
    }
    set(value);
    box.set = set;
    return box;
  };

  UI.spinner = text => h('div', { class: 'loading', role: 'status' }, h('span', { class: 'spin' }), text || 'Lädt …');
  UI.empty = (text, retry) => h('div', { class: 'empty' }, h('p', {}, text),
    retry ? h('button', { class: 'btn', type: 'button', onclick: retry }, 'Noch einmal versuchen') : null);

  global.UI = UI;
})(window);
