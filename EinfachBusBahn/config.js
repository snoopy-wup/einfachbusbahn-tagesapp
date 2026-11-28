/* Einstellungen zur Fahrplanauskunft (VRR, "Nutzungsvereinbarung API" 1.0 vom 16.04.2018). Nur hier ändern. */
'use strict';
window.VrrConfig = {
  // Server der Fahrplanauskunft. Nach der Zusage des VRR hier den zugewiesenen Server eintragen.
  server: 'https://efa.vrr.de/standard/',
  // Ziel des Quellen-Links (§ 4.3). Nach der Zusage die Seite eintragen, die der VRR benennt.
  quelle: 'https://www.vrr.de',
  // false: Auskunft abschalten und die gespeicherten Fahrplandaten auf dem Gerät löschen (§§ 6.2 und 7.3)
  aktiv: true,
  // Höchstzahl der Anfragen je Gerät (§ 6.2)
  proMinute: 30,
  proStunde: 600
};
