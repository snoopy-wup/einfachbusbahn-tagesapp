/* Fahrplanauskunft des VRR (EFA, rapidJSON) und die Rechenlogik dazu.
   Die Antworten kommen als JSONP (die Auskunft erlaubt Browsern keinen anderen direkten Abruf): Das Skript stammt vom VRR-Server.
   Die Schnittstelle ist ohne Dokumentation und ohne bekannte Nutzungsbedingungen erreichbar und kann sich ändern. */
'use strict';
(function (global) {
  const API = {};
  const config = () => global.VrrConfig || {};

  /* ---------- Schutz gegen Massenabruf (§ 6.2 der Nutzungsvereinbarung) ---------- */
  /** times: Zeitpunkte früherer Anfragen. Neue Liste, wenn eine weitere erlaubt ist, sonst null. */
  API.throttle = function (times, now, perMinute, perHour) {
    const recent = times.filter(t => t <= now && now - t < 3600000);
    if (recent.length >= perHour || recent.filter(t => now - t < 60000).length >= perMinute) return null;
    return [...recent, now];
  };
  let memory = [];
  function allowed() {
    let times = memory;
    try {
      const saved = JSON.parse(localStorage.getItem('vrr.requests'));
      if (Array.isArray(saved) && saved.length >= times.length) times = saved; // zählt auch über ein Neuladen hinweg
    } catch (e) { /* ohne Speicher zählt nur diese Sitzung */ }
    const next = API.throttle(times, Date.now(), config().proMinute || 30, config().proStunde || 600);
    if (!next) return false;
    memory = next;
    try {
      localStorage.setItem('vrr.requests', JSON.stringify(next));
    } catch (e) { /* siehe oben */ }
    return true;
  }

  /* ---------- Abruf ---------- */
  let seq = 0;
  API.request = function (path, params, timeout = 20000) {
    return new Promise((resolve, reject) => {
      if (config().aktiv === false) return reject(new Error('Die Fahrplanauskunft ist abgeschaltet.'));
      if (!allowed()) return reject(new Error('Zu viele Anfragen in kurzer Zeit. Bitte einen Moment warten.'));
      const name = '__vrr' + Date.now().toString(36) + (seq++);
      const query = Object.entries({ outputFormat: 'rapidJSON', coordOutputFormat: 'NONE', ...params, jsonp: name })
        .map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
      const script = document.createElement('script');
      let done = false;
      const finish = (err, data) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        script.remove();
        global[name] = () => {}; // eine verspätete Antwort läuft ins Leere
        if (err) reject(err); else resolve(data);
      };
      const fail = () => new Error(navigator.onLine === false ? 'Kein Internet.' : 'Der VRR antwortet gerade nicht.');
      const timer = setTimeout(() => finish(fail()), timeout);
      global[name] = data => finish(null, data);
      script.onerror = () => finish(fail());
      script.onload = () => setTimeout(() => finish(fail()), 0); // geladen, aber keine Antwort
      script.src = (config().server || 'https://efa.vrr.de/standard/') + path + '?' + query;
      document.head.append(script);
    });
  };

  /* ---------- Zeit (immer deutsche Ortszeit) ---------- */
  const ZONE = 'Europe/Berlin';
  const fHM = new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
  const fDay = new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, weekday: 'short', day: '2-digit', month: '2-digit' });
  const fParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  API.ms = iso => {
    const t = Date.parse(iso || '');
    return Number.isNaN(t) ? -1 : t;
  };
  API.hm = t => {
    const ms = typeof t === 'number' ? t : API.ms(t);
    return ms < 0 ? '--:--' : fHM.format(ms);
  };
  /** "2026-11-28T14:30" in deutscher Ortszeit (Format der Datum-Uhrzeit-Eingabe) */
  API.localInput = ms => {
    const p = Object.fromEntries(fParts.formatToParts(ms).map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  };
  /** "" für heute, "morgen", sonst "Mo., 30.11." */
  API.dayLabel = (ms, now = Date.now()) => {
    if (ms < 0) return '';
    const day = t => API.localInput(t).slice(0, 10);
    if (day(ms) === day(now)) return '';
    const next = new Date(day(now) + 'T12:00:00Z').getTime() + 86400000;
    if (day(ms) === new Date(next).toISOString().slice(0, 10)) return 'morgen';
    return fDay.format(ms);
  };
  API.delayMinutes = (plan, est) => {
    const a = API.ms(plan), b = API.ms(est);
    // wie angezeigt in ganzen Minuten: sonst hieße es "11:42 statt 11:42, 1 Min später"
    return a < 0 || b < 0 ? 0 : Math.floor(b / 60000) - Math.floor(a / 60000);
  };
  API.duration = minutes => {
    const m = Math.max(0, Math.round(minutes));
    return m < 60 ? m + ' Min' : Math.floor(m / 60) + ' Std' + (m % 60 ? ' ' + (m % 60) + ' Min' : '');
  };
  /** Wie lange noch? "jetzt", "in 5 Min"; "" wenn vorbei oder mehr als eine Stunde hin */
  API.countdown = (ms, now = Date.now()) => {
    if (ms < 0) return '';
    const m = Math.floor((ms - now) / 60000);
    if (m < -1 || m > 59) return '';
    return m <= 0 ? 'jetzt' : 'in ' + m + ' Min';
  };
  /** Verspätung in Worten: {text, level: good|bad|none} */
  API.delayState = (plan, est, cancelled) => {
    if (cancelled) return { text: 'Fällt aus', level: 'bad' };
    if (!est) return { text: 'nach Fahrplan', level: 'none' };
    const m = API.delayMinutes(plan, est);
    if (m === 0) return { text: 'pünktlich', level: 'good' };
    return { text: Math.abs(m) + ' Min ' + (m > 0 ? 'später' : 'früher'), level: 'bad' };
  };

  /* ---------- Linien und Halte ---------- */
  const isTrain = c => c === 0 || c === 1 || (c >= 13 && c <= 16);
  /** Art des Verkehrsmittels, nur für die Farbe */
  API.kind = c => c === 1 ? 's' : c === 2 || c === 3 ? 'u' : c === 4 ? 'tram' : c === 11 || c === 8 ? 'schwebe'
    : c === 0 || c === 13 ? 'rail' : c >= 14 && c <= 16 ? 'fern' : 'bus';

  function lineInfo(tr) {
    tr = tr || {};
    const product = tr.product || {}, props = tr.properties || {};
    const cls = typeof product.class === 'number' ? product.class : -1;
    let number = tr.number || tr.disassembledName || tr.name || '?';
    let kind = product.name || '';
    if (kind === 'Niederflurstrab') kind = 'Straßenbahn';
    let short = tr.disassembledName || number;
    if (cls >= 14 && cls <= 16) {
      short = ((props.trainType || '') + ' ' + (props.trainNumber || '')).trim() || number;
      return { short, full: 'Fernzug ' + short, cls };
    }
    const full = kind && !String(number).startsWith(kind) ? kind + ' ' + number : String(number);
    return { short: String(short), full: full.trim(), cls };
  }

  function platform(stop, train) {
    const p = stop.properties || {};
    const now = String(p.platformName || '').trim(), planned = String(p.plannedPlatformName || '').trim();
    if (!now) return '';
    const text = /^[0-9]+[a-zA-Z]?$/.test(now) || now.length === 1 ? (train ? 'Gleis ' : 'Steig ') + now : now;
    return planned && planned !== now ? text + ' (geändert)' : text;
  }

  const mentions = (status, word) => status !== undefined && JSON.stringify(status).includes(word);
  function stopCancelled(stop, which) {
    const status = stop.properties && stop.properties.realtimeStatus;
    return stop.isCancelled === true || mentions(status, which) || mentions(status, 'TRIP_CANCELLED');
  }

  /* ---------- Meldungen der Auskunft: Störungen, Umleitungen, Hinweise ----------
     Sie gelten nur für den Moment und werden wie die aktuellen Zeiten nicht gespeichert (§ 3.1). */
  const WARN_WORDS = /ausfall|ausfäll|fällt|fallen aus|entfäll|sperr|störung|umleitung|ersatzverkehr|verspät|beeinträchtigt|streik|verlegt|baustelle|bauarbeit|nicht (mehr )?(bedient|angefahren)|halten (bis auf weiteres )?nicht/i;
  const PRIORITY = { veryHigh: 4, high: 3, normal: 2, low: 1, veryLow: 0 };

  /** Reiner Text aus einem Feld mit HTML; nichts davon wird ausgeführt oder nachgeladen */
  API.plainText = function (markup) {
    const spaced = String(markup || '').replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, '$& ');
    const doc = new DOMParser().parseFromString(spaced, 'text/html');
    doc.querySelectorAll('script, style').forEach(n => n.remove());
    return (doc.body ? doc.body.textContent : '').replace(/\s+/g, ' ').trim();
  };
  /** "2026-12-03T10:00" in deutscher Ortszeit als ms */
  API.fromLocal = function (text) {
    for (const zone of ['+01:00', '+02:00']) {
      const ms = Date.parse(text + ':00' + zone);
      if (!Number.isNaN(ms) && API.localInput(ms) === text) return ms;
    }
    return Date.parse(text + ':00+01:00'); // die ausgefallene Stunde der Zeitumstellung
  };
  /** "03/12/2026 10:00 - 03/12/2026 12:30" als {from, to} in ms, sonst null */
  function validity(text) {
    const m = /(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)\s*-\s*(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/.exec(String(text || ''));
    return m ? { from: API.fromLocal(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}`), to: API.fromLocal(`${m[8]}-${m[7]}-${m[6]}T${m[9]}:${m[10]}`) } : null;
  }
  const cut = (text, limit) => {
    if (text.length <= limit) return text;
    const part = text.slice(0, limit), space = part.lastIndexOf(' ');
    return (space > 0 ? part.slice(0, space) : part).replace(/[ ,;:.]+$/, '') + ' …';
  };

  /** Meldungen zu einer Fahrt oder Abfahrt (infos der Auskunft), gültig um die Zeit at.
      Gezeigt werden Meldungen zur Fahrt selbst und Hinweise zu Linie oder Haltestelle, wenn sie von Ausfall, Störung,
      Umleitung o. Ä. handeln; Werbung und allgemeine Hinweise nicht. Ergebnis: [{id, head, text, level, until}], Wichtiges zuerst. */
  API.parseInfos = function (infos, at = Date.now()) {
    const out = [], seen = new Set();
    for (const i of Array.isArray(infos) ? infos : []) {
      const link = (i.infoLinks || [])[0] || {};
      const title = API.plainText(link.title || link.subtitle);
      let body = API.plainText(link.content || link.additionalText);
      const id = String(i.id || title + '|' + body);
      if (seen.has(id) || (!title && !body)) continue;
      seen.add(id);
      const kind = i.type || (i.properties && i.properties.infoType) || '';
      const priority = PRIORITY[i.priority] === undefined ? 2 : PRIORITY[i.priority];
      const warn = WARN_WORDS.test(title + ' ' + body);
      if (kind !== 'tripMessage' && !warn) continue;
      const v = validity(i.properties && i.properties.incidentDateTime);
      if (v && at >= 0 && (at < v.from - 2 * 3600000 || at > v.to + 3600000)) continue;
      if (title && body.startsWith(title)) body = body.slice(title.length).replace(/^[\s.:–-]+/, '');
      if (title) { // beginnt der Text mit Sätzen, die schon in der Überschrift stehen, weglassen
        let drop = 0;
        for (let k = body.indexOf('. '); k >= 0; k = body.indexOf('. ', k + 1)) {
          if (k >= 20 && title.toLowerCase().includes(body.slice(0, k).toLowerCase())) drop = k + 2;
        }
        body = body.slice(drop);
      }
      let head = title || body, text = title ? body : '';
      if (title && title.length <= 14 && body) { head = body; text = ''; } // "Störung." allein sagt nichts
      if (text === head) text = '';
      out.push({
        id, kind, priority, level: warn || priority >= 3 ? 'warn' : 'info', head: cut(head, 240), text: cut(text, 700),
        until: v && v.to < Date.now() + 30 * 86400000 ? v.to : 0
      });
    }
    return out.sort((a, b) => b.priority - a.priority || (b.kind === 'tripMessage') - (a.kind === 'tripMessage'));
  };
  /** Alle Meldungen einer Verbindung, jede nur einmal */
  API.tripMessages = trip => {
    const found = new Map();
    for (const l of trip.legs) for (const m of l.messages || []) if (!found.has(m.id)) found.set(m.id, m);
    return [...found.values()];
  };

  /* ---------- Orte suchen ---------- */
  function place(l) {
    const type = l.type || 'stop';
    const props = l.properties || {};
    let city = (l.parent && l.parent.name) || '';
    let name = l.name || l.disassembledName || '';
    if (props.STOP_NAME_WITH_PLACE) name = props.STOP_NAME_WITH_PLACE; // Umkreissuche nennt Halte ohne Ort
    // "Wuppertal, Wuppertal Hbf" -> "Wuppertal Hbf"
    if (city && name.startsWith(city + ', ' + city + ' ')) name = name.slice(city.length + 2);
    return { id: l.id, name, city, type };
  }

  /** Orte zu einem Suchwort. stopsOnly: nur Haltestellen, sonst auch Straßen, Adressen und Ziele. homeCity wird bevorzugt. */
  API.search = async function (text, { stopsOnly = false, homeCity = '' } = {}) {
    const d = await API.request('XML_STOPFINDER_REQUEST', {
      type_sf: 'any', SpEncId: 0, anyMaxSizeHitList: 30, anyObjFilter_sf: stopsOnly ? 2 : 46, name_sf: text
    });
    return API.rank(d.locations || [], homeCity).slice(0, 12);
  };
  API.rank = function (locations, homeCity) {
    const score = l => (l.matchQuality || 0) + (l.isBest ? 40 : 0) + (l.type === 'stop' ? 25 : 0)
      + (homeCity && l.parent && l.parent.name === homeCity ? 150 : 0);
    return locations.filter(l => l.id && (l.name || l.disassembledName))
      .sort((a, b) => score(b) - score(a)).map(place);
  };

  /** Haltestellen in der Nähe, die nächste zuerst */
  API.nearby = async function (lat, lon) {
    const d = await API.request('XML_COORD_REQUEST', {
      coord: lon.toFixed(6) + ':' + lat.toFixed(6) + ':WGS84[dd.ddddd]', inclFilter: 1, type_1: 'STOP', radius_1: 900, max: 12
    });
    return (d.locations || []).map(l => ({ ...place(l), distance: Math.round((l.properties && l.properties.distance) || 0) }))
      .sort((a, b) => a.distance - b.distance).slice(0, 10);
  };

  /* ---------- Abfahrten ---------- */
  API.parseDepartures = function (d, limit, now = Date.now()) {
    const out = [];
    for (const e of d.stopEvents || []) {
      const line = lineInfo(e.transportation);
      const plan = e.departureTimePlanned || '', est = e.departureTimeEstimated || '';
      const cancelled = e.isCancelled === true || mentions(e.realtimeStatus, 'TRIP_CANCELLED');
      const time = API.ms(est || plan);
      if (cancelled && time < now - 10 * 60000) continue; // längst vergangene Ausfälle weglassen
      out.push({
        line, plan, est, cancelled, time, messages: API.parseInfos(e.infos, time),
        dest: (e.transportation && e.transportation.destination && e.transportation.destination.name) || '?',
        platform: platform(e.location || {}, isTrain(line.cls))
      });
    }
    return out.sort((a, b) => a.time - b.time).slice(0, limit);
  };
  API.departures = async function (stopId, limit = 15) {
    const d = await API.request('XML_DM_REQUEST', {
      type_dm: 'stop', mode: 'direct', useRealtime: 1, limit: limit + 6, name_dm: stopId
    });
    return API.parseDepartures(d, limit);
  };

  /* ---------- Verbindungen ---------- */
  function parseLeg(leg) {
    const tr = leg.transportation, pr = tr && tr.product;
    const cls = pr && typeof pr.class === 'number' ? pr.class : -1;
    const walk = !pr || cls === 99 || cls === 100 || pr.name === 'footpath';
    const live = walk || leg.isRealtimeControlled === true; // sonst meldet die Auskunft "geschätzt = geplant"
    const end = (s, prefix, which, gone) => ({
      id: s.id || '', name: s.name || '',
      plan: s[prefix + 'TimePlanned'] || '', est: live ? s[prefix + 'TimeEstimated'] || '' : '',
      platform: walk ? '' : platform(s, isTrain(cls)),
      cancelled: !walk && (gone || stopCancelled(s, which))
    });
    const gone = leg.isCancelled === true || mentions(leg.realtimeStatus, 'TRIP_CANCELLED');
    const l = {
      walk,
      from: end(leg.origin || {}, 'departure', 'DEPARTURE_CANCELLED', gone),
      to: end(leg.destination || {}, 'arrival', 'ARRIVAL_CANCELLED', gone),
      walkSeconds: walk ? leg.duration || 0 : 0,
      messages: walk ? [] : API.parseInfos(leg.infos, API.ms(leg.origin && leg.origin.departureTimePlanned))
    };
    if (!walk) {
      l.line = lineInfo(tr);
      l.lineId = tr.id || '';
      l.tripCode = tr.properties && tr.properties.tripCode !== undefined ? String(tr.properties.tripCode) : '';
      l.direction = (tr.destination && tr.destination.name) || '';
      const seqStops = leg.stopSequence || [];
      l.via = seqStops.slice(1, -1).map(s => ({
        name: (s.parent && s.parent.name) || s.name || '',
        plan: s.departureTimePlanned || s.arrivalTimePlanned || '',
        time: s.departureTimeEstimated || s.departureTimePlanned || s.arrivalTimeEstimated || s.arrivalTimePlanned || ''
      }));
      for (const f of leg.footPathInfo || []) if (f.position === 'AFTER') l.walkSeconds += f.duration || 0;
    }
    return l;
  }

  API.dep = l => API.ms(l.from.est || l.from.plan);
  API.arr = l => API.ms(l.to.est || l.to.plan);
  API.rides = trip => trip.legs.filter(l => !l.walk);

  /** Beginn: erste Abfahrt; führt ein Fußweg zur ersten Fahrt, spätestens so früh, dass man sie erreicht. */
  API.start = function (trip) {
    if (!trip.legs.length) return -1;
    let t = API.dep(trip.legs[0]);
    if (trip.legs[0].walk) {
      let walk = 0;
      for (const l of trip.legs) {
        if (l.walk) { walk += l.walkSeconds; continue; }
        const latest = API.dep(l) - walk * 1000;
        if (API.dep(l) > 0 && (t < 0 || latest < t)) t = latest;
        break;
      }
    }
    return t;
  };
  /** Ankunft: Ende der letzten Fahrt plus Fußweg danach (verschiebt sich mit einer Verspätung) */
  API.end = function (trip) {
    if (!trip.legs.length) return -1;
    let walk = 0, i = trip.legs.length - 1;
    while (i >= 0 && trip.legs[i].walk) walk += trip.legs[i--].walkSeconds;
    return i < 0 ? API.arr(trip.legs[trip.legs.length - 1]) : API.arr(trip.legs[i]) + walk * 1000;
  };

  /** Reicht die Zeit zum Umsteigen? Je Fahrt nach der ersten: {leg, minutes, level: ok|tight|missed} */
  API.transfers = function (trip) {
    const out = [];
    let prev = null, walk = 0;
    trip.legs.forEach((l, i) => {
      if (l.walk) { walk += l.walkSeconds; return; }
      if (prev) {
        const need = (walk + prev.walkSeconds) * 1000;
        const spare = API.dep(l) - API.arr(prev) - need;
        const available = Math.round((API.dep(l) - API.arr(prev)) / 60000);
        const live = Boolean(l.from.est || prev.to.est);
        // Nur nach Fahrplan gilt, was die Auskunft zusammengestellt hat; "knapp" und "verpasst" brauchen aktuelle Zeiten
        const level = !live ? 'ok' : API.dep(l) < API.arr(prev) || spare < -60000 ? 'missed' : spare < 2 * 60000 ? 'tight' : 'ok';
        out.push({ leg: i, minutes: available, walkSeconds: need / 1000, level });
      }
      prev = l;
      walk = 0;
    });
    return out;
  };

  /** Kurzer Gesamtzustand für die Liste */
  API.tripState = function (trip) {
    const rides = API.rides(trip);
    if (rides.some(l => l.from.cancelled || l.to.cancelled)) return { text: 'Fällt (teilweise) aus', level: 'bad' };
    const t = API.transfers(trip);
    if (t.some(x => x.level === 'missed')) return { text: 'Anschluss wird verpasst', level: 'bad' };
    if (t.some(x => x.level === 'tight')) return { text: 'Anschluss wird knapp', level: 'warn' };
    if (!rides.length) return { text: 'zu Fuß', level: 'none' };
    return API.delayState(rides[0].from.plan, rides[0].from.est, false);
  };

  /** Was ist als Nächstes zu tun? */
  API.nextStep = function (trip, now = Date.now()) {
    const rides = API.rides(trip);
    if (!rides.length) return { title: now < API.end(trip) ? 'Zu Fuß zum Ziel' : 'Angekommen', detail: '' };
    // Ein Ausfall zählt sofort, auch wenn er erst eine spätere Fahrt betrifft
    const gone = rides.find(l => (l.from.cancelled || l.to.cancelled) && now < API.arr(l));
    if (gone) return { title: gone.line.full + ' fällt aus', detail: 'Bitte neu suchen.', bad: true };
    for (const l of rides) {
      if (now < API.dep(l) + 30000) {
        const day = API.dayLabel(API.dep(l), now); // "morgen" nicht verschweigen
        return {
          title: (day ? day.charAt(0).toUpperCase() + day.slice(1) + ', ' : '') + API.hm(API.dep(l)) + ' Uhr: ' + l.line.full + ' Richtung ' + l.direction,
          detail: 'ab ' + l.from.name + (l.from.platform ? ', ' + l.from.platform : ''),
          at: API.dep(l)
        };
      }
      if (now < API.arr(l) + 30000) {
        return {
          title: 'Aussteigen um ' + API.hm(API.arr(l)) + ' Uhr',
          detail: l.to.name + (l.to.platform ? ', ' + l.to.platform : ''),
          at: API.arr(l)
        };
      }
    }
    return now < API.end(trip) ? { title: 'Zu Fuß zum Ziel', detail: 'Ankunft gegen ' + API.hm(API.end(trip)) + ' Uhr' }
      : { title: 'Angekommen', detail: '' };
  };

  /** Kopie ohne aktuelle Angaben: nur das darf auf dem Gerät bleiben, aktuelle Zeiten gibt es nur live (§ 3.1) */
  API.planOnly = function (trip) {
    const end = e => ({ ...e, est: '', cancelled: false });
    return {
      ...trip,
      legs: trip.legs.map(l => ({
        ...l, from: end(l.from), to: end(l.to), messages: [],
        ...(l.via ? { via: l.via.map(v => ({ ...v, time: v.plan || '' })) } : {})
      }))
    };
  };

  API.tripKey = trip => API.rides(trip).map(l => l.lineId + '|' + l.tripCode + '|' + l.from.plan).join('#')
    || 'walk|' + (trip.legs[0] && trip.legs[0].from.plan);

  API.parseTrips = function (d) {
    return (d.journeys || []).filter(j => j.legs && j.legs.length)
      .map(j => ({ transfers: j.interchanges || 0, legs: j.legs.map(parseLeg) }));
  };

  function endpoint(prefix, p) {
    return p.lat !== undefined
      ? { ['type_' + prefix]: 'coord', ['name_' + prefix]: p.lon.toFixed(6) + ':' + p.lat.toFixed(6) + ':WGS84[dd.ddddd]' }
      : { ['type_' + prefix]: 'any', ['name_' + prefix]: p.id };
  }

  /** Zwei Listen vereinen, ohne Doppelte, nach Abfahrt sortiert */
  API.merge = function (a, b) {
    const have = new Set(a.map(API.tripKey));
    return [...a, ...b.filter(t => !have.has(API.tripKey(t)))]
      .sort((x, y) => API.start(x) - API.start(y) || API.end(x) - API.end(y));
  };

  /** Verbindungen. when: "" = jetzt, sonst "JJJJ-MM-TTThh:mm"; arrive: when ist die gewünschte Ankunft.
      Die Auskunft liefert oft nur zwei oder drei: dann wird einmal nachgefragt (später bzw. früher). */
  API.trips = async function (from, to, options = {}) {
    const { when = '', arrive = false } = options;
    let list = await tripsOnce(from, to, options);
    if (list.length && list.length < 4) {
      const back = Boolean(when) && arrive;
      const edge = back ? Math.min(...list.map(API.end)) - 60000 : Math.max(...list.map(API.start)) + 60000;
      try {
        list = API.merge(list, await tripsOnce(from, to, { ...options, when: API.localInput(edge), arrive: back }));
      } catch (e) {
        // die ersten Verbindungen reichen
      }
    }
    return list;
  };

  async function tripsOnce(from, to, { when = '', arrive = false, longDistance = false, barrierFree = false } = {}) {
    const params = { useRealtime: 1, calcNumberOfTrips: 5, ...endpoint('origin', from), ...endpoint('destination', to) };
    if (when) {
      params.itdDate = when.slice(0, 10).replaceAll('-', '');
      params.itdTime = when.slice(11, 16).replace(':', '');
      params.itdTripDateTimeDepArr = arrive ? 'arr' : 'dep';
    }
    if (barrierFree) Object.assign(params, { imparedOptionsActive: 1, noSolidStairs: 'on', noEscalators: 'on', lowPlatformVhcl: 'on' });
    if (!longDistance) Object.assign(params, { excludedMeans: 'checkbox', exclMOT_14: 1, exclMOT_15: 1, exclMOT_16: 1 });
    const d = await API.request('XML_TRIP_REQUEST2', params, 30000);
    let list = API.parseTrips(d);
    if (!longDistance) list = list.filter(t => !t.legs.some(l => !l.walk && l.line.cls >= 14 && l.line.cls <= 16));
    if (!when) list = list.filter(t => !(API.dep(t.legs[0]) < Date.now() - 60000));
    if (when && arrive) list = API.arrivingBy(list, when);
    return list;
  }

  /** Nur Verbindungen, die nach Fahrplan bis zur gewünschten Zeit ankommen (die Auskunft liefert manchmal auch spätere) */
  API.arrivingBy = function (list, when) {
    const planned = t => API.end({
      legs: t.legs.map(l => ({ ...l, to: { ...l.to, est: '' } }))
    });
    return list.filter(t => API.localInput(planned(t)) <= when);
  };

  /* ---------- Gemerkte Fahrt aktuell halten ---------- */
  const station = id => String(id || '').split(':').slice(0, 3).join(':');
  API.needsRefresh = (l, now = Date.now()) => !l.walk && l.tripCode !== '' && l.lineId !== ''
    && API.ms(l.from.plan) - now < 3 * 3600000 && now - API.arr(l) < 30 * 60000;

  /** Aktuelle Zeiten, Ausfälle und Steige einer Fahrt aus der Antwort in den Abschnitt eintragen */
  API.applyStopTimes = function (l, d) {
    const leg = d.leg;
    if (!leg || !leg.stopSequence) throw new Error('Fahrt nicht gefunden');
    const gone = leg.isCancelled === true || mentions(leg.realtimeStatus, 'TRIP_CANCELLED');
    const find = (key, end) => leg.stopSequence.find(s => s[key] === end.plan
      && (station(s.id) === station(end.id) || (s.parent && station(s.parent.id) === station(end.id)) || s.name === end.name));
    const from = find('departureTimePlanned', l.from), to = find('arrivalTimePlanned', l.to);
    if (!from && !to && !gone) throw new Error('Fahrt nicht gefunden');
    const train = isTrain(l.line.cls);
    const apply = (end, s, key, which) => {
      if (!s) return;
      end.est = s[key] || '';
      end.cancelled = gone || stopCancelled(s, which);
      end.platform = platform(s, train) || end.platform;
    };
    l.messages = API.parseInfos(leg.infos, API.ms(l.from.plan));
    apply(l.from, from, 'departureTimeEstimated', 'DEPARTURE_CANCELLED');
    apply(l.to, to, 'arrivalTimeEstimated', 'ARRIVAL_CANCELLED');
    if (gone) l.from.cancelled = l.to.cancelled = true;
    // Zwischenhalte mit aktuellen Zeiten
    for (const v of l.via || []) {
      const s = leg.stopSequence.find(x => ((x.parent && x.parent.name) || x.name) === v.name);
      if (s) v.time = s.departureTimeEstimated || s.departureTimePlanned || v.time;
    }
  };

  /** true, wenn alle nötigen Linien erreicht wurden (sonst bleiben alte Angaben stehen) */
  API.refresh = async function (trip) {
    let all = true;
    await Promise.all(trip.legs.filter(l => API.needsRefresh(l)).map(async l => {
      try {
        const p = API.localInput(API.ms(l.from.plan));
        const d = await API.request('XML_TRIPSTOPTIMES_REQUEST', {
          useRealtime: 1, tStOTType: 'all', line: l.lineId, tripCode: l.tripCode, stopID: l.from.id,
          date: p.slice(0, 10).replaceAll('-', ''), time: p.slice(11, 16).replace(':', '')
        });
        API.applyStopTimes(l, d);
      } catch (e) {
        all = false;
      }
    }));
    return all;
  };

  global.VrrApi = API;
})(window);
