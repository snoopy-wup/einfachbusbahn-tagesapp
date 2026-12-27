'use strict';
(function () {
  const A = VrrApi;
  let count = 0;
  const failed = [];
  const eq = (name, got, want) => {
    count++;
    if (JSON.stringify(got) !== JSON.stringify(want)) failed.push(name + ': erwartet ' + JSON.stringify(want) + ', bekommen ' + JSON.stringify(got));
  };
  const at = s => Date.parse('2026-11-28T' + s + ':00+01:00');
  const iso = s => new Date(at(s)).toISOString().replace('.000', '');

  /* Zeit */
  eq('hm', A.hm(iso('09:05')), '09:05');
  eq('hm leer', A.hm(''), '--:--');
  eq('localInput', A.localInput(at('23:59')), '2026-11-28T23:59');
  eq('Sommerzeit', A.localInput(Date.parse('2027-07-01T10:00:00Z')), '2027-07-01T12:00');
  eq('heute', A.dayLabel(at('23:00'), at('01:00')), '');
  eq('morgen', A.dayLabel(at('23:00') + 3 * 3600000, at('12:00')), 'morgen');
  eq('morgen über Monatsende', A.dayLabel(Date.parse('2026-12-01T08:00:00+01:00'), Date.parse('2026-11-30T20:00:00+01:00')), 'morgen');
  eq('späterer Tag', A.dayLabel(Date.parse('2026-12-01T08:00:00+01:00'), at('12:00')).includes('01.12.'), true);
  eq('Countdown', [A.countdown(at('10:05'), at('10:00')), A.countdown(at('10:00'), at('10:00')), A.countdown(at('09:00'), at('10:00')), A.countdown(at('12:00'), at('10:00'))], ['in 5 Min', 'jetzt', '', '']);
  eq('Dauer', [A.duration(5), A.duration(60), A.duration(75)], ['5 Min', '1 Std', '1 Std 15 Min']);
  eq('pünktlich', A.delayState(iso('10:00'), iso('10:00')).level, 'good');
  eq('später', A.delayState(iso('10:00'), iso('10:04')).text, '4 Min später');
  eq('Sekunden zählen nicht', A.delayState(iso('10:00'), '2026-11-28T09:00:36Z').text, 'pünktlich');
  eq('früher', A.delayState(iso('10:00'), iso('09:58')).text, '2 Min früher');
  eq('Fahrplan', A.delayState(iso('10:00'), '').text, 'nach Fahrplan');
  eq('Ausfall', A.delayState(iso('10:00'), '', true).text, 'Fällt aus');

  /* Suche: Heimatstadt zuerst */
  const loc = (id, city, q) => ({ id, name: city + ', Hbf', type: 'stop', matchQuality: q, parent: { name: city } });
  eq('Rang ohne Heimat', A.rank([loc('a', 'Essen', 900), loc('b', 'Wuppertal', 850)], '').map(p => p.id), ['a', 'b']);
  eq('Rang mit Heimat', A.rank([loc('a', 'Essen', 900), loc('b', 'Wuppertal', 850)], 'Wuppertal').map(p => p.id), ['b', 'a']);
  eq('Stadt nicht doppelt', A.rank([{ id: 'c', name: 'Wuppertal, Wuppertal Hbf', type: 'stop', parent: { name: 'Wuppertal' } }], '')[0].name, 'Wuppertal Hbf');

  /* Abfahrten */
  const bus = { number: '622', disassembledName: '622', product: { name: 'Bus', class: 5 }, destination: { name: 'Hbf' } };
  const ev = (p, e, x) => ({ departureTimePlanned: iso(p), departureTimeEstimated: e && iso(e), transportation: bus, location: { properties: { platformName: '2' } }, ...x });
  const deps = A.parseDepartures({ stopEvents: [ev('10:20', '10:20'), ev('09:00', null, { isCancelled: true }), ev('10:00', '10:25'), ev('09:55', null, { realtimeStatus: ['TRIP_CANCELLED'] })] }, 5, at('10:00'));
  eq('Abfahrten sortiert, alte Ausfälle weg', deps.map(d => A.hm(d.time)), ['09:55', '10:20', '10:25']);
  eq('Ausfall erkannt', deps[0].cancelled, true);
  eq('Steig', deps[1].platform, 'Steig 2');
  eq('Linie', [deps[1].line.short, deps[1].line.full], ['622', 'Bus 622']);
  eq('Anzahl begrenzt', A.parseDepartures({ stopEvents: [ev('10:00'), ev('10:01'), ev('10:02')] }, 2, at('09:00')).length, 2);

  /* Verbindung: Fußweg, Bus, Zug */
  const end = (name, kind, plan, est, platform) => ({
    id: 'de:1:' + name + ':0:1', name, [kind + 'TimePlanned']: iso(plan), ...(est ? { [kind + 'TimeEstimated']: iso(est) } : {}),
    properties: platform ? { platformName: platform, plannedPlatformName: platform } : {}
  });
  const ride = (line, cls, code, a, b, extra) => ({
    isRealtimeControlled: true, origin: a, destination: b,
    transportation: { id: 'l' + line, number: line, disassembledName: line, product: { name: cls === 13 ? 'Regionalzug' : 'Bus', class: cls }, properties: { tripCode: code }, destination: { name: 'Ziel' } },
    stopSequence: [a, { name: 'Mitte', departureTimePlanned: a.departureTimePlanned }, b], ...extra
  });
  const journey = (busArr, trainDep) => ({
    interchanges: 1, legs: [
      { duration: 360, origin: end('Haus', 'departure', '10:00', '10:00'), destination: end('A', 'arrival', '10:06', '10:06'), transportation: { product: { class: 100, name: 'footpath' } } },
      ride('612', 5, 7, end('A', 'departure', '10:08', '10:08'), end('B', 'arrival', '10:20', busArr), { footPathInfo: [{ position: 'AFTER', duration: 120 }] }),
      ride('RE13', 13, 8, end('B', 'departure', '10:25', trainDep, '1'), end('C', 'arrival', '10:45', '10:45', '5')),
      { duration: 240, origin: end('C', 'departure', '10:45'), destination: end('D', 'arrival', '10:49'), transportation: { product: { class: 99 } } }
    ]
  });
  const parse = j => A.parseTrips({ journeys: [j] })[0];
  const good = parse(journey('10:20', '10:25'));
  eq('Fußweg erkannt', good.legs.map(l => l.walk), [true, false, false, true]);
  eq('Gleis beim Zug', good.legs[2].from.platform, 'Gleis 1');
  eq('Zwischenhalte', good.legs[1].via.map(v => v.name), ['Mitte']);
  eq('Start mit Fußweg', A.hm(A.start(good)), '10:00');
  const early = journey('10:20', '10:25');
  early.legs[1].origin.departureTimeEstimated = iso('10:03');
  eq('Fahrt kommt früher: früher los', A.hm(A.start(parse(early))), '09:57');
  eq('Ende mit Fußweg', A.hm(A.end(good)), '10:49');
  eq('Umsteigen ok', A.transfers(good)[0].level, 'ok');
  eq('Zustand pünktlich', A.tripState(good).text, 'pünktlich');
  eq('Umsteigen knapp', A.transfers(parse(journey('10:22', '10:25')))[0].level, 'tight');
  eq('Anschluss weg', A.transfers(parse(journey('10:28', '10:25')))[0].level, 'missed');
  eq('Anschluss weg im Zustand', A.tripState(parse(journey('10:28', '10:25'))).text, 'Anschluss wird verpasst');
  eq('Ankunft verschiebt sich', A.hm(A.end({ legs: [parse(journey('10:20', '10:25')).legs[1]] })), '10:20');
  eq('Schritt: einsteigen', A.nextStep(good, at('10:00')).title.startsWith('10:08 Uhr: Bus 612'), true);
  eq('Schritt: aussteigen', A.nextStep(good, at('10:10')).title, 'Aussteigen um 10:20 Uhr');
  eq('Schritt: Zug', A.nextStep(good, at('10:22')).detail, 'ab B, Gleis 1');
  eq('Schritt: Fußweg', A.nextStep(good, at('10:47')).title, 'Zu Fuß zum Ziel');
  eq('Schritt: da', A.nextStep(good, at('11:00')).title, 'Angekommen');
  const noLive = journey('10:20', '10:25');
  noLive.legs[1].isRealtimeControlled = false;
  eq('ohne Überwachung keine aktuelle Zeit', parse(noLive).legs[1].from.est, '');
  const gone = journey('10:20', '10:25');
  gone.legs[2].isCancelled = true;
  eq('Fahrt fällt aus', A.tripState(parse(gone)).text, 'Fällt (teilweise) aus');
  eq('Schritt: Ausfall', A.nextStep(parse(gone), at('10:00')).bad, true);
  eq('Zusammenführen ohne Doppelte', A.merge([good], [parse(journey('10:20', '10:25'))]).length, 1);
  eq('Ankunft rechtzeitig', A.arrivingBy([good], '2026-11-28T10:49').length, 1);
  eq('Ankunft zu spät', A.arrivingBy([good], '2026-11-28T10:48').length, 0);

  /* Aktualisieren */
  const live = parse(journey('10:20', '10:25'));
  eq('Aktualisieren nötig', A.needsRefresh(live.legs[1], at('09:00')), true);
  eq('zu früh', A.needsRefresh(live.legs[1], at('05:00')), false);
  eq('längst vorbei', A.needsRefresh(live.legs[1], at('11:00')), false);
  eq('Fußweg nie', A.needsRefresh(live.legs[0], at('10:00')), false);
  A.applyStopTimes(live.legs[1], {
    leg: {
      stopSequence: [
        { id: 'de:1:A:0:1', departureTimePlanned: iso('10:08'), departureTimeEstimated: iso('10:13'), properties: { platformName: '4', plannedPlatformName: '2' } },
        { id: 'de:1:B:0:9', arrivalTimePlanned: iso('10:20'), arrivalTimeEstimated: iso('10:26') }
      ]
    }
  });
  eq('neue Zeiten', [A.hm(live.legs[1].from.est), A.hm(live.legs[1].to.est)], ['10:13', '10:26']);
  eq('Steig geändert', live.legs[1].from.platform, 'Steig 4 (geändert)');
  let thrown = false;
  try { A.applyStopTimes(live.legs[1], { leg: { stopSequence: [] } }); } catch (e) { thrown = true; }
  eq('fremde Fahrt abgelehnt', thrown, true);

  /* Meldungen der Auskunft */
  const msg = (over = {}) => ({
    id: 'M1', type: 'tripMessage', priority: 'normal', properties: { incidentDateTime: '28/11/2026 09:00 - 28/11/2026 15:00' },
    infoLinks: [{ title: 'Strecke zw. A und B beeinträchtigt', content: '<p>Es kommt zu Verspätungen und <b>Teilausfällen</b>.</p><script>x()</' + 'script>' }], ...over
  });
  const read = (infos, when = '12:00') => A.parseInfos(infos, at(when));
  const one = read([msg()])[0];
  eq('Meldung lesen', [one.head, one.text, one.level], ['Strecke zw. A und B beeinträchtigt', 'Es kommt zu Verspätungen und Teilausfällen.', 'warn']);
  const echo = read([msg({ infoLinks: [{ title: 'Strecke zw. A und B beeinträchtigt - Reparatur', content: 'Strecke zw. A und B beeinträchtigt. Das Ende ist unklar.' }] })])[0];
  eq('Überschrift nicht wiederholen', [echo.head, echo.text], ['Strecke zw. A und B beeinträchtigt - Reparatur', 'Das Ende ist unklar.']);
  eq('Meldung gilt bis', A.hm(one.until), '15:00');
  const when = range => ({ properties: { incidentDateTime: range } });
  eq('nur gültige Meldungen', [read([msg(when('29/11/2026 00:00 - 29/11/2026 00:00'))]).length, read([msg(when('28/11/2026 06:00 - 28/11/2026 09:00'))]).length,
    read([msg(when('28/11/2026 06:00 - 28/11/2026 09:00'))], '09:30').length, read([msg(when('28/11/2026 13:00 - 28/11/2026 14:00'))]).length, read([msg(when('09/11/2026 04:00 - 31/12/2500 10:37'))]).length], [0, 0, 1, 1, 1]);
  const line = (title, content, over) => msg({ id: title, type: 'lineInfo', infoLinks: [{ title, content }], properties: {}, ...over });
  eq('Werbung nicht', read([line('Mit der Rheinbahn durch die Vorweihnachtszeit', 'Hier alle Infos')]).length, 0);
  eq('Umleitung der Linie', read([line('Umleitung 611: Pahlkestraße', 'Ab dem 09.11. wird die Linie 611 umgeleitet.')]).map(m => [m.head, m.level]), [['Umleitung 611: Pahlkestraße', 'warn']]);
  const generic = read([msg({ infoLinks: [{ title: 'Störung.', content: 'Eine Reparatur an der Strecke beeinträchtigt den Bahnverkehr.' }] })])[0];
  eq('allgemeine Überschrift', [generic.head, generic.text], ['Eine Reparatur an der Strecke beeinträchtigt den Bahnverkehr.', '']);
  const calm = read([msg({ id: 'M2', infoLinks: [{ title: 'Information.', content: 'Bordrestaurant geschlossen.' }] })])[0];
  eq('Hinweis ohne Störung', calm.level, 'info');
  eq('jede Meldung einmal, Wichtiges zuerst', read([msg({ id: 'a', priority: 'low' }), msg({ id: 'b', priority: 'high' }), msg({ id: 'a', priority: 'low' })]).map(m => m.id), ['b', 'a']);
  eq('ohne Angaben', [read(undefined).length, read([{}]).length], [0, 0]);
  eq('Ortszeit', [A.fromLocal('2026-11-28T12:00') === at('12:00'), A.fromLocal('2027-07-01T12:00') === Date.parse('2027-07-01T12:00:00+02:00')], [true, true]);

  const flagged = journey('10:20', '10:25');
  flagged.legs[1].infos = [msg()];
  flagged.legs[2].infos = [msg(), msg({ id: 'M3', priority: 'high', infoLinks: [{ title: 'Ersatzverkehr', content: 'Busse statt Bahn.' }] })];
  const withMsgs = parse(flagged);
  eq('Meldungen je Abschnitt', withMsgs.legs.map(l => l.messages.length), [0, 1, 2, 0]);
  eq('Meldungen der Verbindung, jede einmal', A.tripMessages(withMsgs).map(m => m.id), ['M1', 'M3']);
  eq('Meldungen nicht gespeichert', [A.planOnly(withMsgs).legs.map(l => l.messages.length).join(''), A.tripMessages(A.planOnly(withMsgs)).length], ['0000', 0]);
  eq('alte gespeicherte Fahrt ohne Meldungen', A.tripMessages({ legs: [{ walk: false }] }), []);
  const board = A.parseDepartures({ stopEvents: [ev('10:20', '10:20', { infos: [msg()] }), ev('10:30', '10:30')] }, 5, at('10:00'));
  eq('Meldung bei der Abfahrt', board.map(d => d.messages.length), [1, 0]);
  A.applyStopTimes(withMsgs.legs[1], { leg: { infos: [msg({ id: 'N1' }), msg({ id: 'N2' })], stopSequence: [
    { id: 'de:1:A:0:1', departureTimePlanned: iso('10:08'), departureTimeEstimated: iso('10:08') }, { id: 'de:1:B:0:9', arrivalTimePlanned: iso('10:20') }] } });
  eq('Aktualisieren erneuert die Meldungen', withMsgs.legs[1].messages.map(m => m.id), ['N1', 'N2']);

  /* Geld */
  eq('Zahlen', ['10000', '10.000', '10.000,50', '88,33', '88.33', '1.234.567', '5.000 €', '0.125', 'abc', '1,2,3', '-5', ''].map(Money.parse),
    [10000, 10000, 10000.5, 88.33, 88.33, 1234567, 5000, 0.125, -1, -1, -1, -1]);
  eq('Prozent', [Money.percent(1.234), Money.percent(-1.2), Money.percent(0.001)], ['+1,23 %', '−1,20 %', '0,00 %']);
  eq('Euro', Money.euro(1234.5), '1.234,50 €');
  eq('Pence', Money.format(812, 'GBp'), '812,00 p');
  const p = Money.position({ amount: 1000, buyPrice: 50 }, 60);
  eq('Gewinn', [p.value, p.gain, Math.round(p.percent)], [1200, 200, 20]);
  eq('ohne Betrag', Money.position({}, 60), null);
  eq('Hilfslinien', Money.ticks(101, 129), [110, 120]);
  eq('Hilfslinien eng', Money.ticks(5, 5), [5]);

  /* VRR-Vorgaben: Abrufgrenze und nichts Aktuelles speichern */
  const now = at('12:00'), many = (n, back) => Array.from({ length: n }, () => now - back);
  eq('Abruf erlaubt', A.throttle([], now, 3, 10), [now]);
  eq('Grenze je Minute', A.throttle(many(3, 1000), now, 3, 10), null);
  eq('nach einer Minute wieder', A.throttle(many(3, 61000), now, 3, 10).length, 4);
  eq('Grenze je Stunde', A.throttle(many(10, 120000), now, 3, 10), null);
  eq('nach einer Stunde vergessen', A.throttle(many(10, 3600000), now, 3, 10), [now]);
  const kept = A.planOnly(parse(journey('10:28', '10:30')));
  eq('gespeichert ohne aktuelle Zeiten', kept.legs.map(l => [l.from.est, l.to.est]).flat().join(''), '');
  eq('Plan bleibt', [A.hm(kept.legs[1].from.plan), A.hm(kept.legs[1].to.plan)], ['10:08', '10:20']);
  eq('Ausfall nicht gespeichert', A.planOnly(parse(gone)).legs[2].from.cancelled, false);
  eq('Fahrt wiedererkennbar', A.tripKey(kept), A.tripKey(parse(journey('10:28', '10:30'))));
  eq('Zwischenhalt nach Plan', kept.legs[1].via[0].time, kept.legs[1].via[0].plan);

  /* Fernsehen */
  const s = (a, b, t) => [at(a) / 1000, at(b) / 1000, t, '', ''];
  const shows = [s('19:00', '20:00', 'Früh'), s('20:00', '20:20', 'Nachrichten'), s('20:20', '22:00', 'Film'), s('22:30', '23:00', 'Spät')];
  const pick = (t, skip) => (TvLogic.at(shows, at(t) / 1000, skip) || [0, 0, null])[2];
  eq('jetzt', pick('20:15'), 'Nachrichten');
  eq('20:15 nimmt die folgende', pick('20:15', 600), 'Film');
  eq('Wechsel genau', pick('20:20'), 'Film');
  eq('Lücke', pick('22:10'), null);
  eq('kurz vor Beginn', pick('22:25', 600), 'Spät');
  eq('danach', TvLogic.after(shows, shows[0])[2], 'Nachrichten');
  eq('kein Danach', TvLogic.after(shows, shows[3]), null);
  eq('heute 20:15', TvLogic.time(0, '20:15', at('11:00')), at('20:15') / 1000);
  eq('morgen 20:15', TvLogic.time(1, '20:15', at('23:50')), at('20:15') / 1000 + 86400);
  eq('Sommer', TvLogic.time(0, '20:15', Date.parse('2027-07-01T10:00:00Z')), Date.parse('2027-07-01T20:15:00+02:00') / 1000);
  eq('Tag der Zeitumstellung', TvLogic.time(1, '20:15', Date.parse('2027-03-27T12:00:00+01:00')), Date.parse('2027-03-28T20:15:00+02:00') / 1000);

  /* ---------- Datenabruf ohne eigenen Rechner (daten.js) ---------- */
  const D = Daten;

  /* Nachrichten lesen */
  const rss = '<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>' +
    '<item><title>Alt &amp; gut</title><link>https://example.org/a</link><description><![CDATA[<p>Ein <b>Satz</b>.</p><p>Zwei.</p><script>x()</' + 'script>]]></description><pubDate>Fri, 27 Nov 2026 10:00:00 +0100</pubDate></item>' +
    '<item><title>Neu</title><link>https://example.org/b</link><dc:date>2026-11-28T09:00:00Z</dc:date></item>' +
    '<item><title>Doppelt</title><link>https://example.org/b</link></item>' +
    '<item><title>Böse</title><link>javascript:alert(1)</link></item>' +
    '<item><title></title><link>https://example.org/c</link></item></channel></rss>';
  const feed = D.parseFeed(rss);
  eq('RSS: neueste zuerst, ohne Doppelte und fremde Adressen', feed.map(i => i.title), ['Neu', 'Alt & gut']);
  eq('RSS: nur Text', feed[1].teaser, 'Ein Satz. Zwei.');
  eq('RSS: Zeit', feed[1].date, Date.parse('2026-11-27T10:00:00+01:00'));
  const atom = '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html"><![CDATA[Titel]]></title>' +
    '<link rel="self" href="https://example.org/self"/><link href="https://example.org/x"/><published>2026-11-28T14:35:00+01:00</published><summary type="html"><![CDATA[Kurz]]></summary></entry></feed>';
  eq('Atom', D.parseFeed(atom).map(i => [i.title, i.link, i.teaser, i.date]), [['Titel', 'https://example.org/x', 'Kurz', Date.parse('2026-11-28T14:35:00+01:00')]]);
  let bad = '';
  try { D.parseFeed('<html><body>Fehlerseite'); } catch (e) { bad = e.message; }
  eq('kein Feed', bad.includes('nichts Lesbares'), true);
  const rel = '<rss><channel><item><title>A</title><link>/x/y</link></item></channel></rss>';
  eq('Link nur als Pfad', [D.parseFeed(rel, 'https://example.org/feed/1').map(i => i.link), D.parseFeed(rel).length], [['https://example.org/x/y'], 0]);
  eq('lange Texte gekürzt', D.plainText('Wort '.repeat(100), 20), 'Wort Wort Wort Wort …');

  /* Fernsehprogramm */
  const epg = (hm, title, desc, day = '28') => ({ start_date: '2026-11-' + day + 'T' + hm + ':00+00:00', title, desc });
  const tvs = D.tvShows([[epg('19:15', 'Film', 'Teil 1\\n\\nTeil 2'), epg('19:00', 'News \\/ Wetter', '')], [epg('19:15', 'Film', 'Teil 1'), epg('20:45', 'Spät', 'x'.repeat(380) + ' abgeschnitt')]]);
  eq('Programm sortiert, ohne Doppelte', tvs.map(s => s[2]), ['News / Wetter', 'Film', 'Spät']);
  eq('Ende = nächster Beginn, zuletzt eine Stunde', tvs.map(s => (s[1] - s[0]) / 60), [15, 90, 60]);
  eq('abgeschnittener Text', tvs[2][3].endsWith('x …'), true);
  eq('Lücke wird nicht stundenlang', D.tvShows([[epg('00:00', 'A', ''), epg('23:00', 'B', '')]])[0][1] - Date.parse('2026-11-28T00:00:00Z') / 1000, 7200);
  eq('Tage am Tag', D.tvDays(at('15:00')), ['20261128']);
  eq('Tage nachts', D.tvDays(Date.parse('2026-11-29T00:30:00+01:00')), ['20261128', '20261129']);
  const paid = D.payList('\uFEFF# Kommentar\nSky*\n*myTeamTV\nEurosport 2\n\n');
  eq('Bezahlsender', ['SKY Sport F1', 'Sport 3 - myTeamTV', 'Eurosport 2', 'Eurosport 1', 'ZDF'].map(paid), [true, true, true, false, false]);
  eq('Standardsender alle bekannt', TV_DEFAULT.filter(n => !Object.keys(TV_SENDER).some(x => D.channelKey(x) === D.channelKey(n))), []);

  /* Kurse */
  const daily = days => ({ 'Meta Data': {}, 'Time Series (Daily)': Object.fromEntries(days.map(([d, c]) => [d, { '4. close': String(c) }])) });
  eq('Kursreihe', D.parseSeries(daily([['2026-11-27', '101.5000'], ['2026-11-26', '100.0000']])).map(p => p[1]), [100, 101.5]);
  let none = '';
  try { D.parseSeries({}); } catch (e) { none = e.message; }
  eq('leere Reihe', none.includes('keine Kurse'), true);
  eq('erwarteter Handelstag', [D.expectedDay(at('12:00')), D.expectedDay(Date.parse('2026-11-30T12:00:00+01:00')), D.expectedDay(Date.parse('2026-11-30T23:30:00+01:00')), D.expectedDay(Date.parse('2026-12-02T09:00:00+01:00'))],
    ['2026-11-27', '2026-11-27', '2026-11-30', '2026-12-01']);
  const noon = d => Date.parse(d + 'T12:00:00Z');
  eq('Rückstand', [D.behind(noon('2026-11-27'), at('12:00')), D.behind(noon('2026-11-24'), at('12:00'))], [0, 3]);
  const week = [[noon('2026-11-20'), 1], [noon('2026-11-23'), 2], [noon('2026-11-27'), 3]];
  eq('Kurs zum Datum', [D.closeAt(week, '2026-11-21')[1], D.closeAt(week, '2026-11-23')[1], D.closeAt(week, '2026-11-28'), D.closeAt(week, '2026-10-01')], [2, 2, null, null]);
  const found = D.parseSearch({ bestMatches: [
    { '1. symbol': 'ABC.LON', '2. name': 'A', '3. type': 'ETF', '4. region': 'United Kingdom', '8. currency': 'GBX' },
    { '1. symbol': 'ABC.DEX', '2. name': 'B', '3. type': 'ETF', '4. region': 'XETRA', '8. currency': 'EUR' },
    { '1. symbol': 'IDX', '2. name': 'C', '3. type': 'Index', '4. region': 'US', '8. currency': 'USD' },
    { '1. symbol': '<x>', '2. name': 'D', '3. type': 'Equity', '4. region': 'US', '8. currency': 'USD' }] });
  eq('Suche: Xetra zuerst, nur Wertpapiere', found.map(h => [h.symbol, h.exchange, h.currency]), [['ABC.DEX', 'Xetra', 'EUR'], ['ABC.LON', 'London', 'GBp']]);
  const burst = 'Thank you! Please consider spreading out your free API requests more sparingly (1 request per second). Premium lifts the free key rate limit (25 requests per day).';
  const day = 'We have detected your API key as XXXX and our standard API rate limit is 25 requests per day. Please subscribe to any of the premium plans.';
  eq('Meldungen der Kursquelle', [burst, day, 'This is a premium endpoint.', 'the parameter apikey is invalid or missing.', 'Invalid API call. Please retry'].map(t => [D.quoteError(t).daily, D.quoteError(t).message.split(' ').slice(0, 3).join(' ')]),
    [[false, 'Zu viele Abrufe'], [true, 'Das Tageslimit der'], [false, 'Dieser Abruf ist'], [false, 'Der Schlüssel wird'], [false, 'Zu diesem Kürzel']]);

  /* ISIN */
  eq('ISIN erkennen', ['IE00B4L5Y983', ' ie00b4l5y983 ', 'IE00 B4L5 Y983', 'EUNL', 'ishares core 1', 'IE00B4L5Y98', 'MSCI World'].map(D.isin),
    ['IE00B4L5Y983', 'IE00B4L5Y983', 'IE00B4L5Y983', '', '', '', '']);
  eq('Prüfziffer richtig', ['IE00B4L5Y983', 'IE00B3RBWM25', 'IE00BK5BQT80', 'DE0007164600', 'US0378331005'].map(D.isinValid), [true, true, true, true, true]);
  eq('Tippfehler erkannt', ['IE00B4L5Y984', 'IE00B4L5Y938', 'IE00B4L5Y893'].map(D.isinValid), [false, false, false]);
  const venue = (symbol, mic_code, currency, instrument_type = 'ETF') => ({ symbol, mic_code, currency, instrument_type, instrument_name: 'MSCI World' });
  const listings = [venue('SWDA', 'XLON', 'GBp'), venue('EUNL', 'XMUN', 'EUR'), venue('IWDA', 'XAMS', 'EUR'), venue('EUNL', 'XFRA', 'EUR'), venue('EUNL', 'XETR', 'EUR'),
    venue('IS.FF101', 'XTAE', 'ILA'), venue('IWDA', 'XLON', 'USD'), venue('EUNL', 'XETR', 'EUR'), venue('<b>', 'XETR', 'EUR'), venue('0P00000RQC', 'XFRA', 'EUR', 'Mutual Fund')];
  eq('Börsen zur ISIN: Xetra zuerst, nur bekannte, ohne Doppelte', D.parseIsin(listings).map(h => [h.symbol, h.exchange, h.currency]),
    [['EUNL.DEX', 'Xetra', 'EUR'], ['EUNL.FRK', 'Frankfurt', 'EUR'], ['IWDA.AMS', 'Amsterdam', 'EUR'], ['SWDA.LON', 'London', 'GBp'], ['IWDA.LON', 'London', 'USD']]);

  /* Abrufe mit nachgestellten Antworten: sparsam, mit altem Stand bei Störungen */
  async function online() {
    if (!['', 'localhost', '127.0.0.1'].includes(location.hostname)) return;
    const own = () => Object.keys(localStorage).filter(k => /^(cache\.d\.|cache\.news\.|etf\.|tv\.|news\.)/.test(k));
    const keep = new Map(own().map(k => [k, localStorage.getItem(k)]));
    own().forEach(k => localStorage.removeItem(k));
    const real = { fetch: D.fetch, now: D.now, gap: D.gap };
    let clock = at('12:00'), calls = [], broken = false, quoteNote = null, tvFile = 'ok';
    D.now = () => clock;
    D.gap = 0;
    D.fetch = async url => {
      calls.push(url);
      if (broken) throw new TypeError('Failed to fetch');
      const u = new URL(url, location.href);
      const reply = body => ({ ok: true, json: async () => body, text: async () => body });
      if (u.pathname.endsWith('bezahlsender.txt')) return reply('Sky*\n');
      if (u.host === 'www.tagesschau.de') return reply(rss);
      if (u.host === 'api.twelvedata.com') return reply({ data: u.searchParams.get('symbol') === 'IE00B4L5Y983' ? listings : [], status: 'ok' });
      if (u.pathname.includes('/newsdaten/')) {
        if (tvFile === 'missing') return { ok: false, json: async () => ({}), text: async () => '' };
        return reply({ stand: '2026-11-28T09:30:00Z', items: [{ title: 'Umweg', link: 'https://example.org/u', teaser: 'kurz', date: 1 },
          { title: 'Böse', link: 'javascript:alert(1)' }, { title: '', link: 'https://example.org/l' }] });
      }
      if (u.host === 'raw.githubusercontent.com') {
        if (tvFile === 'missing') return { ok: false, json: async () => ({}), text: async () => '' };
        const stand = new Date(tvFile === 'stale' ? clock - 40 * 3600000 : clock).toISOString();
        const sec = hm => Date.parse('2026-11-28T' + hm + ':00+00:00') / 1000;
        return reply({ stand, von: 'free-epg.de', shows: [[sec('10:00'), sec('19:15'), 'Vormittag', ''], [sec('19:15'), sec('21:00'), 'Abend ' + decodeURIComponent(u.pathname.split('/').pop()).replace(/\.json$/, ''), 'x']] });
      }
      if (u.host === 'epg.pw') return reply({ epg_list: [epg('10:00', 'Vormittag', ''), epg('19:15', 'Abend ' + u.searchParams.get('channel_id'), '')] });
      if (quoteNote) return reply({ Information: quoteNote });
      if (u.searchParams.get('function') === 'TIME_SERIES_WEEKLY') return reply({ 'Weekly Time Series': { '2020-01-03': { '4. close': '50' }, '2026-11-20': { '4. close': '99' }, '2026-11-27': { '4. close': '101' } } });
      return reply(daily([['2026-11-25', 98], ['2026-11-26', 100], ['2026-11-27', 101]]));
    };
    const count = () => { const n = calls.length; calls = []; return n; };
    const problem = async f => { try { await f(); return ''; } catch (e) { return e.message; } };
    try {
      D.reset();
      let n = await D.api('news', { source: 'tagesschau' });
      eq('Nachrichten geholt', [n.data.length, n.stale, count()], [2, false, 1]);
      await D.api('news', { source: 'tagesschau' });
      D.reset();
      await D.api('news', { source: 'tagesschau' });
      eq('5 Minuten kein neuer Abruf, auch nach Neustart', count(), 0);
      clock += 6 * 60000;
      broken = true;
      n = await D.api('news', { source: 'tagesschau' });
      eq('Störung: alter Stand mit Hinweis', [n.stale, n.data.length, n.fetched, n.error.length > 0], [true, 2, at('12:00'), true]);
      count();
      await D.api('news', { source: 'tagesschau' });
      eq('nach Fehlschlag kurz warten', count(), 0);
      broken = false;
      D.retry();
      n = await D.api('news', { source: 'tagesschau' });
      eq('Neu laden holt wieder', [n.stale, count()], [false, 1]);
      eq('Störung ohne alten Stand', (broken = true, await problem(() => D.api('news', { source: 'dw' }))), 'Die Nachrichtenquelle antwortet gerade nicht.');
      broken = false;
      D.reset();
      count();

      /* Auswahl der Quellen */
      eq('ohne Wahl gelten die Standardquellen', D.newsSelected(), ['tagesschau', 'nrw', 'dw', 'wirtschaft', 'heise']);
      D.newsSelect(['golem', 'tagesschau', 'gibtsnicht']);
      eq('Auswahl in der Reihenfolge der Liste, Unbekanntes fällt weg', D.newsSelected(), ['tagesschau', 'golem']);
      eq('abgewählte Quelle wird nicht aufgehoben', localStorage.getItem('cache.d.news.dw'), null);
      eq('Auswahl kostet keinen Abruf', count(), 0);
      let u = await D.api('news', { source: 'golem' });
      eq('Umweg: Datei von GitHub, ohne fremde Adressen', [u.data.map(i => i.title), u.relay, u.fetched, calls[0].startsWith(QUELLEN.newsDaten + 'golem')], [['Umweg'], true, Date.parse('2026-11-28T09:30:00Z'), true]);
      count();
      tvFile = 'missing';
      eq('Umweg noch nicht eingerichtet', (await problem(() => D.api('news', { source: 'zeit' }))).startsWith('Diese Quelle ist gerade nicht verfügbar'), true);
      tvFile = 'ok';
      count();
      eq('Seite ohne Feed: kein Abruf', [await problem(() => D.api('news', { source: 'finanztip' })), count()], ['Diese Seite hat keinen Feed.', 0]);
      D.newsSelect([]);
      eq('alles abgewählt bleibt leer', D.newsSelected(), []);
      eq('jede Quelle hat Name, Gruppe, Art und https', NACHRICHTEN.filter(s => !(s.id && s.name && s.gruppe && /^(direkt|umweg|seite)$/.test(s.art) && s.url.startsWith('https://'))), []);
      D.reset();
      count();

      let t = await D.api('tv', { channels: 'Das Erste|zdf_neo|Gibtsnicht' });
      eq('Programm: Sender gefunden', t.channels.map(c => [c.name, c.found, c.shows.length]), [['Das Erste', true, 2], ['zdf_neo', true, 2], ['Gibtsnicht', false, 0]]);
      eq('Programm: ein Abruf je Sender und die Liste', [count(), t.error], [3, '']);
      eq('Programm: Daten von free-epg.de über GitHub, nicht von epg.pw', [t.channels[0].shows[1][2], t.channels[1].shows[1][2]], ['Abend daserste', 'Abend zdfneo']);
      D.reset();
      count();
      Object.keys(localStorage).filter(k => k.startsWith('cache.d.tv.')).forEach(k => localStorage.removeItem(k));
      tvFile = 'missing';
      t = await D.api('tv', { channels: 'Das Erste' });
      eq('Datei fehlt: Reserve epg.pw', [t.channels[0].shows.length, t.error, calls.some(u => u.startsWith(QUELLEN.tv))], [2, '', true]);
      D.reset();
      count();
      Object.keys(localStorage).filter(k => k.startsWith('cache.d.tv.')).forEach(k => localStorage.removeItem(k));
      tvFile = 'stale';
      t = await D.api('tv', { channels: 'Das Erste' });
      eq('Datei zu alt: Reserve epg.pw', [t.channels[0].shows.length, calls.some(u => u.startsWith(QUELLEN.tv))], [2, true]);
      eq('Prüfung der Datei', [D.tvDatei(null, 0).length, D.tvDatei({ shows: [] }, 0).length, D.tvDatei({ stand: '2026-11-28T00:00:00Z', shows: [[1, 2, 'A', 'b'], [1, 2, ''], 'x'] }, Date.parse('2026-11-28T10:00:00Z')).length,
        D.tvDatei({ stand: '2026-11-28T00:00:00Z', shows: [[1, 2, 'A']] }, Date.parse('2026-11-30T00:00:00Z')).length], [0, 0, 1, 0]);
      tvFile = 'ok';
      Object.keys(localStorage).filter(k => k.startsWith('cache.d.tv.')).forEach(k => localStorage.removeItem(k));
      D.reset();
      count();
      t = await D.api('tv', { channels: 'Das Erste|zdf_neo' });
      count();
      await D.api('tv', { channels: 'Das Erste|zdf_neo' });
      eq('Programm gemerkt', count(), 0);
      eq('gemerkter Stand sofort', D.tvSaved(['Das Erste']).channels[0].shows.length, 2);
      clock += 4 * 3600000;
      broken = true;
      t = await D.api('tv', { channels: ['Das Erste', 'zdf_neo'] });
      eq('Programm bei Störung: alter Stand und Meldung', [t.channels[0].shows.length > 0, t.error, t.fetched < clock - 3600000], [true, 'Das Fernsehprogramm konnte nicht geladen werden.', true]);
      broken = false;
      D.retry();
      await D.api('tv', { channels: ['ZDF'] });
      eq('abgewählte Sender vergessen', Object.keys(localStorage).filter(k => k.startsWith('cache.d.tv.')).length, 1);
      eq('Senderliste', (await D.api('tv/channels')).pay.every(x => x.toLowerCase().startsWith('sky')), true);

      D.reset();
      count();
      clock = at('12:00');
      eq('ohne Schlüssel', await problem(() => D.api('quote', { symbol: 'ABC.DEX', range: '1m' })), 'Für die Kurse fehlt noch der Schlüssel.');
      eq('ohne Schlüssel kein Abruf', count(), 0);
      D.setKey('PRUEFSCHLUESSEL1');
      let q = await D.api('quote', { symbol: 'ABC.DEX', range: '1m' });
      eq('Kurs und Vortag', [q.data.price, q.data.previousClose, q.data.currency, q.data.points.length], [101, 100, 'EUR', 3]);
      eq('Schlüssel geht nur an die Kursquelle', calls.every(u => u.startsWith(QUELLEN.kurse) === u.includes('PRUEFSCHLUESSEL1')), true);
      count();
      clock = Date.parse('2026-11-30T11:00:00+01:00');
      await D.api('quote', { symbol: 'ABC.DEX', range: '3m' });
      eq('Wochenende und Montagvormittag: kein neuer Abruf', count(), 0);
      clock = Date.parse('2026-11-30T23:30:00+01:00');
      await D.api('quote', { symbol: 'ABC.DEX', range: '1m' });
      clock += 3600000;
      await D.api('quote', { symbol: 'ABC.DEX', range: '1m' });
      eq('neuer Handelstag: ein Abruf, dann Ruhe', count(), 1);
      q = await D.api('quote', { symbol: 'ABC.DEX', range: 'max' });
      eq('lange Zeiträume aus Wochenkursen', [q.data.points.map(p => p[1]), q.data.price, count()], [[50, 99, 101], 101, 1]);
      let c = await D.api('close', { symbol: 'ABC.DEX', date: '2026-11-26' });
      eq('Kaufkurs aus Tageskursen', [c.data.price, c.data.weekly], [100, false]);
      c = await D.api('close', { symbol: 'ABC.DEX', date: '2019-12-30' });
      eq('alter Kaufkurs aus Wochenkursen', [c.data.price, c.data.weekly, count()], [50, true, 0]);
      count();
      let i = await D.api('search', { q: 'ie00 b4l5 y983' });
      eq('ISIN-Suche', [i.data[0].symbol, i.data.length], ['EUNL.DEX', 5]);
      eq('ISIN geht an Twelve Data, ohne Schlüssel', [calls.length, calls[0].startsWith(QUELLEN.isin), /apikey|PRUEF/.test(calls[0])], [1, true, false]);
      count();
      await D.api('search', { q: 'IE00B4L5Y983' });
      eq('ISIN gemerkt', count(), 0);
      eq('unbekannte ISIN', (await D.api('search', { q: 'DE0007164600' })).data, []);
      eq('falsche ISIN ohne Abruf', (count(), [await problem(() => D.api('search', { q: 'IE00B4L5Y984' })), count()]), ['Diese ISIN stimmt nicht. Bitte auf Tippfehler prüfen.', 0]);
      quoteNote = day;
      eq('Tageslimit gemeldet', (await problem(() => D.api('quote', { symbol: 'NEU.DEX', range: '1m' }))).startsWith('Das Tageslimit'), true);
      count();
      eq('danach Pause ohne Abruf', [(await problem(() => D.api('search', { q: 'welt' }))).startsWith('Das Tageslimit'), count()], [true, 0]);
      eq('ISIN-Suche geht trotz Pause', [(await D.api('search', { q: 'IE00B3RBWM25' })).data.length, count()], [0, 1]);
      clock += 2 * 3600000;
      quoteNote = null;
      D.retry();
      eq('nach der Pause wieder', (await D.api('quote', { symbol: 'NEU.DEX', range: '1m' })).data.price, 101);
    } finally {
      Object.assign(D, real);
      D.reset();
      own().forEach(k => localStorage.removeItem(k));
      keep.forEach((v, k) => localStorage.setItem(k, v));
    }
  }

  const report = () => {
    document.getElementById('out').textContent = (failed.length ? failed.length + ' FEHLER von ' + count + '\n' + failed.join('\n') : 'Alle ' + count + ' Prüfungen bestanden');
  };
  online().then(report, e => {
    failed.push('Abbruch: ' + (e && e.stack || e));
    report();
  });
})();
