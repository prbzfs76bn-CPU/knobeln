'use strict';
const app = document.getElementById('app'), fenster = document.getElementById('fenster'), box = document.getElementById('meldung'), W = ZR.WAHL;
let s = null, ansicht = 'steuern', nr = 0, geladen = 0;
const GAST = new URL('../', location.href).href, LIVE = new URL('../live/', location.href).href;

// ---------- Hilfen ----------
function el(art, attr, ...kinder) {
  const e = document.createElement(art);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'value' || k === 'checked') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat(3).filter((x) => x !== null && x !== undefined && x !== false && x !== '')); return e;
}
let mt; function meldung(t, lang) { (fenster.open ? fenster : document.body).append(box); box.textContent = t; box.className = 'an'; clearTimeout(mt); mt = setTimeout(() => { box.className = ''; }, lang ? 6000 : 2400); }
async function api(weg, daten) {
  try { const d = await ZR.rufen(weg, daten, knobel.token()); if (d.stand) { nr++; s = d.stand; geladen = Date.now(); } return d; }
  catch (e) { if (e.status === 401) { knobel.token(''); zu(); anmelden(); } throw e; }
}
async function tun(knopf, fn, ok) { if (knopf && knopf.disabled) return; if (knopf) knopf.disabled = true; try { await fn(); if (ok) meldung(ok); } catch (e) { meldung(e.message, true); } finally { if (knopf) knopf.disabled = false; } }
const mach = (weg, daten, ok) => (e) => tun(e && e.currentTarget, async () => { await api(weg, { ...daten, key: s.key }); zeichnen(); }, ok);
function auf(...i) { document.body.append(box); fenster.replaceChildren(...i.flat().filter(Boolean)); if (!fenster.open) fenster.showModal(); fenster.scrollTop = 0; }
function zu() { document.body.append(box); if (fenster.open) fenster.close(); }
const setz = (ziel, ...k) => ziel.replaceChildren(...k.flat().filter(Boolean));
const b = (text, klasse, fn, attr) => el('button', { type: 'button', class: 'b ' + (klasse || ''), onclick: fn, ...attr }, text);
function form(senden, ...k) { const f = el('form', { novalidate: true }, ...k); f.onsubmit = (e) => { e.preventDefault(); const x = f.querySelector('[type=submit]'); tun(x, () => senden(f)); }; return f; }
const feld = (titel, name, attr) => el('label', {}, titel, el('input', { name, autocomplete: 'off', ...attr }));
const ok = (t, k) => el('button', { type: 'submit', class: 'b ' + (k || 'weiss') }, t);
const schliessen = (t) => b(t || 'Abbrechen', '', zu);
function fragen(titel, text, knopf, fn, meld) { auf(el('h2', {}, titel), el('p', {}, text), el('div', { class: 'knoepfe' }, b(knopf, 'rot haupt', (e) => tun(e.currentTarget, async () => { await fn(); zu(); zeichnen(); }, meld)), schliessen())); }
const zahl = (t) => Number(String(t).trim().replace(',', '.')), komma = (n) => String(n).replace('.', ',');
const datumZeit = (t) => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), uhrzeit = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const tag = (d) => (d ? d.split('-').reverse().join('.') : ''), test = () => s.modus === 'test';
const summe = (v) => W.reduce((a, w) => a + v[w], 0);

// ---------- Anmeldung: gleiche Zugangsdaten wie die Knobel-App ----------
function anmelden() {
  s = null;
  app.replaceChildren(el('div', { class: 'login' }, el('img', { src: '../bild/zeitreise.webp', alt: 'ZEITREISE' }), el('div', { class: 'karte' }, el('h2', {}, 'Verwaltung'), el('p', { class: 'hell', style: 'margin-bottom:14px' }, 'Benutzername und Passwort sind dieselben wie bei der Knobel-App.'),
    form(async (f) => { const d = await knobel.rufen('POST', 'anmelden', { name: f.benutzer.value, passwort: f.passwort.value }); knobel.token(d.token); await start(); },
      feld('Benutzername', 'benutzer', { autocomplete: 'username', autocapitalize: 'none' }), feld('Passwort', 'passwort', { type: 'password', autocomplete: 'current-password' }), ok('Anmelden', 'weiss voll')))));
}
async function start() {
  if (!knobel.token()) { anmelden(); return; }
  try { s = await api('verwaltung'); geladen = Date.now(); rahmen(); zeichnen(); } catch (e) { if (e.status !== 401) app.replaceChildren(el('div', { class: 'login' }, el('div', { class: 'karte' }, el('h2', {}, 'Keine Verbindung'), el('p', {}, e.message), b('Erneut versuchen', 'weiss voll', start)))); }
}
// Stand alle paar Sekunden holen; Serveruhr nebenbei abgleichen
setInterval(async () => {
  if (!s || document.hidden) return;
  const n = nr; try { const d = await ZR.rufen('verwaltung', {}, knobel.token()); if (n !== nr) return; const neu = JSON.stringify(d) !== JSON.stringify(s); s = d; geladen = Date.now(); if (neu) zeichnen(true); } catch (e) { if (e.status === 401) anmelden(); }
}, 3500);
const uhrAbgleich = () => { ZR.rufen('stand').catch(() => {}); }; uhrAbgleich(); setInterval(uhrAbgleich, 300000);
setInterval(() => { if (!s) return; const u = document.getElementById('restuhr'); if (u) u.textContent = restText(); const v = document.getElementById('netz'); if (v) v.hidden = Date.now() - geladen < 25000; }, 500);

// ---------- Rahmen ----------
let inhalt;
function rahmen() {
  inhalt = el('main');
  app.replaceChildren(el('div', { class: 'kopf' }, el('div', {}, el('img', { class: 'l', src: '../bild/logo-zeitreise.png', alt: '' }), el('div', { class: 't' }, el('img', { class: 'z', src: '../bild/zeitreise.webp', alt: 'ZEITREISE' }), el('p', { id: 'vname' })),
    b('Abmelden', '', () => { knobel.token(''); anmelden(); }))), el('div', { id: 'modusband' }), el('nav', { id: 'nav' }), inhalt);
}
const REITER = [['steuern', 'Steuern'], ['gewinne', 'Gewinne'], ['statistik', 'Statistik'], ['mehr', 'Mehr']];
function zeichnen(still) {
  if (!s) return; if (!inhalt || !inhalt.isConnected) rahmen();
  // Beim automatischen Auffrischen keine Eingabe unterbrechen
  if (still && (fenster.open || (document.activeElement && inhalt.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox'))) { kopf(); return; }
  kopf(); ({ steuern, gewinne, statistik, mehr })[ansicht](still);
}
function kopf() {
  document.getElementById('vname').textContent = s.name; const m = document.getElementById('modusband'); m.className = 'modus ' + (test() ? 'test' : 'echt'); m.textContent = test() ? 'TESTMODUS – nichts davon zählt' : 'Veranstaltungsmodus – alles ist echt';
  document.getElementById('nav').replaceChildren(...REITER.map(([id, t]) => el('button', { type: 'button', class: ansicht === id ? 'an' : '', onclick: () => { ansicht = id; scrollTo(0, 0); zeichnen(); } }, t)), el('button', { type: 'button', onclick: () => { location.href = '../../verwaltung.html'; } }, 'Knobeln'));
}

// ---------- Steuern ----------
const PHASE = { bereit: 'Bereit zum Start', laeuft: 'Abstimmung läuft', pause: 'Pausiert', gleichstand: 'Gleichstand', sieg: 'Siegeranzeige', ende: 'Runde beendet' };
function restText() { const r = s.r; return r.phase === 'laeuft' ? ZR.zeit(r.ende - ZR.jetzt()) : r.phase === 'pause' ? ZR.zeit(r.rest) : r.phase === 'sieg' ? ZR.zeit(r.siegBis - ZR.jetzt()) : ''; }
function balken(v, wer) { const p = ZR.prozente(v, wer); return W.map((w) => el('div', { class: 'bal j' + w }, el('span', {}, ZR.NAME[w]), el('i', { style: '--b:' + p[w] + '%' }), el('b', {}, p[w] + ' % · ' + v[w]))); }
function taste(t, klasse, fn, aus) { return el('button', { type: 'button', class: klasse, disabled: !!aus, onclick: fn }, t); }
// Testfunktionen gibt es nur im Testmodus: vorher umschalten
function imTest(fn) { return (e) => { if (test()) return fn(e); auf(el('h2', {}, 'In den Testmodus wechseln?'), el('p', {}, s.r.phase === 'laeuft' ? 'Achtung: Die laufende Abstimmung wird pausiert. Leinwand und Handys zeigen dann den Test.' : 'Leinwand und Handys zeigen dann den Test. Echte Stimmen und Gewinne bleiben unberührt.'), el('div', { class: 'knoepfe' }, b('Testmodus an', 'gold', (x) => tun(x.currentTarget, async () => { await api('modus', { test: true }); zu(); zeichnen(); fn(); })), schliessen())); }; }
function steuern() {
  const r = s.r, ph = r.phase, lauf = ph === 'laeuft', zeigt = s.shows.length > 0;
  const wechseln = (ziel) => () => { if (test() === ziel) return; if (ziel) imTest(() => {})(); else auf(el('h2', {}, 'In den Veranstaltungsmodus wechseln?'), el('p', {}, 'Ab dann zählt alles echt. Testdaten bleiben getrennt und sind nicht mehr zu sehen.'), el('div', { class: 'knoepfe' }, b('Veranstaltungsmodus an', 'gruen', (x) => tun(x.currentTarget, async () => { await api('modus', { test: false }); zu(); zeichnen(); }, 'Jetzt ist alles echt')), schliessen())); };
  setz(inhalt, 
    el('div', { id: 'netz', class: 'karte achtung', hidden: true }, 'Keine Verbindung – die Anzeige hier ist nicht aktuell.'),
    zeigt && el('div', { class: 'karte achtung' }, el('h2', {}, 'Gewinneranzeige läuft auf der Leinwand'), b('Anzeige beenden', 'gold voll', mach('showEnde', {}, 'Zurück zur Abstimmung'))),
    ph === 'gleichstand' && el('div', { class: 'karte achtung' }, el('h2', {}, 'Gleichstand – wer gewinnt?'), el('div', { class: 'tasten' }, r.gleich.map((w) => taste(ZR.NAME[w], { 80: 'pi', 90: 'li', '00': 'bl' }[w], mach('entscheiden', { wahl: w }))), taste('Stichwahl starten', 'gold', mach('stichwahl', {}, 'Die Stichwahl läuft')))),
    el('div', { class: 'karte' }, el('div', { class: 'stand' }, el('strong', {}, (r.stich ? 'Stichwahl' : 'Runde ' + r.nr) + ': ' + (ph === 'sieg' && r.sieger ? ZR.NAME[r.sieger] + ' gewinnen' : ph === 'sieg' ? 'keine Stimmen' : PHASE[ph])), el('span', { class: 'uhr', id: 'restuhr' }, restText())), balken(r.v, r.stich),
      el('div', { class: 'info' }, el('span', {}, summe(r.v) + ' Stimmen in dieser Runde'), el('span', {}, s.teiln + ' Teilnehmer'), s.cfg.gewinnspiel && s.naechste && el('span', {}, 'Nächste Verlosung in ' + s.naechste.fehlen + ' Stimmen')),
      (lauf || ph === 'pause') && el('div', { class: 'knoepfe' }, b('Timer zurücksetzen', 'gold', mach('restzeit', { minuten: r.stich ? s.cfg.stichDauer : s.cfg.dauer }, 'Der Timer läuft wieder von vorn')), b('Restzeit ändern', '', () => auf(el('h2', {}, 'Restzeit ändern'), form(async (f) => { await api('restzeit', { minuten: zahl(f.m.value), key: s.key }); zu(); zeichnen(); }, feld('Noch wie viele Minuten?', 'm', { inputmode: 'decimal', value: Math.max(1, Math.round((lauf ? r.ende - ZR.jetzt() : r.rest) / 60000)) }), el('div', { class: 'knoepfe' }, ok('Übernehmen'), schliessen())))))),
    el('div', { class: 'karte' }, el('h2', {}, 'Jetzt läuft: ' + (s.laeuft ? ZR.NAME[s.laeuft] : 'noch offen')),
      el('div', { class: 'wahl2', style: 'margin-bottom:8px' }, el('button', { type: 'button', class: s.musik ? '' : 'an', onclick: mach('musik', { wahl: '' }, 'Die höchste Prozentzahl bestimmt') }, 'Abstimmung bestimmt'), W.map((w) => el('button', { type: 'button', style: 'min-width:80px', class: s.musik === w ? 'an' : '', onclick: mach('musik', { wahl: w }, 'Die Leinwand zeigt jetzt: ' + ZR.NAME[w]) }, ZR.NAME[w]))),
      el('p', { class: 'hell' }, s.musik ? 'Von dir gewählt – gilt, bis die nächste Runde einen Sieger hat.' : 'Die höchste Prozentzahl gewinnt. Tipp ein Jahrzehnt an, um es selbst zu bestimmen.')),
    el('div', { class: 'tasten', style: 'margin-bottom:14px' },
      taste('Abstimmung starten', 'gr', mach('starten', {}, 'Die Abstimmung läuft'), !['bereit', 'ende', 'sieg'].includes(ph)), taste('Abstimmung pausieren', 'or', mach('pausieren', {}, 'Pausiert'), !lauf), taste('Abstimmung fortsetzen', 'gr', mach('fortsetzen', {}, 'Es geht weiter'), ph !== 'pause'), taste('Abstimmung beenden', 'ro', () => fragen('Abstimmung jetzt beenden?', 'Der Sieger erscheint sofort auf der Leinwand.', 'Ja, beenden', () => api('beenden', { key: s.key })), !lauf && ph !== 'pause'),
      taste('Neue Runde', 'li', () => (lauf || ph === 'pause' ? fragen('Neue Runde starten?', 'Die laufende Runde wird gespeichert und ohne Siegeranzeige beendet. Die Stimmen beginnen wieder bei null.', 'Ja, neue Runde', () => api('neueRunde', { key: s.key })) : mach('neueRunde', {}, 'Neue Runde läuft')()), ph === 'gleichstand'),
      taste('Testmodus', test() ? 'gold wahl' : '', wechseln(true)), taste('Veranstal\u00adtungsmodus', test() ? '' : 'gr wahl', wechseln(false)),
      el('button', { type: 'button', class: 'pi', onclick: qr }, 'QR-Code anzeigen'),
      taste('Gewinner auslosen', 'gold breit', auslosen, !s.cfg.gewinnspiel),
      el('a', { class: 'bl', href: LIVE, target: '_blank', rel: 'noopener' }, 'Live-Anzeige öffnen'), taste(s.demo ? 'Vorführung stoppen' : 'Live-Diagramm testen', 'pi', imTest((e) => mach('demo', { an: !s.demo }, s.demo ? 'Vorführung aus' : 'Die Säulen bewegen sich jetzt auf der Leinwand')(e))), taste('Testgewinner anzeigen', 'li', imTest(testgewinner))),
    test() && testkarte());
}
function testkarte() {
  const sim = (n) => (e) => { const w = document.getElementById('simw').value; return mach('testStimmen', { anzahl: n, wahl: w }, n + (n === 1 ? ' Teststimme' : ' Teststimmen') + ' abgegeben')(e); };
  const alt = testkarte.w || '';
  return el('div', { class: 'karte achtung' }, el('h2', {}, 'Ausprobieren'),
    el('label', {}, 'Teststimmen für', el('select', { id: 'simw', onchange: (e) => { testkarte.w = e.target.value; e.target.blur(); } }, [['', 'Zufällig gemischt'], ['80', '80er'], ['90', '90er'], ['00', '2000er']].map(([v, t]) => el('option', { value: v, selected: v === alt }, t)))),
    el('div', { class: 'wahl2' }, [1, 10, 50, 100, 200, 500].map((n) => el('button', { type: 'button', style: 'min-width:80px', disabled: s.r.phase !== 'laeuft', onclick: sim(n) }, '+' + n))), s.r.phase !== 'laeuft' && el('p', { class: 'hell', style: 'margin-bottom:12px' }, 'Für Teststimmen muss die Abstimmung laufen.'),
    el('h3', {}, 'Siegeranzeige testen'), el('div', { class: 'wahl2' }, W.map((w) => el('button', { type: 'button', onclick: mach('testSieg', { wahl: w }, 'Läuft auf der Leinwand') }, ZR.NAME[w])), el('button', { type: 'button', onclick: mach('testGleichstand', {}) }, 'Gleichstand')),
    el('h3', {}, 'Countdown testen'), el('div', { class: 'wahl2' }, el('button', { type: 'button', disabled: s.r.phase !== 'laeuft', onclick: mach('restzeit', { minuten: 0.25 }, 'Noch 15 Sekunden') }, 'Auf 15 Sekunden setzen')),
    el('h3', {}, 'Handy testen'), el('p', { class: 'hell' }, 'QR-Code scannen und abstimmen. Dann bei „Testgewinner anzeigen“ deine Teilnehmernummer eintragen: Dein Handy meldet den Gewinn.'),
    el('div', { class: 'knoepfe' }, b('Echte Gewinne hierher kopieren', '', () => fragen('Gewinne in den Test kopieren?', 'Deine echten Gewinne und Einstellungen werden als Kopie zum Testen übernommen. Bisherige Testdaten werden gelöscht.', 'Ja, kopieren', () => api('testKopieren'), 'Kopiert')), b('Alle Testdaten löschen', 'rot', () => fragen('Alle Testdaten löschen?', 'Teststimmen, Testteilnehmer und Testgewinner werden gelöscht. Echte Daten bleiben unberührt.', 'Ja, löschen', () => api('testLeeren'), 'Testdaten gelöscht'))));
}
function testgewinner() {
  auf(el('h2', {}, 'Testgewinner anzeigen'), form(async (f) => { await api('testGewinner', { nr: f.nr.value.trim(), name: f.gname.value, preis: f.preis.value, key: s.key }); zu(); zeichnen(); meldung('Läuft jetzt auf der Leinwand'); },
    feld('Teilnehmernummer', 'nr', { inputmode: 'numeric', value: '87' }), feld('Name (freiwillig)', 'gname', { maxlength: 30 }), feld('Testgewinn', 'preis', { maxlength: 60, value: 'Getränkegutschein' }), el('div', { class: 'knoepfe' }, ok('Auf der Leinwand zeigen', 'gold'), schliessen())));
}
function qr() {
  auf(el('h2', {}, 'QR-Code für die Gäste'), el('img', { class: 'qrgross', src: '../bild/qr.svg', alt: 'QR-Code' }), el('p', { style: 'text-align:center;overflow-wrap:anywhere' }, GAST), el('p', { class: 'hell' }, 'Dieser Code bleibt immer gleich – du kannst ihn schon drucken.'),
    el('div', { class: 'knoepfe' }, el('a', { class: 'b weiss', href: '../druck/QR-Code-Zeitreise.png', download: true }, 'Als Bild'), el('a', { class: 'b weiss', href: '../druck/QR-Code-Zeitreise.pdf', target: '_blank' }, 'Als PDF'), schliessen('Schließen')));
}
let zuletzt = null, kreis = null;
function auslosen() {
  const l = s.preise.filter((p) => p.aktiv && p.weg < p.anzahl);
  if (!l.length) { auf(el('h2', {}, 'Noch kein Gewinn da'), el('p', {}, 'Trage zuerst unter „Gewinne“ einen Gewinn ein.'), el('div', { class: 'knoepfe' }, b('Gewinn eintragen', 'gold', () => { zu(); ansicht = 'gewinne'; zeichnen(); preisFenster(); }), schliessen())); return; }
  if (!l.some((p) => p.id === zuletzt)) zuletzt = (l.find((p) => p.art === 'manuell') || l[0]).id; kreis = kreis || s.cfg.kreis;
  const n = s.topf[kreis];
  auf(el('h2', {}, 'Gewinner auslosen'), el('h3', {}, 'Was wird verlost?'), el('div', { class: 'wahl2' }, l.map((p) => el('button', { type: 'button', class: p.id === zuletzt ? 'an' : '', onclick: () => { zuletzt = p.id; auslosen(); } }, p.name + ' (noch ' + (p.anzahl - p.weg) + ')'))),
    el('h3', {}, 'Wer kann gewinnen?'), el('div', { class: 'wahl2' }, [['runde', 'Teilnehmer dieser Runde'], ['alle', 'Alle Teilnehmer des Abends']].map(([k, t]) => el('button', { type: 'button', class: kreis === k ? 'an' : '', onclick: () => { kreis = k; auslosen(); } }, t + ' (' + s.topf[k] + ')'))),
    el('div', { class: 'tasten' }, taste('Gewinner auslosen', 'gold breit', (e) => tun(e.currentTarget, async () => { const d = await api('auslosen', { preis: zuletzt, kreis, key: s.key }); zu(); zeichnen(); meldung('Die Show läuft! Gewinner: Nr. ' + ZR.nummer(d.gewinner.nr) + (d.gewinner.name ? ' – ' + d.gewinner.name : ''), true); }), !n)), !n && el('p', { style: 'margin-top:10px' }, 'In diesem Kreis kann gerade niemand gewinnen.'), el('div', { class: 'knoepfe' }, schliessen()));
}

// ---------- Gewinne ----------
let suche = '';
function gewinne() {
  const offen = s.preise.reduce((a, p) => a + (p.aktiv ? p.anzahl - p.weg : 0), 0), liste = el('div');
  const zeig = () => { const q = suche.trim().toUpperCase(), l = [...s.gew].reverse().filter((g) => !q || g.code.includes(q) || (g.nr && ZR.nummer(g.nr).includes(q)) || g.name.toUpperCase().includes(q) || g.preis.toUpperCase().includes(q));
    liste.replaceChildren(...(l.length ? l.map(gewinnerZeile) : [el('p', { class: 'hell' }, s.gew.length ? 'Nichts gefunden.' : 'Noch keine Gewinner.')])); };
  setz(inhalt, 
    !s.cfg.gewinnspiel && el('div', { class: 'karte achtung' }, el('p', {}, 'Das Gewinnspiel ist ausgeschaltet.'), b('Einschalten', 'gold', mach('einstellungen', { cfg: { gewinnspiel: true } }, 'Gewinnspiel an'))),
    el('div', { class: 'karte' }, el('h2', {}, test() ? 'Testgewinne' : 'Gewinne'), el('p', { class: 'hell' }, offen + ' noch zu gewinnen'), s.preise.map(preisZeile), el('div', { style: 'margin-top:12px' }, b('Gewinn hinzufügen', 'gold voll', () => preisFenster()))),
    el('div', { class: 'karte' }, el('h2', {}, 'Gewinnerliste'), s.gew.length > 3 && el('input', { type: 'search', placeholder: 'Code, Nummer oder Name suchen', 'aria-label': 'Gewinner suchen', value: suche, oninput: (e) => { suche = e.target.value; zeig(); } }), liste));
  zeig();
}
function preisZeile(p) {
  const bild = p.foto && el('img', { alt: '', hidden: true }); if (bild) ZR.foto(p.foto).then((d) => { if (d) { bild.src = d; bild.hidden = false; } });
  const auto = p.art === 'auto', st = p.schwellen.map((n) => { const e = s.erledigt[p.id + '@' + n]; return n + (e === 'gewonnen' ? ' ✓' : e === 'verpasst' ? ' (schon vorbei)' : ''); }).join(', ');
  return el('div', { class: 'zeile' }, bild, el('div', { class: 'm' }, el('strong', {}, p.name), ' ', !p.aktiv ? el('span', { class: 'marke' }, 'aus') : p.weg >= p.anzahl ? el('span', { class: 'marke' }, 'alle weg') : '', el('div', { class: 'hell' }, (p.anzahl - p.weg) + ' von ' + p.anzahl + ' übrig'), el('div', { class: 'hell' }, auto ? (p.variante === 'direkt' ? 'Direktgewinn' : 'Verlosung') + ' bei Stimme ' + st : 'Von Hand auslosen')),
    b('Bearbeiten', '', () => preisFenster(p)), b(p.aktiv ? 'Ausschalten' : 'Einschalten', '', mach('preisSpeichern', { preis: { ...p, foto: undefined, aktiv: !p.aktiv } })));
}
function gewinnerZeile(g) {
  const warte = g.auf > ZR.jetzt();
  return el('div', { class: 'zeile' }, el('div', {}, el('strong', {}, (g.nr ? 'Nr. ' + ZR.nummer(g.nr) : '') + (g.nr && g.name ? ' – ' : '') + g.name), el('div', {}, g.preis), el('div', { class: 'hell' }, datumZeit(g.zeit) + ' · ' + { manuell: 'von Hand', auto: 'bei Stimme ' + g.schwelle, direkt: 'Direktgewinn Stimme ' + g.schwelle, test: 'Testgewinner' }[g.weg]), el('span', { class: 'code' }, g.code), ' ', g.abgeholt ? el('span', { class: 'marke g' }, 'abgeholt ' + uhrzeit(g.abgeholt)) : el('span', { class: 'marke o' }, warte ? 'läuft gerade' : 'noch nicht abgeholt')),
    b(g.abgeholt ? 'Doch nicht abgeholt' : 'Abgeholt', g.abgeholt ? '' : 'gruen', mach('abgeholt', { id: g.id, ja: !g.abgeholt })), b('Mehr', '', () => auf(el('h2', {}, 'Gewinner ' + (g.nr ? 'Nr. ' + ZR.nummer(g.nr) : g.name)), el('div', { class: 'knoepfe' }, b('Noch einmal auf der Leinwand zeigen', '', (e) => tun(e.currentTarget, async () => { await api('showNochmal', { id: g.id, key: s.key }); zu(); zeichnen(); }, 'Läuft gleich')), b('Aus der Liste löschen', 'rot', () => fragen('Gewinner löschen?', 'Der Gewinn kommt zurück in den Vorrat und verschwindet vom Handy des Gewinners.', 'Ja, löschen', () => api('gewinnerLoeschen', { id: g.id, key: s.key }), 'Gelöscht')), schliessen('Schließen')))));
}
async function verkleinern(datei) {
  const url = URL.createObjectURL(datei), i = new Image(); try { i.src = url; await i.decode(); } catch { throw new Error('Bitte ein Foto als JPG oder PNG wählen.'); } finally { URL.revokeObjectURL(url); }
  const f = Math.min(1, 900 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * f); c.height = Math.round(i.naturalHeight * f); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
  for (let q = 0.85; ; q -= 0.12) { const d = c.toDataURL('image/jpeg', q); if (d.length < 280000 || q < 0.3) return d; }
}
function preisFenster(p) {
  const w = p ? { ...p } : { name: '', text: '', anzahl: 1, art: 'manuell', variante: 'zufall', schwellen: [], aktiv: true }; let foto; // undefined = unverändert
  const vorschau = el('img', { alt: '', hidden: true, style: 'max-height:150px;max-width:100%;border-radius:12px;display:block;margin-bottom:8px' }); if (w.foto) ZR.foto(w.foto).then((d) => { if (d && foto === undefined) { vorschau.src = d; vorschau.hidden = false; } });
  const datei = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => { const x = e.target.files[0]; if (x) tun(null, async () => { foto = await verkleinern(x); vorschau.src = foto; vorschau.hidden = false; }); } });
  const artBox = el('div'), autoBox = el('div'), varBox = el('div', { class: 'wahl2' }), wahl = (ziel, l, k) => ziel.replaceChildren(...l.map(([v, t]) => el('button', { type: 'button', class: w[k] === v ? 'an' : '', onclick: () => { w[k] = v; zeig(); } }, t)));
  const sch = el('input', { name: 'sch', inputmode: 'text', placeholder: 'z. B. 50, 100, 150', value: w.schwellen.join(', ') });
  artBox.className = 'wahl2';
  autoBox.append(varBox, el('p', { class: 'hell', id: 'varT' }), el('label', {}, 'Bei welcher Stimmenzahl? (mehrere mit Komma)', sch), el('p', { class: 'hell' }, 'Gezählt werden ' + (s.cfg.zaehlung === 'runde' ? 'die Stimmen der laufenden Runde' : 'alle Stimmen des Abends') + '. Gerade: ' + (s.cfg.zaehlung === 'runde' ? s.r.teilnehmer : s.ges) + '. Umstellen kannst du das unter „Mehr“.'));
  const zeig = () => { wahl(artBox, [['manuell', 'Von Hand auslosen'], ['auto', 'Automatisch']], 'art'); wahl(varBox, [['zufall', 'Zufallsauslosung'], ['direkt', 'Direktgewinn']], 'variante'); autoBox.hidden = w.art !== 'auto'; autoBox.querySelector('#varT').textContent = w.variante === 'direkt' ? 'Wer genau diese Stimme abgibt, gewinnt.' : 'Ist die Stimmenzahl erreicht, wird ein Teilnehmer ausgelost.'; };
  auf(el('h2', {}, p ? 'Gewinn bearbeiten' : 'Neuer Gewinn'), form(async (f) => {
    const l = sch.value.split(/[^0-9]+/).filter(Boolean).map(Number), anz = zahl(f.anzahl.value); if (w.art === 'auto' && l.length > anz) throw new Error('Du hast ' + l.length + ' Stimmenzahlen, aber nur ' + anz + ' Stück. Bitte die Anzahl erhöhen.');
    await api('preisSpeichern', { preis: { id: w.id, name: f.pname.value, text: f.text.value, anzahl: anz, art: w.art, variante: w.variante, schwellen: l, aktiv: w.aktiv, foto }, key: s.key }); zu(); zeichnen(); meldung('Gespeichert');
  }, feld('Bezeichnung', 'pname', { value: w.name, maxlength: 60, placeholder: 'z. B. Getränkegutschein' }), feld('Beschreibung (freiwillig)', 'text', { value: w.text, maxlength: 140 }), feld('Wie viele gibt es davon?', 'anzahl', { value: w.anzahl, inputmode: 'numeric' }),
  el('h3', {}, 'Foto (freiwillig)'), vorschau, datei, el('div', { class: 'wahl2' }, el('button', { type: 'button', onclick: () => datei.click() }, 'Foto wählen'), el('button', { type: 'button', onclick: () => { foto = ''; vorschau.hidden = true; } }, 'Ohne Foto')), el('h3', {}, 'Auslosung'), artBox, autoBox,
  el('div', { class: 'knoepfe' }, ok('Speichern', 'gold'), schliessen()), p && el('div', { class: 'knoepfe' }, b('Gewinn entfernen', 'rot', () => fragen('„' + p.name + '“ entfernen?', 'Bereits ausgeloste Gewinner bleiben in der Gewinnerliste.', 'Ja, entfernen', () => api('preisLoeschen', { id: p.id, key: s.key }), 'Entfernt')))));
  zeig();
}

// ---------- Statistik ----------
let tn = null;
function statistik(still) {
  const r = s.r, v = ZR.vorn(r.v), ab = s.gew.filter((g) => g.abgeholt).length, k = (z, t) => el('div', {}, el('b', {}, String(z)), el('span', {}, t)), ges = { 80: 0, 90: 0, '00': 0 };
  s.hist.forEach((h) => W.forEach((w) => { ges[w] += h.v[w]; })); if (['laeuft', 'pause'].includes(r.phase)) W.forEach((w) => { ges[w] += r.v[w]; });
  const tnBox = el('div', { id: 'tn' });
  setz(inhalt, 
    el('div', { class: 'karte' }, el('h2', {}, 'Runde ' + r.nr), balken(r.v, r.stich), el('div', { class: 'kacheln', style: 'margin-top:12px' }, k(summe(r.v), 'Stimmen in dieser Runde'), k(!v ? '–' : v === 'gleich' ? 'Gleichstand' : ZR.NAME[v], 'aktuell vorn'), el('div', {}, el('b', { id: 'restuhr' }, restText() || '–'), el('span', {}, 'verbleibende Zeit')), k(s.naechste ? s.naechste.schwelle : '–', 'nächste Gewinnschwelle'), k(s.naechste ? s.naechste.fehlen : '–', 'Stimmen fehlen bis dahin'))),
    el('div', { class: 'karte' }, el('h2', {}, 'Ganzer Abend'), balken(ges), el('div', { class: 'kacheln', style: 'margin-top:12px' }, k(s.teiln, 'Teilnehmer'), k(s.ges, 'Stimmen insgesamt'), k(new Set(s.hist.map((h) => h.nr)).size, 'Runden beendet'), k(s.preise.reduce((a, p) => a + (p.aktiv ? p.anzahl - p.weg : 0), 0), 'Gewinne verfügbar'), k(s.gew.length, 'Gewinne ausgelost'), k(ab, 'Gewinne abgeholt'))),
    el('div', { class: 'karte' }, el('h2', {}, 'Vergangene Runden'), rundenTabelle(s.hist)),
    el('div', { class: 'karte' }, el('h2', {}, 'Teilnehmer'), tnBox),
    el('div', { class: 'karte' }, el('h2', {}, 'Für Excel speichern'), exportKnoepfe()));
  teilnehmer(tnBox, still);
}
function rundenTabelle(h) {
  if (!h.length) return el('p', { class: 'hell' }, 'Noch keine Runde beendet.');
  return el('div', { class: 'tab' }, el('table', {}, el('tr', {}, el('th', {}, 'Runde'), el('th', {}, 'Ende'), W.map((w) => el('th', { class: 'r' }, ZR.NAME[w])), el('th', {}, 'Sieger')), [...h].reverse().map((x) => { const p = ZR.prozente(x.v); return el('tr', {}, el('td', {}, x.nr + (x.stich ? ' Stichwahl' : '')), el('td', {}, uhrzeit(x.ende)), W.map((w) => el('td', { class: 'r' }, p[w] + ' % (' + x.v[w] + ')')), el('td', {}, el('strong', {}, x.sieger ? ZR.NAME[x.sieger] : 'Gleichstand'))); })));
}
function teilnehmer(ziel, still) {
  const zeig = () => { if (!tn || tn.key !== s.key) { ziel.replaceChildren(b('Teilnehmer anzeigen', '', (e) => tun(e.currentTarget, lade))); return; }
    const l = el('div'), male = (q) => { const f = tn.liste.filter((t) => !q || ZR.nummer(t.nr).includes(q) || t.name.toLowerCase().includes(q.toLowerCase())); l.replaceChildren(...f.slice(0, 60).map(zeile)); if (f.length > 60) l.append(el('p', { class: 'hell' }, 'Und ' + (f.length - 60) + ' weitere – bitte suchen.')); if (!f.length) l.append(el('p', { class: 'hell' }, 'Niemand gefunden.')); };
    ziel.replaceChildren(el('input', { type: 'search', placeholder: 'Nummer oder Name suchen', 'aria-label': 'Teilnehmer suchen', oninput: (e) => male(e.target.value.trim()) }), l, el('div', { style: 'margin-top:10px' }, b('Liste aktualisieren', '', (e) => tun(e.currentTarget, lade)))); male(''); };
  const lade = async () => { const d = await api('teilnehmer'); tn = { key: s.key, liste: d.liste }; const z = document.getElementById('tn'); if (z) teilnehmer(z); };
  const zeile = (t) => { const zuG = s.gesperrt.includes(t.nr); return el('div', { class: 'zeile' }, el('div', {}, el('strong', {}, 'Nr. ' + ZR.nummer(t.nr) + (t.name ? ' – ' + t.name : '')), el('div', { class: 'hell' }, t.stimmen + (t.stimmen === 1 ? ' Stimme' : ' Stimmen') + ' · seit ' + uhrzeit(t.zeit))),
    b('Name', '', () => auf(el('h2', {}, 'Name von Nr. ' + ZR.nummer(t.nr)), form(async (f) => { await api('teilnehmerName', { nr: t.nr, name: f.n.value, key: s.key }); t.name = f.n.value.trim(); zu(); zeichnen(); }, feld('Name (leer = löschen)', 'n', { value: t.name, maxlength: 30 }), el('div', { class: 'knoepfe' }, ok('Speichern'), schliessen())))),
    b(zuG ? 'Darf wieder gewinnen' : 'Von Verlosung ausschließen', zuG ? 'gold' : '', mach('teilnehmerSperren', { nr: t.nr, ja: !zuG }))); };
  zeig();
}

// ---------- Export ----------
function sichern(name, text, art) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: art })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
const csv = (z) => '\ufeff' + z.map((r) => r.map((x) => { let t = String(x === undefined || x === null ? '' : x); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(';')).join('\r\n');
const dname = (t, n) => (test() ? 'TEST-' : '') + n.replace(/[^A-Za-z0-9ÄÖÜäöüß]+/g, '-').replace(/^-|-$/g, '') + '-' + t;
const rundenCsv = (h) => csv([['Runde', 'Start', 'Ende', 'Stimmen', ...W.flatMap((w) => [ZR.NAME[w], ZR.NAME[w] + ' %']), 'Sieger'], ...h.map((x) => { const p = ZR.prozente(x.v); return [x.nr + (x.stich ? ' Stichwahl' : ''), datumZeit(x.start), datumZeit(x.ende), x.stimmen, ...W.flatMap((w) => [x.v[w], p[w]]), x.sieger ? ZR.NAME[x.sieger] : 'Gleichstand']; })]);
const gewinnerCsv = (l) => csv([['Zeitpunkt', 'Teilnehmer-Nr.', 'Name', 'Gewinn', 'Code', 'Auslosung', 'Abgeholt'], ...l.map((g) => [datumZeit(g.zeit), g.nr || '', g.name, g.preis, g.code, { manuell: 'von Hand', auto: 'automatisch bei ' + g.schwelle, direkt: 'Direktgewinn bei ' + g.schwelle, test: 'Test' }[g.weg], g.abgeholt ? datumZeit(g.abgeholt) : 'nein'])]);
function exportKnoepfe() {
  return el('div', { class: 'knoepfe', style: 'margin:0' }, b('Ergebnisse', '', () => sichern(dname('Ergebnisse.csv', s.name), rundenCsv(s.hist), 'text/csv')), b('Gewinnerliste', '', () => sichern(dname('Gewinner.csv', s.name), gewinnerCsv(s.gew), 'text/csv')),
    b('Alle Stimmen', '', (e) => tun(e.currentTarget, async () => { const d = await api('sicherung'); sichern(dname('Stimmen.csv', s.name), csv([['Zeit', 'Rundenkennung', 'Jahrzehnt', 'Teilnehmer-Nr.', 'Status'], ...d.stimmen.map((x) => [new Date(x.zeit).toLocaleString('de-DE'), x.runde, x.jahrzehnt, x.nr, x.status])]), 'text/csv'); })));
}

// ---------- Mehr: Einstellungen, Druck, Veranstaltungen ----------
const sch = (t, k) => el('label', { class: 'schalter' }, t, el('input', { type: 'checkbox', checked: s.cfg[k], onchange: (e) => { const x = e.target; tun(x, async () => { try { await api('einstellungen', { cfg: { [k]: x.checked }, key: s.key }); } catch (f) { x.checked = !x.checked; throw f; } }, 'Gespeichert'); } }));
const wahlC = (k, l) => el('div', { class: 'wahl2' }, l.map(([v, t]) => el('button', { type: 'button', class: s.cfg[k] === v ? 'an' : '', onclick: mach('einstellungen', { cfg: { [k]: v } }, 'Gespeichert') }, t)));
function mehr() {
  const c = s.cfg, zahlen = (l) => form(async (f) => { const n = {}; l.forEach(([k]) => { n[k] = zahl(f[k].value); }); await api('einstellungen', { cfg: n, key: s.key }); document.activeElement.blur(); zeichnen(); meldung('Gespeichert'); }, el('div', { class: 'reihe' }, l.map(([k, t]) => feld(t, k, { inputmode: 'decimal', value: komma(c[k]) })), ok('Speichern')));
  const druck = (t, d) => el('a', { class: 'b', href: '../druck/' + d, target: '_blank', rel: 'noopener' }, t);
  setz(inhalt, el('div', { class: 'zwei' },
    el('div', {}, el('div', { class: 'karte' }, el('h2', {}, 'Abstimmung'), zahlen([['dauer', 'Dauer in Minuten'], ['siegDauer', 'Siegeranzeige (Sekunden)'], ['stichDauer', 'Stichwahl (Minuten)']]), el('p', { class: 'hell', style: 'margin:8px 0 14px' }, 'Die Dauer gilt ab der nächsten Runde.'),
      el('h3', {}, 'Nächste Runde startet'), wahlC('auto', [[true, 'Automatisch'], [false, 'Von Hand']])),
    el('div', { class: 'karte' }, el('h2', {}, 'Anzeige'), sch('Gäste dürfen ihren Namen eintragen', 'namen'), sch('Name des Gewinners auf der Leinwand zeigen', 'nameZeigen'), sch('Ergebnisse auf dem Handy zeigen', 'ergebnisse'), sch('Stimmenanzahl zeigen', 'stimmenzahl'), sch('Hintergrund bewegt sich', 'animation'), sch('Ton auf der Leinwand', 'sound')),
    el('div', { class: 'karte' }, el('h2', {}, 'Gewinnspiel'), sch('Gewinnspiel eingeschaltet', 'gewinnspiel'), sch('Jeder kann nur einmal gewinnen', 'ausschluss'), el('h3', {}, 'Automatische Verlosung zählt'), wahlC('zaehlung', [['gesamt', 'Alle Stimmen des Abends'], ['runde', 'Stimmen der Runde']]), el('h3', {}, 'Ausgelost wird unter'), wahlC('kreis', [['alle', 'Allen Teilnehmern'], ['runde', 'Teilnehmern der Runde']]),
      zahlen([['gewinnDauer', 'Gewinneranzeige (Sekunden)']]), form(async (f) => { await api('einstellungen', { cfg: { abholung: f.abh.value }, key: s.key }); document.activeElement.blur(); meldung('Gespeichert'); }, el('div', { class: 'reihe', style: 'margin-top:12px' }, feld('Hinweis zur Abholung', 'abh', { value: c.abholung, maxlength: 120 }), ok('Speichern'))))),
    el('div', {}, el('div', { class: 'karte' }, el('h2', {}, 'Drucken'), el('div', { class: 'knoepfe', style: 'margin:0' }, druck('Plakat A4', 'Plakat-A4.pdf'), druck('Plakat A3', 'Plakat-A3.pdf'), druck('Flyer A5', 'Flyer-A5.pdf'), druck('Tischaufsteller', 'Tischaufsteller-A4.pdf'), druck('QR-Code', 'QR-Code-Zeitreise.pdf'))),
    el('div', { class: 'karte' }, el('h2', {}, 'Adressen'), el('p', {}, 'Gäste: ', el('a', { href: GAST, target: '_blank' }, GAST)), el('p', { style: 'margin-top:8px' }, 'Leinwand: ', el('a', { href: LIVE, target: '_blank' }, LIVE))),
    !test() && el('div', { class: 'karte' }, el('h2', {}, 'Veranstaltungen'), form(async (f) => { await api('umbenennen', { name: f.vn.value, datum: f.vd.value, key: s.key }); document.activeElement.blur(); zeichnen(); meldung('Gespeichert'); }, feld('Name', 'vn', { value: s.name, maxlength: 60 }), el('div', { class: 'reihe' }, feld('Datum', 'vd', { type: 'date', value: s.datum }), ok('Speichern'))), el('div', { class: 'knoepfe' }, b('Neue Veranstaltung', 'gold', neueVeranstaltung), b('Alle Veranstaltungen', '', (e) => tun(e.currentTarget, alleVeranstaltungen)))),
    el('div', { class: 'karte' }, el('h2', {}, 'Sichern und zurücksetzen'), el('div', { class: 'knoepfe', style: 'margin:0' }, b('Sicherung herunterladen', '', (e) => tun(e.currentTarget, async () => { const d = await api('sicherung'); sichern(dname('Sicherung.json', s.name), JSON.stringify(d, null, 1), 'application/json'); })),
      b('Abstimmung zurücksetzen', 'rot', () => fragen('Abstimmungsergebnisse zurücksetzen?', 'Alle Stimmen und Runden beginnen bei null. Teilnehmernummern und Gewinner bleiben.', 'Ja, zurücksetzen', () => api('stimmenZuruecksetzen', { key: s.key }), 'Zurückgesetzt')),
      !test() && b('Veranstaltung zurücksetzen', 'rot', () => fragen('Ganze Veranstaltung zurücksetzen?', 'Alle Stimmen, Teilnehmer und Gewinner werden gelöscht. Einstellungen und eingetragene Gewinne bleiben.', 'Weiter', () => new Promise((_, nein) => { fragen('Wirklich alles löschen?', 'Das lässt sich nicht rückgängig machen. Lade vorher am besten eine Sicherung herunter.', 'Ja, alles löschen', () => api('allesZuruecksetzen', { key: s.key }), 'Alles zurückgesetzt'); setTimeout(() => nein(new Error('Bitte noch einmal bestätigen.')), 0); }))))))));
}
function neueVeranstaltung() {
  auf(el('h2', {}, 'Neue Veranstaltung'), el('p', {}, 'Sie startet ohne alte Teilnehmer und Stimmen. Der QR-Code führt sofort zur neuen Veranstaltung. „' + s.name + '“ bleibt gespeichert.'), form(async (f) => { await api('neueVeranstaltung', { name: f.n.value, datum: f.d.value, gewinne: f.g.checked }); zu(); ansicht = 'steuern'; zeichnen(); meldung('Los geht’s'); },
    feld('Name', 'n', { maxlength: 60, placeholder: 'z. B. Schützenfest 2028' }), feld('Datum', 'd', { type: 'date' }), el('label', { class: 'schalter' }, 'Eingetragene Gewinne übernehmen', el('input', { type: 'checkbox', name: 'g', checked: true })), el('div', { class: 'knoepfe' }, ok('Anlegen', 'gold'), schliessen())));
}
async function alleVeranstaltungen() {
  const d = await api('veranstaltungen'), neu = () => alleVeranstaltungen().catch((e) => meldung(e.message, true)), dann = (weg, daten, m) => (e) => tun(e.currentTarget, async () => { await api(weg, daten); await alleVeranstaltungen(); zeichnen(true); }, m);
  const zeile = (v) => el('div', { class: 'zeile' }, el('div', {}, el('strong', {}, v.name), ' ', v.id === d.aktiv ? el('span', { class: 'marke g' }, 'freigegeben') : v.archiv ? el('span', { class: 'marke' }, 'Archiv') : '', el('div', { class: 'hell' }, [tag(v.datum), v.teiln + ' Teilnehmer', v.ges + ' Stimmen', v.gewinner + ' Gewinner'].filter(Boolean).join(' · '))),
    b('Ergebnisse', '', (e) => tun(e.currentTarget, async () => { const x = await api('veranstaltung', { id: v.id }); auf(el('h2', {}, x.name), el('p', { class: 'hell' }, x.teiln + ' Teilnehmer · ' + x.ges + ' Stimmen'), rundenTabelle(x.hist), el('h3', {}, 'Gewinner'), x.gew.length ? x.gew.map((g) => el('div', { class: 'zeile' }, el('div', {}, el('strong', {}, 'Nr. ' + ZR.nummer(g.nr) + (g.name ? ' – ' + g.name : '')), el('div', { class: 'hell' }, g.preis + (g.abgeholt ? ' · abgeholt' : ' · nicht abgeholt'))))) : el('p', { class: 'hell' }, 'Keine Gewinner.'), el('div', { class: 'knoepfe' }, b('Ergebnisse für Excel', '', () => sichern(dname('Ergebnisse.csv', x.name), rundenCsv(x.hist), 'text/csv')), b('Gewinner für Excel', '', () => sichern(dname('Gewinner.csv', x.name), gewinnerCsv(x.gew), 'text/csv')), b('Zurück', '', neu))); })),
    v.id !== d.aktiv && b('Freigeben', '', () => fragen('„' + v.name + '“ freigeben?', 'Der QR-Code führt dann zu dieser Veranstaltung.', 'Ja, freigeben', () => api('freigeben', { id: v.id }), 'Freigegeben')), v.id !== d.aktiv && b(v.archiv ? 'Aus dem Archiv' : 'Archivieren', '', dann('archivieren', { id: v.id, ja: !v.archiv })), v.id !== d.aktiv && b('Löschen', 'rot', () => fragen('„' + v.name + '“ löschen?', 'Alle Stimmen, Teilnehmer und Gewinner dieser Veranstaltung werden endgültig gelöscht.', 'Ja, löschen', () => api('veranstaltungLoeschen', { id: v.id }), 'Gelöscht')));
  auf(el('h2', {}, 'Alle Veranstaltungen'), d.liste.filter((v) => !v.archiv).map(zeile), d.liste.some((v) => v.archiv) && [el('h3', {}, 'Archiv'), ...d.liste.filter((v) => v.archiv).map(zeile)], el('div', { class: 'knoepfe' }, schliessen('Schließen')));
}
start();
