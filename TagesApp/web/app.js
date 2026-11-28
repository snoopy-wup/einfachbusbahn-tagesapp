/* Rahmen der TagesApp: vier Reiter unten, jeder wird beim ersten Öffnen aufgebaut */
'use strict';
(function () {
  const { h, icon, store } = UI;
  const TABS = [['news', 'Nachrichten', 'news'], ['etf', 'ETF', 'chart'], ['vrr', 'Bus & Bahn', 'bus'], ['tv', 'TV', 'tv']];

  App.tabs.vrr = function (root) {
    root.classList.add('vrr-root');
    const view = VRR.mount(root);
    return { show: () => view.show() }; // das Aktualisieren übernimmt der VRR-Teil selbst
  };

  const views = {}, scroll = {};
  let active = null;
  const bar = document.querySelector('.tabbar');

  function show(id) {
    if (id === active) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (active) scroll[active] = window.scrollY;
    active = id;
    store.set('tab', id);
    for (const [key] of TABS) document.getElementById('tab-' + key).hidden = key !== id;
    for (const b of bar.children) {
      if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    const first = !views[id];
    if (first) views[id] = App.tabs[id](document.querySelector('#tab-' + id + ' > div'));
    window.scrollTo(0, scroll[id] || 0);
    UI.calm();
    if (!(first && id === 'vrr')) views[id].show();
    UI.checkFresh();
    if (first && views[id].tick) {
      UI.poll(() => {
        if (active === id && !document.documentElement.classList.contains('ov-open')) views[id].tick();
      }, views[id].interval);
    }
  }

  bar.append(...TABS.map(([id, label, symbol]) => h('button', { type: 'button', 'data-tab': id, onclick: () => show(id) }, icon(symbol), h('span', {}, label))));
  const wanted = location.hash.slice(1);
  const start = [wanted, store.get('tab', 'news'), 'news'].find(t => TABS.some(x => x[0] === t));
  show(start);

  // Zurück in der App nach einer Pause: den sichtbaren Reiter gleich erneuern
  let hidden = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hidden = Date.now();
    else if (hidden && Date.now() - hidden > 60000 && !document.documentElement.classList.contains('ov-open')) views[active].show();
  });

  // Alle 20 Sekunden nachsehen, ob der PC noch antwortet
  App.link.again.add(() => { if (active !== 'vrr') views[active].show(); });
  UI.poll(App.ping, 20000);
  App.ping();

  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
