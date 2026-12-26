/**
 * ZEITREISE – DIE MUSIKBÖRSE – Server (Google Apps Script), Schützenverein Concordia Husen-Nettelstedt e.V.
 * Eigenes Projekt, eigene Tabelle „Schützenfest – Daten“. Die Knobel-App wird nur gefragt, ob eine Anmeldung gültig ist.
 *
 * Einmalig: „einrichten“ ausführen, Zugriff erlauben, dann Bereitstellen → Web-App (Ausführen als: Ich, Zugriff: Jeder).
 *
 * So bleibt keine Stimme liegen, auch wenn viele gleichzeitig abstimmen:
 *   1. Jede Stimme wird in ein eigenes Fach im Zwischenspeicher gelegt.
 *   2. Immer genau einer leert alle Fächer, zählt in der Reihenfolge der Uhrzeit und schreibt alles in einem Rutsch
 *      in die Tabelle – daher keine doppelten Stimmen, Nummern oder Gewinne, und die 100. Stimme ist eindeutig.
 *   3. Erst wenn die Stimme in der Tabelle steht, bekommt das Handy die Bestätigung; sonst versucht es das Handy erneut.
 *   (appendRow ist dafür ungeeignet: Bei gleichzeitigen Aufrufen überschreiben sich die Zeilen.)
 * Es läuft kein Zeitgeber: Runden enden nach der Uhr des Servers, sobald irgendein Gerät nachfragt.
 */
const KNOBEL_URL = 'https://script.google.com/macros/s/AKfycbwKhwQLRblEsWXlJBngJ9BC2vZSwaxFSw9P7vqGlI9HzWg8Er37_oIXekFxRBp4Uhbq/exec';
const WAHL = ['80', '90', '00'];
const NAME = { 80: '80er', 90: '90er', '00': '2000er' };
const BLATT = {
  stand: ['Veranstaltungen', ['ID', 'Status', 'Name', 'Daten']],
  stimmen: ['Stimmen', ['Zeit', 'Veranstaltung', 'Runde', 'Gerät', 'Jahrzehnt', 'Name', 'Teilnehmer', 'Zählung']],
  teilnehmer: ['Teilnehmer', ['Veranstaltung', 'Nr', 'Gerät', 'Name', 'Zeit']],
  tstimmen: ['TEST Stimmen', ['Zeit', 'Veranstaltung', 'Runde', 'Gerät', 'Jahrzehnt', 'Name', 'Teilnehmer', 'Zählung']],
  tteilnehmer: ['TEST Teilnehmer', ['Veranstaltung', 'Nr', 'Gerät', 'Name', 'Zeit']],
  fotos: ['Fotos', ['ID', 'Bild']],
  sicherung: ['Sicherungen', ['Zeit', 'Grund', 'Name', 'Daten']],
};
const STUECK = 45000, KARENZ = 1500, VORLAUF = 18000; // VORLAUF: Ansage, Spannung, Countdown und Ziehung vor der Gewinneranzeige
const props_ = () => PropertiesService.getScriptProperties();
const cache_ = () => CacheService.getScriptCache();
let _ss = null, _meta = null;
function ss_() { return _ss || (_ss = SpreadsheetApp.openById(props_().getProperty('SS_ID'))); }
function blatt_(k) { return ss_().getSheetByName(BLATT[k][0]); }
const teilen_ = (s) => s.match(new RegExp('[\\s\\S]{1,' + STUECK + '}', 'g')) || [''];
function fehler_(status, text) { const e = new Error(text); e.status = status; return e; }

/* ================= Einrichten ================= */
function einrichten() {
  mitSperre_(vorbereiten_);
  UrlFetchApp.fetch(KNOBEL_URL, { muteHttpExceptions: true }); // fragt die Erlaubnis für die gemeinsame Anmeldung mit ab
  Logger.log('Fertig.');
}
function vorbereiten_() {
  const p = props_();
  if (p.getProperty('SCHEMA') === '1') return;
  const ss = SpreadsheetApp.create('Schützenfest – Daten'), erstes = ss.getSheets()[0];
  Object.keys(BLATT).forEach((k) => {
    const [name, kopf] = BLATT[k], sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
    sh.getRange(1, 1, 1, kopf.length).setValues([kopf]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  ss.deleteSheet(erstes);
  _ss = ss;
  const jahr = new Date().getFullYear() + 1;
  anhaengen_('stand', [['1', 'aktiv', 'Schützenfest ' + jahr].concat(teilen_(JSON.stringify(neuerZustand_('1', 'V1.1', 'Schützenfest ' + jahr, '')))),
    ['T', 'test', 'Testmodus'].concat(teilen_(JSON.stringify(testZustand_())))]);
  p.setProperties({ SS_ID: ss.getId(), META: JSON.stringify({ aktiv: '1', modus: 'echt', zaehler: 1 }), SCHEMA: '1' });
}
function mitSperre_(fn, ms) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(ms || 25000)) throw fehler_(503, 'Gerade sehr viel los. Bitte noch einmal versuchen.');
  try { _meta = null; _ergebnis = null; const r = fn(); if (_ss) SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}
function anhaengen_(k, zeilen) {
  if (!zeilen.length) return;
  const sh = blatt_(k), b = Math.max.apply(null, zeilen.map((z) => z.length)), n = sh.getLastRow() + 1;
  if (n + zeilen.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), zeilen.length + 200);
  if (b > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), b - sh.getMaxColumns());
  sh.getRange(n, 1, zeilen.length, b).setNumberFormat('@').setValues(zeilen.map((z) => { const x = z.map(String); while (x.length < b) x.push(''); return x; }));
}
function zeilen_(k) { const w = blatt_(k).getDataRange().getValues(); return w.slice(1).map((z, i) => ({ zeile: i + 2, z: z.map(String) })).filter((x) => x.z[0] !== ''); }
// Löscht zusammenhängende Zeilen auf einmal, von unten nach oben
function loeschen_(k, nummern) {
  if (!nummern.length) return;
  const z = nummern.slice().sort((a, b) => b - a), sh = blatt_(k);
  sh.insertRowsAfter(sh.getMaxRows(), 1);
  for (let i = 0; i < z.length;) { let n = 1; while (z[i + n] === z[i] - n) n++; sh.deleteRows(z[i] - n + 1, n); i += n; }
}

/* ================= Zustand einer Veranstaltung ================= */
const STANDARD = { dauer: 60, auto: true, stichDauer: 5, siegDauer: 30, gewinnDauer: 25, namen: false, ergebnisse: true, stimmenzahl: true, gewinnspiel: true,
  kreis: 'alle', ausschluss: true, zaehlung: 'gesamt', nameZeigen: true, animation: true, sound: true, abholung: 'Bitte melde dich beim DJ.' };
const leereRunde_ = (nr) => ({ id: 0, nr, phase: 'bereit', start: 0, ende: 0, rest: 0, v: { 80: 0, 90: 0, '00': 0 }, nrs: [], stich: null, sieger: null, siegAb: 0, siegBis: 0 });
function neuerZustand_(id, key, name, datum) {
  return { id, key, name, datum, erstellt: Date.now(), cfg: Object.assign({}, STANDARD), teiln: 0, ges: 0, rid: 0, r: leereRunde_(1), hist: [], preise: [], gew: [], shows: [], gesperrt: [], erledigt: {}, pid: 0, demo: 0 };
}
function testZustand_() {
  const s = neuerZustand_('T', 'T' + Date.now().toString(36), 'Testmodus', '');
  s.preise = [{ id: 1, name: 'Test-Getränkegutschein', text: 'Nur zum Ausprobieren', foto: '', anzahl: 99, weg: 0, art: 'auto', variante: 'zufall', schwellen: [50, 150], aktiv: true },
    { id: 2, name: 'Test-Direktgewinn', text: 'Nur zum Ausprobieren', foto: '', anzahl: 99, weg: 0, art: 'auto', variante: 'direkt', schwellen: [100], aktiv: true },
    { id: 3, name: 'Test-Hauptgewinn', text: 'Nur zum Ausprobieren', foto: '', anzahl: 99, weg: 0, art: 'manuell', variante: 'zufall', schwellen: [], aktiv: true }];
  s.pid = 3; return s;
}
function meta_() {
  if (!_meta) { const m = props_().getProperty('META'); if (!m) throw fehler_(503, 'Der Server ist noch nicht eingerichtet.'); _meta = JSON.parse(m); }
  return _meta;
}
function metaSetzen_(m) { _meta = m; props_().setProperty('META', JSON.stringify(m)); }
const istTest_ = (s) => s.id === 'T';
const aktuelleId_ = () => (meta_().modus === 'test' ? 'T' : meta_().aktiv);
function standZeile_(id) { const x = zeilen_('stand').find((y) => y.z[0] === String(id)); if (!x) throw fehler_(404, 'Diese Veranstaltung gibt es nicht.'); return x; }
// Nur innerhalb der Sperre: erst Zwischenspeicher leeren, dann Tabelle schreiben, dann Zwischenspeicher füllen
function laden_(id) {
  const c = cache_().get('S_' + id);
  if (c) return JSON.parse(c);
  return JSON.parse(standZeile_(id).z.slice(3).join(''));
}
function speichern_(s) {
  const c = cache_(), t = JSON.stringify(s), x = standZeile_(s.id), sh = blatt_('stand');
  c.remove('S_' + s.id);
  const teile = teilen_(t), b = Math.max(teile.length, x.z.length - 3);
  while (teile.length < b) teile.push('');
  if (b + 3 > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), b + 3 - sh.getMaxColumns());
  sh.getRange(x.zeile, 3, 1, b + 1).setNumberFormat('@').setValues([[s.name].concat(teile)]);
  SpreadsheetApp.flush();
  if (t.length < 90000) c.put('S_' + s.id, t, 21600);
  if (s.id === aktuelleId_()) pubMerken_(oeffentlich_(s));
}

/* ================= Öffentliche Ansicht (ohne Codes, Geräte und Listen) ================= */
// Was gerade läuft: von Hand gewählt, sonst der letzte Sieger. Ändert nie Stimmen oder Ergebnisse; der nächste Sieger übernimmt wieder.
const laeuft_ = (s) => s.musik || (s.hist.length && s.hist[s.hist.length - 1].sieger) || '';
function oeffentlich_(s) {
  const r = s.r, jetzt = Date.now(), n = naechsteSchwelle_(s);
  return { key: s.key, test: istTest_(s), name: s.name, musik: laeuft_(s), cfg: { namen: s.cfg.namen, ergebnisse: s.cfg.ergebnisse, stimmenzahl: s.cfg.stimmenzahl, animation: s.cfg.animation, sound: s.cfg.sound, auto: s.cfg.auto, abholung: s.cfg.abholung, siegDauer: s.cfg.siegDauer },
    r: { id: r.id, nr: r.nr, phase: r.phase, start: r.start, ende: r.ende, rest: r.rest, v: r.v, stich: r.stich, sieger: r.sieger, siegAb: r.siegAb, siegBis: r.siegBis },
    letzter: s.hist.length ? { nr: s.hist[s.hist.length - 1].nr, sieger: s.hist[s.hist.length - 1].sieger } : null,
    naechste: s.cfg.gewinnspiel && n ? n.fehlen : 0, gewinnspiel: s.cfg.gewinnspiel && s.preise.some((p) => p.aktiv && p.weg < p.anzahl),
    shows: s.shows.filter((x) => x.bis > jetzt - 1000).map((x) => { const g = s.gew.find((y) => y.id === x.gid); return g ? { id: x.id, ab: x.ab, auf: x.auf, bis: x.bis, nr: g.nr, name: s.cfg.nameZeigen ? g.name : '', preis: g.preis, text: g.text, foto: g.foto, direkt: g.weg === 'direkt', max: s.teiln } : null; }).filter(Boolean),
    // Wer gewonnen hat, erkennt das eigene Handy an der Nummer – den Code bekommt nur das richtige Gerät (Weg „ich“)
    gewonnen: s.gew.filter((g) => !g.abgeholt && g.nr).slice(-150).map((g) => [g.nr, g.id, g.auf]),
    demo: s.demo > jetzt ? s.demo : 0, takt: Math.min(25, 8 + Math.floor(r.nrs.length / 18)) };
}
function faellig_(p, jetzt) { return (p.r.phase === 'laeuft' && jetzt >= p.r.ende + KARENZ) || (p.r.phase === 'sieg' && jetzt >= p.r.siegBis); }
// PUB wird alle 10 Minuten aufgefrischt; bis dahin (und wenn gerade jemand speichert) gilt die Zweitkopie – so wartet niemand
function pubMerken_(p) { const t = JSON.stringify(p); cache_().put('PUB2', t, 21600); cache_().put('PUB', t, 600); }
function pub_() {
  const o = cache_().getAll(['PUB', 'PUB2']), t = o.PUB || o.PUB2;
  let p = t && JSON.parse(t);
  if (!o.PUB || faellig_(p, Date.now())) {
    try { p = mitSperre_(() => { const s = laden_(aktuelleId_()); arbeiten_(s, true); return oeffentlich_(s); }, p ? 200 : 20000); } catch (e) { if (!p || !e.status) throw e; }
  }
  return p;
}

/* ================= Zählen: alle neuen Zeilen der Reihe nach ================= */
function geraete_(s) {
  const c = cache_().get('G_' + s.key);
  if (c) return JSON.parse(c);
  const g = {}; zeilen_(istTest_(s) ? 'tteilnehmer' : 'teilnehmer').forEach((x) => { if (x.z[0] === s.key) g[x.z[2]] = [Number(x.z[1]), x.z[3]]; });
  return g;
}
function geraeteMerken_(s, g) { const t = JSON.stringify(g); if (t.length < 90000) cache_().put('G_' + s.key, t, 21600); else cache_().remove('G_' + s.key); }
function arbeiten_(s, immer) {
  const davor = JSON.stringify([s.r.id, s.r.phase, s.ges]);
  zaehlen_(s);
  weiter_(s, Date.now());
  if (immer || davor !== JSON.stringify([s.r.id, s.r.phase, s.ges])) speichern_(s);
  fertig_();
}
// Eingang: feste Zahl von Fächern, jedes hält höchstens eine Stimme
const FAECHER = Array.from({ length: 200 }, (x, i) => 'I_' + i);
let _ergebnis = null; // Bestätigungen gehen erst hinaus, wenn der Stand gespeichert ist
function eingang_() {
  const o = cache_().getAll(FAECHER), faecher = Object.keys(o);
  return { faecher, stimmen: faecher.map((k) => JSON.parse(o[k])).sort((a, b) => a.t - b.t) };
}
function fertig_() {
  if (!_ergebnis) return;
  SpreadsheetApp.flush();
  const { erg, faecher } = _ergebnis, ks = Object.keys(erg);
  _ergebnis = null;
  for (let i = 0; i < ks.length; i += 200) { const o = {}; ks.slice(i, i + 200).forEach((x) => { o[x] = JSON.stringify(erg[x]); }); cache_().putAll(o, 21600); }
  if (faecher.length) cache_().removeAll(faecher);
}
function zaehlen_(s, test) {
  const e = test ? { faecher: [], stimmen: test } : eingang_();
  if (!e.stimmen.length) return;
  const g = geraete_(s), zeilen = [], neuT = [], erg = {}, schon = {};
  let max = s.teiln; Object.keys(g).forEach((x) => { max = Math.max(max, g[x][0]); }); s.teiln = max;
  s.r.nrs.forEach((n) => { schon[n] = 1; });
  e.stimmen.forEach(({ t, key, r: runde, g: geraet, w: wahl, n: name }) => {
    const r = s.r, ek = 'E_' + key + '_' + runde + '_' + geraet, da = g[geraet];
    if (erg[ek]) return; // lag zweimal im Eingang
    if (key === s.key && da && runde === r.id && schon[da[0]]) { if (!cache_().get(ek)) erg[ek] = { nr: da[0], wahl: '' }; return; }
    if (key !== s.key || r.phase !== 'laeuft' || runde !== r.id || t > r.ende || (r.stich && r.stich.indexOf(wahl) < 0)) { erg[ek] = { spaet: true }; return; }
    let nr = da && da[0];
    if (!nr) { nr = ++s.teiln; g[geraet] = [nr, name]; neuT.push([s.key, nr, geraet, name, t]); } else if (name && !da[1]) { da[1] = name; namenAendern_(s, nr, name); }
    r.v[wahl]++; r.nrs.push(nr); schon[nr] = 1; s.ges++;
    zeilen.push([t, key, runde, geraet, 'j' + wahl, name ? 'n:' + name : '', nr, 'gezählt ' + s.ges]);
    if (!test) erg[ek] = { nr, wahl };
    schwellen_(s, nr, g);
  });
  if (neuT.length) cache_().remove('G_' + s.key);
  anhaengen_(istTest_(s) ? 'tteilnehmer' : 'teilnehmer', neuT);
  anhaengen_(istTest_(s) ? 'tstimmen' : 'stimmen', zeilen);
  SpreadsheetApp.flush();
  geraeteMerken_(s, g);
  _ergebnis = { erg, faecher: e.faecher };
}
function namenAendern_(s, nr, name) {
  const k = istTest_(s) ? 'tteilnehmer' : 'teilnehmer', x = zeilen_(k).find((y) => y.z[0] === s.key && Number(y.z[1]) === nr);
  if (x) blatt_(k).getRange(x.zeile, 4).setNumberFormat('@').setValue(name);
}

/* ================= Runden ================= */
function startRunde_(s, jetzt, stich) {
  const alt = s.r, r = leereRunde_(stich || alt.leer || alt.phase === 'bereit' ? alt.nr : alt.nr + 1);
  r.id = ++s.rid; r.phase = 'laeuft'; r.start = jetzt; r.stich = stich || null;
  r.ende = jetzt + (stich ? s.cfg.stichDauer : s.cfg.dauer) * 60000;
  s.r = r;
  if (s.cfg.zaehlung === 'runde') Object.keys(s.erledigt).forEach((k) => { if (s.erledigt[k] === 'verpasst') delete s.erledigt[k]; });
}
const summe_ = (v) => WAHL.reduce((a, w) => a + v[w], 0);
const showEnde_ = (s) => s.shows.reduce((m, x) => Math.max(m, x.bis), 0);
function beendeRunde_(s, zeit) {
  const r = s.r, n = summe_(r.v);
  r.ende = zeit; r.rest = 0;
  if (!n) { r.phase = 'sieg'; r.leer = true; r.siegAb = zeit; r.siegBis = zeit + 8000; return; } // keine Stimmen: gleiche Rundennummer noch einmal
  const max = Math.max.apply(null, WAHL.map((w) => r.v[w])), vorn = WAHL.filter((w) => r.v[w] === max);
  s.hist.push({ id: r.id, nr: r.nr, start: r.start, ende: zeit, v: r.v, stimmen: n, sieger: vorn.length === 1 ? vorn[0] : null, stich: !!r.stich });
  if (vorn.length > 1) { r.phase = 'gleichstand'; r.gleich = vorn; return; }
  sieger_(s, vorn[0], zeit);
}
function sieger_(s, w, zeit) {
  const r = s.r, h = s.hist[s.hist.length - 1];
  s.musik = ''; r.phase = 'sieg'; r.sieger = w; r.siegAb = Math.max(zeit, showEnde_(s)); r.siegBis = r.siegAb + s.cfg.siegDauer * 1000;
  if (h) h.sieger = w;
}
function weiter_(s, jetzt) {
  s.shows = s.shows.filter((x) => x.bis > jetzt - 60000);
  if (s.r.phase === 'laeuft' && jetzt >= s.r.ende + KARENZ) beendeRunde_(s, s.r.ende);
  if (s.r.phase === 'sieg' && jetzt >= s.r.siegBis) { if (s.cfg.auto) startRunde_(s, jetzt); else s.r.phase = 'ende'; }
}

/* ================= Gewinnspiel ================= */
const zaehler_ = (s) => (s.cfg.zaehlung === 'runde' ? s.r.nrs.length : s.ges);
const zufall_ = (n) => parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % n;
const offeneSchwellen_ = (s) => { const l = []; s.preise.forEach((p) => { if (p.aktiv && p.art === 'auto' && p.weg < p.anzahl) p.schwellen.forEach((n) => { if (!s.erledigt[p.id + '@' + n]) l.push({ p, n }); }); }); return l.sort((a, b) => a.n - b.n || a.p.id - b.p.id); };
function naechsteSchwelle_(s) { const z = zaehler_(s), x = offeneSchwellen_(s).find((y) => y.n > z); return x ? { schwelle: x.n, fehlen: x.n - z, preis: x.p.name } : null; }
function topf_(s, kreis) {
  const weg = {}; s.gesperrt.forEach((n) => { weg[n] = 1; });
  if (s.cfg.ausschluss) s.gew.forEach((g) => { weg[g.nr] = 1; });
  const alle = kreis === 'runde' ? s.r.nrs : Array.from({ length: s.teiln }, (x, i) => i + 1);
  return alle.filter((n) => !weg[n]);
}
function schwellen_(s, nr, g) {
  if (!s.cfg.gewinnspiel) return;
  const z = zaehler_(s);
  offeneSchwellen_(s).filter((x) => z >= x.n).forEach(({ p, n }) => {
    if (p.weg >= p.anzahl) return;
    const t = topf_(s, p.variante === 'direkt' ? 'runde' : s.cfg.kreis), wer = p.variante === 'direkt' ? (t.indexOf(nr) >= 0 ? nr : 0) : t.length ? t[zufall_(t.length)] : 0;
    if (!wer) return; // niemand (mehr) gewinnberechtigt: die nächste passende Stimme löst aus
    s.erledigt[p.id + '@' + n] = 'gewonnen';
    gewinn_(s, p, wer, nameVon_(g, wer), p.variante === 'direkt' ? 'direkt' : 'auto', n);
  });
}
// Schwellen, die beim Anlegen oder Einschalten schon überschritten sind, lösen nicht nachträglich aus
function verpasste_(s) { const z = zaehler_(s); offeneSchwellen_(s).forEach(({ p, n }) => { if (n <= z) s.erledigt[p.id + '@' + n] = 'verpasst'; }); }
function nameVon_(g, nr) { const k = Object.keys(g).find((x) => g[x][0] === nr); return k ? g[k][1] : ''; }
function gewinn_(s, p, nr, name, weg, schwelle) {
  const abc = 'ACDEFGHJKLMNPQRTUVWXY34679'; let code;
  do { code = ''; for (let i = 0; i < 5; i++) code += abc[zufall_(abc.length)]; } while (s.gew.some((x) => x.code === code));
  const jetzt = Date.now(), ab = Math.max(jetzt + 500, showEnde_(s) + 1500), id = s.gew.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  if (p.id) p.weg++;
  const gw = { id, pid: p.id || 0, preis: p.name, text: p.text || '', foto: p.foto || '', nr, name: name || '', zeit: jetzt, code, weg, schwelle: schwelle || 0, abgeholt: 0, auf: ab + VORLAUF, runde: s.r.nr };
  s.gew.push(gw);
  s.shows.push({ id: s.key + '-' + id + '-' + ab, gid: id, ab, auf: ab + VORLAUF, bis: ab + VORLAUF + s.cfg.gewinnDauer * 1000 });
  if (s.r.phase === 'sieg' && !s.r.leer && s.r.siegBis > jetzt) s.r.siegBis = Math.max(s.r.siegBis, showEnde_(s) + 5000);
  return gw;
}

/* ================= Anmeldung: gilt gemeinsam mit der Knobel-App ================= */
const hex_ = (b) => b.map((x) => ('0' + (x & 255).toString(16)).slice(-2)).join('');
function wer_(token) {
  token = String(token || '');
  if (!/^\d+\.\d+\.[0-9a-f]{12}\.[0-9a-f]{64}$/.test(token)) return '';
  const k = 'W_' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token, Utilities.Charset.UTF_8)), da = cache_().get(k);
  if (da) return da;
  let d;
  try { d = JSON.parse(UrlFetchApp.fetch(KNOBEL_URL, { method: 'post', contentType: 'text/plain', payload: JSON.stringify({ methode: 'GET', weg: 'status', token }), muteHttpExceptions: true }).getContentText()); } catch (e) { throw fehler_(503, 'Die Anmeldung antwortet gerade nicht. Bitte noch einmal versuchen.'); }
  const n = d && d.daten && d.daten.benutzer;
  if (n) cache_().put(k, n, 3600);
  return n || '';
}

/* ================= Eingaben prüfen ================= */
function text_(w, feld, max, leerOk) {
  const s = typeof w === 'string' ? w.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[=+'@\-\s]+/, '') : '';
  if (!s && !leerOk) throw fehler_(400, feld + ' fehlt.');
  if (s.length > max) throw fehler_(400, feld + ' ist zu lang (höchstens ' + max + ' Zeichen).');
  return s;
}
function zahl_(w, feld, min, max) { const n = Number(w); if (!isFinite(n) || n < min || n > max) throw fehler_(400, feld + ': Bitte ' + String(min).replace('.', ',') + ' bis ' + max + ' eingeben.'); return n; }
const geraetOk_ = (g) => typeof g === 'string' && /^g[a-z0-9]{19,39}$/.test(g);
function datum_(w) { if (!w) return ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) throw fehler_(400, 'Bitte ein gültiges Datum wählen.'); return w; }

/* ================= Was die Verwaltung sieht ================= */
function verwaltung_(s) {
  const r = s.r, h = Object.assign({}, r); delete h.nrs; h.teilnehmer = r.nrs.length;
  return { modus: meta_().modus, id: s.id, key: s.key, name: s.name, datum: s.datum, cfg: s.cfg, musik: s.musik || '', laeuft: laeuft_(s), r: h, teiln: s.teiln, ges: s.ges, hist: s.hist, preise: s.preise, gew: s.gew,
    shows: s.shows.filter((x) => x.bis > Date.now()), erledigt: s.erledigt, naechste: naechsteSchwelle_(s), gesperrt: s.gesperrt, demo: s.demo > Date.now() ? s.demo : 0,
    topf: { runde: topf_(s, 'runde').length, alle: topf_(s, 'alle').length } };
}
function sichern_(s, grund) {
  anhaengen_('sicherung', [[Utilities.formatDate(new Date(), 'Europe/Berlin', 'dd.MM.yyyy HH:mm'), grund, s.name].concat(teilen_(JSON.stringify(s)))]);
  const alt = zeilen_('sicherung').length - 40; if (alt > 0) blatt_('sicherung').deleteRows(2, alt);
}
function nurTest_(s) { if (!istTest_(s)) throw fehler_(409, 'Das geht nur im Testmodus.'); }
function runde_(s, ...phasen) { if (phasen.indexOf(s.r.phase) < 0) throw fehler_(409, 'Das passt gerade nicht zum Stand der Abstimmung. Bitte noch einmal schauen.'); }
function preis_(s, id) { const p = s.preise.find((x) => x.id === Number(id)); if (!p) throw fehler_(404, 'Diesen Gewinn gibt es nicht mehr.'); return p; }
function gewinner_(s, id) { const g = s.gew.find((x) => x.id === Number(id)); if (!g) throw fehler_(404, 'Diesen Gewinner gibt es nicht mehr.'); return g; }
function spurenLoeschen_(key) {
  loeschen_('stimmen', zeilen_('stimmen').filter((x) => x.z[1] === key).map((x) => x.zeile));
  loeschen_('teilnehmer', zeilen_('teilnehmer').filter((x) => x.z[0] === key).map((x) => x.zeile));
}
function testLeeren_() {
  ['tstimmen', 'tteilnehmer'].forEach((k) => { const sh = blatt_(k), n = sh.getLastRow(); if (n > 1) { sh.insertRowsAfter(sh.getMaxRows(), 1); sh.deleteRows(2, n - 1); } });
}

/* ================= Aktionen der Verwaltung: (Zustand, Eingaben) → optional Zusatzantwort ================= */
const AKTION = {
  starten(s) { runde_(s, 'bereit', 'ende', 'sieg'); startRunde_(s, Date.now()); },
  pausieren(s) { runde_(s, 'laeuft'); s.r.rest = Math.max(1000, s.r.ende - Date.now()); s.r.phase = 'pause'; },
  fortsetzen(s) { runde_(s, 'pause'); s.r.ende = Date.now() + s.r.rest; s.r.rest = 0; s.r.phase = 'laeuft'; },
  beenden(s) { runde_(s, 'laeuft', 'pause'); beendeRunde_(s, Date.now()); },
  neueRunde(s) {
    if (s.r.phase === 'gleichstand') throw fehler_(409, 'Bitte zuerst den Gleichstand entscheiden.');
    if (s.r.phase === 'laeuft' || s.r.phase === 'pause') { beendeRunde_(s, Date.now()); if (s.r.phase === 'gleichstand') return; }
    startRunde_(s, Date.now());
  },
  siegEnde(s) { runde_(s, 'sieg'); s.r.siegBis = Date.now(); weiter_(s, Date.now()); },
  entscheiden(s, b) { runde_(s, 'gleichstand'); if (s.r.gleich.indexOf(b.wahl) < 0) throw fehler_(400, 'Bitte ein Jahrzehnt aus dem Gleichstand wählen.'); sieger_(s, b.wahl, Date.now()); },
  musik(s, b) { if (b.wahl && WAHL.indexOf(b.wahl) < 0) throw fehler_(400, 'Bitte ein Jahrzehnt wählen.'); s.musik = b.wahl || ''; },
  stichwahl(s) { runde_(s, 'gleichstand'); startRunde_(s, Date.now(), s.r.gleich); },
  restzeit(s, b) {
    runde_(s, 'laeuft', 'pause'); const ms = zahl_(b.minuten, 'Restzeit', 0.1, 1440) * 60000;
    if (s.r.phase === 'pause') s.r.rest = ms; else s.r.ende = Date.now() + ms;
  },
  einstellungen(s, b) {
    const c = s.cfg, n = b.cfg || {};
    ['auto', 'namen', 'ergebnisse', 'stimmenzahl', 'gewinnspiel', 'ausschluss', 'nameZeigen', 'animation', 'sound'].forEach((k) => { if (typeof n[k] === 'boolean') c[k] = n[k]; });
    if (n.dauer !== undefined) c.dauer = zahl_(n.dauer, 'Abstimmungsdauer', 0.5, 1440);
    if (n.stichDauer !== undefined) c.stichDauer = zahl_(n.stichDauer, 'Dauer der Stichwahl', 0.5, 120);
    if (n.siegDauer !== undefined) c.siegDauer = zahl_(n.siegDauer, 'Siegeranzeige', 5, 600);
    if (n.gewinnDauer !== undefined) c.gewinnDauer = zahl_(n.gewinnDauer, 'Gewinneranzeige', 5, 600);
    if (n.kreis === 'alle' || n.kreis === 'runde') c.kreis = n.kreis;
    if (n.zaehlung === 'gesamt' || n.zaehlung === 'runde') c.zaehlung = n.zaehlung;
    if (n.abholung !== undefined) c.abholung = text_(n.abholung, 'Hinweis zur Abholung', 120);
    if (n.gewinnspiel === true || n.zaehlung) verpasste_(s);
  },
  auslosen(s, b) {
    if (!s.cfg.gewinnspiel) throw fehler_(409, 'Das Gewinnspiel ist ausgeschaltet.');
    const p = preis_(s, b.preis);
    if (!p.aktiv) throw fehler_(409, 'Dieser Gewinn ist deaktiviert.');
    if (p.weg >= p.anzahl) throw fehler_(409, 'Von diesem Gewinn ist keiner mehr übrig.');
    const t = topf_(s, b.kreis === 'runde' ? 'runde' : 'alle');
    if (!t.length) throw fehler_(409, 'Es gibt noch niemanden, der gewinnen kann.');
    const nr = t[zufall_(t.length)];
    return { gewinner: gewinn_(s, p, nr, nameVon_(geraete_(s), nr), 'manuell') };
  },
  showEnde(s) {
    const jetzt = Date.now(), x = s.shows.find((y) => y.ab <= jetzt + 600 && y.bis > jetzt);
    if (!x) throw fehler_(409, 'Gerade läuft keine Gewinneranzeige.');
    const frei = x.bis - jetzt;
    x.bis = jetzt; const g = s.gew.find((y) => y.id === x.gid); if (g) g.auf = Math.min(g.auf, jetzt);
    // Wartende Verlosungen rücken nach
    s.shows.filter((y) => y.ab > jetzt).forEach((y) => { y.ab -= frei; y.auf -= frei; y.bis -= frei; const h = s.gew.find((z) => z.id === y.gid); if (h && h.auf > jetzt) h.auf -= frei; });
  },
  showNochmal(s, b) { const g = gewinner_(s, b.id), ab = Math.max(Date.now() + 500, showEnde_(s) + 1500); s.shows.push({ id: s.key + '-' + g.id + '-' + ab, gid: g.id, ab, auf: ab + VORLAUF, bis: ab + VORLAUF + s.cfg.gewinnDauer * 1000 }); },
  abgeholt(s, b) { gewinner_(s, b.id).abgeholt = b.ja ? Date.now() : 0; },
  gewinnerLoeschen(s, b) {
    const g = gewinner_(s, b.id), p = s.preise.find((x) => x.id === g.pid);
    s.gew = s.gew.filter((x) => x !== g); s.shows = s.shows.filter((x) => x.gid !== g.id); if (p && p.weg > 0) p.weg--;
  },
  preisSpeichern(s, b) {
    const x = b.preis || {}, alt = x.id ? preis_(s, x.id) : null, auto = x.art === 'auto';
    const sch = auto ? (Array.isArray(x.schwellen) ? x.schwellen : []).map(Number).filter((n, i, l) => l.indexOf(n) === i).sort((m, n) => m - n) : [];
    if (auto && (!sch.length || !sch.every((n) => Number.isInteger(n) && n >= 1 && n <= 100000))) throw fehler_(400, 'Bitte mindestens eine Stimmenzahl eintragen, zum Beispiel 50, 100, 150.');
    if (sch.length > 40) throw fehler_(400, 'Bitte höchstens 40 Gewinnschwellen eintragen.');
    const anzahl = zahl_(x.anzahl, 'Anzahl', 1, 9999); if (!Number.isInteger(anzahl)) throw fehler_(400, 'Anzahl: Bitte eine ganze Zahl eingeben.');
    let foto = alt ? alt.foto : '';
    if (x.foto === '') foto = '';
    else if (typeof x.foto === 'string' && x.foto.indexOf('data:') === 0) {
      if (x.foto.length > 400000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.foto)) throw fehler_(400, 'Das Foto konnte nicht gelesen werden.');
      foto = Utilities.getUuid(); anhaengen_('fotos', [[foto].concat(teilen_(x.foto))]);
    }
    const p = { id: alt ? alt.id : ++s.pid, name: text_(x.name, 'Bezeichnung', 60), text: text_(x.text, 'Beschreibung', 140, true), foto, anzahl, weg: alt ? alt.weg : 0, art: auto ? 'auto' : 'manuell', variante: x.variante === 'direkt' ? 'direkt' : 'zufall', schwellen: sch, aktiv: x.aktiv !== false };
    if (alt) s.preise[s.preise.indexOf(alt)] = p; else s.preise.push(p);
    // Neu eingetragene Schwellen dürfen nach „verpasst“ wieder zählen, wenn sie noch vor uns liegen
    p.schwellen.forEach((n) => { if (s.erledigt[p.id + '@' + n] === 'verpasst' && n > zaehler_(s)) delete s.erledigt[p.id + '@' + n]; });
    verpasste_(s);
  },
  preisLoeschen(s, b) { const p = preis_(s, b.id); s.preise = s.preise.filter((x) => x !== p); },
  teilnehmerName(s, b) {
    const nr = Number(b.nr), name = text_(b.name, 'Name', 30, true), g = geraete_(s), k = Object.keys(g).find((x) => g[x][0] === nr);
    if (!k) throw fehler_(404, 'Diese Nummer gibt es nicht.');
    g[k][1] = name; cache_().remove('G_' + s.key); namenAendern_(s, nr, name); SpreadsheetApp.flush(); geraeteMerken_(s, g);
    s.gew.forEach((x) => { if (x.nr === nr) x.name = name; });
  },
  teilnehmerSperren(s, b) { const nr = Number(b.nr); s.gesperrt = s.gesperrt.filter((n) => n !== nr); if (b.ja) s.gesperrt.push(nr); },
  umbenennen(s, b) { s.name = text_(b.name, 'Name der Veranstaltung', 60); s.datum = datum_(b.datum); },
  stimmenZuruecksetzen(s) {
    sichern_(s, 'vor Zurücksetzen der Abstimmung');
    s.r = leereRunde_(1); s.hist = []; s.ges = 0; s.demo = 0; s.musik = '';
    s.preise.forEach((p) => p.schwellen.forEach((n) => { if (s.erledigt[p.id + '@' + n] === 'verpasst') delete s.erledigt[p.id + '@' + n]; }));
  },
  allesZuruecksetzen(s) {
    if (istTest_(s)) throw fehler_(409, 'Im Testmodus bitte „Testdaten löschen“ benutzen.');
    sichern_(s, 'vor Zurücksetzen der Veranstaltung');
    const alt = s.key, n = neuerZustand_(s.id, 'V' + s.id + '.' + (Number(alt.split('.')[1]) + 1), s.name, s.datum);
    n.cfg = s.cfg; n.preise = s.preise.map((p) => Object.assign(p, { weg: 0 })); n.pid = s.pid;
    spurenLoeschen_(alt);
    Object.keys(s).forEach((k) => { delete s[k]; }); Object.assign(s, n);
  },

  /* ---- nur im Testmodus ---- */
  testStimmen(s, b) {
    nurTest_(s);
    const n = zahl_(b.anzahl, 'Anzahl', 1, 500), jetzt = Date.now(), z = [];
    if (s.r.phase !== 'laeuft') throw fehler_(409, 'Bitte zuerst die Abstimmung starten.');
    if (s.teiln + n > 5000) throw fehler_(409, 'Es gibt schon sehr viele Testteilnehmer. Bitte zuerst die Testdaten löschen.');
    const erlaubt = s.r.stich || WAHL, g = [zufall_(60) + 20, zufall_(60) + 20, zufall_(60) + 20], topf = [];
    erlaubt.forEach((w, i) => { for (let j = 0; j < g[i]; j++) topf.push(w); });
    const wahl = WAHL.indexOf(b.wahl) >= 0 ? b.wahl : null;
    for (let i = 0; i < n; i++) z.push({ t: jetzt, key: s.key, r: s.r.id, g: 'test' + Utilities.getUuid().replace(/-/g, ''), w: wahl || topf[zufall_(topf.length)], n: s.cfg.namen ? 'Testgast ' + (s.teiln + i + 1) : '' });
    zaehlen_(s, z);
  },
  testGewinner(s, b) {
    nurTest_(s);
    const nr = b.nr ? zahl_(b.nr, 'Teilnehmernummer', 1, 99999) : 0, name = text_(b.name, 'Name', 30, true);
    if (!nr && !name) throw fehler_(400, 'Bitte eine Nummer oder einen Namen eintragen.');
    let foto = ''; if (b.preisId) foto = preis_(s, b.preisId).foto;
    return { gewinner: gewinn_(s, { name: text_(b.preis, 'Testgewinn', 60), text: '', foto }, nr, name || (nr ? nameVon_(geraete_(s), nr) : ''), 'test') };
  },
  testSieg(s, b) {
    nurTest_(s); const w = WAHL.indexOf(b.wahl) >= 0 ? b.wahl : '90', r = leereRunde_(s.r.nr);
    r.id = ++s.rid; r.v = { 80: 24, 90: 21, '00': 19 }; r.v[w] = 57; r.phase = 'laeuft'; r.start = Date.now() - 60000; r.nrs = []; s.r = r; r.ende = Date.now(); r.phase = 'sieg'; r.sieger = w; r.siegAb = Date.now(); r.siegBis = r.siegAb + s.cfg.siegDauer * 1000;
  },
  testGleichstand(s) { nurTest_(s); const r = leereRunde_(s.r.nr); r.id = ++s.rid; r.start = Date.now() - 60000; r.v = { 80: 20, 90: 20, '00': 9 }; r.phase = 'laeuft'; s.r = r; beendeRunde_(s, Date.now()); },
  demo(s, b) { nurTest_(s); s.demo = b.an ? Date.now() + 10 * 60000 : 0; },
};

/* ================= Schnittstelle ================= */
const OFFEN = {
  stand: () => Object.assign(pub_(), { jetzt: Date.now() }),
  foto: (b) => { const x = zeilen_('fotos').find((y) => y.z[0] === String(b.id)); return { bild: x ? x.z.slice(1).join('') : '' }; },
  // Was gehört diesem Gerät? Nummer, Stimme der laufenden Runde, offene Gewinne mit Code
  ich: (b) => {
    if (!geraetOk_(b.g)) throw fehler_(400, 'Ungültiges Gerät.');
    const p = pub_(), id = aktuelleId_(), s = laden_(id), t = geraete_(s)[b.g], nr = t ? t[0] : 0, e = cache_().get('E_' + p.key + '_' + p.r.id + '_' + b.g), jetzt = Date.now();
    return { key: s.key, nr, name: t ? t[1] : '', runde: s.r.id, wahl: e ? JSON.parse(e).wahl || '' : '', dabei: nr ? s.r.nrs.indexOf(nr) >= 0 : false,
      gewinne: nr ? s.gew.filter((g) => g.nr === nr && !g.abgeholt && g.auf <= jetzt).map((g) => ({ id: g.id, preis: g.preis, text: g.text, foto: g.foto, code: g.code })) : [], abholung: s.cfg.abholung };
  },
  stimme: (b) => {
    const p = pub_(), jetzt = Date.now(), rid = Number(b.r);
    if (!geraetOk_(b.g) || WAHL.indexOf(b.w) < 0) throw fehler_(400, 'Diese Stimme konnte nicht gelesen werden.');
    const ek = 'E_' + p.key + '_' + rid + '_' + b.g, lesen = () => { const e = cache_().get(ek); if (!e) return null; const d = JSON.parse(e); if (d.spaet) { cache_().remove(ek); throw fehler_(410, 'Diese Runde ist schon vorbei.'); } return d; };
    const schon = lesen(); if (schon) return schon;
    if (b.key !== p.key || rid !== p.r.id || p.r.phase !== 'laeuft' || jetzt > p.r.ende) throw fehler_(410, p.r.phase === 'pause' ? 'Die Abstimmung macht gerade Pause.' : 'Diese Runde ist schon vorbei.');
    if (p.r.stich && p.r.stich.indexOf(b.w) < 0) throw fehler_(400, 'In der Stichwahl stehen nur zwei Jahrzehnte zur Wahl.');
    const ich = JSON.stringify({ t: jetzt, key: p.key, r: rid, g: b.g, w: b.w, n: p.cfg.namen ? text_(b.n, 'Name', 30, true) : '' });
    let fach = '';
    for (let i = 0; i < 24; i++) {
      if (!fach || cache_().get(fach) !== ich) { const d = lesen(); if (d) return d; for (let j = 0; j < 6; j++) { fach = FAECHER[zufall_(FAECHER.length)]; if (!cache_().get(fach)) break; } cache_().put(fach, ich, 60); }
      try { mitSperre_(() => { if (!cache_().get(ek)) arbeiten_(laden_(aktuelleId_()), false); }, 800); } catch (e) { if (e.status !== 503) throw e; }
      const d = lesen(); if (d) return d;
    }
    throw fehler_(503, 'Gerade sehr viel los. Bitte noch einmal versuchen.');
  },
};
const GESCHUETZT = {
  verwaltung: () => { pub_(); return verwaltung_(laden_(aktuelleId_())); },
  teilnehmer: () => {
    const s = laden_(aktuelleId_()), n = {}, t = istTest_(s);
    zeilen_(t ? 'tstimmen' : 'stimmen').forEach((x) => { if (x.z[1] === s.key && x.z[7].indexOf('gezählt') === 0) n[x.z[6]] = (n[x.z[6]] || 0) + 1; });
    return { liste: zeilen_(t ? 'tteilnehmer' : 'teilnehmer').filter((x) => x.z[0] === s.key).map((x) => ({ nr: Number(x.z[1]), name: x.z[3], zeit: Number(x.z[4]), stimmen: n[x.z[1]] || 0 })) };
  },
  veranstaltungen: () => ({ aktiv: meta_().aktiv, liste: zeilen_('stand').filter((x) => x.z[0] !== 'T').map((x) => { const s = JSON.parse(x.z.slice(3).join('')); return { id: s.id, name: s.name, datum: s.datum, archiv: x.z[1] === 'archiv', teiln: s.teiln, ges: s.ges, runden: s.hist.length, gewinner: s.gew.length }; }).reverse() }),
  veranstaltung: (b) => { if (String(b.id) === 'T') throw fehler_(404, 'Nicht gefunden.'); const s = JSON.parse(standZeile_(b.id).z.slice(3).join('')); return { id: s.id, name: s.name, datum: s.datum, teiln: s.teiln, ges: s.ges, hist: s.hist, gew: s.gew, preise: s.preise }; },
  sicherung: (b) => {
    const s = b.id ? JSON.parse(standZeile_(b.id).z.slice(3).join('')) : laden_(aktuelleId_()), t = istTest_(s);
    return { zustand: s, teilnehmer: zeilen_(t ? 'tteilnehmer' : 'teilnehmer').filter((x) => x.z[0] === s.key).map((x) => ({ nr: Number(x.z[1]), name: x.z[3], zeit: Number(x.z[4]) })),
      stimmen: zeilen_(t ? 'tstimmen' : 'stimmen').filter((x) => x.z[1] === s.key).map((x) => ({ zeit: Number(x.z[0]), runde: Number(x.z[2]), jahrzehnt: NAME[x.z[4].slice(1)] || '', nr: x.z[6], status: x.z[7] })) };
  },
};
// Aktionen rund um Modus und Veranstaltungen (immer innerhalb der Sperre)
const RAHMEN = {
  modus: (b) => {
    const m = meta_(), ziel = b.test ? 'test' : 'echt';
    if (m.modus !== ziel) {
      const s = laden_(aktuelleId_()); zaehlen_(s); weiter_(s, Date.now());
      if (s.r.phase === 'laeuft') AKTION.pausieren(s); // die Restzeit bleibt stehen, bis zurückgeschaltet wird
      s.demo = 0; speichern_(s); fertig_(); m.modus = ziel; metaSetzen_(m);
    }
    speichern_(laden_(aktuelleId_()));
  },
  testLeeren: () => {
    if (meta_().modus !== 'test') throw fehler_(409, 'Das geht nur im Testmodus.');
    const alt = laden_('T'), n = testZustand_(); n.cfg = alt.cfg; n.preise = alt.preise.map((p) => Object.assign(p, { weg: 0 })); n.pid = alt.pid;
    testLeeren_(); speichern_(n);
  },
  // Einstellungen und Gewinne aus der echten Veranstaltung in den Test übernehmen (nur Kopie)
  testKopieren: () => {
    if (meta_().modus !== 'test') throw fehler_(409, 'Das geht nur im Testmodus.');
    const e = laden_(meta_().aktiv), n = testZustand_(); n.cfg = e.cfg; if (e.preise.length) { n.preise = e.preise.map((p) => Object.assign(p, { weg: 0 })); n.pid = e.pid; }
    testLeeren_(); speichern_(n);
  },
  neueVeranstaltung: (b) => {
    const m = meta_(), name = text_(b.name, 'Name der Veranstaltung', 60), d = datum_(b.datum), alt = laden_(m.aktiv), id = String(++m.zaehler), s = neuerZustand_(id, 'V' + id + '.1', name, d);
    s.cfg = alt.cfg; if (b.gewinne) { s.preise = alt.preise.map((p) => Object.assign({}, p, { weg: 0 })); s.pid = alt.pid; }
    metaSetzen_(m); anhaengen_('stand', [[id, 'neu', name].concat(teilen_(JSON.stringify(s)))]); SpreadsheetApp.flush(); RAHMEN.freigeben({ id });
  },
  freigeben: (b) => {
    const m = meta_(), id = String(b.id), x = standZeile_(id); if (id === 'T') throw fehler_(400, 'Das ist der Testmodus.');
    if (m.aktiv !== id) {
      const alt = laden_(m.aktiv); zaehlen_(alt); weiter_(alt, Date.now()); if (alt.r.phase === 'laeuft') AKTION.pausieren(alt); speichern_(alt); fertig_();
      blatt_('stand').getRange(standZeile_(m.aktiv).zeile, 2).setValue('neu');
      const s = laden_(id);
      m.aktiv = id; metaSetzen_(m); blatt_('stand').getRange(x.zeile, 2).setValue('aktiv'); speichern_(s);
    }
    RAHMEN.modus({ test: false });
  },
  archivieren: (b) => { const id = String(b.id); if (id === meta_().aktiv || id === 'T') throw fehler_(409, 'Die freigegebene Veranstaltung kann nicht ins Archiv. Bitte zuerst eine andere freigeben.'); blatt_('stand').getRange(standZeile_(id).zeile, 2).setValue(b.ja ? 'archiv' : 'neu'); },
  veranstaltungLoeschen: (b) => {
    const id = String(b.id), m = meta_(); if (id === m.aktiv || id === 'T') throw fehler_(409, 'Die freigegebene Veranstaltung kann nicht gelöscht werden.');
    const x = standZeile_(id), s = JSON.parse(x.z.slice(3).join(''));
    sichern_(s, 'vor Löschen der Veranstaltung');
    cache_().remove('S_' + id); loeschen_('stand', [x.zeile]); spurenLoeschen_(s.key);
  },
};

function bearbeite_(r) {
  const weg = String(r.weg), b = r.daten || {};
  if (Object.prototype.hasOwnProperty.call(OFFEN, weg)) return OFFEN[weg](b);
  const ich = wer_(r.token);
  if (!ich) throw fehler_(401, 'Bitte neu anmelden.');
  if (weg === 'wer') return { benutzer: ich };
  if (Object.prototype.hasOwnProperty.call(GESCHUETZT, weg)) return GESCHUETZT[weg](b);
  if (Object.prototype.hasOwnProperty.call(RAHMEN, weg)) return mitSperre_(() => { RAHMEN[weg](b); return { stand: verwaltung_(laden_(aktuelleId_())) }; });
  if (Object.prototype.hasOwnProperty.call(AKTION, weg)) {
    return mitSperre_(() => {
      const s = laden_(aktuelleId_());
      if (b.key && b.key !== s.key) throw fehler_(409, 'Inzwischen wurde umgeschaltet. Bitte noch einmal schauen.');
      const letzte = s.r.id, phase = s.r.phase;
      zaehlen_(s); weiter_(s, Date.now());
      let extra;
      try { extra = AKTION[weg](s, b); } catch (e) { if (s.r.id !== letzte || s.r.phase !== phase || _ergebnis) speichern_(s); fertig_(); throw e; }
      speichern_(s); fertig_();
      return Object.assign({ stand: verwaltung_(s) }, extra || {});
    });
  }
  throw fehler_(404, 'Nicht gefunden.');
}
function doGet() { return antwort_({ status: 200, daten: { app: 'Zeitreise – Die Musikbörse' } }); }
function doPost(e) {
  try {
    return antwort_({ status: 200, daten: bearbeite_(JSON.parse(e.postData.contents)) });
  } catch (err) {
    if (!err.status) console.error(err && err.stack || err);
    return antwort_({ status: err.status || 500, fehler: err.status ? err.message : 'Da ging etwas schief. Bitte noch einmal versuchen.' });
  }
}
function antwort_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
