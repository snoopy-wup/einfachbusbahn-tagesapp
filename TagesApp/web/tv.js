/* Reiter Fernsehen: Was läuft jetzt, um 20:15, um 22:00 oder zu einer eigenen Uhrzeit, bei den eigenen Sendern */
'use strict';
const TvLogic = {
  /** Sendungen sind [Beginn, Ende, Titel, Beschreibung, Art] mit Sekunden. Die Sendung zur Zeit t. Läuft sie zu einer
      festen Uhrzeit nur noch wenige Minuten, zählt die folgende (bei "Jetzt": skip = 0). */
  at(shows, t, skip = 0) {
    let found = -1;
    for (let i = 0; i < shows.length; i++) {
      if (shows[i][0] <= t && t < shows[i][1] && (found < 0 || shows[i][0] > shows[found][0])) found = i;
    }
    if (found >= 0 && shows[found][1] - t <= skip) {
      const next = TvLogic.after(shows, shows[found]);
      if (next && next[0] - t <= skip) return next;
    }
    if (found < 0 && skip) return shows.find(s => s[0] >= t && s[0] - t <= skip) || null;
    return found < 0 ? null : shows[found];
  },
  after: (shows, show) => shows.find(s => s[0] >= show[1] - 60 && s[0] > show[0]) || null,
  /** Zeitpunkt in Sekunden für Tag (0 = heute, 1 = morgen) und Uhrzeit "hh:mm" in deutscher Ortszeit */
  time(day, hm, now = Date.now()) {
    const today = VrrApi.localInput(now).slice(0, 10);
    const date = new Date(Date.parse(today + 'T12:00:00Z') + day * 86400000).toISOString().slice(0, 10);
    for (const zone of ['+01:00', '+02:00']) {
      const ms = Date.parse(date + 'T' + hm + ':00' + zone);
      if (VrrApi.localInput(ms) === date + 'T' + hm) return ms / 1000;
    }
    return Date.parse(date + 'T' + hm + ':00+01:00') / 1000; // die ausgefallene Stunde der Zeitumstellung
  }
};

const TV_DEFAULT = ['Das Erste', 'ZDF', 'WDR', 'RTL', 'SAT.1', 'ProSieben', 'VOX', 'Kabel Eins', 'ARTE', '3sat', 'zdf_neo', 'RTLZWEI'];
/** Gleicher Sender trotz anderer Schreibweise ("zdf_neo" und "ZDFneo") */
const tvKey = n => n.toLowerCase().replace(/[^a-z0-9äöüß+]/g, '');

App.tabs.tv = function (root) {
  const { h, store, icon } = UI;
  const mine = () => store.get('tv.channels', TV_DEFAULT);
  let day = 0, slot = 'now', custom = store.get('tv.custom', '18:00');
  let guide = App.keep.get('tv'), error = '', run = 0, retry = null;

  const timeInput = h('input', { type: 'time', value: custom, 'aria-label': 'Uhrzeit', style: 'margin-bottom:12px' });
  const daySeg = UI.segmented([[0, 'Heute'], [1, 'Morgen']], day, v => {
    day = v;
    if (day === 1 && slot === 'now') {
      slot = '20:15';
      slotSeg.set(slot);
    }
    paint();
  }, 'Tag');
  const slotSeg = UI.segmented([['now', 'Jetzt'], ['20:15', '20:15'], ['22:00', '22:00'], ['custom', 'Uhrzeit']], slot, v => {
    slot = v;
    if (v === 'now') {
      day = 0;
      daySeg.set(0);
    }
    timeInput.hidden = v !== 'custom';
    paint();
  }, 'Zeitpunkt');
  timeInput.hidden = true;
  timeInput.addEventListener('change', () => {
    if (!timeInput.value) return;
    custom = timeInput.value;
    store.set('tv.custom', custom);
    paint();
  });
  /* Filter Bezahlsender: gilt für die Liste und für "Sender wählen", bleibt auf dem Gerät gespeichert */
  const withPay = () => store.get('tv.pay', true);
  const paySwitch = onChange => {
    const seg = UI.segmented([[1, 'Mit'], [0, 'Ohne']], withPay() ? 1 : 0, v => {
      store.set('tv.pay', Boolean(v));
      onChange();
    }, 'Bezahlsender mit oder ohne');
    return { seg, row: h('div', { class: 'payrow' }, h('span', {}, 'Bezahlsender'), seg) };
  };
  const pay = paySwitch(() => paint());
  const out = h('div', { 'aria-live': 'polite' });
  root.append(daySeg, slotSeg, timeInput, pay.row, out);

  const chosen = () => slot === 'now' ? Date.now() / 1000 : TvLogic.time(day, slot === 'custom' ? custom : slot);
  const span = s => VrrApi.hm(s[0] * 1000) + ' – ' + VrrApi.hm(s[1] * 1000);
  const progress = s => {
    const done = Math.max(0, Math.min(100, (Date.now() / 1000 - s[0]) / (s[1] - s[0]) * 100));
    return h('span', { class: 'progress', 'aria-hidden': 'true' }, h('span', { style: 'width:' + done.toFixed(0) + '%' }));
  };

  function paint() {
    const choose = h('button', { type: 'button', class: 'btn wide', onclick: pick }, icon('list'), 'Sender wählen');
    if (!guide || !guide.channels.some(c => c.shows.length)) {
      if (error) out.replaceChildren(UI.empty(error, load), choose);
      else if (guide && !guide.loading && mine().length === 0) out.replaceChildren(UI.empty('Noch keine Sender gewählt.'), choose);
      else if (guide && !guide.loading && guide.fetched) out.replaceChildren(UI.empty('Für deine Sender gibt es gerade keine Sendungen.', load), choose);
      else out.replaceChildren(UI.spinner('Das Programm wird geladen. Beim ersten Mal dauert das etwas …'));
      return;
    }
    const t = chosen(), skip = slot === 'now' ? 0 : 600;
    const byName = new Map(guide.channels.map(c => [c.name, c]));
    const hidden = withPay() ? [] : mine().filter(n => byName.has(n) && byName.get(n).pay);
    const rows = mine().filter(n => !hidden.includes(n)).map(name => {
      const c = byName.get(name);
      const show = c ? TvLogic.at(c.shows, t, skip) : null;
      if (!show) {
        return h('div', { class: 'row tv none' }, h('span', { class: 'grow' }, h('span', { class: 'channel' }, name),
          h('span', { class: 'sub' }, c && c.shows.length ? 'Keine Angabe zu dieser Zeit' : 'Kein Programm für diesen Sender')));
      }
      const next = slot === 'now' ? TvLogic.after(c.shows, show) : null;
      return h('button', { type: 'button', class: 'row tv', onclick: () => detail(name, c, show) },
        h('span', { class: 'grow' },
          h('span', { class: 'tv-head' }, h('span', { class: 'channel' }, name), h('span', { class: 'sub' }, span(show))),
          h('span', { class: 'strong' }, show[2]),
          show[4] ? h('span', { class: 'sub' }, show[4]) : null,
          slot === 'now' ? progress(show) : null,
          next ? h('span', { class: 'sub next-show' }, 'Danach ' + VrrApi.hm(next[0] * 1000) + ': ' + next[2]) : null));
    });
    out.replaceChildren(...[
      App.standRow((slot === 'now' ? '' : (day ? 'Morgen' : 'Heute') + ' ' + VrrApi.hm(t * 1000) + ' Uhr · ') + App.stand(guide.fetched), load),
      rows.length ? h('div', { class: 'card flush list' }, rows)
        : UI.empty(hidden.length ? 'Deine Sender sind alle Bezahlsender und gerade ausgeblendet.' : 'Noch keine Sender gewählt.'),
      hidden.length ? h('p', { class: 'muted small foot hidden-note' }, 'Ausgeblendete Bezahlsender: ' + hidden.join(', ')) : null,
      choose,
      h('p', { class: 'muted small foot' }, 'Programmdaten: free-epg.de, ohne Gewähr.')
    ].filter(Boolean));
  }

  function detail(name, channel, show) {
    const o = UI.open(name);
    o.cleanup.push(App.watch(o.body, state));
    const text = s => s[3] ? s[3].split('\n').map(p => h('p', { class: 'desc' }, p)) : [h('p', { class: 'muted desc' }, 'Keine Beschreibung vorhanden.')];
    const dayName = s => VrrApi.dayLabel(s[0] * 1000);
    o.body.append(h('div', { class: 'card' },
      h('div', { class: 'muted small' }, [dayName(show), span(show), show[4]].filter(Boolean).join(' · ')),
      h('h3', { class: 'show-title' }, show[2]), ...text(show)));
    const later = channel.shows.filter(s => s[0] >= show[1] - 60).slice(0, 30);
    if (!later.length) return;
    let last = dayName(show);
    const items = [];
    for (const s of later) {
      const label = dayName(s);
      if (label !== last) items.push(h('div', { class: 'row daysplit' }, label || 'Heute'));
      last = label;
      items.push(h('details', { class: 'later' },
        h('summary', {}, h('span', { class: 'tm' }, VrrApi.hm(s[0] * 1000)), h('span', { class: 'grow' }, s[2])),
        h('div', {}, h('p', { class: 'muted small' }, [span(s), s[4]].filter(Boolean).join(' · ')), ...text(s))));
    }
    o.body.append(h('h3', { class: 'section' }, 'Danach'), h('div', { class: 'card flush list' }, items));
  }

  /* ---------- Sender wählen ---------- */
  function pick() {
    const o = UI.open('Sender wählen');
    const input = h('input', { type: 'search', placeholder: 'Sender suchen', autocomplete: 'off', autocorrect: 'off', 'aria-label': 'Sender suchen' });
    const own = h('div', {}), all = h('div', {});
    const allHead = h('h3', { class: 'section' }, 'Alle Sender');
    const filter = paySwitch(() => { pay.seg.set(withPay() ? 1 : 0); paintOwn(); paintAll(); });
    o.body.append(input, h('div', { style: 'margin-top:10px' }, filter.row), own, allHead, all);
    const known = App.keep.get('tv.stations') || { channels: [], pay: [] };
    let names = known.channels, paid = new Set(known.pay);
    const isPay = n => paid.has(n);
    const before = JSON.stringify(mine());
    o.cleanup.push(() => { if (JSON.stringify(mine()) !== before) load(); else paint(); });

    const save = list => {
      store.set('tv.channels', list.slice(0, 60));
      paintOwn();
      paintAll();
    };
    const move = (i, by) => {
      const l = mine().slice();
      [l[i], l[i + by]] = [l[i + by], l[i]];
      save(l);
    };
    const tool = (name, label, onclick, disabled) => h('button', { type: 'button', class: 'iconbtn', 'aria-label': label, onclick, disabled }, icon(name));
    function paintOwn() {
      const l = mine();
      own.replaceChildren(h('h3', { class: 'section' }, 'Meine Sender (in dieser Reihenfolge)'),
        l.length ? h('div', { class: 'card flush list' }, l.map((n, i) => h('div', { class: 'rowwrap mine' },
          h('span', { class: 'row' }, h('span', { class: 'grow' }, h('span', { class: 'strong' }, n),
            isPay(n) ? h('span', { class: 'sub' }, withPay() ? 'Bezahlsender' : 'Bezahlsender, ausgeblendet') : null)),
          tool('up', n + ' nach oben', () => move(i, -1), i === 0),
          tool('down', n + ' nach unten', () => move(i, 1), i === l.length - 1),
          tool('close', n + ' entfernen', () => save(l.filter(x => x !== n))))))
          : h('p', { class: 'muted empty' }, 'Tippe unten auf einen Sender, um ihn hinzuzufügen.'));
    }
    function paintAll() {
      const q = tvKey(input.value);
      own.hidden = allHead.hidden = Boolean(q); // beim Suchen nur die Treffer zeigen
      const found = names.filter(n => (!q || tvKey(n).includes(q)) && (withPay() || !isPay(n)));
      const l = mine();
      all.replaceChildren(!names.length ? UI.spinner('Senderliste wird geladen …')
        : found.length ? h('div', { class: 'card flush list', style: 'margin-top:12px' }, found.slice(0, q ? 200 : 80).map(n => {
          const on = l.some(x => tvKey(x) === tvKey(n));
          return h('button', { type: 'button', class: 'row pickrow' + (on ? ' on' : ''), 'aria-pressed': String(on),
            onclick: () => save(on ? l.filter(x => tvKey(x) !== tvKey(n)) : [...l, n]) },
            h('span', { class: 'grow' }, n, isPay(n) ? h('span', { class: 'sub' }, 'Bezahlsender') : null), icon('star'));
        })) : UI.empty(withPay() ? 'Kein Sender gefunden.' : 'Kein freier Sender gefunden. Mit Bezahlsendern suchen?'),
        !q && found.length > 80 ? h('p', { class: 'muted small empty' }, 'Weitere Sender findest du über die Suche.') : '');
    }
    async function loadNames() {
      try {
        const d = await App.api('tv/channels');
        if (o.closed) return;
        if (d.channels.length) {
          names = d.channels;
          paid = new Set(d.pay || []);
          App.keep.set('tv.stations', { channels: names, pay: d.pay || [] });
          paintOwn();
          paintAll();
        } else if (d.loading) {
          setTimeout(() => { if (!o.closed) loadNames(); }, 3000);
        } else if (!names.length) {
          all.replaceChildren(UI.empty(d.error || 'Keine Sender gefunden.', loadNames));
        }
      } catch (e) {
        if (!names.length && !o.closed) all.replaceChildren(UI.empty(e.message, loadNames));
      }
    }
    input.addEventListener('input', UI.debounce(paintAll, 150));
    paintOwn();
    paintAll();
    loadNames();
  }

  async function load() {
    const me = ++run, wanted = mine();
    clearTimeout(retry);
    if (!wanted.length) {
      guide = { channels: [], loading: false, fetched: 0 };
      error = '';
      return paint();
    }
    if (error) {
      error = '';
      paint();
    }
    try {
      const d = await App.api('tv', { channels: wanted.join('|') });
      if (me !== run) return;
      if (d.channels.some(c => c.shows.length)) {
        guide = d;
        App.keep.set('tv', d);
        error = d.error;
      } else {
        error = d.loading ? '' : d.error;
        // Hat der Dienst gerade nichts, bleibt der gemerkte Stand stehen
        if (!guide || (!d.loading && !d.error)) guide = d;
      }
      // Der Dienst lädt noch: gleich noch einmal fragen
      if (d.loading) retry = setTimeout(load, guide && guide.channels.some(c => c.shows.length) ? 20000 : 3000);
    } catch (e) {
      if (me !== run) return;
      error = e.message;
    }
    paint();
    UI.checkFresh();
  }

  /** Der Dienst erneuert das Programm alle drei Stunden: nach acht Stunden stimmt etwas nicht */
  function state() {
    if (!guide || !guide.fetched) return error ? { at: 0, error, maxAge: Infinity, retry: load } : null;
    return { at: guide.fetched, error, maxAge: 8 * 3600000, retry: load };
  }
  App.watch(root, state);

  paint();
  return {
    show() { paint(); load(); },
    tick() {
      if (!guide || Date.now() - guide.fetched > 3 * 3600000 || error) load();
      else paint();
    },
    interval: 60000
  };
};
