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

  document.getElementById('out').textContent = (failed.length ? failed.length + ' FEHLER von ' + count + '\n' + failed.join('\n') : 'Alle ' + count + ' Prüfungen bestanden');
})();
