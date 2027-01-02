/**
 * Knobel-App – Schützenverein Concordia Husen-Nettelstedt e.V. – Server (Google Apps Script)
 * Daten: Google-Tabelle „Knobel-App – Daten“ (wird automatisch angelegt).
 *
 * Einmalig: 1. oben „einrichten“ auswählen und auf Ausführen klicken, Zugriff erlauben.
 *              Unten im Protokoll steht der Einrichtungs-Code.
 *           2. Bereitstellen → Neue Bereitstellung → Web-App
 *              Ausführen als: Ich  |  Zugriff: Jeder
 */
// KNOBELN: Anzahl der Würfel einstellbar (üblich: 3). 1 zählt 100, 6 zählt 60, 2 bis 5 zählen ihre Augen.
//   Jede Runde beginnt der nächste Spieler. Eine Gesamtrunde ist vorbei, wenn jeder einmal begonnen hat.
//   Gesamt = Summe aller Runden.
// KNIFFEL: wie die Vorlage "Knobelliste8.xlsx".
//   Gesamt = Summe aller Zahlen in den 15 Feldern; "X" (gestrichen) und leer zählen nicht.
// Für beide gilt die Auswertung der Excel-Vorlage:
// Platz    = 1 + Anzahl der Teilnehmer mit mehr Punkten (1, 1, 3, 4 …).
// Reihenfolge bei Gleichstand = wie SortKey in Excel: höhere Nr. steht oben.
const FELDER = [
  ['einser', 'Einser'], ['zweier', 'Zweier'], ['dreier', 'Dreier'],
  ['vierer', 'Vierer'], ['fuenfer', 'Fünfer'], ['sechser', 'Sechser'],
  ['dreierpasch', 'Dreierpasch'], ['viererpasch', 'Viererpasch'], ['fullhouse', 'Full House'],
  ['kleinestrasse', 'Kleine Straße'], ['grossestrasse', 'Große Straße'],
  ['kniffel', 'Kniffel'], ['chance', 'Chance'], ['bonus', 'Bonus'], ['zusatz', 'Zusatz'],
].map(([id, name]) => ({ id, name }));

const PUNKTE = { 1: 100, 2: 2, 3: 3, 4: 4, 5: 5, 6: 60 };
// "161" (Würfel) -> 260; eine Zahl ist die direkt eingetragene Gesamtzahl des Wurfs
const wurf = (w) => (typeof w === 'number' ? w : [...w].reduce((s, z) => s + PUNKTE[z], 0));

// Stand der Runden: wie viele es gibt, welche als nächste offen ist und wer sie beginnt.
function runden(teilnehmer, durchgaenge) {
  const l = [...teilnehmer].sort((a, b) => a.nr - b.nr);
  let hoechste = 0;
  for (const t of l) for (const k of Object.keys(t.werte)) hoechste = Math.max(hoechste, Number(k.slice(1)));
  const anzahl = l.length ? Math.max(l.length * durchgaenge, hoechste) : 0;
  let r = 1;
  while (r <= anzahl && l.every((t) => t.werte['r' + r])) r++;
  // Zuletzt vollständig gespielte Runde und wer darin die meisten Punkte hatte
  let sieger = null;
  for (let k = hoechste; k > 0 && !sieger; k--) {
    if (!l.every((t) => t.werte['r' + k])) continue;
    const p = l.map((t) => wurf(t.werte['r' + k])), max = Math.max(...p);
    sieger = { runde: k, punkte: max, namen: l.filter((t, i) => p[i] === max).map((t) => t.name) };
  }
  return { anzahl, offen: r <= anzahl ? r : null, beginnt: r <= anzahl ? l[(r - 1) % l.length].name : null, sieger };
}

function gesamt(werte, art) {
  if (art === 'knobeln') return Object.values(werte).reduce((s, w) => s + wurf(w), 0);
  let s = 0;
  for (const f of FELDER) if (typeof werte[f.id] === 'number') s += werte[f.id];
  return s;
}

function rangliste(teilnehmer, art) {
  const l = teilnehmer.map((t) => ({ ...t, gesamt: gesamt(t.werte, art) }));
  l.sort((a, b) => b.gesamt - a.gesamt || b.nr - a.nr);
  for (const t of l) t.platz = 1 + l.filter((x) => x.gesamt > t.gesamt).length;
  return l;
}

/* ================= Tabelle ================= */
const BLATT = {
  veranstaltung: ['Veranstaltungen', ['ID', 'Name', 'Datum', 'Aktiv', 'Spiel', 'Gesamtrunden', 'Beendet', 'Verborgen', 'Automatik']],
  teilnehmer: ['Teilnehmer', ['ID', 'Veranstaltung', 'Nr', 'Name', 'Gesamt', 'Ergebnisse']],
  benutzer: ['Benutzer', ['ID', 'Name', 'Salz', 'Passwort']],
  sicherung: ['Sicherungen', ['ID', 'Zeit', 'Grund', 'Veranstaltung', 'Daten']],
  logo: ['Logo', ['Teile']],
  umlage: ['Umlage', ['ID', 'Zeit', 'Text', 'Menge', 'Cent', 'Schluessel', 'Abgeschlossen', 'Ohne Umlage (Cent)']],
  abrechnung: ['Abrechnungen', ['ID', 'Datum', 'Name', 'Daten']],
};
const STUECK = 45000; // eine Zelle fasst höchstens 50.000 Zeichen
const props_ = () => PropertiesService.getScriptProperties();
let _ss = null;
function ss_() { return _ss || (_ss = SpreadsheetApp.openById(props_().getProperty('SS_ID'))); }
function blatt_(k) { return ss_().getSheetByName(BLATT[k][0]); }

function einrichten() {
  mitSperre_(vorbereiten_);
  Logger.log('Fertig. Einrichtungs-Code: ' + props_().getProperty('CODE'));
}
function vorbereiten_() {
  const p = props_();
  if (p.getProperty('SCHEMA') === '1') return;
  const ss = SpreadsheetApp.create('Knobel-App – Daten'), erstes = ss.getSheets()[0];
  Object.keys(BLATT).forEach((k) => blattAnlegen_(ss, k));
  ss.deleteSheet(erstes);
  p.setProperties({ SS_ID: ss.getId(), GEHEIM: Utilities.getUuid() + Utilities.getUuid(), CODE: String(100000 + parseInt(Utilities.getUuid().slice(0, 8), 16) % 900000), ZAEHLER: '0', SCHEMA: '1' });
}
function blattAnlegen_(ss, k) {
  const [name, kopf] = BLATT[k], sh = ss.insertSheet(name);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@'); // alles als Text
  sh.getRange(1, 1, 1, kopf.length).setValues([kopf]).setFontWeight('bold');
  sh.setFrozenRows(1);
}
function mitSperre_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw fehler_(503, 'Gerade sehr viel los. Bitte noch einmal versuchen.');
  try { const r = fn(); if (_ss) SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}
function zeilen_(k) { return blatt_(k).getDataRange().getValues().slice(1).map((z, i) => ({ zeile: i + 2, z })).filter((x) => String(x.z[0]) !== ''); }
function anhaengen_(k, z) {
  const sh = blatt_(k), n = sh.getLastRow() + 1;
  if (n > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
  if (z.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), z.length - sh.getMaxColumns());
  sh.getRange(n, 1, 1, z.length).setNumberFormat('@').setValues([z.map(String)]);
}
function setzen_(k, zeile, spalte, werte) { blatt_(k).getRange(zeile, spalte, 1, werte.length).setNumberFormat('@').setValues([werte.map(String)]); }
function neueId_() { const n = Number(props_().getProperty('ZAEHLER')) + 1; props_().setProperty('ZAEHLER', String(n)); return n; }
const alsTag_ = (w) => (w instanceof Date ? Utilities.formatDate(w, 'Europe/Berlin', 'yyyy-MM-dd') : String(w));
const teilen_ = (s) => s.match(new RegExp('[\\s\\S]{1,' + STUECK + '}', 'g')) || [''];

const veranstaltungen_ = () => zeilen_('veranstaltung').map(({ zeile, z }) => ({ zeile, id: Number(z[0]), name: String(z[1]), datum: alsTag_(z[2]), aktiv: String(z[3]) === '1' ? 1 : 0, art: String(z[4]), durchgaenge: Number(z[5]), beendet: String(z[6]) === '1', verborgen: String(z[7]) === '1', automatik: automatikLesen_(z[8]) }));
const alleTn_ = () => zeilen_('teilnehmer').map(({ zeile, z }) => ({ zeile, vid: Number(z[1]), id: Number(z[0]), nr: Number(z[2]), name: String(z[3]), werte: JSON.parse(z[5] || '{}') }));
const tn_ = (vid) => alleTn_().filter((t) => t.vid === vid).sort((a, b) => a.nr - b.nr);
const aktive_ = () => veranstaltungen_().find((v) => v.aktiv) || null;
const benutzer_ = () => zeilen_('benutzer').map(({ zeile, z }) => ({ zeile, id: Number(z[0]), name: String(z[1]), salz: String(z[2]), hash: String(z[3]) }));

/* ================= Rangliste verbergen: von Hand oder automatisch =================
 * Spalte „Automatik“: leer = aus, sonst „Startzeit|Sekunden“ (0 Sekunden = App entscheidet selbst).
 * Es läuft kein Zeitgeber: Bei jeder Abfrage wird aus der Uhrzeit berechnet, was gerade gilt.
 *   Feste Zeit:        abwechselnd so lange sichtbar, so lange verborgen.
 *   App entscheidet:   - erste Runde des Spiels: sichtbar
 *                      - letzte Runde einer Gesamtrunde bis zur Entscheidung „weiterspielen“: verborgen
 *                      - dazwischen: alle 2 bis 3,5 Minuten kurz verborgen, bei knappem Stand länger
 */
function automatikLesen_(w) { const m = /^(\d+)\|(\d+)$/.exec(String(w || '')); return m ? { start: Number(m[1]), sekunden: Number(m[2]) } : null; }
function zufallsZahl_(a, i) { let h = Math.imul((a % 1000003) + i * 7919, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
function istVerborgen_(p, jetzt) {
  if (p.beendet || !p.anzahl) return false;
  const a = p.automatik;
  if (!a) return p.hand;
  let t = Math.max(0, (jetzt - a.start) / 1000);
  if (a.sekunden) return Math.floor(t / a.sekunden) % 2 === 1;
  if (p.anfang) return false;
  if (p.finale) return true;
  for (let i = 0; i < 2000; i++) {
    const dauer = 120 + 90 * zufallsZahl_(a.start, i);
    if (t < dauer) return t > dauer * (p.knapp ? 0.55 : 0.72);
    t -= dauer;
  }
  return false;
}
function lage_(v, l, ru) {
  const n = l.length, kn = v.art === 'knobeln' && n > 1;
  return { beendet: v.beendet, anzahl: n, hand: v.verborgen, automatik: v.automatik,
    anfang: kn ? ru.offen === 1 : !l.some((t) => t.gesamt > 0),
    finale: kn && (!ru.offen || ru.offen % n === 0),
    knapp: n > 1 && l[0].gesamt - l[1].gesamt <= 60 };
}
const wuerfel_ = () => Number(props_().getProperty('WUERFEL') || 3);
// Nach jeder Eingabe zeigt der Fernseher den Wurf: in der Zeile der Person oder als großes Feld
function wurfSekunden_() { return Number(props_().getProperty('WURFZEIT')) || 5; }
const wurfZeile_ = () => props_().getProperty('WURFZEILE') !== '0', wurfGross_ = () => props_().getProperty('WURFGROSS') === '1';
// Die letzten Eingaben liegen nur kurz im Zwischenspeicher, der Fernseher holt sie sich dort ab.
function wuerfe_() { const c = CacheService.getScriptCache().get('wuerfe'); return c ? JSON.parse(c) : []; }
function wuerfeMerken_(v, neu) {
  if (!neu.length || (!wurfZeile_() && !wurfGross_())) return;
  const alt = wuerfe_().filter((x) => x.v === v.id && !neu.some((y) => y.t === x.t && y.k === x.k));
  let id = alt.reduce((m, x) => Math.max(m, x.id), Date.now());
  const l = alt.concat(neu.filter((x) => x.w !== null).map((x) => Object.assign({ id: ++id, v: v.id }, x))).slice(-20);
  CacheService.getScriptCache().put('wuerfe', JSON.stringify(l), 90);
}
// Aussehen des Fernsehers: Figur beim letzten Platz (mann, maedchen oder aus), eigene Farben (leer = Vereinsgrün)
function aussehen_() {
  const m = /^(#[0-9a-f]{6})\|(#[0-9a-f]{6})\|(#[0-9a-f]{6})$/.exec(props_().getProperty('FARBEN') || '');
  return { figur: props_().getProperty('FIGUR') || 'mann', wurf: wurfSekunden_(), wurfZeile: wurfZeile_() && !wurfGross_(), wurfGross: wurfGross_(), farben: m ? { grund: m[1], zeile: m[2], schrift: m[3] } : null };
}
// Was der Fernseher zeigt: „Anzahl|wen“, Anzahl 0 = alle, wen = erste, erste+letzter oder letzte
const WEN = ['erste', 'erste+letzter', 'letzte'];
function anzeige_() { const t = String(props_().getProperty('ANZEIGE') || '0|erste').split('|'); return { anzahl: Number(t[0]) || 0, wen: WEN.indexOf(t[1]) >= 0 ? t[1] : 'erste' }; }
function auswahl_(l, z, beendet) {
  const n = z.anzahl;
  if (!n || n >= l.length) return l;
  if (z.wen === 'letzte' && !beendet) return l.slice(-n); // nach Spielende stehen immer die Sieger da
  const e = l.slice(0, n);
  return z.wen === 'erste+letzter' ? e.concat(Object.assign({ extra: l.length > n + 1 }, l[l.length - 1])) : e;
}
const springen_ = () => props_().getProperty('SPRINGEN') === '1'; // Würfel hüpfen auf dem Fernseher
function ansicht_(v) {
  const l = v ? tn_(v.id) : [], ru = v && v.art === 'knobeln' ? runden(l, v.durchgaenge) : null, rang = v ? rangliste(l, v.art) : [];
  const lage = v ? lage_(v, rang, ru) : null;
  return { felder: FELDER, wuerfel: wuerfel_(), springen: springen_(), anzeige: anzeige_(), aussehen: aussehen_(), veranstaltung: v && Object.assign({}, v, { verborgen: istVerborgen_(lage, Date.now()) }), runden: ru, lage,
    teilnehmer: rang.map((t) => ({ id: t.id, nr: t.nr, name: t.name, werte: t.werte, gesamt: t.gesamt, platz: t.platz })) };
}
// Beide Fassungen (sichtbar und verborgen) kommen in den Zwischenspeicher, welche gilt, entscheidet die Uhrzeit der Abfrage.
function paket_(a) {
  const v = a.veranstaltung, alle = a.teilnehmer.map((t) => ({ platz: t.platz, nr: t.nr, name: t.name, gesamt: t.gesamt })), u = alle[alle.length - 1];
  return { lage: a.lage, fest: { veranstaltung: v && { name: v.name, datum: v.datum, beendet: v.beendet }, anzahl: alle.length, letzterPlatz: u && u.gesamt < alle[0].gesamt ? u.platz : 0,
    sieger: v && v.beendet && u ? { namen: alle.filter((t) => t.platz === 1).map((t) => t.name), punkte: alle[0].gesamt } : null, springen: a.springen, aussehen: a.aussehen,
    wuerfel: a.wuerfel, wuerfe: v && !v.beendet ? wuerfe_().filter((x) => x.v === v.id).map((x) => ({ id: x.id, nr: x.nr, name: x.name, w: x.w, punkte: x.p, gesamt: (alle.find((t) => t.nr === x.nr) || {}).gesamt })) : [], logo: Number(props_().getProperty('LOGO') || 0),
    runden: a.runden && a.runden.anzahl ? { anzahl: a.runden.anzahl, offen: a.runden.offen } : null },
  // Verborgen: nur die Namen der besten fünf, alphabetisch und ohne Punkte – niemand kann den Stand ablesen
  kandidaten: a.teilnehmer.slice(0, 5).map((t) => t.name).sort((x, y) => x.localeCompare(y)),
  liste: auswahl_(alle, a.anzeige, !!(v && v.beendet)) };
}
function oeffentlich_(p) {
  const zu = !!p.lage && istVerborgen_(p.lage, Date.now());
  const d = Object.assign({ verborgen: zu, kandidaten: zu ? p.kandidaten : [], liste: zu ? [] : p.liste }, p.fest);
  // Verborgen: Der einzelne Wurf darf erscheinen, die Gesamtzahl nicht
  if (zu) d.wuerfe = d.wuerfe.map((x) => ({ id: x.id, nr: x.nr, name: x.name, w: x.w, punkte: x.punkte }));
  // Umlagestand: nur kurz öffentlich, nachdem in der Verwaltung auf „Auf dem Fernseher zeigen“ getippt wurde
  const u = CacheService.getScriptCache().get('umlage');
  d.umlage = u ? JSON.parse(u) : null;
  const o = umlageOben_(); d.umlageOben = o.stand; d.umlageEnde = o.ende;
  return d;
}

/* ================= Umlage: eigene Kasse, unabhängig von den Veranstaltungen. Beträge in Cent, + eingesammelt, - verkauft ================= */
// Spalte „Abgeschlossen“: leer = laufende Umlage, U = frühere Umlage, noch nicht abgerechnet, A = abgerechnet, X = bei der Abrechnung nicht mitgezählt, 1 = rückgängig gemacht
function umlageZeilen_(auchFruehere) {
  if (!blatt_('umlage')) return [];
  return zeilen_('umlage').filter((x) => String(x.z[6]) === '' || (auchFruehere && String(x.z[6]) === 'U')).map(({ zeile, z }) => ({ zeile, frueher: String(z[6]) === 'U', id: Number(z[0]), zeit: String(z[1]), text: String(z[2]), menge: Number(z[3]), cent: Number(z[4]), s: String(z[5]), wert: Number(z[7]) || 0 }));
}
// Endabrechnung der laufenden Umlage; mit o.frueher auch die davor beendeten, noch nicht abgerechneten Umlagen
// o: Einkaufspreise je Artikel (ek) und von Hand eingetragener Umsatz/Einkauf, wenn ohne Knöpfe verkauft wurde
function abrechnung_(o) {
  o = o || {};
  const l = umlageZeilen_(!!o.frueher), preise = JSON.parse(props_().getProperty('UMLAGE_ARTIKEL') || '[]'), je = {};
  const ein = l.reduce((s, x) => s + (x.cent > 0 && x.menge > 0 ? x.cent : 0), 0), ohne = l.reduce((s, x) => s + x.wert, 0), rest = l.reduce((s, x) => s + (x.frueher ? 0 : x.cent), 0), restAlt = l.reduce((s, x) => s + (x.frueher ? x.cent : 0), 0);
  l.forEach((x) => { if (x.cent > 0 && x.menge > 0) return; const a = je[x.text] = je[x.text] || { name: x.text, menge: 0, verkauf: 0 }; a.menge += x.menge; a.verkauf += x.wert - x.cent; });
  const artikel = Object.keys(je).map((n) => { const p = preise.find((x) => x.name === n), vor = o.ek && Object.prototype.hasOwnProperty.call(o.ek, n), ek = vor ? o.ek[n] : p && Number.isFinite(p.ek) ? p.ek : null; return Object.assign(je[n], { ek, einkauf: ek === null ? 0 : Math.round(ek * je[n].menge) }); }).filter((a) => a.menge || a.verkauf);
  const hand = { umsatz: Number.isInteger(o.umsatz) ? o.umsatz : null, einkauf: Number.isInteger(o.einkauf) ? o.einkauf : null };
  const einkauf = hand.einkauf !== null ? hand.einkauf : artikel.reduce((s, a) => s + a.einkauf, 0);
  // Umsatz von Hand ersetzt die gezählten Einnahmen, damit nichts doppelt zählt
  const eingenommen = hand.umsatz !== null ? hand.umsatz : ein + ohne, uebrig = hand.umsatz !== null ? 0 : Math.max(0, rest) + Math.max(0, restAlt);
  // Was noch in der Umlage steckt, ist nicht verdient
  return { von: l.length ? l[0].zeit : '', bis: l.length ? l[l.length - 1].zeit : '', ein, ohne, eingenommen, rest, restAlt, einkauf, verdient: eingenommen - uebrig - einkauf, artikel, hand, leer: !l.length };
}
function abrechnungen_() { return blatt_('abrechnung') ? zeilen_('abrechnung').map(({ zeile, z }) => ({ zeile, id: Number(z[0]), datum: alsTag_(z[1]), name: String(z[2]), daten: JSON.parse(z[3]) })) : []; }
const archivListe_ = () => abrechnungen_().reverse().map((x) => ({ id: x.id, datum: x.datum, name: x.name, daten: x.daten }));
function umlage_() {
  const l = umlageZeilen_(), summe = (f) => l.filter(f).reduce((s, x) => s + x.cent, 0);
  // Cent 0 = Artikel, der nicht aus der Umlage bezahlt wird; was er gekostet hat, steht in „wert“.
  // Menge unter 0 = Verkauf zurückgenommen, das zählt nicht als eingesammelt
  const verkauft = {}; l.forEach((x) => { if (x.cent <= 0 || x.menge < 0) verkauft[x.text] = (verkauft[x.text] || 0) + x.menge; });
  return { rest: summe(() => true), ohne: l.reduce((s, x) => s + x.wert, 0), ein: summe((x) => x.cent > 0 && x.menge > 0), verkauft, zaehler: zaehler_(verkauft), oben: props_().getProperty('UMLAGE_OBEN') === '1', spruch: props_().getProperty('UMLAGE_SPRUCH') === '1', grenze: Number(props_().getProperty('UMLAGE_GRENZE')) || 2000, artikel: JSON.parse(props_().getProperty('UMLAGE_ARTIKEL') || '[]'),
    buchungen: l.slice(-50).reverse().map((x) => ({ id: x.id, zeit: x.zeit, text: x.text, menge: x.menge, cent: x.cent, s: x.s, wert: x.wert })) };
}
// Was der Fernseher von der Umlage wissen darf: Stand (nur wenn eingeschaltet) und ob sie knapp oder leer ist (nur mit Sprüchen)
function umlageObenMerken_(u) {
  const ende = !u.spruch || !u.ein ? '' : u.rest <= 0 ? 'leer' : u.rest <= u.grenze ? 'knapp' : '';
  const o = { stand: u.oben ? u.rest : null, ende };
  CacheService.getScriptCache().put('uoben2', JSON.stringify(o), 300); return o;
}
function umlageOben_() { const c = CacheService.getScriptCache().get('uoben2'); return c ? JSON.parse(c) : umlageObenMerken_(umlage_()); }
// Zähler je Artikel (Bier-Zähler): läuft über mehrere Umlagen weiter, bis er zurückgesetzt wird
function zaehler_(anfang) { const p = props_().getProperty('UMLAGE_ZAEHLER'); return p === null ? anfang || umlage_().zaehler : JSON.parse(p); }
function zaehlen_(l, richtung) {
  const z = zaehler_();
  l.forEach((x) => { if (x.cent <= 0 || x.menge < 0) z[x.text] = Math.max(0, (z[x.text] || 0) + richtung * x.menge); });
  props_().setProperty('UMLAGE_ZAEHLER', JSON.stringify(z));
}
function umlageNeu_() { const u = umlage_(); umlageObenMerken_(u); return u; }
// Einkaufspreis in Cent, auch mit Bruchteilen (13 € für 6 Stück = 216,67 Cent); gerundet wird erst die Summe
const okPreis_ = (c) => c === null || c === undefined || (Number.isFinite(c) && c >= 0 && c <= 10000000);
const centOk_ = (c) => Number.isInteger(c) && c !== 0 && Math.abs(c) <= 10000000;

// Die Fernseher fragen oft nach – deshalb kommt die Antwort aus dem schnellen Zwischenspeicher.
function merken_(p) { const t = JSON.stringify(p); if (t.length < 30000) CacheService.getScriptCache().put('rang7', t, 60); else CacheService.getScriptCache().remove('rang7'); return p; }
function neuerStand_() { SpreadsheetApp.flush(); CacheService.getScriptCache().put('schreibzeit', Date.now() + '-' + Math.random(), 300); const a = ansicht_(aktive_()); merken_(paket_(a)); return { stand: a }; }

/* ================= Sicherungen ================= */
function sichern_(v, grund) {
  const d = { name: v.name, datum: v.datum, art: v.art, durchgaenge: v.durchgaenge, teilnehmer: tn_(v.id).map((t) => ({ nr: t.nr, name: t.name, werte: t.werte })) };
  if (!d.teilnehmer.length) return;
  anhaengen_('sicherung', [neueId_(), Utilities.formatDate(new Date(), 'Europe/Berlin', 'dd.MM.yyyy HH:mm'), grund, v.name].concat(teilen_(JSON.stringify(d))));
  const alt = zeilen_('sicherung').length - 40;
  if (alt > 0) blatt_('sicherung').deleteRows(2, alt);
}

/* ================= Anmeldung ================= */
function fehler_(status, text) { const e = new Error(text); e.status = status; return e; }
const hex_ = (b) => b.map((x) => ('0' + (x & 255).toString(16)).slice(-2)).join('');
function hash_(pw, salz) {
  let b = Utilities.computeHmacSha256Signature(salz + pw, props_().getProperty('GEHEIM'), Utilities.Charset.UTF_8);
  for (let i = 0; i < 300; i++) b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b);
  return hex_(b);
}
const unterschrift_ = (t) => hex_(Utilities.computeHmacSha256Signature(t, props_().getProperty('GEHEIM'), Utilities.Charset.UTF_8));
function token_(u) { const t = u.id + '.' + (Date.now() + 180 * 864e5) + '.' + u.hash.slice(0, 12); return t + '.' + unterschrift_(t); }
function wer_(token) {
  const m = /^((\d+)\.(\d+)\.([0-9a-f]{12}))\.([0-9a-f]{64})$/.exec(String(token || ''));
  if (!m || Number(m[3]) < Date.now() || unterschrift_(m[1]) !== m[5]) return null;
  return benutzer_().find((u) => u.id === Number(m[2]) && u.hash.slice(0, 12) === m[4]) || null;
}
function versuch_(schluessel, fn, text, status) {
  const c = CacheService.getScriptCache(), k = 'fehl_' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, schluessel, Utilities.Charset.UTF_8)), n = Number(c.get(k) || 0);
  if (n >= 5) throw fehler_(429, 'Zu viele Fehlversuche. Bitte 15 Minuten warten.');
  if (!fn()) { c.put(k, String(n + 1), 900); throw fehler_(status, text); }
  c.remove(k);
}
function neuerBenutzer_(name, pw) { const salz = Utilities.getUuid(), u = { id: neueId_(), name, hash: hash_(pw, salz) }; anhaengen_('benutzer', [u.id, name, salz, u.hash]); return u; }

/* ================= Eingaben prüfen ================= */
function text_(w, feld, max) {
  const s = typeof w === 'string' ? w.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[=+'@\-\s]+/, '') : '';
  if (!s) throw fehler_(400, feld + ' fehlt.');
  if (s.length > max) throw fehler_(400, feld + ' ist zu lang (höchstens ' + max + ' Zeichen).');
  return s;
}
function datum_(w) {
  if (typeof w !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(w) || isNaN(Date.parse(w)) || new Date(w).toISOString().slice(0, 10) !== w) throw fehler_(400, 'Bitte ein gültiges Datum wählen.');
  return w;
}
function passwort_(w) {
  if (typeof w !== 'string' || w.length < 4) throw fehler_(400, 'Das Passwort braucht mindestens 4 Zeichen.');
  if (w.length > 200) throw fehler_(400, 'Das Passwort ist zu lang.');
  return w;
}
function spielart_(b) {
  const art = b.art === undefined ? 'knobeln' : b.art, d = b.durchgaenge === undefined ? 2 : b.durchgaenge;
  if (art !== 'knobeln' && art !== 'kniffel') throw fehler_(400, 'Bitte das Spiel auswählen.');
  if (!Number.isInteger(d) || d < 1 || d > 99) throw fehler_(400, 'Gesamtrunden: Bitte 1 bis 99 eingeben.');
  return [art, d];
}
function werteNeu_(alt, neu, v, l) {
  if (!neu || typeof neu !== 'object' || Array.isArray(neu)) throw fehler_(400, 'Ungültige Ergebnisse.');
  const w = Object.assign({}, alt), kn = v.art === 'knobeln', anzahl = kn ? runden(l, v.durchgaenge).anzahl : 0;
  Object.entries(neu).forEach(([k, x]) => {
    const f = kn ? null : FELDER.find((y) => y.id === k);
    if (kn ? !/^r[1-9]\d{0,4}$/.test(k) || Number(k.slice(1)) > anzahl : !f) throw fehler_(400, kn ? 'Diese Runde gibt es nicht.' : 'Unbekanntes Feld.');
    if (x === null) delete w[k];
    else if (kn ? (typeof x === 'string' && /^[1-6]{1,10}$/.test(x)) || (Number.isInteger(x) && x >= 1 && x <= 1000) : x === 'X' || (Number.isInteger(x) && x >= 0 && x <= 999)) w[k] = x;
    else throw fehler_(400, kn ? 'Bitte Würfel (1 bis 6) oder eine Gesamtzahl von 1 bis 1000 eingeben.' : f.name + ': Bitte eine ganze Zahl von 0 bis 999 oder X.');
  });
  return w;
}
function nameFrei_(l, name, ausser) {
  if (l.some((t) => t.id !== ausser && t.name.toLowerCase() === name.toLowerCase())) throw fehler_(409, '„' + name + '“ gibt es schon. Bitte den Namen ergänzen, z. B. „' + name + ' jun.“');
}
function nichtBeendet_(v) { if (v.beendet) throw fehler_(409, 'Das Spiel ist schon beendet. Zum Ändern zuerst „Weiterspielen“ antippen.'); }
function beenden_(v, ja) { setzen_('veranstaltung', 1, 7, ['Beendet', 'Verborgen']); setzen_('veranstaltung', v.zeile, 7, [ja ? 1 : 0, 0]); }
function mussAktiv_() { const v = aktive_(); if (!v) throw fehler_(409, 'Es läuft keine Veranstaltung. Bitte zuerst eine starten.'); return v; }
function finde_(l, id, text) { const x = l.find((y) => y.id === Number(id)); if (!x) throw fehler_(404, text); return x; }
const holeV_ = (id) => finde_(veranstaltungen_(), id, 'Diese Veranstaltung gibt es nicht.');
const holeT_ = (l, id) => finde_(l, id, 'Dieser Teilnehmer ist nicht mehr in der laufenden Veranstaltung.');
function aktivSetzen_(id) { veranstaltungen_().forEach((v) => { const a = v.id === id ? 1 : 0; if (v.aktiv !== a) setzen_('veranstaltung', v.zeile, 4, [a]); }); }
// Löscht Teilnehmer-Zeilen von unten nach oben, zusammenhängende auf einmal
function tnZeilenLoeschen_(l) {
  const z = l.map((t) => t.zeile).sort((a, b) => b - a), sh = blatt_('teilnehmer');
  sh.insertRowsAfter(sh.getMaxRows(), 1);
  for (let i = 0; i < z.length;) { let n = 1; while (z[i + n] === z[i] - n) n++; sh.deleteRows(z[i] - n + 1, n); i += n; }
}

/* ================= Schnittstelle: [Methode, Muster, geschützt, Funktion] ================= */
const WEGE = [
  ['GET', /^rangliste$/, false, () => {
    const lager = CacheService.getScriptCache(), c = lager.get('rang7');
    if (c) return oeffentlich_(JSON.parse(c));
    // Kam während des Rechnens eine Eingabe dazu, darf der ältere Stand den neuen nicht überschreiben
    const vorher = lager.get('schreibzeit'), p = paket_(ansicht_(aktive_()));
    return oeffentlich_(lager.get('schreibzeit') === vorher ? merken_(p) : p);
  }],
  ['GET', /^logo$/, false, () => ({ bild: (zeilen_('logo')[0] || { z: [] }).z.join('') })],
  ['GET', /^status$/, false, ({ ich }) => ({ eingerichtet: benutzer_().length > 0, codeNoetig: true, benutzer: ich && ich.name })],
  ['POST', /^einrichten$/, false, ({ b }) => {
    if (benutzer_().length) throw fehler_(409, 'Die App ist bereits eingerichtet.');
    versuch_('code', () => String(b.code || '').trim() === props_().getProperty('CODE'), 'Der Einrichtungs-Code stimmt nicht.', 403);
    return { token: token_(neuerBenutzer_(text_(b.name, 'Benutzername', 40), passwort_(b.passwort))) };
  }],
  ['POST', /^anmelden$/, false, ({ b }) => {
    const name = String(b.name || '').trim().slice(0, 40).toLowerCase(), u = benutzer_().find((x) => x.name.toLowerCase() === name);
    versuch_('login|' + name, () => hash_(String(b.passwort || '').slice(0, 200), u ? u.salz : 'x') === (u && u.hash), 'Benutzername oder Passwort stimmt nicht.', 401);
    return { token: token_(u) };
  }],
  ['GET', /^stand$/, true, () => ansicht_(aktive_())],

  ['POST', /^teilnehmer$/, true, ({ b }) => {
    const v = mussAktiv_(), l = tn_(v.id), name = text_(b.name, 'Name', 40);
    nichtBeendet_(v); nameFrei_(l, name);
    const id = neueId_(), nr = l.reduce((m, t) => Math.max(m, t.nr), 0) + 1;
    anhaengen_('teilnehmer', [id, v.id, nr, name, 0, '{}']);
    return Object.assign(neuerStand_(), { id, nr });
  }],
  // Sammel-Eingabe: mehrere neue Namen und Ergebnisse auf einmal (die Verwaltung sendet im Hintergrund)
  ['POST', /^eintragen$/, true, ({ b }) => {
    const v = holeV_(b.v), fehler = [], l = tn_(v.id), neu = [];
    nichtBeendet_(v);
    (Array.isArray(b.namen) ? b.namen : []).forEach((n) => {
      try {
        const name = text_(n, 'Name', 40);
        if (b.nochmal && l.some((t) => t.name.toLowerCase() === name.toLowerCase())) return; // kam beim ersten Versuch schon an
        nameFrei_(l, name);
        const t = { id: neueId_(), nr: l.reduce((m, x) => Math.max(m, x.nr), 0) + 1, name, werte: {} };
        anhaengen_('teilnehmer', [t.id, v.id, t.nr, name, 0, '{}']); l.push(t);
      } catch (e) { if (!e.status) throw e; fehler.push(e.message); }
    });
    (Array.isArray(b.ergebnisse) ? b.ergebnisse : []).forEach((x) => {
      try {
        const t = holeT_(l, x.id), vorher = t.werte; t.werte = werteNeu_(vorher, x.werte, v, l);
        Object.keys(x.werte).forEach((k) => {
          const w = t.werte[k] === undefined ? null : t.werte[k], p = w === null || w === 'X' ? 0 : v.art === 'knobeln' ? wurf(w) : w;
          if (w !== vorher[k]) neu.push({ t: t.id, k, nr: t.nr, name: t.name, w: p ? w : null, p });
        });
        setzen_('teilnehmer', t.zeile, 5, [gesamt(t.werte, v.art), JSON.stringify(t.werte)]);
      } catch (e) { if (!e.status) throw e; fehler.push(e.message); }
    });
    if (v.aktiv) wuerfeMerken_(v, neu);
    return Object.assign(neuerStand_(), { fehler });
  }],
  ['PUT', /^anzeige$/, true, ({ b }) => {
    if (!Number.isInteger(b.anzahl) || b.anzahl < 0 || b.anzahl > 200) throw fehler_(400, 'Bitte eine Zahl von 1 bis 200 eingeben.');
    if (WEN.indexOf(b.wen) < 0) throw fehler_(400, 'Bitte auswählen, wer angezeigt wird.');
    props_().setProperty('ANZEIGE', b.anzahl + '|' + b.wen); return neuerStand_();
  }],
  ['PUT', /^wurfzeit$/, true, ({ b }) => {
    if (!Number.isInteger(b.sekunden) || b.sekunden < 1 || b.sekunden > 60) throw fehler_(400, 'Bitte 1 bis 60 Sekunden eingeben.');
    props_().setProperty('WURFZEIT', String(b.sekunden)); return neuerStand_();
  }],
  ['POST', /^wurfprobe$/, true, () => {
    const v = mussAktiv_(); nichtBeendet_(v);
    if (!wurfZeile_() && !wurfGross_()) throw fehler_(400, 'Bitte zuerst eine der beiden Anzeigen einschalten.');
    wuerfeMerken_(v, [{ t: -1, k: 'probe', nr: -1, name: 'Testwurf', w: v.art === 'knobeln' ? '612' : 25, p: v.art === 'knobeln' ? 162 : 25 }]);
    return neuerStand_();
  }],
  ['PUT', /^wurfanzeige$/, true, ({ b }) => {
    if (typeof b.zeile === 'boolean') props_().setProperty('WURFZEILE', b.zeile ? '1' : '0');
    if (typeof b.gross === 'boolean') props_().setProperty('WURFGROSS', b.gross ? '1' : '0');
    if (Number.isInteger(b.sekunden) && b.sekunden > 0 && b.sekunden <= 60) props_().setProperty('WURFZEIT', String(b.sekunden));
    return neuerStand_();
  }],
  ['GET', /^umlage$/, true, () => umlage_()],
  ['POST', /^umlage\/buchen$/, true, ({ b }) => {
    const l = Array.isArray(b.l) ? b.l.slice(0, 200) : [];
    l.forEach((x) => { const w = x && x.wert === undefined ? 0 : x && x.wert;
      if (!x || !(x.cent === 0 ? Number.isInteger(w) && Math.abs(w) <= 10000000 && w * x.menge >= 0 : centOk_(x.cent) && w === 0) || !Number.isInteger(x.menge) || !x.menge || Math.abs(x.menge) > 999 || (x.menge < 0 && x.cent < 0) || !/^[\w-]{8,60}$/.test(String(x.s))) throw fehler_(400, 'Bitte einen gültigen Betrag eingeben.'); });
    if (!blatt_('umlage')) blattAnlegen_(ss_(), 'umlage');
    // Jede Buchung hat einen eigenen Schlüssel: Kommt sie nach einem Funkloch doppelt an, zählt sie nur einmal
    const da = {}; zeilen_('umlage').forEach((x) => { da[String(x.z[5])] = true; });
    const neu = l.filter((x) => { if (da[x.s]) return false; da[x.s] = true; return true; }).map((x) => Object.assign({}, x, { text: text_(x.text, 'Text', 40) }));
    zaehlen_(neu, 1);
    neu.forEach((x) => {
      anhaengen_('umlage', [neueId_(), Utilities.formatDate(new Date(), 'Europe/Berlin', 'dd.MM.yyyy HH:mm'), x.text, x.menge, x.cent, x.s, '', x.cent === 0 ? x.wert || 0 : '']);
    });
    SpreadsheetApp.flush(); return umlageNeu_();
  }],
  ['DELETE', /^umlage\/(\d+)$/, true, ({ m }) => {
    const x = finde_(umlageZeilen_(), m[1], 'Diese Buchung gibt es nicht mehr.');
    zaehlen_([x], -1);
    // Zeile bleibt mit dem Vermerk stehen, damit nichts spurlos verschwindet
    setzen_('umlage', x.zeile, 3, [x.text + ' (rückgängig)']); setzen_('umlage', x.zeile, 7, ['1']);
    SpreadsheetApp.flush(); return umlageNeu_();
  }],
  ['PUT', /^umlage\/artikel$/, true, ({ b }) => {
    const l = Array.isArray(b.artikel) ? b.artikel : [];
    if (l.length > 30) throw fehler_(400, 'Höchstens 30 Artikel.');
    const neu = l.map((x) => { const ohne = x.umlage === false; if (!(ohne && x.cent === 0) && (!centOk_(x.cent) || x.cent < 0)) throw fehler_(400, 'Bitte bei jedem Artikel einen Preis eingeben.'); const ek = x.ek === undefined || x.ek === null ? null : x.ek; if (!okPreis_(ek)) throw fehler_(400, 'Bitte einen gültigen Einkaufspreis eingeben.'); return { name: text_(x.name, 'Artikel', 30), cent: x.cent, umlage: !ohne, ek }; });
    props_().setProperty('UMLAGE_ARTIKEL', JSON.stringify(neu)); return umlageNeu_();
  }],
  ['POST', /^umlage\/zaehler$/, true, ({ b }) => { const z = zaehler_(); z[String(b.name)] = 0; props_().setProperty('UMLAGE_ZAEHLER', JSON.stringify(z)); return umlageNeu_(); }],
  ['POST', /^umlage\/neu$/, true, () => { zaehlen_([], 1); umlageZeilen_().forEach((x) => setzen_('umlage', x.zeile, 7, ['U'])); SpreadsheetApp.flush(); return umlageNeu_(); }],
  ['GET', /^umlage\/abrechnung$/, true, () => {
    const f = umlageZeilen_(true).filter((x) => x.frueher);
    return { jetzt: abrechnung_(), alle: f.length ? abrechnung_({ frueher: true }) : null, archiv: archivListe_(),
      frueher: f.length ? { von: f[0].zeit, bis: f[f.length - 1].zeit, ein: f.reduce((s, x) => s + (x.cent > 0 && x.menge > 0 ? x.cent : 0), 0) } : null };
  }],
  ['POST', /^umlage\/abschluss$/, true, ({ b }) => {
    const name = text_(b.name, 'Name', 60), okZahl = (c) => c === null || c === undefined || (Number.isInteger(c) && c >= 0 && c <= 100000000);
    const ek = b.ek && typeof b.ek === 'object' ? b.ek : {};
    if (!okZahl(b.umsatz) || !okZahl(b.einkauf) || !Object.keys(ek).every((n) => okPreis_(ek[n]))) throw fehler_(400, 'Bitte gültige Beträge eingeben.');
    const d = abrechnung_({ ek, umsatz: b.umsatz, einkauf: b.einkauf, frueher: b.frueher === true });
    if (d.leer && d.hand.umsatz === null) throw fehler_(409, 'Es gibt noch nichts abzurechnen.');
    if (!blatt_('abrechnung')) blattAnlegen_(ss_(), 'abrechnung');
    zaehlen_([], 1);
    anhaengen_('abrechnung', [neueId_(), Utilities.formatDate(new Date(), 'Europe/Berlin', 'yyyy-MM-dd'), name, JSON.stringify(d)]);
    umlageZeilen_(true).forEach((x) => setzen_('umlage', x.zeile, 7, [x.frueher && b.frueher !== true ? 'X' : 'A']));
    SpreadsheetApp.flush(); return umlageNeu_();
  }],
  ['DELETE', /^umlage\/abrechnung\/(\d+)$/, true, ({ m }) => {
    const x = finde_(abrechnungen_(), m[1], 'Diese Abrechnung gibt es nicht mehr.'), sh = blatt_('abrechnung');
    sh.insertRowsAfter(sh.getMaxRows(), 1); sh.deleteRow(x.zeile); SpreadsheetApp.flush(); return {};
  }],
  ['PUT', /^umlage\/spruch$/, true, ({ b }) => {
    if (typeof b.an === 'boolean') props_().setProperty('UMLAGE_SPRUCH', b.an ? '1' : '0');
    if (centOk_(b.grenze) && b.grenze > 0) props_().setProperty('UMLAGE_GRENZE', String(b.grenze));
    return umlageNeu_();
  }],
  ['PUT', /^umlage\/oben$/, true, ({ b }) => { props_().setProperty('UMLAGE_OBEN', b.an ? '1' : '0'); return umlageNeu_(); }],
  ['POST', /^umlage\/zeigen$/, true, () => { const u = umlage_(); CacheService.getScriptCache().put('umlage', JSON.stringify({ id: Date.now(), cent: u.rest }), 60); return u; }],
  ['PUT', /^figur$/, true, ({ b }) => {
    if (['mann', 'maedchen', 'aus'].indexOf(b.figur) < 0) throw fehler_(400, 'Bitte eine Figur auswählen.');
    props_().setProperty('FIGUR', b.figur); return neuerStand_();
  }],
  ['PUT', /^farben$/, true, ({ b }) => {
    const f = b.farben, l = f && [f.grund, f.zeile, f.schrift].map((x) => String(x).toLowerCase());
    if (l && !l.every((x) => /^#[0-9a-f]{6}$/.test(x))) throw fehler_(400, 'Bitte gültige Farben auswählen.');
    props_().setProperty('FARBEN', l ? l.join('|') : ''); return neuerStand_();
  }],
  ['PUT', /^springen$/, true, ({ b }) => { props_().setProperty('SPRINGEN', b.an === true ? '1' : '0'); return neuerStand_(); }],
  ['PUT', /^wuerfel$/, true, ({ b }) => {
    if (!Number.isInteger(b.anzahl) || b.anzahl < 1 || b.anzahl > 10) throw fehler_(400, 'Bitte 1 bis 10 Würfel eintragen.');
    props_().setProperty('WUERFEL', String(b.anzahl)); return neuerStand_();
  }],
  ['PUT', /^teilnehmer\/(\d+)$/, true, ({ b, m }) => {
    const v = mussAktiv_(), l = tn_(v.id), t = holeT_(l, m[1]), name = b.name === undefined ? t.name : text_(b.name, 'Name', 40);
    if (b.name !== undefined) nameFrei_(l, name, t.id);
    if (b.werte) nichtBeendet_(v);
    const w = werteNeu_(t.werte, b.werte || {}, v, l);
    setzen_('teilnehmer', t.zeile, 4, [name, gesamt(w, v.art), JSON.stringify(w)]);
    return neuerStand_();
  }],
  ['POST', /^teilnehmer\/loeschen$/, true, ({ b }) => {
    const v = mussAktiv_(), ids = Array.isArray(b.ids) ? b.ids.map(Number) : [];
    if (b.id !== v.id) throw fehler_(409, 'Inzwischen läuft eine andere Veranstaltung. Bitte neu laden.');
    nichtBeendet_(v);
    const l = tn_(v.id).filter((t) => ids.indexOf(t.id) >= 0);
    if (!l.length) throw fehler_(400, 'Bitte zuerst Teilnehmer auswählen.');
    sichern_(v, 'vor Löschen von ' + l.length + ' Teilnehmern');
    tnZeilenLoeschen_(l);
    return Object.assign(neuerStand_(), { geloescht: l.length });
  }],
  ['DELETE', /^teilnehmer\/(\d+)$/, true, ({ m }) => {
    const v = mussAktiv_(), t = holeT_(tn_(v.id), m[1]), sh = blatt_('teilnehmer');
    sichern_(v, 'vor Löschen eines Teilnehmers');
    sh.insertRowsAfter(sh.getMaxRows(), 1); sh.deleteRow(t.zeile);
    return neuerStand_();
  }],

  ['GET', /^veranstaltungen$/, true, () => {
    const n = {}; alleTn_().forEach((t) => { n[t.vid] = (n[t.vid] || 0) + 1; });
    return veranstaltungen_().map((v) => Object.assign({ anzahl: n[v.id] || 0 }, v)).sort((a, b) => b.aktiv - a.aktiv || (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : b.id - a.id));
  }],
  ['GET', /^veranstaltungen\/(\d+)$/, true, ({ m }) => ansicht_(holeV_(m[1]))],
  ['POST', /^veranstaltungen$/, true, ({ b }) => {
    const name = text_(b.name, 'Name der Veranstaltung', 60), d = datum_(b.datum), s = spielart_(b), id = neueId_();
    anhaengen_('veranstaltung', [id, name, d, 0].concat(s)); SpreadsheetApp.flush(); aktivSetzen_(id);
    return neuerStand_();
  }],
  ['PUT', /^veranstaltung$/, true, ({ b }) => {
    const v = mussAktiv_(), d = b.durchgaenge === undefined ? v.durchgaenge : spielart_(b)[1];
    setzen_('veranstaltung', v.zeile, 2, [text_(b.name, 'Name der Veranstaltung', 60), datum_(b.datum), 1, v.art, d]);
    return neuerStand_();
  }],
  ['POST', /^veranstaltung\/zuruecksetzen$/, true, ({ b }) => {
    const v = mussAktiv_();
    if (b.id !== v.id) throw fehler_(409, 'Inzwischen läuft eine andere Veranstaltung. Bitte neu laden.');
    if (b.was !== 'ergebnisse' && b.was !== 'alles') throw fehler_(400, 'Bitte auswählen, was zurückgesetzt wird.');
    sichern_(v, 'vor Zurücksetzen'); if (v.beendet || v.verborgen) beenden_(v, false);
    if (b.was === 'alles') tnZeilenLoeschen_(tn_(v.id)); else tn_(v.id).forEach((t) => setzen_('teilnehmer', t.zeile, 5, [0, '{}']));
    return neuerStand_();
  }],
  ['POST', /^verbergen$/, true, ({ b }) => {
    const v = mussAktiv_();
    if (b.id !== v.id) throw fehler_(409, 'Inzwischen läuft eine andere Veranstaltung. Bitte neu laden.');
    nichtBeendet_(v);
    setzen_('veranstaltung', 1, 7, ['Beendet', 'Verborgen', 'Automatik']); setzen_('veranstaltung', v.zeile, 8, [b.verborgen === true ? 1 : 0, '']); // von Hand schaltet die Automatik aus
    return neuerStand_();
  }],
  ['POST', /^automatik$/, true, ({ b }) => {
    const v = mussAktiv_(), sek = Math.round(Number(b.sekunden || 0));
    if (b.id !== v.id) throw fehler_(409, 'Inzwischen läuft eine andere Veranstaltung. Bitte neu laden.');
    nichtBeendet_(v);
    if (b.an && b.sekunden !== 0 && !(sek >= 10 && sek <= 3600)) throw fehler_(400, 'Bitte eine Zeit zwischen 10 Sekunden und 60 Minuten eingeben.');
    setzen_('veranstaltung', 1, 7, ['Beendet', 'Verborgen', 'Automatik']); setzen_('veranstaltung', v.zeile, 8, [0, b.an ? Date.now() + '|' + sek : '']);
    return neuerStand_();
  }],
  ['POST', /^veranstaltung\/beenden$/, true, ({ b }) => {
    const v = mussAktiv_();
    if (b.id !== v.id) throw fehler_(409, 'Inzwischen läuft eine andere Veranstaltung. Bitte neu laden.');
    if (b.beendet && !tn_(v.id).length) throw fehler_(409, 'Es gibt noch keine Teilnehmer.');
    beenden_(v, b.beendet === true); return neuerStand_();
  }],
  // Archiv löschen: nie die laufende Veranstaltung, vorher immer eine Sicherung
  ['POST', /^veranstaltungen\/loeschen$/, true, ({ b }) => {
    const ids = Array.isArray(b.ids) ? b.ids.map(Number) : [], l = veranstaltungen_().filter((v) => ids.indexOf(v.id) >= 0);
    if (!l.length) throw fehler_(404, 'Diese Veranstaltung gibt es nicht mehr.');
    if (l.some((v) => v.aktiv)) throw fehler_(409, 'Die laufende Veranstaltung kann nicht gelöscht werden.');
    l.forEach((v) => sichern_(v, 'vor Löschen aus dem Archiv'));
    const weg = alleTn_().filter((t) => l.some((v) => v.id === t.vid));
    if (weg.length) tnZeilenLoeschen_(weg);
    const sh = blatt_('veranstaltung');
    sh.insertRowsAfter(sh.getMaxRows(), l.length);
    l.sort((x, y) => y.zeile - x.zeile).forEach((v) => sh.deleteRow(v.zeile));
    return { geloescht: l.length };
  }],
  ['POST', /^veranstaltungen\/(\d+)\/oeffnen$/, true, ({ m }) => { aktivSetzen_(holeV_(m[1]).id); return neuerStand_(); }],

  ['GET', /^einstellungen$/, true, ({ ich }) => ({ ich: ich.id, benutzer: benutzer_().map((u) => ({ id: u.id, name: u.name })), logo: Number(props_().getProperty('LOGO') || 0),
    sicherungen: zeilen_('sicherung').map(({ z }) => ({ id: Number(z[0]), zeit: String(z[1]), grund: String(z[2]), name: String(z[3]) })).reverse().slice(0, 10), sicherungenAnzahl: zeilen_('sicherung').length })],
  // Ohne Nummer: alle Sicherungen löschen
  ['DELETE', /^sicherungen(?:\/(\d+))?$/, true, ({ m }) => {
    const sh = blatt_('sicherung'), l = zeilen_('sicherung').filter((x) => m[1] === undefined || Number(x.z[0]) === Number(m[1]));
    if (!l.length) { if (m[1] === undefined) return {}; throw fehler_(404, 'Diese Sicherung gibt es nicht mehr.'); }
    sh.insertRowsAfter(sh.getMaxRows(), l.length);
    l.reverse().forEach((x) => sh.deleteRow(x.zeile));
    return {};
  }],
  ['POST', /^sicherungen\/(\d+)\/holen$/, true, ({ m }) => {
    const s = zeilen_('sicherung').find((x) => Number(x.z[0]) === Number(m[1]));
    if (!s) throw fehler_(404, 'Diese Sicherung gibt es nicht mehr.');
    const d = JSON.parse(s.z.slice(4).join('')), id = neueId_();
    anhaengen_('veranstaltung', [id, d.name + ' (Sicherung ' + String(s.z[1]) + ')', d.datum, 0, d.art, d.durchgaenge]);
    d.teilnehmer.forEach((t) => anhaengen_('teilnehmer', [neueId_(), id, t.nr, t.name, gesamt(t.werte, d.art), JSON.stringify(t.werte)]));
    return {};
  }],
  ['POST', /^benutzer$/, true, ({ b }) => {
    const name = text_(b.name, 'Benutzername', 40), pw = passwort_(b.passwort);
    if (benutzer_().some((u) => u.name.toLowerCase() === name.toLowerCase())) throw fehler_(409, 'Diesen Benutzernamen gibt es schon.');
    neuerBenutzer_(name, pw); return {};
  }],
  ['DELETE', /^benutzer\/(\d+)$/, true, ({ m, ich }) => {
    if (Number(m[1]) === ich.id) throw fehler_(409, 'Du kannst dich nicht selbst löschen.');
    const u = benutzer_().find((x) => x.id === Number(m[1])); if (u) blatt_('benutzer').deleteRow(u.zeile); return {};
  }],
  ['PUT', /^passwort$/, true, ({ b, ich }) => {
    versuch_('pw|' + ich.id, () => hash_(String(b.alt || ''), ich.salz) === ich.hash, 'Das bisherige Passwort stimmt nicht.', 403);
    const salz = Utilities.getUuid(), h = hash_(passwort_(b.neu), salz);
    setzen_('benutzer', ich.zeile, 3, [salz, h]); return { token: token_({ id: ich.id, hash: h }) };
  }],
  ['PUT', /^logo$/, true, ({ b }) => {
    if (typeof b.bild !== 'string' || b.bild.length > 600000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(b.bild)) throw fehler_(400, 'Bitte ein Bild als PNG oder JPG wählen.');
    const sh = blatt_('logo'); if (sh.getLastRow() > 1) sh.getRange(2, 1, 1, sh.getMaxColumns()).clearContent();
    SpreadsheetApp.flush(); anhaengen_('logo', teilen_(b.bild)); props_().setProperty('LOGO', String(Date.now())); return neuerStand_();
  }],
];

function doGet() { return antwort_({ status: 200, daten: { app: 'Knobel-App' } }); }
function doPost(e) {
  try {
    const r = JSON.parse(e.postData.contents);
    if (props_().getProperty('SCHEMA') !== '1') mitSperre_(vorbereiten_);
    for (const [methode, muster, geschuetzt, fn] of WEGE) {
      const m = r.methode === methode && muster.exec(String(r.weg));
      if (!m) continue;
      const los = () => {
        const ich = r.weg === 'rangliste' ? null : wer_(r.token);
        if (geschuetzt && !ich) throw fehler_(401, 'Bitte neu anmelden.');
        return fn({ b: r.daten || {}, m, ich });
      };
      return antwort_({ status: 200, daten: methode === 'GET' ? los() : mitSperre_(los) });
    }
    throw fehler_(404, 'Nicht gefunden.');
  } catch (err) {
    if (!err.status) console.error(err && err.stack || err);
    return antwort_({ status: err.status || 500, fehler: err.status ? err.message : 'Da ging etwas schief. Bitte noch einmal versuchen.' });
  }
}
function antwort_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
