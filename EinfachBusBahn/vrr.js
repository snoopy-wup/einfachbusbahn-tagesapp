/* Oberfläche von EinfachBus&Bahn. VRR.mount(element) baut sie in ein beliebiges Element (auch als Reiter der TagesApp). */
'use strict';
(function (global) {
  const { h, icon, store } = UI;
  const A = VrrApi;

  const geoPossible = () => window.isSecureContext && 'geolocation' in navigator;
  const NO_GEO = 'Der Standort geht hier nicht: Er wird nur an https-Adressen weitergegeben.';
  function position() {
    return new Promise((resolve, reject) => {
      if (!geoPossible()) return reject(new Error(NO_GEO));
      navigator.geolocation.getCurrentPosition(
        p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        e => reject(new Error(e.code === 1
          ? 'Der Standort ist nicht erlaubt. Bitte in den Einstellungen des Browsers erlauben.'
          : 'Der Standort wurde nicht gefunden.')),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
  }
  const HERE = { id: 'gps', name: 'Mein Standort', gps: true, type: 'gps' };
  const config = () => window.VrrConfig || {};
  /* Quellenhinweis nach § 4.3 der Nutzungsvereinbarung: Satz im Wortlaut, dazu der Link zur Quelle */
  const sourceNote = () => h('p', { class: 'source' },
    'Fahrplanauskünfte werden durch den Lizenzgeber zur Verfügung gestellt. Alle Angaben ohne Gewähr. ',
    h('a', { href: config().quelle || 'https://www.vrr.de', target: '_blank', rel: 'noopener noreferrer' }, 'Quelle: Verkehrsverbund Rhein-Ruhr (VRR)'));
  const MIN_SEARCH = 3; // erst ab drei Zeichen fragen (§ 6.2)

  /* ---------- Meldungen der Auskunft (Störungen, Umleitungen) ---------- */
  const warnings = list => (list || []).filter(m => m.level === 'warn');
  const countText = n => n + (n === 1 ? ' Meldung' : ' Meldungen');
  /** Kurzer Hinweis für Listen: "Meldung" bzw. "2 Meldungen" mit Warnzeichen; null, wenn keine Meldung vorliegt */
  const alertChip = n => n ? h('span', { class: 'alertchip' }, icon('alert'), countText(n)) : null;
  const untilText = ms => {
    const day = A.dayLabel(ms);
    return 'Gilt bis ' + (day ? day + ', ' : '') + A.hm(ms) + ' Uhr.';
  };
  /** Aufklappbare Meldungen. choice merkt, was angetippt wurde; def: ob sie von sich aus offen sind */
  function messageList(list, choice, def) {
    if (!list || !list.length) return null;
    return h('div', { class: 'msgs' }, list.map(m => {
      const d = h('details', { class: 'msg ' + m.level },
        h('summary', {}, icon(m.level === 'warn' ? 'alert' : 'info'), h('span', {}, m.head)),
        h('div', { class: 'msg-body' },
          m.text ? h('p', {}, m.text) : null,
          m.until ? h('p', { class: 'muted small' }, untilText(m.until)) : null));
      d.open = choice.has(m.id) ? choice.get(m.id) : def;
      d.addEventListener('toggle', () => choice.set(m.id, d.open));
      return d;
    }));
  }
  const TYPE = { stop: 'Haltestelle', street: 'Straße', singlehouse: 'Adresse', address: 'Adresse', poi: 'Ziel', locality: 'Ort', crossing: 'Kreuzung' };

  const same = (a, b) => Boolean(a && b && a.id === b.id);
  const plain = p => ({ id: p.id, name: p.name, city: p.city, type: p.type });

  /* ---------- Meine Orte: 10 feste Plätze, auf dem Gerät gespeichert ---------- */
  const SLOTS = 10;
  function places() {
    let list = store.get('vrr.places', null);
    if (!Array.isArray(list)) list = store.get('vrr.favs', []); // frühere Stern-Favoriten übernehmen
    return Array.from({ length: SLOTS }, (_, i) => list[i] || null);
  }
  const savePlaces = list => store.set('vrr.places', list);
  const filled = () => places().filter(Boolean);
  const slotOf = p => places().findIndex(x => same(x, p));
  /** Anzeigename: der eigene Name des Platzes ("Zuhause"), sonst der Name der Auskunft */
  function title(p) {
    if (p.gps) return p.name;
    const own = places().find(x => same(x, p));
    return (own && own.label) || p.name;
  }
  /** Stern: auf den nächsten freien Platz legen bzw. wieder entfernen */
  function toggleSaved(p) {
    const list = places(), at = list.findIndex(x => same(x, p));
    if (at >= 0) {
      list[at] = null;
      if (savePlaces(list)) UI.toast('Aus „Meine Orte“ entfernt.');
      return;
    }
    const free = list.indexOf(null);
    if (free < 0) return UI.toast('Alle ' + SLOTS + ' Plätze sind belegt. Unter „Meine Orte“ einen frei machen.');
    list[free] = plain(p);
    if (savePlaces(list)) UI.toast('Gespeichert in „Meine Orte“, Platz ' + (free + 1) + '.');
  }
  function remember(p) {
    if (p.gps) return;
    const list = store.get('vrr.recent', []).filter(x => !same(x, p));
    list.unshift(plain(p));
    store.set('vrr.recent', list.slice(0, 8));
  }
  const homeCity = () => {
    const p = filled()[0] || store.get('vrr.recent', [])[0];
    return (p && p.city) || '';
  };

  function starButton(p, onChange) {
    const b = h('button', { type: 'button', class: 'iconbtn' }, icon('star'));
    const paint = () => {
      const on = slotOf(p) >= 0;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', (on ? 'Aus Meine Orte entfernen: ' : 'In Meine Orte speichern: ') + p.name);
    };
    b.addEventListener('click', () => {
      toggleSaved(p);
      paint();
      if (onChange) onChange();
    });
    paint();
    return b;
  }

  /** Einen Platz festlegen: eigener Name (freiwillig) und Ort */
  function editSlot(i, onDone) {
    const o = UI.open('Platz ' + (i + 1));
    const old = places()[i];
    let draft = old ? plain(old) : null;
    const name = h('input', { type: 'text', maxlength: 30, placeholder: 'z. B. Zuhause oder Arbeit', value: (old && old.label) || '', autocomplete: 'off', enterkeyhint: 'done' });
    const chosen = h('span', { class: 'grow strong' });
    const paint = () => {
      chosen.textContent = draft ? draft.name : 'Ort wählen';
      chosen.classList.toggle('placeholder', !draft);
    };
    const finish = list => {
      if (savePlaces(list)) UI.close(1, onDone);
    };
    o.body.append(...[
      h('label', { class: 'field' }, h('span', {}, 'Name (freiwillig)'), name),
      h('div', { class: 'card flush' }, h('button', {
        type: 'button', class: 'row', onclick: () => pickPlace({ title: 'Ort für Platz ' + (i + 1), quick: false, onPick: p => { draft = plain(p); paint(); } })
      }, icon('search'), chosen, icon('chevron'))),
      h('button', {
        type: 'button', class: 'btn primary wide big', style: 'margin-bottom:10px', onclick: () => {
          if (!draft) return UI.toast('Bitte zuerst den Ort wählen.');
          const list = places();
          const label = name.value.trim();
          list[i] = label ? { ...draft, label } : draft;
          finish(list);
        }
      }, 'Speichern'),
      old ? h('button', {
        type: 'button', class: 'btn danger wide', onclick: () => {
          const list = places();
          list[i] = null;
          finish(list);
        }
      }, icon('trash'), 'Platz leeren') : null
    ].filter(Boolean));
    paint();
  }

  /** Übersicht aller 10 Plätze mit Reihenfolge */
  function managePlaces(onClose) {
    const o = UI.open('Meine Orte');
    const list = h('div', { class: 'card flush list' });
    o.body.append(h('p', { class: 'muted small', style: 'margin:0 4px 10px' }, 'Diese Orte stehen beim Wählen von Start und Ziel als große Tasten bereit. Sie bleiben auf diesem Gerät.'), list);
    if (onClose) o.cleanup.push(onClose);
    const move = (i, by) => {
      const l = places();
      [l[i], l[i + by]] = [l[i + by], l[i]];
      savePlaces(l);
      paint();
    };
    const tool = (symbol, label, onclick, disabled) => h('button', { type: 'button', class: 'iconbtn', 'aria-label': label, onclick, disabled }, icon(symbol));
    function paint() {
      list.replaceChildren(...places().map((p, i) => h('div', { class: 'rowwrap slot' },
        h('button', { type: 'button', class: 'row', onclick: () => editSlot(i, paint) },
          h('span', { class: 'num' }, i + 1),
          h('span', { class: 'grow' },
            h('span', { class: p ? 'strong' : 'placeholder' }, p ? p.label || p.name : 'Ort festlegen'),
            p && p.label ? h('span', { class: 'sub' }, p.name) : null)),
        tool('up', 'Platz ' + (i + 1) + ' nach oben', () => move(i, -1), i === 0),
        tool('down', 'Platz ' + (i + 1) + ' nach unten', () => move(i, 1), i === SLOTS - 1))));
    }
    paint();
  }

  /* ---------- Ort wählen ----------
     quick: große Tasten für Standort und die eigenen Orte; sonst nur die Suche (beim Festlegen eines Platzes) */
  function pickPlace({ title: heading, stopsOnly, quick = true, onPick, onClose }) {
    const o = UI.open(heading);
    const input = h('input', { type: 'search', placeholder: stopsOnly ? 'Haltestelle eingeben' : 'Haltestelle, Straße oder Ziel', autocomplete: 'off', autocorrect: 'off', 'aria-label': heading, enterkeyhint: 'search' });
    const out = h('div', {});
    o.body.append(input, out);
    if (onClose) o.cleanup.push(onClose);
    let run = 0;

    const choose = p => {
      if (!p.gps) remember(p);
      UI.close(1, () => onPick(p));
    };
    const row = (p, sub) => h('div', { class: 'rowwrap' },
      h('button', { type: 'button', class: 'row', onclick: () => choose(p) },
        h('span', { class: 'grow' }, h('span', { class: 'strong' }, p.name), h('span', { class: 'sub' }, sub || TYPE[p.type] || ''))),
      quick ? starButton(p) : null);
    const group = (label, items) => items.length ? [h('h3', { class: 'section' }, label), h('div', { class: 'card flush list' }, items)] : [];

    function tiles() {
      const possible = geoPossible();
      const here = h('button', {
        type: 'button', class: 'tile here' + (possible ? '' : ' off'),
        onclick: () => !possible ? UI.toast(NO_GEO) : stopsOnly ? nearby() : choose(HERE)
      }, icon('here'), h('span', { class: 'grow' },
        h('span', { class: 'strong' }, stopsOnly ? 'Haltestellen am Standort' : 'Mein Standort'),
        possible ? null : h('span', { class: 'sub' }, 'hier nicht möglich (braucht https)')));
      const own = places().map((p, i) => {
        if (stopsOnly && (!p || p.type !== 'stop')) return null; // Abfahrten gibt es nur an Haltestellen
        if (!p) {
          return h('button', { type: 'button', class: 'tile empty', onclick: () => editSlot(i, home) },
            h('span', { class: 'num' }, i + 1), h('span', { class: 'grow' }, 'festlegen'));
        }
        return h('button', { type: 'button', class: 'tile', onclick: () => choose(plain(p)) },
          h('span', { class: 'num' }, i + 1),
          h('span', { class: 'grow' }, h('span', { class: 'strong clamp2' }, p.label || p.name), p.label ? h('span', { class: 'sub one' }, p.name) : null));
      });
      return [
        h('div', { class: 'tiles' }, here, own.filter(Boolean)),
        h('button', { type: 'button', class: 'btn wide', onclick: () => managePlaces(home) }, icon('star'), 'Meine Orte bearbeiten')
      ];
    }

    function home() {
      run++;
      if (input.value.trim().length >= MIN_SEARCH) return;
      const r = store.get('vrr.recent', []).filter(p => (!stopsOnly || p.type === 'stop') && !(quick && slotOf(p) >= 0));
      out.replaceChildren(...[
        ...(quick ? tiles() : []),
        ...group('Zuletzt', r.map(p => row(p))),
        !quick && !r.length ? h('p', { class: 'muted empty' }, 'Einfach lostippen.') : null
      ].filter(Boolean));
    }

    async function nearby() {
      const me = ++run;
      out.replaceChildren(UI.spinner('Suche in der Nähe …'));
      try {
        const pos = await position();
        const list = await A.nearby(pos.lat, pos.lon);
        if (me !== run) return;
        out.replaceChildren(...(list.length ? [...group('In der Nähe', list.map(p => row(p, p.distance + ' m entfernt'))), sourceNote()] : [UI.empty('Keine Haltestelle in der Nähe gefunden.')]));
      } catch (e) {
        if (me === run) out.replaceChildren(UI.empty(e.message, nearby));
      }
    }

    async function search() {
      const q = input.value.trim();
      if (q.length < MIN_SEARCH) return home();
      const me = ++run;
      if (!out.querySelector('.list')) out.replaceChildren(UI.spinner('Suche …'));
      try {
        const list = await A.search(q, { stopsOnly, homeCity: homeCity() });
        if (me !== run) return;
        out.replaceChildren(...(list.length ? [h('div', { class: 'card flush list', style: 'margin-top:12px' }, list.map(p => row(p))), sourceNote()]
          : [UI.empty('Nichts gefunden. Tipp: Ort mit eingeben, zum Beispiel „Essen Hbf“.')]));
      } catch (e) {
        if (me === run) out.replaceChildren(UI.empty(e.message, search));
      }
    }

    input.addEventListener('input', UI.debounce(search, 500));
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const first = out.querySelector('.rowwrap > .row');
      if (input.value.trim().length >= MIN_SEARCH && first) first.click();
    });
    home();
    // Mit gespeicherten Orten bleibt die Tastatur zu, damit die Tasten ganz zu sehen sind
    if (!quick || !filled().length) input.focus();
  }

  /* ---------- Bausteine ---------- */
  const lineChip = line => h('span', { class: 'line k-' + A.kind(line.cls), title: line.full }, line.short);

  /** Uhrzeit; bei Abweichung: geplante Zeit durchgestrichen und die neue darunter */
  function timeBox(plan, est, cancelled) {
    const late = est && A.delayMinutes(plan, est) !== 0;
    if (cancelled) return h('span', { class: 'tm bad' }, h('s', {}, A.hm(plan)));
    if (!late) return h('span', { class: 'tm' + (est ? ' good' : '') }, A.hm(plan));
    return h('span', { class: 'tm' }, h('s', { class: 'muted' }, A.hm(plan)), h('b', { class: 'bad' }, A.hm(est)));
  }

  const dayPrefix = ms => {
    const d = A.dayLabel(ms);
    return d ? d + ' · ' : '';
  };

  function tripCard(trip, onOpen) {
    const start = A.start(trip), end = A.end(trip), state = A.tripState(trip);
    const rides = A.rides(trip);
    const chain = [];
    trip.legs.forEach(l => {
      if (l.walk) {
        if (l.walkSeconds >= 240 || !rides.length) chain.push(h('span', { class: 'walkchip' }, icon('walk'), Math.round(l.walkSeconds / 60) + ' Min'));
      } else {
        chain.push(lineChip(l.line));
      }
    });
    const first = rides[0];
    const count = A.countdown(start);
    return h('button', { type: 'button', class: 'card trip', onclick: onOpen },
      h('span', { class: 'trip-top' },
        h('span', { class: 'trip-time' }, A.hm(start) + ' – ' + A.hm(end)),
        h('span', { class: 'muted' }, A.duration((end - start) / 60000))),
      h('span', { class: 'trip-chain' }, chain.flatMap((c, i) => i ? [h('span', { class: 'muted' }, '›'), c] : [c])),
      h('span', { class: 'trip-sub' },
        h('span', { class: state.level }, state.text),
        count ? h('span', {}, 'los ' + count) : A.dayLabel(start) ? h('span', {}, A.dayLabel(start)) : null,
        h('span', {}, trip.transfers === 0 ? 'direkt' : trip.transfers + '× umsteigen'),
        alertChip(warnings(A.tripMessages(trip)).length)),
      first ? h('span', { class: 'trip-from muted small' }, 'ab ' + first.from.name + (first.from.platform ? ', ' + first.from.platform : '')) : null);
  }

  function legViews(trip, open, choice) {
    const changes = new Map(A.transfers(trip).map(t => [t.leg, t]));
    const nodes = [];
    trip.legs.forEach((l, i) => {
      const c = changes.get(i);
      if (c) {
        const walk = c.walkSeconds >= 60 ? ', davon ' + Math.round(c.walkSeconds / 60) + ' Min Fußweg' : '';
        const text = c.level === 'missed' ? 'Anschluss wird voraussichtlich verpasst'
          : (c.level === 'tight' ? 'Wenig Zeit zum Umsteigen: ' : 'Umsteigen: ') + Math.max(0, c.minutes) + ' Min' + walk;
        nodes.push(h('div', { class: 'change ' + (c.level === 'missed' ? 'bad' : c.level === 'tight' ? 'warn' : 'muted') }, text));
      }
      if (l.walk) {
        nodes.push(h('div', { class: 'walkleg' }, icon('walk'),
          h('span', {}, 'Fußweg ' + Math.max(1, Math.round(l.walkSeconds / 60)) + ' Min nach ' + l.to.name)));
        return;
      }
      const halts = l.via.length;
      const mins = A.duration((A.arr(l) - A.dep(l)) / 60000);
      const det = h('details', { class: 'via' },
        h('summary', {}, (halts ? halts + (halts === 1 ? ' Zwischenhalt' : ' Zwischenhalte') + ' · ' : '') + mins),
        h('ul', {}, l.via.map(v => h('li', {}, h('span', {}, A.hm(v.time)), h('span', {}, v.name)))));
      if (open.has(i)) det.open = true;
      det.addEventListener('toggle', () => det.open ? open.add(i) : open.delete(i));
      const stop = (end, label) => h('div', { class: 'halt' }, timeBox(end.plan, end.est, end.cancelled),
        h('span', { class: 'grow' }, h('span', { class: 'strong' }, end.name),
          end.platform ? h('span', { class: 'plat' + (end.platform.includes('geändert') ? ' warn' : '') }, end.platform) : null,
          end.cancelled ? h('span', { class: 'bad' }, label) : null));
      const state = A.delayState(l.from.plan, l.from.est, l.from.cancelled || l.to.cancelled);
      nodes.push(h('div', { class: 'card ride k-' + A.kind(l.line.cls) },
        stop(l.from, 'Abfahrt fällt aus'),
        h('div', { class: 'ride-line' }, lineChip(l.line), h('span', { class: 'grow' }, l.line.full + ' → ' + l.direction, h('span', { class: 'sub ' + state.level }, state.text))),
        det,
        stop(l.to, 'Hält dort nicht'),
        messageList(l.messages, choice, true)));
    });
    return nodes;
  }

  /* ---------- Gemerkte Fahrt ----------
     Auf dem Gerät bleiben nur die geplanten Angaben; aktuelle Zeiten hält die App nur im Arbeitsspeicher. */
  let liveCopy = null; // {trip, from, to, stand}
  function saveActive(a) {
    liveCopy = a;
    store.set('vrr.active', { trip: A.planOnly(a.trip), from: a.from, to: a.to });
  }
  function dropActive() {
    liveCopy = null;
    store.set('vrr.active', null);
  }
  function activeTrip() {
    const saved = store.get('vrr.active', null);
    if (!saved) return null;
    const a = liveCopy && A.tripKey(liveCopy.trip) === A.tripKey(saved.trip) ? liveCopy : { ...saved, stand: 0 };
    if (A.end(a.trip) + 60 * 60000 < Date.now()) {
      dropActive();
      return null;
    }
    return a;
  }

  const OLD_AFTER = 3 * 60000; // läuft alle 40 Sekunden: nach drei Minuten stimmt etwas nicht
  const NO_ANSWER = 'Der VRR antwortet gerade nicht.';

  /** shownSince: von wann die angezeigten Zeiten sind */
  function showTrip(trip, from, to, onChange, shownSince) {
    const o = UI.open('Verbindung');
    const open = new Set(), choice = new Map();
    // 0 = noch nie aktuell (gespeicherte Fahrt)
    let stand = shownSince === undefined ? Date.now() : shownSince, reached = true, busy = false;
    const key = A.tripKey(trip);
    const isActive = () => {
      const a = activeTrip();
      return a && A.tripKey(a.trip) === key;
    };
    function standText() {
      if (!trip.legs.some(l => A.needsRefresh(l))) {
        return A.end(trip) < Date.now() ? 'Fahrt ist vorbei.' : 'Aktuelle Zeiten gibt es ab 3 Stunden vor der Abfahrt.';
      }
      if (!stand) return reached ? 'Aktuelle Zeiten werden geholt …' : 'Keine aktuellen Zeiten erhalten: Angaben nach Fahrplan.';
      return reached ? 'Stand ' + A.hm(stand) + ' Uhr' : 'Nicht alles aktualisiert. Letzter voller Stand ' + A.hm(stand) + ' Uhr';
    }
    function paint() {
      const start = A.start(trip), end = A.end(trip), active = isActive(), step = A.nextStep(trip);
      o.body.replaceChildren(
        h('div', { class: 'card summary' },
          h('div', { class: 'trip-time' }, A.hm(start) + ' – ' + A.hm(end)),
          h('div', { class: 'muted' }, dayPrefix(start) + A.duration((end - start) / 60000) + ' · ' + (trip.transfers ? trip.transfers + '× umsteigen' : 'direkt')),
          h('div', { class: 'small muted' }, title(from) + ' → ' + title(to)),
          h('div', { class: 'next' + (step.bad ? ' bad' : '') }, h('strong', {}, step.title), h('span', {}, step.detail))),
        h('button', {
          type: 'button', class: 'btn wide' + (active ? '' : ' primary'), style: 'margin-bottom:12px',
          onclick: () => {
            if (active) dropActive(); else saveActive({ trip, from, to, stand });
            if (!active) UI.toast('Gemerkt: Die Fahrt steht oben auf der Startseite.');
            paint();
            onChange();
          }
        }, active ? 'Nicht mehr merken' : 'Diese Fahrt merken'),
        ...legViews(trip, open, choice),
        h('div', { class: 'stand' }, h('span', {}, standText()),
          h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Aktualisieren', onclick: refresh }, icon('refresh'))),
        sourceNote());
    }
    async function refresh() {
      if (busy || o.closed) return;
      busy = true;
      reached = await A.refresh(trip);
      busy = false;
      if (reached) stand = Date.now();
      if (isActive()) saveActive({ trip, from, to, stand });
      if (!o.closed) {
        const y = o.body.scrollTop;
        paint();
        o.body.scrollTop = y;
        onChange();
      }
      UI.checkFresh();
    }
    paint();
    o.cleanup.push(UI.poll(refresh, 45000));
    o.cleanup.push(UI.watch(o.body, () => trip.legs.some(l => A.needsRefresh(l))
      ? { at: stand, error: reached ? '' : NO_ANSWER, maxAge: OLD_AFTER, retry: refresh } : null));
    if (isActive() || Date.now() - stand > 60000) {
      UI.calm();
      refresh();
    }
  }

  /* ---------- Reiter Verbindung ---------- */
  function connectionPane() {
    const el = h('div', {});
    let from = store.get('vrr.from', null), to = store.get('vrr.to', null);
    let mode = 'now', when = '';
    let opts = store.get('vrr.opts', { longDistance: false, barrierFree: false });
    let result = null; // {list, from, to, query, stand, moved}
    let run = 0;

    const activeBox = h('div', {});
    const fromText = h('span', { class: 'strong' }), toText = h('span', { class: 'strong' });
    const results = h('div', { 'aria-live': 'polite' });
    const routesBox = h('div', {});

    const field = (label, text, which) => h('button', {
      type: 'button', class: 'row', onclick: () => pickPlace({
        title: which === 'from' ? 'Von wo?' : 'Wohin?',
        onPick: p => { set(which, p); if (from && to) search(); },
        onClose: () => { paintFields(); paintRoutes(); }
      })
    }, h('span', { class: 'lbl' }, label), h('span', { class: 'grow' }, text));

    function paintFields() {
      for (const [p, el2, ph] of [[from, fromText, 'Start wählen'], [to, toText, 'Ziel wählen']]) {
        el2.textContent = p ? title(p) : ph;
        el2.classList.toggle('placeholder', !p);
      }
    }
    function clearResults() {
      run++;
      result = null;
      results.replaceChildren();
    }
    function set(which, p) {
      if (which === 'from') from = p; else to = p;
      store.set('vrr.' + which, p);
      paintFields();
      clearResults();
    }

    const whenInput = h('input', { type: 'datetime-local', 'aria-label': 'Datum und Uhrzeit', style: 'margin-bottom:12px' });
    whenInput.hidden = true;
    whenInput.addEventListener('change', () => { when = whenInput.value; clearResults(); });
    const modeSeg = UI.segmented([['now', 'Jetzt'], ['dep', 'Abfahrt'], ['arr', 'Ankunft']], mode, v => {
      mode = v;
      whenInput.hidden = v === 'now';
      if (v !== 'now' && (!when || A.localInput(Date.now()) > when)) when = whenInput.value = A.localInput(Date.now() + (v === 'arr' ? 3600000 : 0));
      clearResults();
    }, 'Zeitpunkt');

    const check = (key, text) => {
      const c = h('input', { type: 'checkbox' });
      c.checked = Boolean(opts[key]);
      c.addEventListener('change', () => { opts = { ...opts, [key]: c.checked }; store.set('vrr.opts', opts); clearResults(); });
      return h('label', { class: 'check' }, c, h('span', {}, text));
    };

    const button = h('button', { type: 'button', class: 'btn primary big wide', onclick: () => search() }, 'Verbindung suchen');

    el.append(
      activeBox,
      h('div', { class: 'card flush od' },
        h('div', { class: 'list od-fields' }, field('Von', fromText, 'from'), field('Nach', toText, 'to')),
        h('button', {
          type: 'button', class: 'iconbtn', 'aria-label': 'Start und Ziel tauschen', onclick: () => {
            const a = from, b = to;
            set('from', b);
            set('to', a);
            if (from && to) search();
          }
        }, icon('swap'))),
      modeSeg, whenInput,
      h('details', { class: 'options' }, h('summary', {}, 'Optionen'),
        check('longDistance', 'Fernzüge (IC, ICE) mit anzeigen'),
        check('barrierFree', 'Barrierearm (ohne Treppen, Niederflur)')),
      button, results, routesBox);

    /* Strecken merken */
    const routeKey = r => r.from.id + '>' + r.to.id;
    function paintRoutes() {
      const saved = store.get('vrr.routes', []);
      const hist = store.get('vrr.history', []).filter(r => !saved.some(s => routeKey(s) === routeKey(r)));
      const row = (r, isSaved) => h('div', { class: 'rowwrap' },
        h('button', {
          type: 'button', class: 'row', onclick: () => {
            set('from', r.from);
            set('to', r.to);
            modeSeg.set('now');
            mode = 'now';
            whenInput.hidden = true;
            search();
          }
        }, h('span', { class: 'grow' }, h('span', { class: 'strong' }, title(r.to)), h('span', { class: 'sub' }, 'von ' + title(r.from)))),
        h('button', {
          type: 'button', class: 'iconbtn' + (isSaved ? ' on' : ''), 'aria-pressed': String(isSaved),
          'aria-label': isSaved ? 'Strecke nicht mehr merken' : 'Strecke merken',
          onclick: () => toggleRoute(r)
        }, icon('star')));
      routesBox.replaceChildren(...[
        h('button', { type: 'button', class: 'btn wide', style: 'margin-top:12px', onclick: () => managePlaces(() => { paintFields(); paintRoutes(); paintActive(); if (result) paintResults(); }) },
          icon('star'), 'Meine Orte (' + filled().length + ' von ' + SLOTS + ')'),
        saved.length ? h('h3', { class: 'section' }, 'Meine Strecken') : null,
        saved.length ? h('div', { class: 'card flush list' }, saved.map(r => row(r, true))) : null,
        hist.length ? h('h3', { class: 'section' }, 'Zuletzt gesucht') : null,
        hist.length ? h('div', { class: 'card flush list' }, hist.map(r => row(r, false))) : null
      ].filter(Boolean));
    }
    function toggleRoute(r) {
      const saved = store.get('vrr.routes', []);
      const has = saved.some(s => routeKey(s) === routeKey(r));
      store.set('vrr.routes', has ? saved.filter(s => routeKey(s) !== routeKey(r)) : [...saved, { from: r.from, to: r.to }]);
      paintRoutes();
      if (result) paintResults();
    }

    function paintActive() {
      const a = activeTrip();
      if (!a) return activeBox.replaceChildren();
      const step = A.nextStep(a.trip);
      const state = A.tripState(a.trip);
      activeBox.replaceChildren(h('button', { type: 'button', class: 'card active', onclick: () => showTrip(a.trip, a.from, a.to, paintActive, a.stand) },
        h('span', { class: 'small' }, 'Meine Fahrt nach ' + title(a.to)),
        h('strong', {}, step.title),
        step.detail ? h('span', {}, step.detail) : null,
        h('span', { class: 'small' }, [step.at ? A.countdown(step.at) : '', state.text, 'Ankunft ' + A.hm(A.end(a.trip))].filter(Boolean).join(' · ')),
        warnings(A.tripMessages(a.trip)).length ? h('span', { class: 'small' }, '⚠ ' + countText(warnings(A.tripMessages(a.trip)).length) + ' zur Fahrt: antippen') : null));
    }

    async function resolve(p) {
      return p.gps ? { ...p, ...(await position()) } : p;
    }

    async function search({ quiet = false } = {}) {
      if (!from || !to) return UI.toast(!from ? 'Bitte zuerst den Start wählen.' : 'Bitte zuerst das Ziel wählen.');
      if (from.id === to.id) return UI.toast('Start und Ziel sind gleich.');
      if (mode !== 'now' && !whenInput.value) return UI.toast('Bitte Datum und Uhrzeit wählen.');
      const me = ++run;
      const route = { from, to };
      if (!quiet) {
        results.replaceChildren(UI.spinner('Suche Verbindungen …'));
        button.disabled = true;
      }
      try {
        const query = { when: mode === 'now' ? '' : whenInput.value, arrive: mode === 'arr', ...opts };
        const origin = await resolve(route.from);
        const target = await resolve(route.to);
        const list = await A.trips(origin, target, query);
        if (me !== run) return;
        result = { list, from: route.from, to: route.to, origin, target, query, stand: Date.now(), moved: false };
        if (!quiet) {
          const hist = store.get('vrr.history', []).filter(r => routeKey(r) !== routeKey(route));
          hist.unshift(route);
          store.set('vrr.history', hist.slice(0, 5));
          paintRoutes();
        }
        paintResults();
        if (!quiet) results.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (e) {
        if (me !== run) return;
        if (!quiet) results.replaceChildren(UI.empty(e.message, () => search()));
        else if (result) result.error = e.message; // die alte Liste bleibt stehen, mit Warnung oben
      } finally {
        if (!quiet) button.disabled = false;
        UI.checkFresh();
      }
    }

    /* Gemerkte Fahrt aktuell halten */
    let activeError = '';
    async function refreshActive() {
      const a = activeTrip();
      if (!a || !a.trip.legs.some(l => A.needsRefresh(l))) {
        activeError = '';
        return;
      }
      const ok = await A.refresh(a.trip);
      const now = activeTrip();
      if (!now || A.tripKey(now.trip) !== A.tripKey(a.trip)) return;
      activeError = ok ? '' : 'Meine Fahrt: ' + NO_ANSWER;
      saveActive(ok ? { ...a, stand: Date.now() } : a);
      paintActive();
      UI.checkFresh();
    }

    /* Warnung oben, wenn Liste oder gemerkte Fahrt nicht mehr aktuell werden */
    UI.watch(results, () => result && result.list.length ? {
      at: result.stand, error: result.error || '', retry: () => search({ quiet: true }),
      frozen: result.moved || Boolean(result.query.when), maxAge: result.moved || result.query.when ? 10 * 60000 : OLD_AFTER
    } : null);
    UI.watch(activeBox, () => {
      const a = activeTrip();
      return a && a.trip.legs.some(l => A.needsRefresh(l))
        ? { at: a.stand || 0, error: activeError, maxAge: OLD_AFTER, retry: refreshActive } : null;
    });

    /** Frühere oder spätere Verbindungen dazuholen */
    async function more(later, btn) {
      const r = result;
      if (!r || !r.list.length) return;
      btn.disabled = true;
      const times = r.list.map(t => later ? A.start(t) : A.end(t));
      const edge = later ? Math.max(...times) + 60000 : Math.min(...times) - 60000;
      try {
        const add = await A.trips(r.origin, r.target, { ...r.query, when: A.localInput(edge), arrive: !later });
        if (r !== result) return;
        const merged = A.merge(r.list, add);
        if (merged.length === r.list.length) UI.toast(later ? 'Keine späteren Verbindungen gefunden.' : 'Keine früheren Verbindungen gefunden.');
        r.list = merged;
        r.moved = true;
        paintResults();
      } catch (e) {
        UI.toast(e.message);
        btn.disabled = false;
      }
    }

    function paintResults() {
      const r = result;
      if (!r) return;
      if (!r.list.length) {
        results.replaceChildren(UI.empty('Keine Verbindung gefunden. Anderen Zeitpunkt oder andere Haltestelle versuchen.', () => search()));
        return;
      }
      const saved = store.get('vrr.routes', []).some(s => routeKey(s) === r.from.id + '>' + r.to.id);
      const moreBtn = (later, text) => h('button', { type: 'button', class: 'btn wide', style: 'margin-bottom:12px', onclick: e => more(later, e.currentTarget) }, text);
      results.replaceChildren(
        h('div', { class: 'stand' }, h('span', {}, 'Stand ' + A.hm(r.stand) + ' Uhr'),
          h('button', { type: 'button', class: 'btn', onclick: () => toggleRoute({ from: r.from, to: r.to }) }, saved ? '★ Strecke gemerkt' : '☆ Strecke merken')),
        moreBtn(false, 'Früher'),
        ...r.list.map(t => tripCard(t, () => showTrip(t, r.from, r.to, () => { paintActive(); paintResults(); }, r.stand))),
        moreBtn(true, 'Später'),
        sourceNote());
    }

    paintFields();
    paintRoutes();
    paintActive();
    refreshActive();

    return {
      el,
      /** regelmäßig, solange der Reiter sichtbar ist */
      async tick() {
        await refreshActive();
        paintActive();
        if (result && !result.moved && !result.query.when) search({ quiet: true });
      },
      show() {
        UI.calm();
        paintFields();
        paintActive();
        paintRoutes();
        this.tick();
      }
    };
  }

  /* ---------- Reiter Abfahrten ---------- */
  function boardPane() {
    const el = h('div', {});
    let stop = store.get('vrr.board', null) || filled().find(f => f.type === 'stop') || null;
    let limit = 15, run = 0, last = null, error = '';
    const choice = new Map();

    const head = h('div', {}), chips = h('div', { class: 'chips' }), out = h('div', { 'aria-live': 'polite' });
    el.append(head, chips, out);

    const choose = () => pickPlace({ title: 'Haltestelle', stopsOnly: true, onPick: open, onClose: () => paintHead() });
    function open(p) {
      stop = p;
      limit = 15;
      last = null;
      error = '';
      store.set('vrr.board', p);
      paintHead();
      load();
    }
    function paintHead() {
      head.replaceChildren(h('div', { class: 'card flush rowwrap' },
        h('button', { type: 'button', class: 'row', onclick: choose }, icon('search'),
          h('span', { class: 'grow strong' + (stop ? '' : ' placeholder') }, stop ? title(stop) : 'Haltestelle wählen')),
        stop ? starButton(stop, paintHead) : null));
      paintChips();
    }
    function paintChips() {
      const list = filled().filter(f => f.type === 'stop');
      chips.hidden = !list.length;
      chips.replaceChildren(...list.map(f => h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(same(f, stop)), onclick: () => open(plain(f))
      }, f.label || f.name)));
    }
    function paint() {
      if (!stop) {
        out.replaceChildren(UI.empty('Wähle eine Haltestelle, dann siehst du die nächsten Abfahrten.'));
        return;
      }
      if (!last) {
        out.replaceChildren(error ? UI.empty(error, load) : UI.spinner('Lade Abfahrten …'));
        return;
      }
      const rows = last.list.map(d => {
        const state = A.delayState(d.plan, d.est, d.cancelled);
        const row = h('div', { class: 'row dep' }, lineChip(d.line),
          h('span', { class: 'grow' }, h('span', { class: 'strong' }, d.dest),
            h('span', { class: 'sub' }, d.platform ? d.platform + ' · ' : '', h('span', { class: state.level }, state.text))),
          h('span', { class: 'dep-time' }, timeBox(d.plan, d.est, d.cancelled),
            h('span', { class: 'sub' }, d.cancelled ? '' : A.countdown(d.time) || A.dayLabel(d.time))));
        const msgs = messageList(warnings(d.messages), choice, false);
        return msgs ? h('div', { class: 'dep-wrap' }, row, msgs) : row;
      });
      out.replaceChildren(
        h('div', { class: 'stand' }, h('span', {}, 'Stand ' + A.hm(last.at) + ' Uhr'),
          h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Aktualisieren', onclick: load }, icon('refresh'))),
        rows.length ? h('div', { class: 'card flush list' }, rows) : UI.empty('Zur Zeit sind keine Abfahrten gemeldet.'),
        rows.length >= limit && limit < 60 ? h('button', { type: 'button', class: 'btn wide', onclick: () => { limit += 15; load(); } }, 'Mehr anzeigen') : '',
        sourceNote());
    }
    async function load() {
      if (!stop) return paint();
      const me = ++run, id = stop.id;
      if (!last) paint();
      try {
        const list = await A.departures(id, limit);
        if (me !== run) return;
        last = { id, list, at: Date.now() };
        error = '';
      } catch (e) {
        if (me !== run) return;
        error = e.message; // Abfahrten werden nicht gespeichert (§ 3.1): angezeigt bleibt nur, was gerade offen ist
      }
      paint();
      UI.checkFresh();
    }
    paintHead();
    paint();
    UI.watch(out, () => stop && (last || error) ? { at: last ? last.at : 0, error, maxAge: OLD_AFTER, retry: load } : null);
    return { el, tick: load, show() { UI.calm(); paintHead(); load(); } };
  }

  /** Alles löschen, was aus der Fahrplanauskunft auf dem Gerät liegt */
  function forgetData() {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('vrr.')) localStorage.removeItem(key);
    }
  }

  global.VRR = {
    mount(root) {
      // Abschalter (config.js): keine Abfragen mehr, gespeicherte Daten löschen
      if (config().aktiv === false) {
        forgetData();
        root.append(UI.empty('Die Fahrplanauskunft ist abgeschaltet. Gespeicherte Fahrplandaten wurden von diesem Gerät gelöscht.'));
        return { show: () => {} };
      }
      store.set('vrr.boardCache', null); // früher gespeicherte Abfahrten entfernen
      const panes = { conn: connectionPane(), board: boardPane() };
      let tab = store.get('vrr.tab', 'conn');
      if (!panes[tab]) tab = 'conn';
      const show = t => {
        tab = t;
        store.set('vrr.tab', t);
        for (const [k, p] of Object.entries(panes)) p.el.hidden = k !== t;
      };
      root.append(
        UI.segmented([['conn', 'Verbindung'], ['board', 'Abfahrten']], tab, v => { show(v); panes[v].show(); }, 'Bereich'),
        panes.conn.el, panes.board.el);
      show(tab);
      if (tab === 'board') panes.board.show();
      const visible = () => root.getClientRects().length > 0 && !document.documentElement.classList.contains('ov-open');
      UI.poll(() => { if (visible()) panes[tab].tick(); }, 40000);
      return { show: () => panes[tab].show() };
    }
  };
})(window);
