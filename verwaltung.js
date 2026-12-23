'use strict';
const app = document.getElementById('app'), fenster = document.getElementById('fenster'), meldungBox = document.getElementById('meldung');
let stand = null, ansicht = 'ergebnisse', sortierung = 'nr', suche = '', live = null, runde = null;

// ---------- Hilfen ----------
function el(art, attr, ...kinder) {
  const e = document.createElement(art);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
let mt;
function meldung(text, lang) {
  // Offene Fenster liegen immer ganz oben – die Meldung muss mit hinein.
  (fenster.open ? fenster : document.body).append(meldungBox);
  meldungBox.textContent = text; meldungBox.className = 'an';
  clearTimeout(mt); mt = setTimeout(() => { meldungBox.className = ''; }, lang ? 6000 : 2200);
}
let frisch = 0, schreibNr = 0;
const istFrisch = () => { const f = Date.now() - frisch < 3000; frisch = 0; return f; };
async function api(methode, weg, daten) {
  if (methode !== 'GET') schreibNr++;
  try {
    const d = await knobel.rufen(methode, weg, daten);
    if (d.token) knobel.token(d.token);
    if (d.stand) { stand = d.stand; frisch = Date.now(); schreibNr++; } // spart eine zweite Abfrage
    return d;
  } catch (e) {
    if (e.status === 401 && weg !== 'anmelden') { knobel.token(''); schliessen(); start(); }
    throw e;
  }
}
// Führt eine Aktion aus, sperrt solange die Knöpfe und zeigt Fehler verständlich an.
async function tun(knopf, fn, ok) {
  if (knopf && knopf.disabled) return;
  if (knopf) knopf.disabled = true;
  try { await fn(); if (ok) meldung(ok); } catch (e) { meldung(e.message, true); } finally { if (knopf) knopf.disabled = false; }
}
const tag = (d) => d.split('-').reverse().join('.');
const heute = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function oeffnen(schmal, ...inhalt) {
  document.body.append(meldungBox);
  fenster.oncancel = null; fenster.onkeydown = null; fenster.className = schmal ? 'schmal' : ''; fenster.replaceChildren(...inhalt);
  if (!fenster.open) fenster.showModal();
  fenster.tabIndex = -1; fenster.focus(); // sonst klappt auf dem iPad sofort die Tastatur auf
  fenster.scrollTop = 0;
}
function schliessen() { document.body.append(meldungBox); if (fenster.open) fenster.close(); }
function formular(attr, senden, ...kinder) {
  const f = el('form', { novalidate: true, ...attr }, ...kinder);
  f.addEventListener('submit', (e) => { e.preventDefault(); const k = f.querySelector('button.haupt'); if (!k.disabled) senden(k, f); });
  return f;
}
const eingabe = (name, titel, attr) => el('label', {}, titel, el('input', { name, autocomplete: 'off', ...attr }));
function fragen(titel, text, knopf, fn, ok) {
  oeffnen(true, el('h2', {}, titel), el('p', {}, text), el('div', { class: 'knoepfe' },
    el('button', { type: 'button', class: 'rot haupt', onclick: (e) => tun(e.currentTarget, async () => { await fn(); schliessen(); }, ok) }, knopf),
    el('button', { type: 'button', onclick: schliessen }, 'Abbrechen')));
}

// ---------- Anmeldung ----------
async function start() {
  if (live) { live.close(); live = null; }
  let s;
  try { s = await api('GET', 'status'); } catch (e) {
    app.replaceChildren(el('div', { class: 'anmeldung karte' }, el('h1', {}, 'Keine Verbindung'), el('p', {}, e.message), el('button', { class: 'haupt', onclick: start }, 'Erneut versuchen')));
    return;
  }
  if (s.benutzer) { await laden(); verbinden(); return; }
  const neu = !s.eingerichtet;
  app.replaceChildren(el('div', { class: 'anmeldung' }, el('div', { class: 'karte' },
    el('h1', {}, neu ? 'Knobel-App einrichten' : 'Knobeln – Verwaltung'),
    el('p', { class: 'grau', style: 'margin:6px 0 20px' }, neu ? 'Lege deinen Zugang für die Verwaltung an.' : 'Schützenverein Concordia Husen-Nettelstedt e.V.'),
    formular({}, (k, f) => tun(k, async () => {
      if (neu && f.passwort.value !== f.passwort2.value) throw new Error('Die beiden Passwörter sind verschieden.');
      await api('POST', neu ? 'einrichten' : 'anmelden', { name: f.name2.value, passwort: f.passwort.value, code: f.code && f.code.value });
      await laden(); verbinden();
    }),
    eingabe('name2', 'Benutzername', { autocomplete: 'username', autocapitalize: 'none' }),
    eingabe('passwort', neu ? 'Passwort (mindestens 4 Zeichen)' : 'Passwort', { type: 'password', autocomplete: neu ? 'new-password' : 'current-password' }),
    neu && eingabe('passwort2', 'Passwort wiederholen', { type: 'password', autocomplete: 'new-password' }),
    neu && s.codeNoetig && eingabe('code', 'Einrichtungs-Code (6 Ziffern)', { inputmode: 'numeric' }),
    el('button', { class: 'haupt', style: 'width:100%' }, neu ? 'Einrichten' : 'Anmelden')))));
}
async function laden() { if (!istFrisch()) stand = await api('GET', 'stand'); zeichnen(); }
// Schaut alle paar Sekunden, ob ein anderes Gerät etwas eingetragen hat.
let letzter = '';
function verbinden() {
  if (live) live.close();
  const t = setInterval(async () => {
    if (document.hidden || !stand) return;
    const nr = schreibNr;
    const s = await knobel.rufen('GET', 'rangliste').then(JSON.stringify, () => letzter);
    if (s !== letzter && nr === schreibNr) { const erst = !letzter; letzter = s; if (!erst && ansicht === 'ergebnisse') auffrischen(); }
  }, 7000);
  live = { close: () => clearInterval(t) };
}
// Wer hier wartet, bekommt garantiert den Stand NACH seinem eigenen Speichern.
let kette = Promise.resolve(), wartend = null;
function auffrischen() {
  if (istFrisch()) { if (ansicht === 'ergebnisse') ergebnisse(true); return Promise.resolve(); }
  if (!wartend) {
    wartend = kette.then(async () => {
      wartend = null;
      const nr = schreibNr;
      try { const neu = await api('GET', 'stand'); if (nr !== schreibNr) return; stand = neu; if (ansicht === 'ergebnisse') ergebnisse(true); } catch { /* nächste Meldung holt es nach */ }
    });
    kette = wartend;
  }
  return wartend;
}

// ---------- Rahmen ----------
let inhalt;
function zeichnen() {
  const v = stand.veranstaltung;
  const reiter = (id, t) => el('button', { type: 'button', class: ansicht === id ? 'an' : '', onclick: () => { ansicht = id; tun(null, id === 'ergebnisse' ? laden : async () => zeichnen()); } }, t);
  inhalt = el('main');
  app.replaceChildren(el('header', {}, el('div', { class: 'oben' },
    el('div', {}, el('h1', { id: 'vname' }, v ? v.name : 'Knobeln'), el('p', { id: 'vdatum' }, v ? tag(v.datum) : 'Keine laufende Veranstaltung')),
    el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, async () => { knobel.token(''); await start(); }) }, 'Abmelden')),
  el('nav', {}, reiter('ergebnisse', 'Ergebnisse'), reiter('veranstaltung', 'Veranstaltungen'), reiter('einstellungen', 'Einstellungen'))), inhalt);
  if (ansicht === 'ergebnisse') ergebnisse(); else if (ansicht === 'veranstaltung') veranstaltungen(); else einstellungen();
}

// ---------- Ergebnisse ----------
let listenBox;
function ergebnisse(nurListe) {
  const v = stand.veranstaltung;
  if (nurListe && v && listenBox && listenBox.isConnected) {
    document.getElementById('vname').textContent = v.name; document.getElementById('vdatum').textContent = tag(v.datum); liste(); return;
  }
  if (nurListe) { zeichnen(); return; }
  if (!v) { inhalt.replaceChildren(el('div', { class: 'karte' }, el('h2', {}, 'Neue Veranstaltung starten'), neueForm())); return; }
  listenBox = el('div');
  const um = (id, t) => el('button', { type: 'button', class: sortierung === id ? 'an' : '', onclick: (e) => { sortierung = id; for (const b of e.currentTarget.parentNode.children) b.className = b === e.currentTarget ? 'an' : ''; liste(); } }, t);
  inhalt.replaceChildren(
    el('div', { class: 'karte' }, formular({ class: 'reihe' }, (k, f) => tun(k, async () => {
      await api('POST', 'teilnehmer', { name: f.neu.value });
      f.neu.value = ''; f.neu.focus(); await auffrischen();
    }, 'Teilnehmer hinzugefügt'), el('input', { name: 'neu', placeholder: 'Neuer Teilnehmer', 'aria-label': 'Name des neuen Teilnehmers', maxlength: 40, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done' }), el('button', { class: 'haupt' }, 'Hinzufügen'))),
    el('div', { class: 'umschalter' }, um('nr', v.art === 'knobeln' ? 'Runden eintragen' : 'Eingabeliste'), um('platz', 'Rangliste')),
    el('input', { type: 'search', placeholder: 'Name suchen', 'aria-label': 'Name suchen', value: suche, style: 'margin-bottom:14px', oninput: (e) => { suche = e.target.value; liste(); } }),
    listenBox,
    el('div', { class: 'knoepfe', style: 'margin-top:20px' }, ...ausgabe(v)));
  liste();
}
const ausgabe = (v) => [
  el('a', { class: 'knopf', href: 'druck.html?id=' + v.id + '&art=rang', target: '_blank' }, 'Rangliste drucken'),
  el('a', { class: 'knopf', href: 'druck.html?id=' + v.id + '&art=liste', target: '_blank' }, 'Alle Ergebnisse drucken'),
  el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, async () => excelLaden(await api('GET', 'veranstaltungen/' + v.id))) }, 'Excel-Datei')];
const medaille = (t) => (t.platz <= 3 && t.gesamt > 0 ? ' p' + t.platz : '');
function liste() {
  const kn = stand.veranstaltung.art === 'knobeln';
  if (kn && sortierung === 'nr' && stand.teilnehmer.length && !suche.trim()) { rundeZeigen(); return; }
  const s = suche.trim().toLocaleLowerCase('de'), nachNr = sortierung === 'nr';
  let l = stand.teilnehmer.filter((t) => t.name.toLocaleLowerCase('de').includes(s));
  if (nachNr) l = [...l].sort((a, b) => a.nr - b.nr);
  if (!l.length) { listenBox.replaceChildren(el('p', { class: 'leer' }, stand.teilnehmer.length ? 'Kein Name gefunden.' : 'Noch keine Teilnehmer. Oben den ersten Namen eintragen.')); return; }
  listenBox.replaceChildren(el('div', { class: 'kopfzeile' }, el('span', {}, nachNr ? 'Nr.' : 'Platz'), el('span', {}, 'Name'), el('span', {}, 'Gesamt')),
    ...l.map((t) => {
      if (kn) return el('button', { type: 'button', class: 'tn' + (nachNr ? '' : medaille(t)), onclick: () => spieler(t.id) },
        el('span', { class: 'nr' }, nachNr ? t.nr : t.platz + '.'), el('span', { class: 'na' }, t.name),
        el('span', { class: 'st' }, Object.keys(t.werte).length + ' von ' + stand.runden.anzahl + ' Runden'), el('span', { class: 'pu' }, t.gesamt));
      const voll = stand.felder.filter((f) => t.werte[f.id] !== undefined).length;
      return el('button', { type: 'button', class: 'tn' + (nachNr ? '' : medaille(t)), onclick: () => bearbeiten(t.id) },
        el('span', { class: 'nr' }, nachNr ? t.nr : t.platz + '.'), el('span', { class: 'na' }, t.name),
        el('span', { class: 'st' }, (nachNr ? 'Platz ' + t.platz + ' · ' : '') + voll + ' von ' + stand.felder.length + ' Feldern'), el('span', { class: 'pu' }, t.gesamt));
    }));
}

// ---------- Knobeln: Runden mit drei Würfeln ----------
const PUNKTE = { 1: 100, 2: 2, 3: 3, 4: 4, 5: 5, 6: 60 };
const punkte = (w) => (typeof w === 'number' ? w : [...w].reduce((s, z) => s + PUNKTE[z], 0));
const wurfText = (w) => (typeof w === 'number' ? '' : [...w].join('-'));
// Alle Gesamtzahlen, die mit drei Würfeln überhaupt vorkommen können
const MOEGLICH = new Set();
for (const a of Object.values(PUNKTE)) for (const b of Object.values(PUNKTE)) for (const c of Object.values(PUNKTE)) MOEGLICH.add(a + b + c);
// Reihenfolge am Tisch: Runde 1 beginnt Nr. 1, Runde 2 der nächste Spieler usw.
function reihenfolge(r) {
  const l = [...stand.teilnehmer].sort((a, b) => a.nr - b.nr), s = (r - 1) % l.length;
  return [...l.slice(s), ...l.slice(0, s)];
}
function rundeZeigen() {
  const n = stand.runden.anzahl;
  if (!runde || runde > n) runde = stand.runden.offen || n;
  const l = reihenfolge(runde), d = stand.veranstaltung.durchgaenge, k = 'r' + runde;
  const weiter = (x) => () => { runde += x; rundeZeigen(); };
  listenBox.replaceChildren(
    !stand.runden.offen ? el('p', { class: 'fertig' }, 'Alle Runden sind gespielt.') : '',
    el('div', { class: 'runde' }, el('button', { type: 'button', 'aria-label': 'Vorige Runde', disabled: runde <= 1, onclick: weiter(-1) }, '‹'),
      el('div', {}, el('h2', {}, 'Runde ' + runde + ' von ' + n), el('p', {}, el('strong', {}, l[0].name), ' beginnt' + (d > 1 ? ' · Gesamtrunde ' + Math.ceil(runde / l.length) : ''))),
      el('button', { type: 'button', 'aria-label': 'Nächste Runde', disabled: runde >= n, onclick: weiter(1) }, '›')),
    ...l.map((t) => { const w = t.werte[k]; return el('button', { type: 'button', class: 'tn', onclick: () => wuerfeln(t.id, runde) },
      el('span', { class: 'na' }, t.name), el('span', { class: 'wu' }, w ? wurfText(w) : ''), el('span', { class: 'pu' + (w ? '' : ' offen') }, w ? punkte(w) : 'eintragen')); }));
}
const AUGEN = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function wuerfel(z) {
  const e = el('span', { class: 'wuerfel' + (z ? '' : ' leerer'), 'aria-hidden': 'true' });
  for (let i = 0; i < 9; i++) e.append(el('i', { class: z && AUGEN[z].includes(i) ? 'auge' : '' }));
  return e;
}
function wuerfeln(id, r, perZahl) {
  const t = stand.teilnehmer.find((x) => x.id === id);
  if (!t) return;
  const k = 'r' + r, vorher = t.werte[k] || '';
  let w = typeof vorher === 'string' ? vorher : '';
  const reihe = el('div', { class: 'wurf' }), ergebnis = el('p', { class: 'ergebnis', role: 'status' });
  const zahl = el('input', { value: typeof vorher === 'number' ? vorher : '', inputmode: 'numeric', maxlength: 3, autocomplete: 'off', placeholder: 'oder Gesamtzahl', 'aria-label': 'Gesamtzahl des Wurfs', enterkeyhint: 'done',
    oninput: () => { w = ''; zeigen(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); speichern.click(); } } });
  const sichern = async (wert) => { await api('PUT', 'teilnehmer/' + id, { werte: { [k]: wert } }); await auffrischen(); };
  const speichern = el('button', { type: 'button', class: 'haupt', onclick: (e) => tun(e.currentTarget, async () => {
    const z = zahl.value.trim();
    if (z && !(/^\d{1,3}$/.test(z) && Number(z) >= 1 && Number(z) <= 300)) throw new Error('Bitte eine Gesamtzahl von 1 bis 300 eintragen.');
    if (!z && w.length < 3) throw new Error('Bitte drei Würfel antippen oder die Gesamtzahl eintragen.');
    await sichern(z ? Number(z) : w);
    const l = reihenfolge(r), i = l.findIndex((x) => x.id === id);
    const naechster = vorher ? null : [...l.slice(i + 1), ...l.slice(0, i + 1)].find((x) => !x.werte[k]);
    if (naechster) { wuerfeln(naechster.id, r, !!z); meldung('Gespeichert'); return; }
    schliessen();
    const fertig = !vorher && r < stand.runden.anzahl;
    if (fertig) runde = r + 1;
    if (sortierung === 'nr') liste();
    const s = stand.runden.sieger;
    if (vorher) meldung('Gespeichert');
    else meldung('Runde ' + r + ' ist fertig.' + (s && s.runde === r ? ' Gewonnen: ' + s.namen.join(' und ') + ' (' + s.punkte + ')' : ''), true);
  }) }, 'Speichern');
  const zeigen = () => {
    reihe.replaceChildren(...[0, 1, 2].map((i) => wuerfel(w[i])));
    const z = zahl.value.trim();
    ergebnis.className = 'ergebnis';
    if (z) {
      const gut = MOEGLICH.has(Number(z));
      ergebnis.textContent = gut ? z + ' Punkte' : z + ' ist mit drei Würfeln nicht möglich';
      if (!gut) ergebnis.className = 'ergebnis warn';
    } else ergebnis.textContent = w.length === 3 ? wurfText(w) + ' = ' + punkte(w) + ' Punkte' : w.length ? wurfText(w) : 'Drei Würfel antippen';
  };
  const dazu = (z) => { zahl.value = ''; if (w.length === 3) w = ''; w += z; zeigen(); if (w.length === 3) speichern.focus({ preventScroll: true }); };
  const weg = () => { if (zahl.value) zahl.value = ''; else w = w.slice(0, -1); zeigen(); };
  oeffnen(true, el('p', { class: 'grau', style: 'margin:0' }, 'Runde ' + r), el('h2', { style: 'font-size:30px;overflow-wrap:anywhere' }, t.name), reihe, ergebnis,
    el('div', { class: 'tasten' }, [1, 2, 3, 4, 5, 6].map((z) => el('button', { type: 'button', 'aria-label': z + ' zählt ' + PUNKTE[z], onclick: () => dazu(z) }, wuerfel(z), el('small', {}, PUNKTE[z])))),
    el('div', { class: 'nebeneinander' }, zahl, el('button', { type: 'button', onclick: weg }, 'Korrigieren')),
    el('div', { class: 'nebeneinander' }, el('button', { type: 'button', onclick: schliessen }, 'Schließen'), vorher && el('button', { type: 'button', class: 'rot', onclick: (e) => tun(e.currentTarget, async () => { await sichern(null); schliessen(); }, 'Gelöscht') }, 'Löschen'), speichern));
  fenster.onkeydown = (e) => { if (e.target === zahl) return; if (/^[1-6]$/.test(e.key)) dazu(Number(e.key)); else if (e.key === 'Backspace') { e.preventDefault(); weg(); } };
  zeigen();
  if (perZahl) zahl.focus(); // wer Gesamtzahlen tippt, bleibt beim nächsten Spieler im Feld
}
function spieler(id) {
  const t = stand.teilnehmer.find((x) => x.id === id);
  if (!t) return;
  const gespielt = Object.keys(t.werte).map((k) => Number(k.slice(1))).sort((a, b) => a - b);
  oeffnen(true, el('h2', {}, 'Nr. ' + t.nr + ' · ' + t.gesamt + ' Punkte'),
    formular({}, (k, f) => tun(k, async () => { await api('PUT', 'teilnehmer/' + id, { name: f.pname.value }); schliessen(); await auffrischen(); }, 'Gespeichert'),
      eingabe('pname', 'Name', { value: t.name, maxlength: 40 }),
      el('div', { class: 'runden' }, gespielt.length ? gespielt.map((r) => el('button', { type: 'button', onclick: () => wuerfeln(id, r) }, el('span', {}, 'Runde ' + r), el('span', { class: 'grau' }, wurfText(t.werte['r' + r])), el('strong', {}, punkte(t.werte['r' + r])))) : el('p', { class: 'grau' }, 'Noch keine Ergebnisse.')),
      el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Name speichern'), el('button', { type: 'button', onclick: schliessen }, 'Schließen'),
        el('button', { type: 'button', class: 'rot', onclick: () => fragen('Teilnehmer löschen?', '„' + t.name + '“ wird mit allen Ergebnissen gelöscht.', 'Löschen', async () => { await api('DELETE', 'teilnehmer/' + id); await auffrischen(); }, 'Gelöscht') }, 'Löschen'))));
}

// ---------- Kniffel: ein Teilnehmer ----------
function bearbeiten(id) {
  const t = stand.teilnehmer.find((x) => x.id === id);
  if (!t) return;
  const felder = {}, name = el('input', { value: t.name, maxlength: 40, autocomplete: 'off', 'aria-label': 'Name' });
  const summe = el('span', { class: 'summe', role: 'status' });
  const wert = (f) => { const s = felder[f.id].value.trim().toUpperCase(); return s === '' ? null : s === 'X' ? 'X' : /^\d{1,3}$/.test(s) ? Number(s) : NaN; };
  const zeigen = () => {
    let g = 0;
    for (const f of stand.felder) { const w = wert(f); if (w > 0) g += w; felder[f.id].closest('.feld').className = 'feld' + (w === 'X' ? ' x' : ''); }
    summe.textContent = 'Gesamt: ' + g;
  };
  const aenderungen = () => {
    const w = {};
    for (const f of stand.felder) {
      const n = wert(f);
      if (Number.isNaN(n)) { felder[f.id].focus(); throw new Error(f.name + ': Bitte nur eine Zahl oder X.'); }
      if (n !== (t.werte[f.id] ?? null)) w[f.id] = n;
    }
    return w;
  };
  const speichern = (k) => tun(k, async () => {
    const daten = { werte: aenderungen() };
    if (name.value.trim() !== t.name) daten.name = name.value;
    await api('PUT', 'teilnehmer/' + id, daten);
    schliessen(); await auffrischen();
  }, 'Gespeichert');
  const zu = () => {
    let anders = name.value.trim() !== t.name;
    try { anders = anders || Object.keys(aenderungen()).length > 0; } catch { anders = true; }
    if (anders && !confirm('Die Änderungen sind noch nicht gespeichert. Trotzdem schließen?')) return;
    schliessen();
  };
  const f = formular({}, (k) => speichern(k),
    el('div', { class: 'reihe', style: 'margin-bottom:16px' }, el('strong', { style: 'font-size:24px' }, 'Nr. ' + t.nr), name),
    el('div', { class: 'block' }, stand.felder.map((x) => {
      const w = t.werte[x.id];
      const i = felder[x.id] = el('input', { value: w === undefined ? '' : w, inputmode: 'numeric', maxlength: 3, autocomplete: 'off', 'aria-label': x.name, enterkeyhint: 'next', oninput: zeigen, onfocus: (e) => e.target.select(),
        onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); const a = Object.values(felder); (a[a.indexOf(i) + 1] || f.querySelector('button.haupt')).focus(); } } });
      return el('div', { class: 'feld' }, el('span', {}, x.name), el('div', {}, i,
        el('button', { type: 'button', 'aria-label': x.name + ' streichen', onclick: () => { i.value = i.value.trim().toUpperCase() === 'X' ? '' : 'X'; zeigen(); } }, 'X')));
    })),
    el('p', { class: 'grau' }, 'X = gestrichen. Bonus und Zusatz wie auf dem Zettel selbst eintragen.'),
    el('div', { class: 'fussleiste' }, summe,
      el('button', { type: 'button', class: 'rot', onclick: () => fragen('Teilnehmer löschen?', '„' + t.name + '“ wird mit allen Ergebnissen gelöscht.', 'Löschen', async () => { await api('DELETE', 'teilnehmer/' + id); await auffrischen(); }, 'Gelöscht') }, 'Löschen'),
      el('button', { type: 'button', onclick: zu }, 'Abbrechen'), el('button', { class: 'haupt' }, 'Speichern')));
  oeffnen(false, f); zeigen();
  fenster.oncancel = (e) => { e.preventDefault(); zu(); };
  f.querySelector('.fussleiste .haupt').focus({ preventScroll: true });
}
fenster.addEventListener('close', () => { fenster.oncancel = null; });

// ---------- Veranstaltungen ----------
const gesamtrunden = (w) => eingabe('gr', 'Gesamtrunden (jeder beginnt so oft)', { type: 'number', inputmode: 'numeric', min: 1, max: 10, value: w });
function neueForm() {
  let art = 'knobeln';
  const gr = gesamtrunden(2);
  const wahl = (id, t) => el('button', { type: 'button', class: id === art ? 'an' : '', onclick: (e) => { art = id; gr.hidden = art !== 'knobeln'; for (const b of e.currentTarget.parentNode.children) b.className = b === e.currentTarget ? 'an' : ''; } }, t);
  return formular({}, (k, f) => tun(k, async () => {
    await api('POST', 'veranstaltungen', { name: f.vname.value, datum: f.vdatum.value, art, durchgaenge: art === 'knobeln' ? Number(f.gr.value) : 2 });
    schliessen(); ansicht = 'ergebnisse'; suche = ''; runde = null; await laden();
  }, 'Veranstaltung gestartet'),
  eingabe('vname', 'Name', { value: 'Knobelabend ' + new Date().getFullYear(), maxlength: 60 }), eingabe('vdatum', 'Datum', { type: 'date', value: heute() }),
  el('div', { class: 'umschalter' }, wahl('knobeln', 'Knobeln (3 Würfel)'), wahl('kniffel', 'Kniffel (Excel-Liste)')), gr,
  el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Starten'), fenster.open && el('button', { type: 'button', onclick: schliessen }, 'Abbrechen')));
}
async function veranstaltungen() {
  let l;
  try { l = await api('GET', 'veranstaltungen'); } catch (e) { meldung(e.message, true); return; }
  if (ansicht !== 'veranstaltung') return;
  const v = l.find((x) => x.aktiv), archiv = l.filter((x) => !x.aktiv);
  inhalt.replaceChildren(
    el('div', { class: 'karte' }, el('h2', {}, 'Läuft gerade'),
      v ? el('p', { style: 'margin-bottom:16px' }, el('strong', {}, v.name), ' · ' + tag(v.datum) + ' · ' + v.anzahl + ' Teilnehmer') : el('p', { class: 'grau', style: 'margin-bottom:16px' }, 'Keine Veranstaltung.'),
      el('div', { class: 'knoepfe' },
        el('button', { class: 'haupt', onclick: () => { oeffnen(true, el('h2', {}, 'Neue Veranstaltung'), v ? el('p', {}, '„' + v.name + '“ wandert ins Archiv und bleibt dort erhalten.') : ''); fenster.append(neueForm()); } }, 'Neue Veranstaltung'),
        v && el('button', { onclick: () => umbenennen(v) }, 'Ändern'),
        v && el('button', { class: 'rot', onclick: () => zuruecksetzen(v) }, 'Zurücksetzen'))),
    el('div', { class: 'karte' }, el('h2', {}, 'Archiv'),
      archiv.length ? archiv.map((a) => el('div', { class: 'eintrag' },
        el('div', {}, el('strong', {}, a.name), el('div', { class: 'grau' }, tag(a.datum) + ' · ' + a.anzahl + ' Teilnehmer')),
        el('button', { onclick: (e) => tun(e.currentTarget, () => archivZeigen(a.id)) }, 'Ansehen'))) : el('p', { class: 'grau' }, 'Noch leer.')));
}
function umbenennen(v) {
  oeffnen(true, el('h2', {}, 'Veranstaltung ändern'), formular({}, (k, f) => tun(k, async () => {
    await api('PUT', 'veranstaltung', { name: f.vname.value, datum: f.vdatum.value, durchgaenge: f.gr ? Number(f.gr.value) : undefined }); schliessen(); await laden();
  }, 'Gespeichert'), eingabe('vname', 'Name', { value: v.name, maxlength: 60 }), eingabe('vdatum', 'Datum', { type: 'date', value: v.datum }), v.art === 'knobeln' && gesamtrunden(v.durchgaenge),
  el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Speichern'), el('button', { type: 'button', onclick: schliessen }, 'Abbrechen'))));
}
function zuruecksetzen(v) {
  const los = (was) => (e) => tun(e.currentTarget, async () => { await api('POST', 'veranstaltung/zuruecksetzen', { id: v.id, was }); schliessen(); ansicht = 'ergebnisse'; runde = null; await laden(); }, 'Zurückgesetzt');
  oeffnen(true, el('h2', {}, '„' + v.name + '“ zurücksetzen?'), el('p', {}, 'Das Archiv bleibt unverändert. Vorher wird automatisch eine Sicherung angelegt.'),
    el('div', { class: 'knoepfe', style: 'flex-direction:column' },
      el('button', { class: 'rot haupt', onclick: los('ergebnisse') }, 'Nur Ergebnisse löschen, Namen behalten'),
      el('button', { class: 'rot', onclick: los('alles') }, 'Namen und Ergebnisse löschen'),
      el('button', { onclick: schliessen }, 'Abbrechen')));
}
async function archivZeigen(id) {
  const d = await api('GET', 'veranstaltungen/' + id), v = d.veranstaltung;
  oeffnen(false, el('h2', {}, v.name + ' · ' + tag(v.datum)),
    el('div', {}, d.teilnehmer.length ? d.teilnehmer.map((t) => el('div', { class: 'tn' + medaille(t) }, el('span', { class: 'nr' }, t.platz + '.'), el('span', { class: 'na' }, t.name), el('span', { class: 'pu' }, t.gesamt))) : el('p', { class: 'leer' }, 'Keine Teilnehmer.')),
    el('div', { class: 'knoepfe', style: 'margin:16px 0' }, ...ausgabe(v),
      el('button', { onclick: () => fragen('Wieder öffnen?', '„' + v.name + '“ wird wieder zur laufenden Veranstaltung und erscheint auf dem Fernseher.' + (stand.veranstaltung ? ' „' + stand.veranstaltung.name + '“ wandert solange ins Archiv.' : ''), 'Wieder öffnen',
        async () => { await api('POST', 'veranstaltungen/' + id + '/oeffnen'); ansicht = 'ergebnisse'; runde = null; await laden(); }, 'Wieder geöffnet') }, 'Wieder öffnen')),
    el('div', { class: 'fussleiste' }, el('button', { class: 'haupt', onclick: schliessen }, 'Schließen')));
}

// ---------- Einstellungen ----------
async function einstellungen() {
  let d;
  try { d = await api('GET', 'einstellungen'); } catch (e) { meldung(e.message, true); return; }
  if (ansicht !== 'einstellungen') return;
  const adr = [location.origin + location.pathname.replace(/[^/]*$/, '')];
  const logoBild = el('img', { alt: 'Vereinslogo', hidden: true, style: 'max-height:120px;max-width:100%;margin-bottom:14px' });
  knobel.logo(d.logo).then((b) => { if (b) { logoBild.src = b; logoBild.hidden = false; } }, () => {});
  const datei = el('input', { type: 'file', accept: 'image/png,image/jpeg', hidden: true, onchange: (e) => { const x = e.target.files[0]; if (x) tun(null, async () => { await api('PUT', 'logo', { bild: await verkleinern(x) }); einstellungen(); }, 'Logo gespeichert'); } });
  inhalt.replaceChildren(
    el('div', { class: 'karte' }, el('h2', {}, 'Adresse für den Fernseher'), adr.map((a) => el('p', { class: 'adresse' }, a)), el('p', { class: 'grau' }, 'Im Browser des Fernsehers eingeben, dann „Vollbild“ drücken.')),
    el('div', { class: 'karte' }, el('h2', {}, 'Vereinslogo'), el('div', {}, logoBild), datei, el('button', { onclick: () => datei.click() }, d.logo ? 'Logo ändern' : 'Logo auswählen')),
    el('div', { class: 'karte' }, el('h2', {}, 'Sicherungen'), el('p', { class: 'grau' }, 'Vor jedem Löschen und Zurücksetzen sichert die App automatisch.'),
      d.sicherungen.map((x) => el('div', { class: 'eintrag' }, el('div', {}, el('strong', {}, x.name), el('div', { class: 'grau' }, x.zeit + ' · ' + x.grund)),
        el('button', { onclick: (e) => tun(e.currentTarget, () => api('POST', 'sicherungen/' + x.id + '/holen'), 'Liegt jetzt im Archiv') }, 'Ins Archiv holen')))),
    el('div', { class: 'karte' }, el('h2', {}, 'Wer darf eintragen?'),
      d.benutzer.map((b) => el('div', { class: 'eintrag' }, el('div', {}, el('strong', {}, b.name), b.id === d.ich ? ' (du)' : ''),
        b.id === d.ich ? el('button', { onclick: passwortFenster }, 'Passwort ändern')
          : el('button', { class: 'rot', onclick: () => fragen('Zugang löschen?', '„' + b.name + '“ kann sich danach nicht mehr anmelden.', 'Löschen', async () => { await api('DELETE', 'benutzer/' + b.id); einstellungen(); }, 'Gelöscht') }, 'Löschen'))),
      el('button', { style: 'margin-top:14px', onclick: benutzerFenster }, 'Person hinzufügen')));
}
// Logo auf höchstens 420 Pixel verkleinern, damit es schnell lädt
async function verkleinern(datei) {
  const url = URL.createObjectURL(datei), i = new Image();
  try { i.src = url; await i.decode(); } catch { throw new Error('Bitte ein Bild als PNG oder JPG wählen.'); } finally { URL.revokeObjectURL(url); }
  const f = Math.min(1, 420 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(i.naturalWidth * f); c.height = Math.round(i.naturalHeight * f);
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
const abbrechen = () => el('button', { type: 'button', onclick: schliessen }, 'Abbrechen');
function benutzerFenster() {
  oeffnen(true, el('h2', {}, 'Person hinzufügen'), formular({}, (k, f) => tun(k, async () => { await api('POST', 'benutzer', { name: f.bname.value, passwort: f.pw.value }); schliessen(); einstellungen(); }, 'Hinzugefügt'),
    eingabe('bname', 'Benutzername', { autocapitalize: 'none' }), eingabe('pw', 'Passwort (mindestens 4 Zeichen)', { type: 'password', autocomplete: 'new-password' }), el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Speichern'), abbrechen())));
}
function passwortFenster() {
  oeffnen(true, el('h2', {}, 'Passwort ändern'), formular({}, (k, f) => tun(k, async () => { await api('PUT', 'passwort', { alt: f.alt.value, neu: f.neu.value }); schliessen(); }, 'Passwort geändert'),
    eingabe('alt', 'Bisheriges Passwort', { type: 'password', autocomplete: 'current-password' }), eingabe('neu', 'Neues Passwort (mindestens 4 Zeichen)', { type: 'password', autocomplete: 'new-password' }), el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Speichern'), abbrechen())));
}
start();
