/* Gemeinsames der Reiter: Daten holen (siehe daten.js), letzten Stand merken, Zeile "Stand …" */
'use strict';
const App = { tabs: {} };

App.api = (path, params) => Daten.api(path, params);

/** Warnung "Keine Aktualisierung" für die Daten, die in el gezeigt werden (siehe UI.watch) */
App.watch = (el, state) => UI.watch(el, state);

/** Letzter geglückter Abruf: App.keep.set('news.nrw', daten) */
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
