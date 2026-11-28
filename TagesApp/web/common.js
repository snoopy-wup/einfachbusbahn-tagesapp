/* Abruf beim eigenen Dienst, mit dem letzten Stand auf dem Handy für "ohne Netz" */
'use strict';
const App = { tabs: {} };

App.api = async function (path, params) {
  const url = 'api/' + path + (params ? '?' + new URLSearchParams(params) : '');
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 30000);
  try {
    let response, data;
    try {
      response = await fetch(url, { signal: stop.signal, cache: 'no-store' });
      data = await response.json();
    } catch (e) {
      throw new Error(navigator.onLine === false ? 'Kein Internet.' : 'Der TagesApp-Dienst auf dem PC ist nicht erreichbar.');
    }
    if (!response.ok) throw new Error(data.error || 'Der Abruf ist fehlgeschlagen.');
    return data;
  } finally {
    clearTimeout(timer);
  }
};

/** Letzter geglückter Abruf: App.keep.set('news.wz', daten) */
App.keep = {
  get: key => UI.store.get('cache.' + key, null),
  set(key, value) {
    try {
      localStorage.setItem('cache.' + key, JSON.stringify(value));
    } catch (e) {
      // Speicher voll: dann gibt es eben keinen Stand ohne Netz
    }
  }
};

App.stand = function (ms) {
  if (!ms) return '';
  const day = VrrApi.localInput(ms).slice(0, 10), today = VrrApi.localInput(Date.now()).slice(0, 10);
  const d = day.slice(8, 10) + '.' + day.slice(5, 7) + '.';
  return 'Stand ' + (day === today ? '' : d + ', ') + VrrApi.hm(ms) + ' Uhr';
};

/** Zeile "Stand … [neu laden]" */
App.standRow = (text, reload) => UI.h('div', { class: 'stand' }, UI.h('span', {}, text),
  UI.h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Aktualisieren', onclick: reload }, UI.icon('refresh')));
