/* Start-Seite für die Angehörigen (iPhone): Sie liegt im Netz und geht immer auf, auch wenn Tailscale aus ist. Sie prüft, ob das
   Handy erreichbar ist, und leitet dann zur Seite des Handys weiter. Sonst sagt sie, was fehlt, statt "Safari kann die Seite nicht öffnen".
   Adresse und Schlüssel des Handys stehen nur im Teil hinter dem # der Adresse (geht nie an einen Server) und werden auf dem iPhone gemerkt. */
'use strict';
const $ = id => document.getElementById(id);
// Nur Tailscale-Adressen (100.x, Name.ts.net) und gewöhnliche Adressen im Format Zahl.Zahl.Zahl.Zahl:Anschluss: keine fremden Weiterleitungen
const HOST = /^((\d{1,3}\.){3}\d{1,3}|[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net)(:\d{2,5})?$/i;

const params = new URLSearchParams(location.hash.slice(1));
let host = (params.get('a') || '').trim(), key = params.get('k') || '';
const setup = params.get('setup') === '1';
try {
  if (host && key) localStorage.setItem('nahStart', JSON.stringify({ a: host, k: key }));
  else { const s = JSON.parse(localStorage.getItem('nahStart') || 'null'); if (s) { host = s.a; key = s.k; } }
} catch (e) { /* ohne Speicher: nur die Adresse zählt */ }
// Zum Home-Bildschirm wird die Adresse gemerkt, wie sie jetzt dasteht: ohne "setup"
if (setup && host && key) history.replaceState(null, '', location.pathname + '#a=' + encodeURIComponent(host) + '&k=' + encodeURIComponent(key));

let attempt = 0, timer = 0;

function show(kind, title, lines, ordered) {
  const s = $('state');
  s.className = 'box ' + kind;
  s.replaceChildren();
  const h = document.createElement('h2'); h.textContent = title; s.append(h);
  if (lines && lines.length) {
    const list = document.createElement(ordered ? 'ol' : 'div');
    for (const t of lines) { const e = document.createElement(ordered ? 'li' : 'p'); e.textContent = t; list.append(e); }
    s.append(list);
  }
}

if (!HOST.test(host) || !key) {
  show('', 'Adresse des Handys fehlt', ['Diese Seite braucht die Adresse und den Schlüssel des Handys.',
    'Bitte am Handy unter „Mehr“ → „Familie“ den Code „Start-Seite“ scannen oder die Seite des Handys öffnen und dort den Hinweis „Als App speichern“ befolgen.']);
} else if (setup) {
  show('info', 'Als App speichern', ['Unten auf „Teilen“ tippen, dann „Zum Home-Bildschirm“. Danach reicht ein Tipp auf das Symbol: Es prüft jedes Mal, ob das Handy erreichbar ist, und sagt, wenn Tailscale aus ist.']);
  const b = $('again'); b.style.display = 'block'; b.textContent = 'Jetzt verbinden'; b.onclick = () => connect();
} else {
  connect();
}

async function reachable() {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try {
    // Nur die Frage "antwortet das Handy?": ohne Auswertung der Antwort (no-cors), daher auch ohne Zustimmung des Handys möglich
    await fetch('https://' + host + '/icon.png', { mode: 'no-cors', cache: 'no-store', signal: ctl.signal });
    return true;
  } catch (e) { return false; }
  finally { clearTimeout(t); }
}

async function connect() {
  clearTimeout(timer);
  attempt++;
  $('again').style.display = 'none';
  show('info', 'Verbinde mit dem Handy …', attempt > 1 ? ['Versuch ' + attempt] : []);
  if (navigator.onLine === false) return failed(true);
  if (await reachable()) {
    show('ok', 'Verbunden', ['Die Seite des Handys öffnet sich …']);
    location.replace('https://' + host + '/#k=' + encodeURIComponent(key));
    return;
  }
  failed(false);
}

function failed(noInternet) {
  show('', noInternet ? 'Kein Internet am iPhone' : 'Keine Verbindung zum Handy', noInternet
    ? ['WLAN oder Mobilfunk einschalten.']
    : ['Meist ist Tailscale am iPhone aus: die Tailscale-App öffnen und oben einschalten.',
      'Läuft Tailscale: am Handy „Familie“ einschalten und prüfen, ob das Handy Strom und Netz hat.',
      'Geht es trotzdem nicht: Das Zertifikat muss auf dem iPhone installiert und vertraut sein (Anleitung B3).'], true);
  const b = $('again'); b.style.display = 'block'; b.textContent = 'Noch einmal versuchen'; b.onclick = () => connect();
  // Von selbst weiterprobieren: Wer Tailscale einschaltet und zurückkommt, muss nichts tippen
  timer = setTimeout(connect, 6000);
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && !setup && HOST.test(host)) connect(); });
$('foot').textContent = 'Handy: ' + (HOST.test(host) ? host : '–') + ' · die Prüfung läuft nur zwischen diesem iPhone und dem Handy.';

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
