/* Reiter ETF: eigene Liste mit Kurs und Tagesveränderung, auf Wunsch Gewinn seit Kauf, Kursverlauf als Diagramm.
   Beträge bleiben auf dem Handy; an den Dienst geht nur das Börsenkürzel. */
'use strict';
const Money = {
  /** "10000", "10.000", "10.000,50", "88,33", "88.33"; -1 bei Unsinn */
  parse(text) {
    let s = String(text || '').replace(/[\s €]/g, '');
    if (!/^[0-9.,]+$/.test(s)) return -1;
    if (s.includes(',')) {
      if (s.indexOf(',') !== s.lastIndexOf(',')) return -1;
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    }
    const v = Number(s);
    return v > 0 && v < 1e9 ? v : -1;
  },
  number(v, digits = 2) {
    return v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  },
  /** Betrag mit Währung; "GBp" sind britische Pence */
  format(v, currency = 'EUR', digits) {
    const d = digits !== undefined ? digits : Math.abs(v) < 5 ? 4 : 2;
    const unit = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : currency === 'GBp' ? 'p' : currency;
    return Money.number(v, d).replace('-', '−') + ' ' + unit;
  },
  signed(v, text) {
    return Math.abs(v) < 0.005 ? text.replace('−', '') : (v > 0 ? '+' : '') + text;
  },
  percent: v => Money.signed(v, Money.number(v).replace('-', '−') + ' %'),
  euro: v => Money.format(v, 'EUR', 2),
  trend: v => Math.abs(v) < 0.005 ? 'muted' : v > 0 ? 'good' : 'bad',
  /** Rechnung seit dem Kauf: ohne Gebühren, Steuern und Ausschüttungen */
  position(entry, price) {
    if (!(entry.amount > 0 && entry.buyPrice > 0 && price > 0)) return null;
    const value = entry.amount * price / entry.buyPrice;
    return { value, gain: value - entry.amount, percent: (price / entry.buyPrice - 1) * 100 };
  },
  /** Runde Werte für die Hilfslinien */
  ticks(min, max) {
    if (!(max > min)) return [min];
    const raw = (max - min) / 3, base = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = base * [1, 2, 2.5, 5, 10].find(f => base * f >= raw * 0.999);
    const out = [];
    for (let i = Math.ceil(min / step); i * step <= max + step * 1e-9; i++) out.push(i * step);
    return out;
  }
};

const RANGES = [['1d', '1T', '1 Tag'], ['1w', '1W', '1 Woche'], ['1m', '1M', '1 Monat'], ['1y', '1J', '1 Jahr'], ['5y', '5J', '5 Jahre'], ['max', 'Max', 'gesamte Zeit']];

function pointLabel(ms, range, long) {
  const t = VrrApi.localInput(ms), d = t.slice(8, 10), m = t.slice(5, 7), y = t.slice(0, 4), hm = t.slice(11, 16);
  if (long) return d + '.' + m + '.' + y + (range === '1d' || range === '1w' ? ', ' + hm + ' Uhr' : '');
  return range === '1d' ? hm : range === '1w' || range === '1m' ? d + '.' + m + '.' : range === '1y' ? m + '/' + y.slice(2) : y;
}

/** Liniendiagramm (eine Reihe). Antippen oder Wischen zeigt den Wert an der Stelle. reference: {value, label} */
function priceChart(box, data, range, reference) {
  const { h } = UI;
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const pts = data.points;
  if (pts.length < 2) {
    box.replaceChildren(UI.empty('Für diesen Zeitraum gibt es noch keinen Verlauf.'));
    return;
  }
  const W = Math.max(280, box.clientWidth || 320), H = 230, top = 10, bottom = 24, right = 58, left = 4;
  let lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]));
  const span = hi - lo || hi * 0.01 || 1;
  // Vergleichslinie nur zeigen, wenn sie den Verlauf nicht zusammendrückt
  const ref = reference && reference.value > lo - span * 0.6 && reference.value < hi + span * 0.6 ? reference : null;
  if (ref) { lo = Math.min(lo, ref.value); hi = Math.max(hi, ref.value); }
  const pad = (hi - lo || span) * 0.08;
  lo -= pad;
  hi += pad;
  const x = i => left + i * (W - left - right) / (pts.length - 1);
  const y = v => top + (hi - v) * (H - top - bottom) / (hi - lo);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', class: 'chart', tabindex: 0, role: 'img',
    'aria-label': `Kursverlauf von ${pointLabel(pts[0][0], range, true)} bis ${pointLabel(pts[pts.length - 1][0], range, true)}, von ${Money.format(pts[0][1], data.currency)} auf ${Money.format(pts[pts.length - 1][1], data.currency)}. Mit den Pfeiltasten einzelne Werte ansehen.` });
  const ticks = Money.ticks(lo, hi);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 4;
  for (const t of ticks) {
    svg.append(el('line', { x1: left, x2: W - right, y1: y(t), y2: y(t), class: 'grid' }),
      el('text', { x: W - right + 8, y: y(t) + 4, class: 'axis' }, Money.number(t, digits)));
  }
  const marks = [0, 1 / 3, 2 / 3, 1].map(f => Math.round(f * (pts.length - 1)));
  let lastText = '';
  marks.forEach((i, k) => {
    const text = pointLabel(pts[i][0], range);
    if (text === lastText) return;
    lastText = text;
    svg.append(el('text', { x: x(i), y: H - 6, class: 'axis', 'text-anchor': k === 0 ? 'start' : k === 3 ? 'end' : 'middle' }, text));
  });
  const line = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('');
  svg.append(el('path', { d: line + `L${x(pts.length - 1)} ${H - bottom}L${x(0)} ${H - bottom}Z`, class: 'area' }),
    el('path', { d: line, class: 'curve' }));
  if (ref) svg.append(el('line', { x1: left, x2: W - right, y1: y(ref.value), y2: y(ref.value), class: 'ref' }));
  const cross = el('line', { y1: top, y2: H - bottom, class: 'cross', visibility: 'hidden' });
  const dot = el('circle', { r: 5, cx: x(pts.length - 1), cy: y(pts[pts.length - 1][1]), class: 'dot' });
  svg.append(cross, dot);

  const rest = () => (ref ? '- - - ' + ref.label + ' ' + Money.format(ref.value, data.currency) : 'Antippen oder wischen zeigt einzelne Werte');
  const readout = h('div', { class: 'readout', 'aria-live': 'polite' }, rest());
  let at = pts.length - 1;
  const select = i => {
    at = Math.max(0, Math.min(pts.length - 1, i));
    for (const a of ['x1', 'x2']) cross.setAttribute(a, x(at));
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(at));
    dot.setAttribute('cy', y(pts[at][1]));
    readout.replaceChildren(h('strong', {}, Money.format(pts[at][1], data.currency)), ' ' + pointLabel(pts[at][0], range, true));
  };
  const reset = () => {
    select(pts.length - 1);
    cross.setAttribute('visibility', 'hidden');
    readout.textContent = rest();
  };
  const point = e => {
    const r = svg.getBoundingClientRect();
    select(Math.round(((e.clientX - r.left) * W / r.width - left) / (W - left - right) * (pts.length - 1)));
  };
  svg.addEventListener('pointerdown', point);
  svg.addEventListener('pointermove', point);
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') reset(); });
  svg.addEventListener('blur', reset);
  svg.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    select(at + (e.key === 'ArrowLeft' ? -1 : 1));
  });

  const table = h('details', { class: 'table' }, h('summary', {}, 'Werte als Tabelle'));
  table.addEventListener('toggle', () => {
    if (!table.open || table.querySelector('table')) return;
    table.append(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Zeitpunkt'), h('th', {}, 'Kurs'))),
      h('tbody', {}, pts.slice(-400).reverse().map(p => h('tr', {}, h('td', {}, pointLabel(p[0], range, true)), h('td', {}, Money.format(p[1], data.currency)))))));
  });
  box.replaceChildren(readout, svg, table);
}

App.tabs.etf = function (root) {
  const { h, store, icon } = UI;
  const MAX = 30;
  const list = () => store.get('etf.list', []);
  const quotes = {};
  let error = '', run = 0;
  const out = h('div', {});
  root.append(out);
  for (const e of list()) quotes[e.symbol] = App.keep.get('quote.' + e.symbol);

  const dayChange = q => q && q.data.previousClose ? (q.data.price / q.data.previousClose - 1) * 100 : null;

  function summary(entries) {
    let invested = 0, value = 0, today = 0, n = 0, missing = 0;
    for (const e of entries) {
      if (!(e.amount > 0)) continue;
      const q = quotes[e.symbol], p = q && Money.position(e, q.data.price);
      if (!p) { missing++; continue; }
      n++;
      invested += e.amount;
      value += p.value;
      if (q.data.previousClose) today += e.amount / e.buyPrice * (q.data.price - q.data.previousClose);
    }
    if (!n) return null;
    const gain = value - invested;
    return h('div', { class: 'card total' },
      h('span', { class: 'muted small' }, 'Gesamtwert'),
      h('strong', { class: 'big' }, Money.euro(value)),
      h('span', { class: Money.trend(gain) }, Money.signed(gain, Money.euro(gain)) + ' (' + Money.percent(gain / invested * 100) + ') seit Kauf'),
      h('span', { class: 'small ' + Money.trend(today) }, Money.signed(today, Money.euro(today)) + ' zum Vortag'),
      missing ? h('span', { class: 'small warn' }, 'Ohne ' + missing + ' Position(en), deren Kurs fehlt.') : null);
  }

  function row(e) {
    const q = quotes[e.symbol], change = dayChange(q);
    const pos = q && Money.position(e, q.data.price);
    return h('button', { type: 'button', class: 'row etf', onclick: () => detail(e.symbol) },
      h('span', { class: 'etf-top' },
        h('span', { class: 'grow' }, h('span', { class: 'strong clamp' }, e.name),
          h('span', { class: 'sub' }, e.symbol + (e.exchange ? ' · ' + e.exchange : ''))),
        h('span', { class: 'etf-price' },
          h('span', { class: 'strong' }, q ? Money.format(q.data.price, q.data.currency) : '…'),
          change === null ? null : h('span', { class: 'badge ' + Money.trend(change) }, Money.percent(change)))),
      pos ? h('span', { class: 'etf-pos small' }, h('span', {}, 'Wert ' + Money.euro(pos.value)),
        h('span', { class: Money.trend(pos.gain) }, Money.signed(pos.gain, Money.euro(pos.gain)) + ' (' + Money.percent(pos.percent) + ')')) : null);
  }

  function paint() {
    const entries = list();
    const addButton = h('button', { type: 'button', class: 'btn primary wide big', onclick: add }, icon('plus'), 'ETF hinzufügen');
    if (!entries.length) {
      out.replaceChildren(h('div', { class: 'card' }, h('p', { style: 'margin-bottom:12px' },
        'Noch leer. Suche deinen ETF nach Name, Kürzel oder ISIN. Den investierten Betrag kannst du dazu eintragen, musst du aber nicht.'), addButton));
      return;
    }
    const oldest = state(entries).at;
    out.replaceChildren(...[
      summary(entries),
      App.standRow(oldest ? App.stand(oldest) : 'Lade Kurse …', load),
      h('div', { class: 'card flush list' }, entries.map(row)),
      addButton,
      h('p', { class: 'muted small foot' }, 'Prozentwert rechts: Veränderung zum Vortag. Kurse von Yahoo Finance, verzögert und ohne Gewähr. Gewinn ohne Gebühren, Steuern und Ausschüttungen.')
    ].filter(Boolean));
  }

  async function load() {
    const me = ++run, entries = list();
    let failed = '';
    await Promise.all(entries.map(async e => {
      try {
        const q = await App.api('quote', { symbol: e.symbol, range: '1d' });
        quotes[e.symbol] = q;
        App.keep.set('quote.' + e.symbol, q);
      } catch (x) {
        failed = x.message;
      }
    }));
    if (me !== run) return;
    error = failed;
    paint();
    UI.checkFresh();
  }

  /** Stand der Liste: der älteste Kurs zählt */
  function state(entries) {
    const stands = entries.map(e => quotes[e.symbol]).filter(Boolean);
    return {
      at: stands.length ? Math.min(...stands.map(q => q.fetched)) : 0,
      error: error || (stands.some(q => q.stale) ? 'Die Kursquelle antwortet gerade nicht.' : ''),
      maxAge: 10 * 60000, retry: load
    };
  }
  App.watch(root, () => list().length ? state(list()) : null);

  /* ---------- Einzelansicht ---------- */
  function detail(symbol) {
    const o = UI.open(symbol);
    let range = store.get('etf.range', '1m'), seq = 0, confirmRemove = false, current = null;
    const entry = () => list().find(e => e.symbol === symbol);
    const head = h('div', { class: 'card' }), chartBox = h('div', { class: 'chartbox' }), own = h('div', {});
    const seg = UI.segmented(RANGES.map(r => [r[0], r[1]]), range, v => {
      range = v;
      store.set('etf.range', v);
      load1();
    }, 'Zeitraum');
    o.body.append(head, seg, h('div', { class: 'card' }, chartBox), own);

    function paintHead() {
      const e = entry(), q = quotes[symbol], cur = current && current.data;
      if (!e) return; // gerade entfernt
      const price = q ? q.data.price : cur && cur.price;
      const currency = q ? q.data.currency : cur && cur.currency;
      let changeLine = null;
      if (cur && cur.points.length && price) {
        const start = range === '1d' && cur.previousClose ? cur.previousClose : cur.points[0][1];
        const diff = price - start, pct = (price / start - 1) * 100;
        changeLine = h('div', { class: Money.trend(pct) }, Money.signed(diff, Money.format(diff, currency, price < 5 ? 4 : 2)) + ' (' + Money.percent(pct) + ') ',
          h('span', { class: 'muted' }, range === '1d' ? 'zum Vortag' : 'in: ' + RANGES.find(r => r[0] === range)[2]));
      }
      head.replaceChildren(...[
        h('div', { class: 'strong' }, e.name),
        h('div', { class: 'big' }, price ? Money.format(price, currency) : '…'),
        changeLine,
        q && q.data.time ? h('div', { class: 'muted small' }, 'Kurs von ' + pointLabel(q.data.time, '1d', true)) : null
      ].filter(Boolean));
    }

    function paintOwn() {
      const e = entry(), q = quotes[symbol];
      if (!e) return;
      const pos = q && Money.position(e, q.data.price);
      const line = (a, b, cls) => h('div', { class: 'kv' }, h('span', { class: 'muted' }, a), h('span', { class: cls || '' }, b));
      const remove = h('button', {
        type: 'button', class: 'btn danger wide', onclick: () => {
          if (!confirmRemove) {
            confirmRemove = true;
            remove.replaceChildren('Wirklich entfernen? Noch einmal antippen');
            return;
          }
          store.set('etf.list', list().filter(x => x.symbol !== symbol));
          UI.close(1, paint);
        }
      }, icon('trash'), 'Aus der Liste entfernen');
      const entries = list(), index = entries.findIndex(x => x.symbol === symbol);
      own.replaceChildren(...[
        e.amount > 0 ? h('div', { class: 'card' },
          line('Investiert', Money.euro(e.amount)),
          line('Gekauft am', e.buyDate.split('-').reverse().join('.')),
          line('Kaufkurs', Money.format(e.buyPrice, 'EUR')),
          pos ? line('Wert heute', Money.euro(pos.value)) : null,
          pos ? line('Gewinn / Verlust', Money.signed(pos.gain, Money.euro(pos.gain)) + ' (' + Money.percent(pos.percent) + ')', Money.trend(pos.gain)) : null) : null,
        h('button', { type: 'button', class: 'btn wide', style: 'margin-bottom:8px', onclick: () => form(e, () => { paintOwn(); draw(); paint(); }) },
          e.amount > 0 ? 'Kauf ändern' : 'Investierten Betrag eintragen'),
        index > 0 ? h('button', {
          type: 'button', class: 'btn wide', style: 'margin-bottom:8px', onclick: () => {
            const l = list();
            l.unshift(...l.splice(index, 1));
            store.set('etf.list', l);
            paintOwn();
            paint();
            UI.toast('Steht jetzt ganz oben.');
          }
        }, icon('up'), 'In der Liste nach oben') : null,
        remove
      ].filter(Boolean));
    }

    function draw() {
      const e = entry();
      if (!current || !e) return;
      const d = current.data;
      const reference = range === '1d' ? (d.previousClose ? { value: d.previousClose, label: 'Vortag' } : null)
        : e.buyPrice > 0 && d.currency === 'EUR' ? { value: e.buyPrice, label: 'Kaufkurs' } : null;
      priceChart(chartBox, d, range, reference);
    }

    let chartError = '', drawn = '';
    async function load1() {
      const me = ++seq, key = 'chart.' + symbol + '.' + range;
      if (drawn !== range) { // anderer Zeitraum: sofort den gemerkten Stand zeigen
        current = App.keep.get(key);
        chartError = '';
        drawn = range;
        if (current) draw(); else chartBox.replaceChildren(UI.spinner('Lade Verlauf …'));
        paintHead();
      }
      try {
        const data = await App.api('quote', { symbol, range });
        if (me !== seq || o.closed) return;
        // nur neu zeichnen, wenn sich etwas geändert hat (sonst spränge die angetippte Stelle weg)
        const changed = !current || current.fetched !== data.fetched || !chartBox.querySelector('.chart');
        current = data;
        chartError = '';
        App.keep.set(key, data);
        if (range === '1d') quotes[symbol] = data;
        if (changed) {
          draw();
          paintHead();
        }
      } catch (x) {
        if (me !== seq || o.closed) return;
        chartError = x.message;
        if (!current) chartBox.replaceChildren(UI.empty(x.message, load1));
      }
      UI.checkFresh();
    }

    // Wie alt ein Verlauf beim Dienst höchstens ist: kurz bei "1 Tag", länger bei langen Zeiträumen
    const MAX_AGE = { '1d': 10, '1w': 15, '1m': 30, '1y': 70, '5y': 130, max: 130 };
    o.cleanup.push(App.watch(o.body, () => ({
      at: current ? current.fetched : 0,
      error: chartError || (current && current.stale ? 'Die Kursquelle antwortet gerade nicht.' : ''),
      maxAge: MAX_AGE[range] * 60000, retry: load1
    })));
    o.cleanup.push(UI.poll(load1, 60000));
    paintOwn();
    UI.calm();
    load1();
    if (!quotes[symbol]) load().then(() => { if (!o.closed) { paintHead(); paintOwn(); } });
    const onResize = UI.debounce(draw, 200);
    window.addEventListener('resize', onResize);
    o.cleanup.push(() => window.removeEventListener('resize', onResize));
  }

  /* ---------- Kauf eintragen (neu oder ändern) ---------- */
  function form(item, done, depth = 1) {
    const isNew = !list().some(e => e.symbol === item.symbol);
    const o = UI.open(isNew ? 'Hinzufügen' : 'Kauf ändern');
    const input = attrs => h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', ...attrs });
    const comma = v => v ? String(v).replace('.', ',') : '';
    const amount = input({ placeholder: 'z. B. 5.000', value: comma(item.amount) });
    const date = h('input', { type: 'date', max: VrrApi.localInput(Date.now()).slice(0, 10), value: item.buyDate || '' });
    const price = input({ placeholder: 'wird zum Datum geholt', value: comma(item.buyPrice) });
    const hint = h('p', { class: 'muted small', style: 'margin:-6px 0 14px' });
    const fields = h('div', {},
      h('h3', { class: 'section' }, 'Dein Kauf (freiwillig, bleibt auf diesem Handy)'),
      h('label', { class: 'field' }, h('span', {}, 'Investierter Betrag in €'), amount),
      h('label', { class: 'field' }, h('span', {}, 'Gekauft am'), date),
      h('label', { class: 'field' }, h('span', {}, 'Kurs je Anteil beim Kauf in €'), price),
      hint);
    const now = h('p', { class: 'muted' }, 'Aktueller Kurs wird geholt …');
    let currency = (quotes[item.symbol] && quotes[item.symbol].data.currency) || '';
    let lookup = 0;

    const foreignNote = h('div', { class: 'notice' });
    foreignNote.hidden = true;
    function checkCurrency() {
      const foreign = Boolean(currency && currency !== 'EUR');
      fields.hidden = foreign;
      foreignNote.hidden = !foreign;
      if (foreign) foreignNote.textContent = 'Dieser Handelsplatz rechnet in ' + currency + '. Die Gewinnrechnung geht nur in Euro: Wähle dafür in der Suche möglichst „Xetra“. Den Kurs kannst du trotzdem beobachten.';
    }
    App.api('quote', { symbol: item.symbol, range: '1d' }).then(q => {
      if (o.closed) return;
      quotes[item.symbol] = q;
      currency = q.data.currency;
      now.textContent = 'Aktueller Kurs: ' + Money.format(q.data.price, currency);
      checkCurrency();
    }).catch(e => { now.textContent = e.message; });

    date.addEventListener('change', async () => {
      const me = ++lookup;
      if (!date.value) return;
      hint.textContent = 'Kurs zum Datum wird geholt …';
      try {
        const r = await App.api('close', { symbol: item.symbol, date: date.value });
        if (me !== lookup || o.closed) return;
        if (!r.data.price) {
          hint.textContent = 'Zu diesem Datum gibt es keinen Kurs. Bitte selbst eintragen.';
          return;
        }
        price.value = comma(Math.round(r.data.price * 10000) / 10000);
        const day = VrrApi.localInput(r.data.time).slice(0, 10);
        hint.textContent = 'Schlusskurs vom ' + day.split('-').reverse().join('.') + '. Wenn deine Abrechnung einen anderen Kurs nennt, trage diesen ein.';
      } catch (e) {
        if (me === lookup) hint.textContent = e.message + ' Du kannst den Kurs selbst eintragen.';
      }
    });

    const save = h('button', {
      type: 'button', class: 'btn primary wide big', onclick: () => {
        const entry = { symbol: item.symbol, name: item.name, exchange: item.exchange };
        const typed = !fields.hidden && (amount.value.trim() || date.value || price.value.trim());
        if (typed) {
          const a = Money.parse(amount.value), p = Money.parse(price.value);
          if (a < 0) return UI.toast('Bitte den Betrag als Zahl eintragen, zum Beispiel 5.000.');
          if (!date.value || date.value > date.max) return UI.toast('Bitte das Kaufdatum wählen.');
          if (p < 0) return UI.toast('Bitte den Kurs beim Kauf eintragen.');
          Object.assign(entry, { amount: a, buyDate: date.value, buyPrice: p });
        }
        const l = list(), i = l.findIndex(e => e.symbol === entry.symbol);
        if (i >= 0) l[i] = entry; else l.push(entry);
        if (!store.set('etf.list', l)) return;
        UI.close(depth, () => {
          paint();
          load();
          if (done) done();
        });
      }
    }, 'Speichern');

    o.body.append(h('div', { class: 'card' }, h('div', { class: 'strong' }, item.name),
      h('div', { class: 'muted small' }, item.symbol + (item.exchange ? ' · ' + item.exchange : '')), now), foreignNote, fields, save);
    checkCurrency();
  }

  /* ---------- Suchen ---------- */
  function add() {
    if (list().length >= MAX) return UI.toast('Die Liste ist voll (' + MAX + ' Einträge).');
    const o = UI.open('ETF suchen');
    const input = h('input', { type: 'search', placeholder: 'Name, Kürzel oder ISIN', autocomplete: 'off', autocorrect: 'off', 'aria-label': 'ETF suchen', enterkeyhint: 'search' });
    const result = h('div', {});
    const intro = () => h('p', { class: 'muted empty' }, 'Am sichersten findest du deinen ETF über die ISIN aus der Abrechnung, zum Beispiel IE00B4L5Y983.');
    let me = 0;
    result.append(intro());
    o.body.append(input, result);
    async function search() {
      const q = input.value.trim(), mine = ++me;
      if (q.length < 2) return result.replaceChildren(intro());
      result.replaceChildren(UI.spinner('Suche …'));
      try {
        const r = await App.api('search', { q });
        if (mine !== me || o.closed) return;
        const have = new Set(list().map(e => e.symbol));
        result.replaceChildren(r.data.length ? h('div', { class: 'card flush list', style: 'margin-top:12px' }, r.data.map(hit => h('button', {
          type: 'button', class: 'row', disabled: have.has(hit.symbol),
          onclick: () => form(hit, null, 2)
        }, h('span', { class: 'grow' }, h('span', { class: 'strong' }, hit.name),
          h('span', { class: 'sub' }, [hit.exchange, hit.symbol, hit.type === 'EQUITY' ? 'Aktie' : hit.type === 'ETF' ? 'ETF' : 'Fonds', have.has(hit.symbol) ? 'schon in der Liste' : ''].filter(Boolean).join(' · '))),
          icon('chevron')))) : UI.empty('Nichts gefunden. Versuche die ISIN oder einen kürzeren Namen.'));
      } catch (e) {
        if (mine === me) result.replaceChildren(UI.empty(e.message, search));
      }
    }
    input.addEventListener('input', UI.debounce(search, 450));
    input.focus();
  }

  paint();
  return { show: () => { paint(); if (list().length) load(); }, tick: () => { if (list().length) load(); }, interval: 60000 };
};
