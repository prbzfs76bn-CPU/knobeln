'use strict';
const app = document.getElementById('app'), fenster = document.getElementById('fenster'), meldungBox = document.getElementById('meldung');
let stand = null, ansicht = 'ergebnisse', sortierung = null, suche = '', live = null, runde = null;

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
  // Erst alle Eingaben sichern, dann z. B. beenden oder weiterspielen
  const erstSichern = methode !== 'GET' && (weg.startsWith('veranstaltung') || weg === 'teilnehmer/loeschen');
  if (erstSichern) for (let i = 0; i < 60 && anzahlWartend(); i++) await new Promise((ok) => setTimeout(ok, 200));
  if (erstSichern && anzahlWartend()) throw new Error('Es wird noch gespeichert. Bitte einen Moment warten.');
  try {
    const d = await knobel.rufen(methode, weg, daten);
    if (d.token) knobel.token(d.token);
    if (d.stand) { stand = d.stand; ueberlagern(); frisch = Date.now(); schreibNr++; } // spart eine zweite Abfrage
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
  fenster.oncancel = null; fenster.onkeydown = null; fenster.className = schmal ? 'schmal' : ''; fenster.replaceChildren(...inhalt.flat());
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
async function laden() { if (!istFrisch()) stand = await api('GET', 'stand'); ueberlagern(); zeichnen(); senden(); }
// Schaut alle paar Sekunden, ob ein anderes Gerät etwas eingetragen hat.
let letzter = '';
function verbinden() {
  if (live) live.close();
  const t = setInterval(async () => {
    if (document.hidden || !stand) return;
    if (ansicht === 'umlage' || uWarte.length) umlageHolen();
    const nr = schreibNr;
    const s = await knobel.rufen('GET', 'rangliste').then(JSON.stringify, () => letzter);
    if (s !== letzter && nr === schreibNr) { const erst = !letzter; letzter = s; if (!erst && ansicht === 'ergebnisse') auffrischen(); }
  }, 7000);
  live = { close: () => clearInterval(t) };
}
// Wer hier wartet, bekommt garantiert den Stand NACH seinem eigenen Speichern.
let kette = Promise.resolve(), geplant = null;
function auffrischen() {
  if (istFrisch()) { if (ansicht === 'ergebnisse') ergebnisse(true); return Promise.resolve(); }
  if (!geplant) {
    geplant = kette.then(async () => {
      geplant = null;
      const nr = schreibNr;
      try { const neu = await api('GET', 'stand'); if (nr !== schreibNr) return; stand = neu; ueberlagern(); if (ansicht === 'ergebnisse') ergebnisse(true); } catch { /* nächste Meldung holt es nach */ }
    });
    kette = geplant;
  }
  return geplant;
}

// ---------- Rahmen ----------
let inhalt;
// ---------- Blick auf den Fernseher: oben über der Verwaltung (geteilt) oder ganz groß ----------
// Es ist dieselbe Seite wie auf dem Fernseher, immer im Fernseher-Format gezeichnet und passend verkleinert.
let schirmArt = '';
const SCHIRM = document.getElementById('schirm'), TV_B = 1280, TV_H = 720;
function schirm(art) {
  schirmArt = art;
  const k = document.getElementById('tvknopf'); if (k) k.className = art ? 'an' : '';
  document.documentElement.classList.toggle('nurtv', art === 'gross');
  SCHIRM.className = art; SCHIRM.hidden = !art;
  if (!art) { SCHIRM.replaceChildren(); return; }
  if (!SCHIRM.firstChild) SCHIRM.append(el('div', { class: 'bild' }, el('iframe', { src: './', title: 'Bild vom Fernseher', tabindex: '-1', scrolling: 'no', onload: (e) => { try { e.target.contentDocument.getElementById('vollbild').style.display = 'none'; } catch { /* nicht schlimm */ } } })), el('div', { class: 'leiste' }));
  const knopf = (id, t) => el('button', { type: 'button', class: art === id ? 'an' : '', onclick: () => schirm(id) }, t);
  SCHIRM.lastChild.replaceChildren(knopf('geteilt', 'Geteiltes Bild'), knopf('gross', 'Nur Fernseher'), el('button', { type: 'button', onclick: () => schirm('') }, art === 'gross' ? 'Zurück zur Verwaltung' : 'Schließen'));
  schirmPassen();
}
function schirmPassen() {
  if (!schirmArt) return;
  const leiste = SCHIRM.lastChild.offsetHeight, b = document.documentElement.clientWidth, h = window.innerHeight;
  // Die ganze Fläche nutzen: Das Fernsehbild wird so breit (oder etwas höher) gezeichnet, dass links und rechts nichts schwarz bleibt
  const platz = schirmArt === 'gross' ? h - leiste : Math.min(h * (h < 700 ? 0.5 : 0.42) - leiste, b * TV_H / TV_B), form = b / platz;
  let tb = TV_B, th = TV_H; if (form > TV_B / TV_H) tb = Math.round(TV_H * form); else if (form >= 1.3) th = Math.round(TV_B / form);
  const z = Math.min(b / tb, platz / th), bild = SCHIRM.firstChild, rahmen = bild.firstChild;
  bild.style.width = Math.ceil(tb * z) + 'px'; bild.style.height = Math.ceil(th * z) + 'px';
  rahmen.style.width = tb + 'px'; rahmen.style.height = th + 'px'; rahmen.style.transform = 'scale(' + z + ')';
}
window.addEventListener('resize', schirmPassen);
function zeichnen() {
  const v = stand.veranstaltung;
  const reiter = (id, t) => el('button', { type: 'button', class: ansicht === id ? 'an' : '', onclick: () => { ansicht = id; tun(null, id === 'ergebnisse' ? laden : async () => zeichnen()); } }, t);
  inhalt = el('main');
  app.replaceChildren(el('header', {}, el('div', { class: 'oben' },
    el('div', {}, el('h1', { id: 'vname' }, v ? v.name : 'Knobeln'), el('p', { id: 'vdatum' }, v ? tag(v.datum) : 'Keine laufende Veranstaltung')),
    el('div', { class: 'okn' }, el('button', { type: 'button', id: 'tvknopf', class: schirmArt ? 'an' : '', onclick: () => schirm(schirmArt ? '' : 'geteilt') }, 'Fernseher'),
      el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, async () => { schirm(''); knobel.token(''); await start(); }) }, 'Abmelden'))),
  el('nav', {}, reiter('ergebnisse', 'Ergebnisse'), reiter('umlage', 'Umlage'), reiter('veranstaltung', 'Veranstaltungen'), reiter('einstellungen', 'Einstellungen'))), inhalt);
  if (ansicht === 'ergebnisse') ergebnisse(); else if (ansicht === 'umlage') umlage(); else if (ansicht === 'veranstaltung') veranstaltungen(); else einstellungen();
}

// ---------- Ergebnisse ----------
const PUNKTE = { 1: 100, 2: 2, 3: 3, 4: 4, 5: 5, 6: 60 };
const punkte = (w) => (typeof w === 'number' ? w : [...w].reduce((s, z) => s + PUNKTE[z], 0));
const wurfText = (w) => (typeof w === 'number' ? '' : [...w].join('-'));
const istKnobeln = () => stand.veranstaltung && stand.veranstaltung.art === 'knobeln';
let auswahl = null; // null = normal, sonst Menge der angetippten Teilnehmer beim Löschen
let listenBox, feldFuer = false; // feldFuer: zeigt die Ansicht gerade ein beendetes Spiel?
function ergebnisse(nurListe) {
  const v = stand.veranstaltung;
  if (nurListe && v && listenBox && listenBox.isConnected && feldFuer === !!v.beendet) {
    document.getElementById('vname').textContent = v.name; document.getElementById('vdatum').textContent = tag(v.datum); liste(); return;
  }
  if (nurListe) { zeichnen(); return; }
  if (!v) { inhalt.replaceChildren(el('div', { class: 'karte' }, el('h2', {}, 'Neue Veranstaltung starten'), neueForm())); return; }
  const kn = istKnobeln();
  if (!sortierung) sortierung = kn && stand.teilnehmer.length ? 'runde' : 'nr';
  if (v.beendet && sortierung === 'runde') sortierung = 'platz';
  if (!kn && sortierung === 'runde') sortierung = 'nr';
  listenBox = el('div');
  const um = (id, t) => el('button', { type: 'button', class: sortierung === id ? 'an' : '', onclick: () => { sortierung = id; auswahl = null; if (id === 'runde') { runde = null; aktiv = null; puffer = ''; } ergebnisse(); } }, t);
  const eintragenAn = sortierung === 'runde' && !v.beendet;
  feldFuer = !!v.beendet;
  inhalt.replaceChildren(
    el('div', { class: 'umschalter' }, kn && !v.beendet && um('runde', 'Eintragen'), um('platz', 'Rangliste'), um('nr', kn ? 'Teilnehmer' : 'Eingabeliste')),
    v.beendet ? beendetKarte() : el('div', { id: 'steuerbox' }), v.beendet ? '' : el('div', { id: 'autobox' }),
    ...(sortierung === 'nr' && !v.beendet ? [
      el('div', { class: 'karte' }, formular({ class: 'reihe' }, (k, f) => {
        const name = f.neu.value.trim();
        if (!name) return;
        if ([...stand.teilnehmer.map((t) => t.name), ...wartend.namen.filter((x) => x.v === v.id).map((x) => x.name)].some((n) => n.toLowerCase() === name.toLowerCase())) { meldung('„' + name + '“ gibt es schon.', true); return; }
        wartend.namen.push({ v: v.id, name }); f.neu.value = ''; f.neu.focus(); liste(); senden();
      }, el('input', { name: 'neu', placeholder: 'Neuer Teilnehmer', 'aria-label': 'Name des neuen Teilnehmers', maxlength: 40, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done' }), el('button', { class: 'haupt' }, 'Hinzufügen'))),
      el('input', { type: 'search', placeholder: 'Name suchen', 'aria-label': 'Name suchen', value: suche, style: 'margin-bottom:14px', oninput: (e) => { suche = e.target.value; liste(); } })] : []),
    eintragenAn ? el('div', { class: 'eingabe' }, listenBox, tastenfeld()) : listenBox,
    eintragenAn ? '' : el('div', { class: 'knoepfe', style: 'margin-top:20px' }, ...ausgabe(v)));
  liste();
}

// ---------- Spiel beenden (mit doppelter Abfrage) ----------
function steuerung() {
  const v = stand.veranstaltung;
  if (!stand.teilnehmer.length || v.beendet) return [];
  return [el('button', { type: 'button', class: v.verborgen ? 'haupt' : '', 'aria-pressed': v.verborgen ? 'true' : 'false', onclick: (e) => tun(e.currentTarget, async () => {
    await api('POST', 'verbergen', { id: v.id, verborgen: !v.verborgen }); ergebnisse(true);
  }, (v.automatik ? 'Automatik aus. ' : '') + (v.verborgen ? 'Der Fernseher zeigt wieder die Rangliste' : 'Die Rangliste ist auf dem Fernseher verborgen')) }, v.verborgen ? 'Rangliste Gesamt' : 'Rangliste verbergen'),
  el('button', { type: 'button', class: v.automatik ? 'haupt' : '', 'aria-pressed': v.automatik ? 'true' : 'false', onclick: (e) => tun(e.currentTarget, () => automatik(!v.automatik, 0), v.automatik ? 'Automatik aus' : 'Automatik an – die App entscheidet selbst') }, v.automatik ? 'Automatik an' : 'Automatik'),
  el('button', { type: 'button', class: stand.springen ? 'haupt' : '', 'aria-pressed': stand.springen ? 'true' : 'false', onclick: (e) => tun(e.currentTarget, async () => { await api('PUT', 'springen', { an: !stand.springen }); ergebnisse(true); }, stand.springen ? 'Würfel aus' : 'Die Würfel springen jetzt auf dem Fernseher') }, stand.springen ? 'Würfel springen an' : 'Würfel springen'),
  el('button', { type: 'button', class: 'rot', onclick: beendenFragen }, 'Spiel beenden')];
}
async function automatik(an, sekunden) { festeZeit = false; await api('POST', 'automatik', { id: stand.veranstaltung.id, an, sekunden }); ergebnisse(true); }
// Nur neu aufbauen, wenn sich etwas geändert hat – sonst ginge beim Tippen die Zeiteingabe verloren
let festeZeit = false;
function steuerZeigen() {
  const sb = document.getElementById('steuerbox'), ab = document.getElementById('autobox'), v = stand.veranstaltung;
  if (!sb || !ab) return;
  const a = v.automatik, da = stand.teilnehmer.length > 0, k1 = [da, v.id, v.verborgen, !!a, stand.springen].join(), k2 = [da, v.id, a && a.start, a && a.sekunden, festeZeit].join();
  if (sb.dataset.k !== k1) { sb.dataset.k = k1; sb.replaceChildren(...steuerung()); }
  if (ab.dataset.k !== k2) { ab.dataset.k = k2; ab.replaceChildren(...(a && da ? automatikFeld(a) : [])); }
  const st = document.getElementById('autostatus');
  if (st) st.textContent = 'Fernseher gerade: ' + (v.verborgen ? 'Rangliste verborgen' : 'Rangliste sichtbar');
}
function automatikFeld(a) {
  const fest = festeZeit || a.sekunden > 0;
  return [el('div', { class: 'umschalter' },
    el('button', { type: 'button', class: fest ? '' : 'an', onclick: (e) => (a.sekunden ? tun(e.currentTarget, () => automatik(true, 0), 'Die App entscheidet jetzt selbst') : (festeZeit = false, steuerZeigen())) }, 'App entscheidet'),
    el('button', { type: 'button', class: fest ? 'an' : '', onclick: () => { festeZeit = true; steuerZeigen(); } }, 'Feste Zeit')),
  fest ? formular({ class: 'reihe' }, (k, f) => tun(k, async () => {
    const m = Number(f.minuten.value.trim().replace(',', '.'));
    if (!(m >= 0.17 && m <= 60)) throw new Error('Bitte Minuten eingeben, zum Beispiel 2 oder 0,5.');
    await automatik(true, Math.round(m * 60));
  }, 'Zeit übernommen'), el('label', { class: 'zeit' }, 'Wechsel alle', el('input', { name: 'minuten', inputmode: 'decimal', maxlength: 4, autocomplete: 'off', value: a.sekunden ? String(Math.round(a.sekunden / 6) / 10).replace('.', ',') : '2' }), 'Minuten'), el('button', { class: 'haupt' }, 'Übernehmen')) : '',
  el('p', { id: 'autostatus', class: 'grau', role: 'status' })];
}
// ---------- Gesamtrunden ----------
const proGesamt = () => stand.teilnehmer.length || 1;
const gesamtNr = (r) => Math.ceil(r / proGesamt());
const rundenName = (r) => 'Runde ' + ((r - 1) % proGesamt() + 1) + ' der Gesamtrunde ' + gesamtNr(r);
async function weiterspielen() {
  if (!stand.runden.offen) {
    const v = stand.veranstaltung;
    await api('PUT', 'veranstaltung', { name: v.name, datum: v.datum, durchgaenge: gesamtNr(stand.runden.anzahl) + 1 });
  }
  runde = null; aktiv = null; puffer = ''; schliessen(); ergebnisse();
}
function gesamtrundeFertig(nr) {
  oeffnen(true, el('h2', {}, 'Gesamtrunde ' + nr + ' ist beendet'), el('p', {}, 'Jeder Spieler hat einmal eine Runde begonnen. Möchtet ihr weiterspielen?'),
    el('div', { class: 'knoepfe' }, el('button', { type: 'button', class: 'haupt', onclick: (e) => tun(e.currentTarget, weiterspielen) }, 'Ja, weiterspielen'),
      el('button', { type: 'button', class: 'rot', onclick: beendenFragen }, 'Spiel beenden')));
}
const siegerListe = () => stand.teilnehmer.filter((t) => t.platz === 1);
function beendenFragen() {
  let hinweis = '';
  if (istKnobeln()) {
    for (let r = stand.runden.anzahl; r > 0 && !hinweis; r--) {
      const fehlt = stand.teilnehmer.filter((t) => !t.werte['r' + r]);
      if (fehlt.length === stand.teilnehmer.length) continue;
      if (fehlt.length) hinweis = 'Achtung: In ' + rundenName(r) + ' fehlt noch: ' + fehlt.map((t) => t.name).join(', ') + '.';
      break;
    }
  }
  oeffnen(true, el('h2', {}, 'Spiel beenden?'), el('p', {}, 'Danach kann niemand mehr etwas eintragen und der Sieger wird angezeigt.'), hinweis && el('p', { class: 'warn' }, hinweis),
    el('div', { class: 'knoepfe' }, el('button', { type: 'button', class: 'rot haupt', onclick: beendenSicher }, 'Ja, beenden'), el('button', { type: 'button', onclick: schliessen }, 'Nein')));
}
function beendenSicher() {
  // Knöpfe bewusst vertauscht, damit ein versehentlicher Doppeltipp nichts beendet
  oeffnen(true, el('h2', {}, 'Wirklich ganz sicher?'), el('p', {}, '„' + stand.veranstaltung.name + '“ wird jetzt beendet und der Sieger ermittelt.'),
    el('div', { class: 'knoepfe' }, el('button', { type: 'button', onclick: schliessen }, 'Nein, weiterspielen'),
      el('button', { type: 'button', class: 'rot haupt', onclick: (e) => tun(e.currentTarget, async () => {
        await api('POST', 'veranstaltung/beenden', { id: stand.veranstaltung.id, beendet: true });
        schliessen(); sortierung = 'platz'; ergebnisse();
      }) }, 'Ja, Sieger ermitteln')));
}
function beendetKarte() {
  const s = siegerListe();
  return el('div', { class: 'siegerkarte' }, el('p', {}, s.length > 1 ? 'Gesamtsieger (Gleichstand)' : 'Gesamtsieger'), el('h2', {}, s.map((t) => t.name).join(' & ')), el('p', {}, (s.length ? s[0].gesamt : 0) + ' Punkte'),
    el('button', { type: 'button', onclick: () => fragen('Weiterspielen?', 'Das Spiel wird wieder geöffnet und es kann weiter eingetragen werden.', 'Weiterspielen', async () => {
      await api('POST', 'veranstaltung/beenden', { id: stand.veranstaltung.id, beendet: false }); sortierung = null; ergebnisse();
    }) }, 'Weiterspielen'));
}
const ausgabe = (v) => [
  el('a', { class: 'knopf', href: 'druck.html?id=' + v.id + '&art=rang', target: '_blank' }, 'Rangliste drucken'),
  el('a', { class: 'knopf', href: 'druck.html?id=' + v.id + '&art=liste', target: '_blank' }, 'Alle Ergebnisse drucken'),
  el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, async () => excelLaden(await api('GET', 'veranstaltungen/' + v.id))) }, 'Excel-Datei')];
const medaille = (t) => (t.platz <= 3 && t.gesamt > 0 ? ' p' + t.platz : '');
function liste() {
  steuerZeigen();
  if (sortierung === 'runde') { rundeZeigen(); return; }
  const nachNr = sortierung === 'nr', s = nachNr ? suche.trim().toLocaleLowerCase('de') : '', kn = istKnobeln();
  let l = stand.teilnehmer.filter((t) => t.name.toLocaleLowerCase('de').includes(s));
  if (nachNr) l = [...l].sort((a, b) => a.nr - b.nr);
  const neue = nachNr ? wartend.namen.filter((x) => x.v === stand.veranstaltung.id) : [];
  if (!l.length && !neue.length) { listenBox.replaceChildren(el('p', { class: 'leer' }, stand.teilnehmer.length ? 'Kein Name gefunden.' : nachNr ? 'Noch keine Teilnehmer. Oben die Namen in Sitzreihenfolge eintragen.' : 'Noch keine Teilnehmer.')); return; }
  if (auswahl && (!nachNr || stand.veranstaltung.beendet)) auswahl = null;
  if (auswahl) { auswaehlen(l); return; }
  const mehrere = nachNr && !stand.veranstaltung.beendet && stand.teilnehmer.length > 1;
  listenBox.replaceChildren(mehrere ? el('div', { class: 'mehrere' }, el('button', { type: 'button', onclick: () => { auswahl = new Set(); liste(); } }, 'Mehrere löschen')) : '',
    el('div', { class: 'kopfzeile' }, el('span', {}, nachNr ? 'Nr.' : 'Platz'), el('span', {}, 'Name'), el('span', {}, 'Gesamt')),
    ...l.map((t) => {
      const voll = kn ? Object.keys(t.werte).length : stand.felder.filter((f) => t.werte[f.id] !== undefined).length;
      return el('button', { type: 'button', class: 'tn' + (nachNr ? '' : medaille(t)), onclick: () => (stand.veranstaltung.beendet ? meldung('Das Spiel ist beendet. Zum Ändern „Weiterspielen“ antippen.', true) : kn ? spieler(t.id) : bearbeiten(t.id)) },
        el('span', { class: 'nr' }, nachNr ? t.nr : t.platz + '.'), el('span', { class: 'na' }, t.name),
        el('span', { class: 'st' }, (kn ? voll + (voll === 1 ? ' Runde' : ' Runden') + ' gespielt' : voll + ' von ' + stand.felder.length + ' Feldern')), el('span', { class: 'pu' }, t.gesamt));
    }), ...neue.map((x) => el('div', { class: 'tn' }, el('span', { class: 'nr' }, '…'), el('span', { class: 'na' }, x.name), el('span', { class: 'st' }, 'wird gespeichert'))));
}

// ---------- Mehrere Teilnehmer löschen ----------
function auswaehlen(l) {
  for (const id of auswahl) if (!stand.teilnehmer.some((t) => t.id === id)) auswahl.delete(id);
  const alle = l.length > 0 && l.every((t) => auswahl.has(t.id)), n = auswahl.size;
  listenBox.replaceChildren(
    el('div', { class: 'mehrere' }, el('strong', {}, 'Zum Löschen antippen'), el('button', { type: 'button', onclick: () => { for (const t of l) if (alle) auswahl.delete(t.id); else auswahl.add(t.id); liste(); } }, alle ? 'Keinen auswählen' : 'Alle auswählen')),
    ...l.map((t) => { const an = auswahl.has(t.id); return el('button', { type: 'button', class: 'tn' + (an ? ' weg' : ''), 'aria-pressed': an ? 'true' : 'false', onclick: () => { if (an) auswahl.delete(t.id); else auswahl.add(t.id); liste(); } },
      el('span', { class: 'haken', 'aria-hidden': 'true' }, an ? '✓' : ''), el('span', { class: 'na' }, t.name), el('span', { class: 'pu' }, t.gesamt)); }),
    el('div', { class: 'loeschleiste' }, el('button', { type: 'button', onclick: () => { auswahl = null; liste(); } }, 'Abbrechen'),
      el('button', { type: 'button', class: 'rot haupt', disabled: !n, onclick: () => mehrereLoeschen() }, n ? n + ' löschen' : 'Löschen')));
}
function mehrereLoeschen() {
  const l = stand.teilnehmer.filter((t) => auswahl.has(t.id)).sort((a, b) => a.nr - b.nr), n = l.length;
  if (!n) return;
  fragen(n === 1 ? 'Einen Teilnehmer löschen?' : n + ' Teilnehmer löschen?', l.map((t) => t.name).join(', ') + (n === 1 ? ' wird' : ' werden') + ' mit allen Ergebnissen gelöscht.', 'Löschen', async () => {
    await api('POST', 'teilnehmer/loeschen', { id: stand.veranstaltung.id, ids: l.map((t) => t.id) });
    auswahl = null; runde = null; aktiv = null; ergebnisse();
  }, n === 1 ? 'Gelöscht' : n + ' Teilnehmer gelöscht');
}

// ---------- Speichern im Hintergrund ----------
// Eingaben gelten sofort und werden nacheinander an Google geschickt. Sie überstehen Neuladen und Funklöcher.
const LAGER = 'knobel-wartend';
let wartend = { erg: {}, namen: [] }, sendetGerade = false, sendeFehler = false, wiederholung = false;
try { const g = JSON.parse(localStorage.getItem(LAGER)); if (g && g.erg && g.namen) { wartend = g; wiederholung = true; } } catch { /* leer anfangen */ }
const merken = () => { try { localStorage.setItem(LAGER, JSON.stringify(wartend)); } catch { /* geht auch ohne */ } };
const anzahlWartend = () => wartend.namen.length + Object.values(wartend.erg).reduce((s, w) => s + Object.keys(w).length, 0);
async function senden() {
  merken(); speicherAnzeige();
  if (sendetGerade || !anzahlWartend()) return;
  sendetGerade = true;
  const v = wartend.namen.length ? wartend.namen[0].v : Number(Object.keys(wartend.erg)[0].split('|')[0]);
  const namen = wartend.namen.filter((x) => x.v === v), erg = {};
  for (const [k, w] of Object.entries(wartend.erg)) if (Number(k.split('|')[0]) === v) erg[k] = { ...w };
  const fertig = () => {
    wartend.namen = wartend.namen.filter((x) => !namen.includes(x));
    for (const [k, w] of Object.entries(erg)) {
      for (const [r, x] of Object.entries(w)) if (wartend.erg[k][r] === x) delete wartend.erg[k][r];
      if (!Object.keys(wartend.erg[k]).length) delete wartend.erg[k];
    }
  };
  try {
    const d = await knobel.rufen('POST', 'eintragen', { v, nochmal: wiederholung, namen: namen.map((x) => x.name), ergebnisse: Object.entries(erg).map(([k, werte]) => ({ id: Number(k.split('|')[1]), werte })) });
    fertig(); schreibNr++; sendeFehler = false; wiederholung = false;
    stand = d.stand; ueberlagern();
    if (d.fehler.length) meldung(d.fehler.join(' '), true);
    if (ansicht === 'ergebnisse') ergebnisse(true);
  } catch (e) {
    wiederholung = true;
    if (e.status === 401) { sendetGerade = false; knobel.token(''); start(); return; }
    if (e.status >= 400 && e.status < 500 && e.status !== 429) { fertig(); meldung(e.message, true); auffrischen(); } else sendeFehler = true;
  }
  sendetGerade = false; merken(); speicherAnzeige();
  if (anzahlWartend()) setTimeout(senden, sendeFehler ? 3000 : 0);
}
function speicherAnzeige() {
  const e = document.getElementById('speicher');
  if (!e) return;
  const n = anzahlWartend();
  e.className = sendeFehler && n ? 'warn' : 'grau';
  e.textContent = !n ? '✓ Alles gespeichert' : sendeFehler ? 'Keine Verbindung – ' + n + (n === 1 ? ' Eintrag wird' : ' Einträge werden') + ' nachgeholt' : 'Speichert …';
}
window.addEventListener('beforeunload', (e) => { if (anzahlWartend()) e.preventDefault(); });
// Legt noch nicht gesendete Eingaben über den Stand vom Server und rechnet Summen und Plätze nach denselben Regeln neu.
function ueberlagern() {
  if (!istKnobeln()) return;
  const v = stand.veranstaltung, l = stand.teilnehmer;
  for (const t of l) {
    for (const [r, x] of Object.entries(wartend.erg[v.id + '|' + t.id] || {})) if (x === null) delete t.werte[r]; else t.werte[r] = x;
    t.gesamt = Object.values(t.werte).reduce((s, w) => s + punkte(w), 0);
  }
  l.sort((a, b) => b.gesamt - a.gesamt || b.nr - a.nr);
  for (const t of l) t.platz = 1 + l.filter((x) => x.gesamt > t.gesamt).length;
  const hoechste = Math.max(0, ...l.flatMap((t) => Object.keys(t.werte).map((k) => Number(k.slice(1)))));
  const anzahl = l.length ? Math.max(l.length * v.durchgaenge, hoechste) : 0;
  let r = 1; while (r <= anzahl && l.every((t) => t.werte['r' + r])) r++;
  stand.runden = { ...stand.runden, anzahl, offen: r <= anzahl ? r : null };
}

// ---------- Knobeln: ganze Runde auf einem Bildschirm ----------
let aktiv = null, puffer = '', trotzdem = '', modus = 'zahl', feldBox;
try { if (localStorage.getItem('knobel-modus') === 'wuerfel') modus = 'wuerfel'; } catch { /* egal */ }
// Reihenfolge am Tisch: Runde 1 beginnt Nr. 1, Runde 2 der nächste Spieler usw.
function reihenfolge(r) {
  const l = [...stand.teilnehmer].sort((a, b) => a.nr - b.nr), s = (r - 1) % l.length;
  return [...l.slice(s), ...l.slice(0, s)];
}
function rundeZeigen() {
  if (!stand.teilnehmer.length) { listenBox.replaceChildren(el('p', { class: 'leer' }, 'Noch keine Teilnehmer.'), el('button', { type: 'button', class: 'haupt', style: 'width:100%', onclick: () => { sortierung = 'nr'; ergebnisse(); } }, 'Teilnehmer eintragen')); return; }
  const n = stand.runden.anzahl;
  if (!runde || runde > n) runde = stand.runden.offen || n;
  const l = reihenfolge(runde), k = 'r' + runde;
  if (!l.some((t) => t.id === aktiv)) { const x = l.find((t) => !t.werte[k]); aktiv = x ? x.id : null; puffer = ''; }
  const weiter = (x) => () => { runde += x; aktiv = null; puffer = ''; rundeZeigen(); };
  listenBox.replaceChildren(
    !stand.runden.offen ? el('div', { class: 'fertig' }, el('p', {}, 'Gesamtrunde ' + gesamtNr(n) + ' ist beendet. Möchtet ihr weiterspielen?'), el('button', { type: 'button', class: 'haupt', onclick: (e) => tun(e.currentTarget, weiterspielen) }, 'Ja, weiterspielen')) : '',
    el('div', { class: 'runde' }, el('button', { type: 'button', 'aria-label': 'Vorige Runde', disabled: runde <= 1, onclick: weiter(-1) }, '‹'),
      el('div', {}, el('h2', {}, rundenName(runde)), el('p', {}, el('strong', {}, l[0].name), ' beginnt, ' + l[l.length - 1].name + ' ist zuletzt dran'), el('p', { id: 'speicher', role: 'status' })),
      el('button', { type: 'button', 'aria-label': 'Nächste Runde', disabled: runde >= n, onclick: weiter(1) }, '›')),
    ...l.map((t) => {
      const w = t.werte[k], an = t.id === aktiv, neu = an && puffer;
      const zeig = neu ? (modus === 'zahl' ? puffer : punkte(puffer)) : w ? punkte(w) : an ? '…' : '–';
      return el('button', { type: 'button', class: 'tn' + (an ? ' dran' : ''), 'aria-current': an ? 'true' : null, onclick: () => { aktiv = t.id; puffer = ''; trotzdem = ''; rundeZeigen(); } },
        el('span', { class: 'na' }, t.name), el('span', { class: 'wu' }, neu ? (modus === 'wuerfel' ? wurfText(puffer) : '') : w ? wurfText(w) : ''), el('span', { class: 'pu' }, zeig));
    }));
  speicherAnzeige();
  const dran = listenBox.querySelector('.dran');
  if (dran) dran.scrollIntoView({ block: 'nearest' });
}
const AUGEN = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function wuerfel(z) {
  const e = el('span', { class: 'wuerfel', 'aria-hidden': 'true' });
  for (let i = 0; i < 9; i++) e.append(el('i', { class: AUGEN[z].includes(i) ? 'auge' : '' }));
  return e;
}
function tastenfeld() {
  feldBox = el('div', { class: 'feldbox' });
  const bauen = () => {
    const wahl = (id, t) => el('button', { type: 'button', class: modus === id ? 'an' : '', onclick: () => { modus = id; puffer = ''; trotzdem = ''; try { localStorage.setItem('knobel-modus', id); } catch { /* egal */ } bauen(); rundeZeigen(); } }, t);
    const taste = (inhalt2, fn, attr) => el('button', { type: 'button', onclick: fn, ...attr }, inhalt2);
    feldBox.replaceChildren(el('div', { class: 'umschalter' }, wahl('zahl', 'Zahl'), wahl('wuerfel', 'Würfel')),
      modus === 'zahl'
        ? el('div', { class: 'tasten' }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map((z) => taste(z, () => druck(z))), taste('⌫', zurueck, { 'aria-label': 'Löschen' }), taste('0', () => druck(0)), taste('Weiter', bestaetigen, { class: 'haupt' }))
        : el('div', { class: 'tasten' }, [1, 2, 3, 4, 5, 6].map((z) => taste([wuerfel(z), el('small', {}, PUNKTE[z])], () => druck(z), { 'aria-label': z + ' zählt ' + PUNKTE[z] })), taste('⌫', zurueck, { 'aria-label': 'Löschen' }), taste('Weiter', bestaetigen, { class: 'haupt breit' })));
  };
  bauen(); return feldBox;
}
// Welche Gesamtzahlen sind mit so vielen Würfeln überhaupt möglich?
function moeglich(z, n) {
  let s = new Set([0]);
  for (let i = 0; i < n; i++) { const t = new Set(); for (const a of s) for (const p of Object.values(PUNKTE)) t.add(a + p); s = t; }
  return s.has(z);
}
function druck(z) {
  if (!aktiv) return;
  trotzdem = '';
  if (modus === 'zahl') {
    if (puffer.length < 4 && !(puffer === '' && z === 0)) puffer += z;
  } else {
    if (z < 1 || z > 6) return;
    puffer += z;
    if (puffer.length >= stand.wuerfel) { uebernehmen(puffer); return; } // alle Würfel da: speichern und weiter
  }
  rundeZeigen();
}
function zurueck() {
  trotzdem = '';
  const t = stand.teilnehmer.find((x) => x.id === aktiv);
  if (puffer) puffer = puffer.slice(0, -1);
  else if (t && t.werte['r' + runde]) { eintragen(t.id, null); return; }
  rundeZeigen();
}
function bestaetigen() {
  if (!aktiv) return;
  if (!puffer) { const l = reihenfolge(runde); aktiv = l[(l.findIndex((t) => t.id === aktiv) + 1) % l.length].id; rundeZeigen(); return; }
  if (modus === 'wuerfel') { meldung('Es fehlen noch Würfel: ' + puffer.length + ' von ' + stand.wuerfel + '.', true); return; }
  const z = Number(puffer), name = stand.teilnehmer.find((t) => t.id === aktiv).name;
  if (z > 1000) { meldung('Höchstens 1000 Punkte.', true); return; }
  if (!moeglich(z, stand.wuerfel) && trotzdem !== puffer) { trotzdem = puffer; meldung(name + ': ' + z + ' geht mit ' + stand.wuerfel + ' Würfeln nicht. Stimmt es doch? Dann noch einmal „Weiter“.', true); return; }
  uebernehmen(z);
}
function eintragen(id, wert) {
  const k = stand.veranstaltung.id + '|' + id;
  wartend.erg[k] = { ...wartend.erg[k], ['r' + runde]: wert };
  ueberlagern(); rundeZeigen(); senden();
}
function uebernehmen(wert) {
  const k = 'r' + runde, id = aktiv, voll = stand.teilnehmer.every((t) => t.werte[k]), l = reihenfolge(runde), i = l.findIndex((t) => t.id === id);
  puffer = ''; trotzdem = '';
  eintragen(id, wert);
  const rest = [...l.slice(i + 1), ...l.slice(0, i)].find((t) => !t.werte[k]);
  if (rest) aktiv = rest.id;
  else {
    const max = Math.max(...l.map((t) => punkte(t.werte[k])));
    meldung(voll ? l[i].name + ' geändert' : rundenName(runde) + ' ist fertig. Bester Wurf: ' + l.filter((t) => punkte(t.werte[k]) === max).map((t) => t.name).join(' und ') + ' (' + max + ')', !voll);
    const war = runde;
    aktiv = null; if (stand.runden.offen) runde = stand.runden.offen;
    rundeZeigen();
    if (!voll && war % l.length === 0) gesamtrundeFertig(gesamtNr(war));
    return;
  }
  rundeZeigen();
}
// Am Computer: Zifferntasten, Enter und Rücktaste
document.addEventListener('keydown', (e) => {
  if (!stand || ansicht !== 'ergebnisse' || sortierung !== 'runde' || stand.veranstaltung.beendet || fenster.open || !feldBox || !feldBox.isConnected || /^(INPUT|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^\d$/.test(e.key)) druck(Number(e.key)); else if (e.key === 'Backspace') zurueck(); else if (e.key === 'Enter') bestaetigen(); else return;
  e.preventDefault();
});
function spieler(id) {
  const t = stand.teilnehmer.find((x) => x.id === id);
  if (!t) return;
  const gespielt = Object.keys(t.werte).map((k) => Number(k.slice(1))).sort((a, b) => a - b);
  const hin = (r) => () => { schliessen(); sortierung = 'runde'; runde = r; aktiv = id; puffer = ''; ergebnisse(); };
  oeffnen(true, el('h2', {}, 'Nr. ' + t.nr + ' · ' + t.gesamt + ' Punkte'),
    formular({}, (k, f) => tun(k, async () => { await api('PUT', 'teilnehmer/' + id, { name: f.pname.value }); schliessen(); await auffrischen(); }, 'Gespeichert'),
      eingabe('pname', 'Name', { value: t.name, maxlength: 40 }),
      el('div', { class: 'runden' }, gespielt.length ? gespielt.map((r) => el('button', { type: 'button', onclick: hin(r) }, el('span', {}, 'Gesamtrunde ' + gesamtNr(r) + ' · Runde ' + ((r - 1) % proGesamt() + 1)), el('span', { class: 'grau' }, wurfText(t.werte['r' + r])), el('strong', {}, punkte(t.werte['r' + r])))) : el('p', { class: 'grau' }, 'Noch keine Ergebnisse.')),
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
function neueForm() {
  let art = 'knobeln';
  const wahl = (id, t) => el('button', { type: 'button', class: id === art ? 'an' : '', onclick: (e) => { art = id; for (const b of e.currentTarget.parentNode.children) b.className = b === e.currentTarget ? 'an' : ''; } }, t);
  return formular({}, (k, f) => tun(k, async () => {
    await api('POST', 'veranstaltungen', { name: f.vname.value, datum: f.vdatum.value, art, durchgaenge: 1 });
    schliessen(); ansicht = 'ergebnisse'; suche = ''; runde = null; sortierung = null; await laden();
  }, 'Veranstaltung gestartet'),
  eingabe('vname', 'Name', { value: 'Knobelabend ' + new Date().getFullYear(), maxlength: 60 }), eingabe('vdatum', 'Datum', { type: 'date', value: heute() }),
  el('div', { class: 'umschalter' }, wahl('knobeln', 'Knobeln'), wahl('kniffel', 'Kniffel (Excel-Liste)')),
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
        el('button', { onclick: (e) => tun(e.currentTarget, () => archivZeigen(a.id)) }, 'Ansehen'),
        el('button', { type: 'button', class: 'rot', onclick: () => archivLoeschen([a]) }, 'Löschen'))) : el('p', { class: 'grau' }, 'Noch leer.'),
      archiv.length > 1 ? el('button', { type: 'button', class: 'rot', style: 'width:100%;margin-top:14px', onclick: () => archivLoeschen(archiv) }, 'Ganzes Archiv löschen') : ''));
}
function archivLoeschen(l) {
  const eine = l.length === 1;
  fragen(eine ? '„' + l[0].name + '“ löschen?' : 'Ganzes Archiv löschen?',
    (eine ? 'Die Veranstaltung vom ' + tag(l[0].datum) + ' mit ' + l[0].anzahl + ' Teilnehmern wird aus dem Archiv gelöscht.' : 'Alle ' + l.length + ' Veranstaltungen im Archiv werden gelöscht.') +
    ' Die laufende Veranstaltung bleibt. Vorher wird automatisch eine Sicherung angelegt.', eine ? 'Ja, löschen' : 'Ja, alle löschen',
    async () => { await api('POST', 'veranstaltungen/loeschen', { ids: l.map((a) => a.id) }); await veranstaltungen(); }, eine ? 'Aus dem Archiv gelöscht' : 'Das Archiv ist leer');
}
function umbenennen(v) {
  oeffnen(true, el('h2', {}, 'Veranstaltung ändern'), formular({}, (k, f) => tun(k, async () => {
    await api('PUT', 'veranstaltung', { name: f.vname.value, datum: f.vdatum.value }); schliessen(); await laden();
  }, 'Gespeichert'), eingabe('vname', 'Name', { value: v.name, maxlength: 60 }), eingabe('vdatum', 'Datum', { type: 'date', value: v.datum }),
  el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Speichern'), el('button', { type: 'button', onclick: schliessen }, 'Abbrechen'))));
}
function zuruecksetzen(v) {
  const los = (was) => (e) => tun(e.currentTarget, async () => { await api('POST', 'veranstaltung/zuruecksetzen', { id: v.id, was }); schliessen(); ansicht = 'ergebnisse'; runde = null; sortierung = null; await laden(); }, 'Zurückgesetzt');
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
        async () => { await api('POST', 'veranstaltungen/' + id + '/oeffnen'); ansicht = 'ergebnisse'; runde = null; sortierung = null; await laden(); }, 'Wieder geöffnet') }, 'Wieder öffnen')),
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
    anzeigeKarte(),
    wurfKarte(),
    figurKarte(),
    farbenKarte(),
    el('div', { class: 'karte' }, el('h2', {}, 'Anzahl der Würfel'), el('p', { class: 'grau', style: 'margin-bottom:12px' }, 'Gilt ab der nächsten Eingabe. Schon eingetragene Ergebnisse bleiben, wie sie sind.'),
      formular({ class: 'reihe' }, (k, f) => tun(k, () => api('PUT', 'wuerfel', { anzahl: Number(f.anz.value) }), 'Gespeichert'),
        el('input', { name: 'anz', type: 'number', inputmode: 'numeric', min: 1, max: 10, value: stand.wuerfel, 'aria-label': 'Anzahl der Würfel' }), el('button', { class: 'haupt' }, 'Speichern'))),
    el('div', { class: 'karte' }, el('h2', {}, 'Vereinslogo'), el('div', {}, logoBild), datei, el('button', { onclick: () => datei.click() }, d.logo ? 'Logo ändern' : 'Logo auswählen')),
    el('div', { class: 'karte' }, el('h2', {}, 'Sicherungen'), el('p', { class: 'grau' }, 'Vor jedem Löschen und Zurücksetzen sichert die App automatisch.'),
      d.sicherungen.length ? '' : el('p', {}, 'Es sind keine Sicherungen vorhanden.'),
      d.sicherungen.map((x) => el('div', { class: 'eintrag' }, el('div', {}, el('strong', {}, x.name), el('div', { class: 'grau' }, x.zeit + ' · ' + x.grund)),
        el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, () => api('POST', 'sicherungen/' + x.id + '/holen'), 'Liegt jetzt im Archiv') }, 'Ins Archiv holen'),
        el('button', { type: 'button', class: 'rot', onclick: () => fragen('Sicherung löschen?', '„' + x.name + '“ vom ' + x.zeit + ' wird endgültig gelöscht. Deine Veranstaltungen und Ergebnisse bleiben.', 'Ja, löschen', async () => { await api('DELETE', 'sicherungen/' + x.id); await einstellungen(); }, 'Sicherung gelöscht') }, 'Löschen'))),
      d.sicherungenAnzahl > d.sicherungen.length ? el('p', { class: 'grau' }, 'Angezeigt werden die letzten ' + d.sicherungen.length + ' von ' + d.sicherungenAnzahl + '.') : '',
      d.sicherungenAnzahl > 1 ? el('button', { type: 'button', class: 'rot', style: 'width:100%;margin-top:14px', onclick: () => fragen('Alle Sicherungen löschen?', 'Alle ' + d.sicherungenAnzahl + ' Sicherungen werden endgültig gelöscht. Deine Veranstaltungen und Ergebnisse bleiben.', 'Ja, alle löschen', async () => { await api('DELETE', 'sicherungen'); await einstellungen(); }, 'Alle Sicherungen gelöscht') }, 'Alle Sicherungen löschen') : ''),
    el('div', { class: 'karte' }, el('h2', {}, 'Wer darf eintragen?'),
      d.benutzer.map((b) => el('div', { class: 'eintrag' }, el('div', {}, el('strong', {}, b.name), b.id === d.ich ? ' (du)' : ''),
        b.id === d.ich ? el('button', { onclick: passwortFenster }, 'Passwort ändern')
          : el('button', { class: 'rot', onclick: () => fragen('Zugang löschen?', '„' + b.name + '“ kann sich danach nicht mehr anmelden.', 'Löschen', async () => { await api('DELETE', 'benutzer/' + b.id); einstellungen(); }, 'Gelöscht') }, 'Löschen'))),
      el('button', { style: 'margin-top:14px', onclick: benutzerFenster }, 'Person hinzufügen')));
}
// Was zeigt der Fernseher? Gilt sofort nach dem Antippen.
function anzeigeKarte() {
  const karte = el('div', { class: 'karte anzeige' }), feste = [0, 3, 5, 6, 10];
  let andere = false;
  const zeigen = () => {
    const z = stand.anzeige, eigen = andere || !feste.includes(z.anzahl);
    const setzen = (anzahl, wen) => (e) => tun(e && e.currentTarget, async () => { await api('PUT', 'anzeige', { anzahl, wen }); andere = false; zeigen(); }, 'Der Fernseher ist umgestellt');
    const knopf = (an, t, fn) => el('button', { type: 'button', class: an ? 'an' : '', 'aria-pressed': an ? 'true' : 'false', onclick: fn }, t);
    const n = z.anzahl, satz = !n ? 'alle Teilnehmer' : z.wen === 'letzte' ? (n === 1 ? 'nur den letzten Platz' : 'die letzten ' + n) : (n === 1 ? 'den ersten Platz' : 'die ersten ' + n) + (z.wen === 'erste+letzter' ? ' und den letzten Platz' : '');
    karte.replaceChildren(el('h2', {}, 'Anzeige auf dem Fernseher'),
      el('h3', {}, 'Wie viele?'),
      el('div', { class: 'wahl' }, feste.map((x) => knopf(!eigen && n === x, x ? String(x) : 'Alle', setzen(x, z.wen))), knopf(eigen, 'Andere Zahl', () => { andere = true; zeigen(); })),
      eigen ? formular({ class: 'reihe', style: 'margin-top:10px' }, (k, f) => {
        const x = Number(f.zahl.value);
        if (!Number.isInteger(x) || x < 1 || x > 200) { meldung('Bitte eine Zahl von 1 bis 200 eingeben.', true); return; }
        tun(k, async () => { await api('PUT', 'anzeige', { anzahl: x, wen: z.wen }); andere = false; zeigen(); }, 'Der Fernseher ist umgestellt');
      }, el('input', { name: 'zahl', type: 'number', inputmode: 'numeric', min: 1, max: 200, value: n || '', placeholder: 'z. B. 8', 'aria-label': 'Andere Zahl' }), el('button', { class: 'haupt' }, 'Übernehmen')) : '',
      n ? el('h3', {}, 'Wen?') : '',
      n ? el('div', { class: 'wahl' }, knopf(z.wen === 'erste', 'Die Ersten', setzen(n, 'erste')), knopf(z.wen === 'erste+letzter', 'Die Ersten und den Letzten', setzen(n, 'erste+letzter')), knopf(z.wen === 'letzte', 'Die Letzten', setzen(n, 'letzte'))) : '',
      el('p', { class: 'ergebnissatz' }, 'Der Fernseher zeigt ' + satz + '.'));
  };
  zeigen(); return karte;
}
function wurfKarte() {
  const karte = el('div', { class: 'karte anzeige' }), feste = [3, 5, 10];
  let andere = false;
  const zeigen = () => {
    const a = stand.aussehen, s = a.wurf, eigen = andere || !feste.includes(s);
    const setzen = (k, sekunden) => tun(k, async () => { await api('PUT', 'wurfzeit', { sekunden }); andere = false; zeigen(); }, 'Jeder Wurf erscheint ' + sekunden + ' Sekunden');
    const knopf = (an, t, fn) => el('button', { type: 'button', class: an ? 'an' : '', 'aria-pressed': an ? 'true' : 'false', onclick: fn }, t);
    // Großes Feld: 3 Sekunden vorgeschlagen, die Zeit lässt sich danach ändern
    const art = (zeile, gross, t, text) => knopf(a.wurfZeile === zeile && a.wurfGross === gross, t, (e) => tun(e.currentTarget, async () => { await api('PUT', 'wurfanzeige', { zeile, gross, sekunden: gross && !a.wurfGross ? 3 : s }); andere = false; zeigen(); }, text));
    karte.replaceChildren(el('h2', {}, 'Neuer Wurf auf dem Fernseher'),
      el('div', { class: 'wahl' }, art(true, false, 'In der Zeile', 'Die Würfel springen in der Zeile'), art(false, true, 'Großes Feld', 'Jeder Wurf erscheint als großes Feld'), art(false, false, 'Aus', 'Die Wurf-Anzeige ist aus')),
      el('p', { class: 'grau', style: 'margin-top:10px' }, a.wurfGross ? 'Ein großes Feld im Vordergrund zeigt Name, Würfel, Punkte und Gesamtzahl.' : a.wurfZeile ? 'Die Würfel springen in der Zeile der Person, daneben steht die Zahl.' : 'Neue Würfe werden nicht besonders gezeigt.'),
      a.wurfZeile || a.wurfGross ? el('h3', {}, 'Wie lange?') : '',
      a.wurfZeile || a.wurfGross ? el('div', { class: 'wahl' }, feste.map((x) => knopf(!eigen && s === x, x + ' Sek.', (e) => setzen(e.currentTarget, x))), knopf(eigen, 'Andere Zeit', () => { andere = true; zeigen(); })) : '',
      eigen && (a.wurfZeile || a.wurfGross) ? formular({ class: 'reihe', style: 'margin-top:10px' }, (k, f) => {
        const x = Number(f.zeit.value);
        if (!Number.isInteger(x) || x < 1 || x > 60) { meldung('Bitte 1 bis 60 Sekunden eingeben.', true); return; }
        setzen(k, x);
      }, el('input', { name: 'zeit', type: 'number', inputmode: 'numeric', min: 1, max: 60, value: s || '', placeholder: 'Sekunden', 'aria-label': 'Sekunden' }), el('button', { class: 'haupt' }, 'Übernehmen')) : '',
      a.wurfZeile || a.wurfGross ? el('button', { type: 'button', style: 'width:100%;margin-top:14px', onclick: (e) => tun(e.currentTarget, () => api('POST', 'wurfprobe'), 'Schau auf den Fernseher: Der Testwurf erscheint') }, 'Testwurf zeigen') : '');
  };
  zeigen(); return karte;
}
function figurKarte() {
  const karte = el('div', { class: 'karte' });
  const zeigen = () => {
    const jetzt = stand.aussehen.figur;
    const knopf = (f, t) => el('button', { type: 'button', class: jetzt === f ? 'an' : '', 'aria-pressed': jetzt === f ? 'true' : 'false', onclick: (e) => { if (jetzt !== f) tun(e.currentTarget, async () => { await api('PUT', 'figur', { figur: f }); zeigen(); }, f === 'aus' ? 'Die Figur ist aus' : t + ' ist an'); } }, t);
    karte.replaceChildren(el('h2', {}, 'Figur mit der roten Laterne'), el('p', { class: 'grau', style: 'margin-bottom:12px' }, 'Läuft auf dem Fernseher durch die Zeile vom letzten Platz.'), el('div', { class: 'wahl' }, knopf('mann', 'Schütze'), knopf('maedchen', 'Mädchen'), knopf('aus', 'Aus')));
  };
  zeigen(); return karte;
}
// Farben des Fernsehers: fertige Vorschläge gelten sofort, eigene nach „Übernehmen“
const FARBEN = [['Vereinsgrün', '#0c2f1f', '#17452f', '#ffffff'], ['Blau', '#0b2545', '#163b68', '#ffffff'], ['Schwarz', '#111111', '#2b2b2b', '#ffffff'], ['Weinrot', '#3d0c17', '#5c1826', '#ffffff'], ['Hell', '#f4f6f3', '#dbe5de', '#14301f']];
function kontrast(a, b) {
  const h = (f) => [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  const x = h(a), y = h(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function farbenKarte() {
  const karte = el('div', { class: 'karte' });
  const zeigen = () => {
    const f = stand.aussehen.farben || { grund: FARBEN[0][1], zeile: FARBEN[0][2], schrift: FARBEN[0][3] }, wahl = { ...f };
    const setzen = (farben) => async () => { await api('PUT', 'farben', { farben }); zeigen(); };
    const hinweis = el('p', { class: 'warn', role: 'status' });
    const probe = el('div', { class: 'farbprobe' }, el('strong', {}, 'Knobelabend'), el('div', {}, el('span', {}, '4.  Beispiel'), el('span', {}, '163')));
    const zeichne = () => {
      probe.style.background = wahl.grund; probe.style.color = wahl.schrift; probe.lastChild.style.background = wahl.zeile;
      hinweis.textContent = Math.min(kontrast(wahl.schrift, wahl.grund), kontrast(wahl.schrift, wahl.zeile)) < 4.5 ? 'Achtung: Diese Schrift ist auf dem Fernseher schlecht zu lesen.' : '';
    };
    const feld = (k, t) => el('label', { class: 'farbfeld' }, el('input', { type: 'color', value: wahl[k], oninput: (e) => { wahl[k] = e.target.value; zeichne(); } }), t);
    karte.replaceChildren(el('h2', {}, 'Farben auf dem Fernseher'),
      el('div', { class: 'wahl' }, FARBEN.map(([t, grund, zeile, schrift]) => {
        const an = f.grund === grund && f.zeile === zeile && f.schrift === schrift;
        return el('button', { type: 'button', class: an ? 'an' : '', 'aria-pressed': an ? 'true' : 'false', onclick: (e) => tun(e.currentTarget, setzen(t === 'Vereinsgrün' ? null : { grund, zeile, schrift }), 'Farben übernommen') }, el('i', { class: 'tupfer', style: 'background:' + grund }), t);
      })),
      el('h3', {}, 'Eigene Farben'),
      el('div', { class: 'farbfelder' }, feld('grund', 'Hintergrund'), feld('zeile', 'Zeilen'), feld('schrift', 'Schrift')),
      probe, hinweis,
      el('button', { type: 'button', class: 'haupt', style: 'width:100%', onclick: (e) => tun(e.currentTarget, setzen(wahl), 'Farben übernommen') }, 'Eigene Farben übernehmen'));
    zeichne();
  };
  zeigen(); return karte;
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


// ---------- Umlage: eigene kleine Kasse, unabhängig vom Knobeln ----------
// Buchungen gelten sofort und gehen im Hintergrund an Google. Sie überstehen Neuladen und Funklöcher.
const U_LAGER = 'knobel-umlage';
let uDaten = null, uWarte = [], uSendet = false, uZeigen = null, uFehler = false;
try { const g = JSON.parse(localStorage.getItem(U_LAGER)); if (Array.isArray(g)) uWarte = g; } catch { /* leer anfangen */ }
const uMerken = () => { try { localStorage.setItem(U_LAGER, JSON.stringify(uWarte)); } catch { /* geht auch ohne */ } };
const euro = (c) => (c / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
function centAus(text) {
  let t = String(text).replace(/[\s€]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t) || !Number(t)) throw new Error('Bitte einen Betrag eingeben, zum Beispiel 5 oder 2,50.');
  return Math.round(Number(t) * 100);
}
function uNeu(d) { uDaten = d; uWarte = uWarte.filter((x) => !d.buchungen.some((y) => y.s === x.s)); uMerken(); if (uZeigen) uZeigen(); }
async function umlageHolen() {
  if (uWarte.length) { uSenden(); return; }
  const nr = schreibNr;
  try { const d = await api('GET', 'umlage'); if (nr === schreibNr && !uSendet && !uWarte.length) uNeu(d); } catch (e) { if (!uDaten) meldung(e.message, true); }
}
// Verkauf eines Artikels; ohne Umlage wird nur gezählt, der Wert steht daneben
const artikelBuchen = (a, n) => (a.umlage === false ? buchen(a.name, n, 0, a.cent * n) : buchen(a.name, n, -a.cent * n));
function buchen(text, menge, cent, wert) {
  uWarte.push({ s: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) + 'x', text, menge, cent, wert: wert || 0 });
  uMerken(); if (uZeigen) uZeigen(); uSenden();
}
async function uSenden() {
  if (uSendet || !uWarte.length) return;
  uSendet = true;
  const l = uWarte.slice(0, 200);
  try {
    const d = await api('POST', 'umlage/buchen', { l });
    uWarte = uWarte.filter((x) => !l.includes(x)); uFehler = false; uNeu(d);
  } catch (e) {
    if (e.status === 400) { uWarte = uWarte.filter((x) => !l.includes(x)); uMerken(); meldung(e.message, true); } else uFehler = true;
    if (uZeigen) uZeigen();
    if (e.status === 401) { uSendet = false; return; }
  }
  uSendet = false;
  if (uWarte.length) setTimeout(uSenden, uFehler ? 3000 : 0);
}
const uGesichert = async () => { for (let i = 0; i < 60 && uWarte.length; i++) await new Promise((ok) => setTimeout(ok, 200)); if (uWarte.length) throw new Error('Es wird noch gespeichert. Bitte einen Moment warten.'); };
function umlage() {
  const kopf = el('div', { class: 'karte' }), theke = el('div', { class: 'theke' }), liste = el('div', { class: 'karte' });
  const mal = (n, t) => (Math.abs(n) > 1 ? Math.abs(n) + ' × ' : '') + t;
  let gebaut = '', zeilen = []; let artikelKnopf = null;
  // Balken für den Kassierer: immer da (damit beim Tippen nichts verrutscht), wird orange ab dem eingestellten Betrag und rot, wenn nichts mehr drin ist
  const fuell = el('i', {}), balkenText = el('strong', {}), balken = el('div', { class: 'ubalken', role: 'status' }, fuell, balkenText);
  function balkenZeigen(st, ein) {
    const art = !ein && !st ? 'ohne' : st <= 0 ? 'leer' : st <= uDaten.grenze ? 'knapp' : '';
    balken.className = 'ubalken ' + art;
    fuell.style.width = (art === 'leer' ? 100 : Math.max(0, Math.min(100, ein ? st / ein * 100 : 0))) + '%';
    balkenText.textContent = { ohne: 'Noch keine Umlage eingesammelt', leer: st < 0 ? 'Umlage ist leer! ' + euro(-st) + ' fehlen' : 'Umlage ist leer!', knapp: 'Umlage gleich zu Ende! Noch ' + euro(st), '': 'Umlage: noch ' + euro(st) }[art];
  }
  // Die großen Knöpfe bleiben stehen und bekommen nur neue Zahlen, damit beim schnellen Tippen nichts verloren geht
  function thekeBauen() {
    const l = uDaten.artikel, k = JSON.stringify(l);
    if (k === gebaut) return;
    gebaut = k; theke.className = 'theke' + (l.length === 1 ? ' eins' : '');
    zeilen = l.map((a) => {
      const zahl = el('span', { class: 'zahl' }), minus = el('button', { type: 'button', class: 'uminus', 'aria-label': a.name + ' zurücknehmen', onclick: () => { if (verkauft(a.name) < 1) { meldung('Es ist kein ' + a.name + ' zum Zurücknehmen da.', true); return; } artikelBuchen(a, -1); meldung('1 × ' + a.name + ' zurückgenommen'); } }, el('b', {}, '−'), el('span', {}, 'zurück'));
      const plus = el('button', { type: 'button', class: 'haupt uplus' + (a.umlage === false ? ' ohne' : ''), onclick: () => { artikelBuchen(a, 1); plus.classList.remove('tipp'); void plus.offsetWidth; plus.classList.add('tipp'); } }, el('b', {}, '+ 1 ' + a.name), el('span', {}, a.umlage === false ? 'verkauft' + (a.cent ? ', ' + euro(a.cent) : '') + ', nicht aus der Umlage' : 'verkauft, ' + euro(a.cent) + ' von der Umlage ab'));
      const um = (an, t) => el('button', { type: 'button', class: (a.umlage !== false) === an ? 'an' : '', 'aria-pressed': (a.umlage !== false) === an ? 'true' : 'false', onclick: (e) => { if ((a.umlage !== false) !== an) tun(e.currentTarget, async () => { if (an && !a.cent) throw new Error('Bitte zuerst einen Preis für ' + a.name + ' eingeben.'); await uGesichert(); uNeu(await api('PUT', 'umlage/artikel', { artikel: uDaten.artikel.map((x) => (x.name === a.name ? { ...x, umlage: an } : x)) })); }, a.name + (an ? ' geht jetzt von der Umlage ab' : ' geht nicht mehr von der Umlage ab')); } }, t);
      return { a, zahl, box: el('div', { class: 'uposten' }, plus, minus, el('div', { class: 'ufuss' }, zahl, el('div', { class: 'uschalter' }, el('span', {}, 'Von der Umlage abziehen'), el('div', { class: 'wahl' }, um(true, 'An'), um(false, 'Aus'))))) };
    });
    theke.replaceChildren(...(l.length ? zeilen.map((z) => z.box) : [el('div', { class: 'karte' }, el('p', { class: 'grau', style: 'margin-bottom:12px' }, 'Lege zuerst an, was verkauft wird und was es kostet.'), el('button', { type: 'button', class: 'haupt', style: 'width:100%', onclick: () => artikelAendern() }, 'Artikel anlegen'))]));
    auswahl.replaceChildren(...l.map((a, i) => el('option', { value: i }, a.name + ' (' + euro(a.cent) + ')')));
    mengeBox.hidden = artikelKnopf.hidden = !l.length; auswahl.hidden = l.length < 2;
  }
  const verkauft = (name) => ((uDaten.verkauft || {})[name] || 0) + uWarte.reduce((s, x) => s + (x.text === name && (x.cent <= 0 || x.menge < 0) ? x.menge : 0), 0);
  uZeigen = () => {
    if (ansicht !== 'umlage' || !kopf.isConnected) { uZeigen = null; return; }
    const w = uWarte, st = uDaten.rest + w.reduce((s, x) => s + x.cent, 0);
    const ein = uDaten.ein + w.reduce((s, x) => s + (x.cent > 0 && x.menge > 0 ? x.cent : 0), 0);
    const ohne = (uDaten.ohne || 0) + w.reduce((s, x) => s + (x.wert || 0), 0);
    const oben = (an, t) => el('button', { type: 'button', class: uDaten.oben === an ? 'an' : '', 'aria-pressed': uDaten.oben === an ? 'true' : 'false', onclick: (e) => { if (uDaten.oben !== an) tun(e.currentTarget, async () => { await uGesichert(); uNeu(await api('PUT', 'umlage/oben', { an })); }, an ? 'Der Stand steht jetzt oben auf dem Fernseher' : 'Der Stand ist vom Fernseher weg'); } }, t);
    const spruch = (an, daten, t, text) => el('button', { type: 'button', class: an ? 'an' : '', 'aria-pressed': an ? 'true' : 'false', onclick: (e) => { if (!an) tun(e.currentTarget, async () => { await uGesichert(); uNeu(await api('PUT', 'umlage/spruch', daten)); }, text); } }, t);
    kopf.replaceChildren(el('div', { class: 'ukopf' }, el('div', {}, el('p', { class: 'grau' }, 'Noch in der Umlage'), el('p', { class: 'ustand' + (st < 0 ? ' minus' : '') }, euro(st)),
      el('p', { class: 'grau' }, 'Eingesammelt ' + euro(ein) + ' · Verkauft ' + euro(ein - st)),
      ohne ? el('p', { class: 'grau' }, 'Ohne Umlage verkauft ' + euro(ohne)) : ''),
    el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, async () => { await uGesichert(); uNeu(await api('POST', 'umlage/zeigen')); }, 'Erscheint 10 Sekunden groß auf dem Fernseher') }, 'Groß auf dem Fernseher zeigen')),
    el('div', { class: 'uoben' }, el('span', {}, 'Stand oben auf dem Fernseher'), el('div', { class: 'wahl' }, oben(true, 'An'), oben(false, 'Aus'))),
    el('div', { class: 'uoben' }, el('span', {}, 'Sprüche, wenn die Umlage zu Ende geht'), el('div', { class: 'wahl' }, spruch(uDaten.spruch, { an: true }, 'An', 'Die Sprüche sind an'), spruch(!uDaten.spruch, { an: false }, 'Aus', 'Die Sprüche sind aus'))),
    el('div', { class: 'uoben' }, el('span', {}, 'Warnen, wenn nur noch so viel drin ist'), el('div', { class: 'wahl' }, [10, 20, 30, 50].map((x) => spruch(uDaten.grenze === x * 100, { grenze: x * 100 }, x + ' €', 'Warnung ab ' + x + ' €')),
      el('button', { type: 'button', class: [1000, 2000, 3000, 5000].includes(uDaten.grenze) ? '' : 'an', onclick: grenzeAendern }, [1000, 2000, 3000, 5000].includes(uDaten.grenze) ? 'Anderer Betrag' : euro(uDaten.grenze)))),
    uFehler && w.length ? el('p', { class: 'warn' }, 'Keine Verbindung. ' + w.length + ' Buchungen werden nachgesendet.') : '');
    balkenZeigen(st, ein);
    thekeBauen();
    zeilen.forEach((z) => { z.zahl.textContent = verkauft(z.a.name) + ' ' + z.a.name + ' verkauft'; });
    const l = w.slice().reverse().concat(uDaten.buchungen).slice(0, 8);
    liste.replaceChildren(el('h2', {}, 'Letzte Buchungen'), ...(l.length ? l.map((x) => el('div', { class: 'eintrag' },
      el('div', {}, el('strong', {}, mal(x.menge, x.text) + (x.menge < 0 ? ' zurück' : '')), el('div', { class: 'grau' }, x.zeit ? x.zeit.slice(-5) + ' Uhr' : 'wird gespeichert …')),
      x.cent ? el('strong', { class: x.cent < 0 ? 'minus' : 'plus' }, (x.cent > 0 ? '+ ' : '− ') + euro(Math.abs(x.cent))) : el('span', { class: 'grau' }, 'ohne Umlage'),
      x.id ? el('button', { type: 'button', onclick: () => fragen('Buchung rückgängig machen?', mal(x.menge, x.text) + (x.menge < 0 ? ' zurück' : '') + ', ' + (x.cent ? euro(Math.abs(x.cent)) : 'ohne Umlage'), 'Ja, rückgängig', async () => uNeu(await api('DELETE', 'umlage/' + x.id)), 'Rückgängig gemacht') }, 'Rückgängig') : '')) : [el('p', { class: 'grau' }, 'Noch nichts gebucht.')]),
    l.length ? el('button', { type: 'button', class: 'rot', style: 'width:100%;margin-top:14px', onclick: () => fragen('Neue Umlage beginnen?', 'Der Stand von ' + euro(st) + ' und alle Buchungen werden abgeschlossen, es geht bei 0 € los. Artikel und Preise bleiben.', 'Ja, neu beginnen', async () => { await uGesichert(); uNeu(await api('POST', 'umlage/neu')); }, 'Neue Umlage begonnen') }, 'Neue Umlage beginnen') : '');
  };
  const betrag = (knopf, fn) => formular({ class: 'reihe' }, (k, f) => { try { fn(centAus(f.betrag.value)); f.betrag.value = ''; f.betrag.blur(); } catch (e) { meldung(e.message, true); f.betrag.focus(); } },
    el('input', { name: 'betrag', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Betrag in €', 'aria-label': 'Betrag in Euro' }), el('button', { class: 'haupt' }, knopf));
  const auswahl = el('select', { name: 'artikel', 'aria-label': 'Artikel' });
  const mengeBox = el('div', { class: 'karte umenge', hidden: true }, el('h2', {}, 'Mehrere auf einmal'), formular({ class: 'reihe' }, (k, f) => {
    const n = Number(f.menge.value), a = uDaten.artikel[Number(auswahl.value)];
    if (!Number.isInteger(n) || n < 1 || n > 999) { meldung('Bitte eine Menge von 1 bis 999 eingeben.', true); f.menge.focus(); return; }
    artikelBuchen(a, n); meldung(n + ' × ' + a.name + (a.umlage === false ? ' gezählt, nicht aus der Umlage' : ': ' + euro(a.cent * n) + ' abgezogen')); f.menge.value = ''; f.menge.blur();
  }, el('input', { name: 'menge', inputmode: 'numeric', maxlength: 3, autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Menge, z. B. 10', 'aria-label': 'Menge' }), auswahl, el('button', { class: 'haupt' }, 'Verkauft')));
  artikelKnopf = el('button', { type: 'button', onclick: () => artikelAendern() }, 'Artikel anlegen oder ändern');
  const knoepfe = el('div', { class: 'uknoepfe' }, artikelKnopf, el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, () => endabrechnung()) }, 'Endabrechnung'));
  inhalt.replaceChildren(balken, theke, knoepfe, mengeBox, kopf,
    el('div', { class: 'karte' }, el('h2', {}, 'Von den Gästen eingesammelt'), betrag('Eintragen', (c) => { buchen('Eingesammelt', 1, c); meldung(euro(c) + ' eingetragen'); })),
    el('details', { class: 'karte umehr' }, el('summary', {}, 'Mehr: anderer Betrag'),
      el('h3', {}, 'Anderer Betrag'), betrag('Abziehen', (c) => { buchen('Verkauf', 1, -c); meldung(euro(c) + ' abgezogen'); })), liste);
  if (uDaten) uZeigen();
  umlageHolen();
}
function grenzeAendern() {
  const f = eingabe('grenze', 'Warnen ab (Betrag in €)', { inputmode: 'decimal', value: euro(uDaten.grenze).replace(/\s€/, '') });
  oeffnen(true, el('h2', {}, 'Ab wann warnen?'), formular({}, (k, x) => tun(k, async () => { const grenze = centAus(x.grenze.value); await uGesichert(); uNeu(await api('PUT', 'umlage/spruch', { grenze })); schliessen(); }, 'Gespeichert'), f,
    el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Speichern'), el('button', { type: 'button', onclick: schliessen }, 'Abbrechen'))));
}
function artikelAendern() {
  const box = el('div', {}), zahl = (c) => (Number.isInteger(c) ? euro(c).replace(/\s€/, '') : '');
  const preis = (name, titel, c, text) => el('label', {}, titel, el('input', { name, inputmode: 'decimal', value: (text || zahl)(c), placeholder: '€', autocomplete: 'off' }));
  const zeile = (a) => {
    const z = el('div', { class: 'uzeile' }, el('input', { name: 'aname', maxlength: 30, value: a ? a.name : '', placeholder: 'Artikel, z. B. Bier', autocomplete: 'off', 'aria-label': 'Artikel' }), el('button', { type: 'button', class: 'rot', 'aria-label': 'Artikel entfernen', onclick: () => z.remove() }, '✕'),
      el('div', { class: 'upreise' }, preis('apreis', 'Verkaufspreis', a && a.cent), preis('aek', 'Einkaufspreis (EK)', a && a.ek, ekText)),
      el('label', { class: 'uhaken' }, el('input', { type: 'checkbox', name: 'aumlage', checked: !a || a.umlage !== false }), 'Von der Umlage abziehen'));
    return z;
  };
  const null0 = (t) => /^0+([.,]0*)?$/.test(t.replace(/[\s€]/g, ''));
  const l = uDaten ? uDaten.artikel : [];
  box.append(...(l.length ? l.map(zeile) : [zeile()]));
  oeffnen(true, el('h2', {}, 'Artikel und Preise'), formular({}, (k) => tun(k, async () => {
    const wert = (z, n) => z.querySelector('[name=' + n + ']').value.trim();
    const neu = [...box.children].map((z) => ({ name: wert(z, 'aname'), preis: wert(z, 'apreis'), ek: wert(z, 'aek'), umlage: z.querySelector('[type=checkbox]').checked })).filter((x) => x.name || x.preis || x.ek);
    neu.forEach((x) => { if (!x.name || (!x.preis && x.umlage)) throw new Error('Bitte bei jedem Artikel Name und Verkaufspreis eingeben.'); });
    if (new Set(neu.map((x) => x.name)).size < neu.length) throw new Error('Ein Artikel steht doppelt da.');
    uNeu(await api('PUT', 'umlage/artikel', { artikel: neu.map((x) => ({ name: x.name, cent: !x.umlage && (!x.preis || null0(x.preis)) ? 0 : centAus(x.preis), ek: ekAus(x.ek), umlage: x.umlage })) })); schliessen();
  }, 'Gespeichert'), box, el('button', { type: 'button', style: 'width:100%;margin-bottom:16px', onclick: () => { const z = zeile(); box.append(z); z.children[0].focus(); } }, '+ Artikel'),
  el('div', { class: 'knoepfe' }, el('button', { class: 'haupt' }, 'Speichern'), el('button', { type: 'button', onclick: schliessen }, 'Abbrechen'))));
}

// ---------- Endabrechnung mit kleinem Archiv ----------
// Alle Zeilen einer Abrechnung, gleich für Bildschirm, Druck und PDF: [Text, Betrag, Art]
function abrechnungZeilen(d, nurErgebnis) {
  const hand = d.hand || { umsatz: null, einkauf: null }, z = [];
  if (hand.umsatz !== null) z.push(['Umsatz (von Hand eingetragen)', euro(hand.umsatz), '']);
  else z.push(['Umlage eingesammelt', euro(d.ein), ''], ['Ohne Umlage verkauft', euro(d.ohne), '']);
  z.push(['Eingenommen', euro(d.eingenommen), 'summe'], ['Einkauf', '− ' + euro(d.einkauf), '']);
  if (hand.umsatz === null && d.rest > 0) z.push(['Noch übrig in der Umlage', '− ' + euro(d.rest), '']);
  if (hand.umsatz === null && d.restAlt > 0) z.push(['Übrig aus früheren Umlagen', '− ' + euro(d.restAlt), '']);
  z.push(['Verdient', euro(d.verdient), 'verdient' + (d.verdient < 0 ? ' minus' : '')]);
  if (hand.umsatz === null && d.rest < 0) z.push(['Aus der Umlage wurde ' + euro(-d.rest) + ' mehr verkauft, als eingesammelt war.', '', 'text']);
  const fehlt = d.artikel.filter((a) => a.ek === null && a.name !== 'Verkauf').map((a) => a.name);
  if (hand.einkauf === null && fehlt.length) z.push(['Einkaufspreis fehlt bei: ' + fehlt.join(', ') + '. Der Verdienst ist deshalb zu hoch.', '', 'warnung']);
  else if (hand.umsatz && !d.einkauf) z.push(['Der Einkauf fehlt noch. Der Verdienst ist deshalb zu hoch.', '', 'warnung']);
  if (!nurErgebnis && d.artikel.length) {
    z.push(['Verkauft', '', 'titel']);
    d.artikel.forEach((a) => z.push([a.name === 'Verkauf' ? 'Anderer Betrag' : a.menge + ' × ' + a.name, euro(a.verkauf) + (a.ek === null ? '' : ' (EK ' + euro(a.einkauf) + ')'), '']));
  }
  return z;
}
const zeitraum = (d) => d.von + (d.bis.slice(0, 10) === d.von.slice(0, 10) ? ' bis ' + d.bis.slice(11) : ' bis ' + d.bis) + ' Uhr';
const abrechnungZeigen = (d, nurErgebnis) => el('div', { class: 'abrechnung' }, abrechnungZeilen(d, nurErgebnis).map(([t, w, k]) => (k === 'titel' ? el('h3', {}, t) : k === 'text' ? el('p', { class: 'grau' }, t) : k === 'warnung' ? el('p', { class: 'warn' }, t)
  : el('div', { class: 'azeile' + (k ? ' ' + k : '') }, el('span', {}, t), el('span', {}, w)))));
function abrechnungRechnen(j, hand) {
  const artikel = j.artikel.map((a) => ({ ...a, einkauf: a.ek === null ? 0 : Math.round(a.ek * a.menge) }));
  const einkauf = hand.einkauf !== null ? hand.einkauf : artikel.reduce((s, a) => s + a.einkauf, 0), eingenommen = hand.umsatz !== null ? hand.umsatz : j.ein + j.ohne;
  return { ...j, artikel, hand: { ...hand }, einkauf, eingenommen, verdient: eingenommen - (hand.umsatz !== null ? 0 : Math.max(0, j.rest) + Math.max(0, j.restAlt || 0)) - einkauf };
}
// Leeres Feld = nicht eingetragen (null), 0 ist erlaubt
const centOderLeer = (t) => { const x = t.trim(); return !x ? null : /^0+([.,]0*)?\s*€?$/.test(x) ? 0 : centAus(x); };
// Einkaufspreis je Stück darf bis zu 4 Stellen haben (2,1667), sonst wird bei vielen Stück falsch gerundet
function ekAus(t) {
  const x = t.replace(/[\s€]/g, '').replace(/\.(?=.*,)/g, '').replace(',', '.'); if (!x) return null;
  if (!/^\d{1,5}(\.\d{0,4})?$/.test(x)) throw new Error('Bitte einen Einkaufspreis eingeben, zum Beispiel 0,85 oder 2,1667.');
  return Math.round(Number(x) * 10000) / 100;
}
const ekText = (c) => (Number.isFinite(c) ? (c / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : '');
const abrHand = { umsatz: '', einkauf: '' };
async function endabrechnung(mitFrueher) {
  await uGesichert();
  const antwort = await api('GET', 'umlage/abrechnung'), { archiv, frueher } = antwort, alles = mitFrueher === true && !!antwort.alle, jetzt = alles ? antwort.alle : antwort.jetzt;
  const v = stand.veranstaltung, name = el('input', { name: 'abname', maxlength: 60, value: v ? v.name : 'Abrechnung', autocomplete: 'off' });
  const ergebnis = el('div', {}), geld = (attr) => el('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '€', ...attr });
  let d = null, falsch = false;
  const lies = (f, lesen) => { try { f.classList.remove('falsch'); return (lesen || centOderLeer)(f.value); } catch { f.classList.add('falsch'); falsch = true; return null; } };
  const ekFelder = jetzt.artikel.filter((a) => a.name !== 'Verkauf').map((a) => ({ a, feld: geld({ name: 'ek', value: ekText(a.ek), 'aria-label': 'Einkaufspreis ' + a.name, oninput: () => rechnen(), onchange: () => ekMerken(a) }) }));
  const umsatz = geld({ name: 'umsatz', value: abrHand.umsatz, oninput: () => { abrHand.umsatz = umsatz.value; rechnen(); } });
  const einkauf = geld({ name: 'einkauf', value: abrHand.einkauf, oninput: () => { abrHand.einkauf = einkauf.value; rechnen(); } });
  function rechnen() {
    falsch = false;
    ekFelder.forEach((x) => { x.a.ek = lies(x.feld, ekAus); });
    d = abrechnungRechnen(jetzt, { umsatz: lies(umsatz), einkauf: lies(einkauf) });
    ergebnis.replaceChildren(abrechnungZeigen(d, true));
  }
  // Der Einkaufspreis wird gleich beim Artikel hinterlegt und steht beim nächsten Mal wieder da
  async function ekMerken(a) {
    if (falsch || !uDaten.artikel.some((x) => x.name === a.name && x.ek !== a.ek)) return;
    try { uNeu(await api('PUT', 'umlage/artikel', { artikel: uDaten.artikel.map((x) => (x.name === a.name ? { ...x, ek: a.ek } : x)) })); } catch (e) { meldung(e.message, true); }
  }
  const pruefen = () => { const n = name.value.trim(); if (falsch) throw new Error('Bitte die rot markierten Beträge prüfen.'); if (jetzt.leer && d.hand.umsatz === null) throw new Error('Bitte zuerst den Umsatz eintragen.'); if (!n) throw new Error('Bitte einen Namen eingeben.'); return n; };
  const speichern = () => {
    try {
      const n = pruefen(), daten = { name: n, umsatz: d.hand.umsatz, einkauf: d.hand.einkauf, frueher: alles, ek: Object.fromEntries(ekFelder.map((x) => [x.a.name, x.a.ek])) };
      fragen('Abrechnung speichern?', '„' + n + '“ kommt ins Archiv. Danach beginnt die Umlage wieder bei 0 €. Artikel und Preise bleiben.' + (frueher && !alles ? ' Die frühere Umlage mit ' + euro(frueher.ein) + ' wird nicht mitgezählt.' : ''), 'Ja, speichern', async () => { await uGesichert(); uNeu(await api('POST', 'umlage/abschluss', daten)); abrHand.umsatz = abrHand.einkauf = ''; }, 'Im Archiv gespeichert');
    } catch (e) { meldung(e.message, true); }
  };
  rechnen();
  const andere = jetzt.artikel.filter((a) => a.name === 'Verkauf');
  const mit = (an, t) => el('button', { type: 'button', class: alles === an ? 'an' : '', 'aria-pressed': alles === an ? 'true' : 'false', onclick: (e) => { if (alles !== an) tun(e.currentTarget, () => endabrechnung(an)); } }, t);
  oeffnen(true, el('h2', {}, 'Endabrechnung'), jetzt.leer ? '' : el('p', { class: 'grau', style: 'margin-bottom:10px' }, 'Buchungen ' + zeitraum(jetzt)),
    frueher ? el('div', { class: 'ahand' }, el('p', {}, el('strong', {}, 'Davor gab es noch eine Umlage'), ' (' + zeitraum(frueher) + ', ' + euro(frueher.ein) + ' eingesammelt). Mitzählen?'), el('div', { class: 'wahl' }, mit(true, 'Ja'), mit(false, 'Nein'))) : '',
    ekFelder.length || andere.length ? el('div', { class: 'averkauft' }, el('div', { class: 'akopf' }, el('span', {}, 'Verkauft'), el('span', {}, 'Einkauf je Stück')),
      ekFelder.map((x) => el('label', { class: 'aartikel' }, el('span', {}, x.a.menge + ' × ' + x.a.name, el('small', {}, euro(x.a.verkauf))), x.feld)),
      andere.map((a) => el('div', { class: 'aartikel' }, el('span', {}, 'Anderer Betrag', el('small', {}, euro(a.verkauf)))))) : '',
    el('div', { class: 'ahand' }, el('p', {}, el('strong', {}, 'Ohne Knöpfe verkauft?'), ' Dann hier den ganzen Abend eintragen, sonst leer lassen.'),
      el('div', { class: 'upreise' }, el('label', {}, 'Umsatz gesamt', umsatz), el('label', {}, 'Einkauf gesamt', einkauf))),
    ergebnis,
    el('label', { style: 'margin-top:18px' }, 'Name fürs Archiv', name),
    el('button', { type: 'button', class: 'haupt', style: 'width:100%', onclick: speichern }, 'Speichern und abschließen'),
    ausgabeKnoepfe(() => ({ name: pruefen(), datum: heute(), daten: d })),
    el('h3', {}, 'Archiv'),
    archiv.length ? archiv.map((x) => el('div', { class: 'eintrag' }, el('div', {}, el('strong', {}, x.name), el('div', { class: 'grau' }, tag(x.datum) + ' · Verdient ' + euro(x.daten.verdient))),
      el('button', { type: 'button', onclick: () => archivAbrechnung(x) }, 'Ansehen'))) : el('p', { class: 'grau' }, 'Noch leer.'),
    el('button', { type: 'button', style: 'width:100%;margin-top:18px', onclick: schliessen }, 'Schließen'));
}
function archivAbrechnung(x) {
  oeffnen(true, el('h2', {}, x.name), el('p', { class: 'grau', style: 'margin-bottom:10px' }, 'Abgerechnet am ' + tag(x.datum) + (x.daten.von ? ', Buchungen ' + zeitraum(x.daten) : '')), abrechnungZeigen(x.daten), ausgabeKnoepfe(() => x),
    el('div', { class: 'knoepfe', style: 'margin-top:12px' }, el('button', { type: 'button', class: 'haupt', onclick: (e) => tun(e.currentTarget, () => endabrechnung()) }, 'Zurück'),
      el('button', { type: 'button', class: 'rot', onclick: () => fragen('Abrechnung löschen?', '„' + x.name + '“ vom ' + tag(x.datum) + ' wird endgültig gelöscht.', 'Ja, löschen', () => api('DELETE', 'umlage/abrechnung/' + x.id), 'Abrechnung gelöscht') }, 'Löschen')));
}
const ausgabeKnoepfe = (holen) => el('div', { class: 'knoepfe', style: 'margin-top:12px' },
  el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, async () => abrechnungDrucken(holen())) }, 'Drucken'),
  el('button', { type: 'button', onclick: (e) => tun(e.currentTarget, async () => abrechnungPdf(holen())) }, 'Als PDF'));
const VEREIN = 'Schützenverein Concordia Husen-Nettelstedt e.V.';
function abrechnungDrucken(x) {
  document.getElementById('druckblatt').replaceChildren(el('p', {}, VEREIN), el('h1', {}, 'Endabrechnung'), el('h2', {}, x.name), el('p', {}, 'Abgerechnet am ' + tag(x.datum)), x.daten.von ? el('p', {}, 'Buchungen ' + zeitraum(x.daten)) : '', abrechnungZeigen(x.daten));
  window.print();
}
// Kleines PDF ohne Fremdprogramm: eine Seite A4, Schrift Helvetica
function abrechnungPdfDatei(x) {
  const mess = document.createElement('canvas').getContext('2d'), sonder = { '€': 128, '„': 132, '“': 147, '”': 148, '’': 146, '–': 150, '−': 45, '…': 133 };
  const code = (t) => [...t].map((c) => { const n = sonder[c] || c.charCodeAt(0); return n > 255 || n < 32 ? '?' : n < 127 && !'()\\'.includes(c) ? String.fromCharCode(n) : '\\' + n.toString(8).padStart(3, '0'); }).join('');
  const breite = (t, g, fett) => { mess.font = (fett ? 'bold ' : '') + '100px Helvetica, Arial, sans-serif'; return mess.measureText(t.replace(/−/g, '-')).width * g / 100; };
  const L = 57, R = 538; let y = 780, inhaltPdf = '';
  const text = (t, px, g, fett, farbe) => { inhaltPdf += 'BT /' + (fett ? 'F2' : 'F1') + ' ' + g + ' Tf ' + (farbe || '0 0 0') + ' rg ' + px.toFixed(1) + ' ' + y.toFixed(1) + ' Td (' + code(t) + ') Tj ET\n'; };
  const strich = (hoch, dick) => { inhaltPdf += dick + ' w 0.09 0.29 0.19 RG ' + L + ' ' + (y + hoch).toFixed(1) + ' m ' + R + ' ' + (y + hoch).toFixed(1) + ' l S\n'; };
  const umbruch = (t, g, fett, max) => { const l = ['']; t.split(' ').forEach((w) => { const p = l[l.length - 1] ? l[l.length - 1] + ' ' + w : w; if (l[l.length - 1] && breite(p, g, fett) > max) l.push(w); else l[l.length - 1] = p; }); return l; };
  const absatz = (t, g, fett, farbe) => umbruch(t, g, fett, R - L).forEach((z) => { text(z, L, g, fett, farbe); y -= g * 1.35; });
  absatz(VEREIN, 12, false, '0.3 0.3 0.3'); y -= 14; absatz('Endabrechnung', 26, true, '0.09 0.29 0.19'); absatz(x.name, 17, true); absatz('Abgerechnet am ' + tag(x.datum), 13); if (x.daten.von) absatz('Buchungen ' + zeitraum(x.daten), 13); y -= 16;
  const zeilen = abrechnungZeilen(x.daten), schritt = Math.min(1, 560 / (zeilen.length * 24 + 40));
  zeilen.forEach(([t, w, k]) => {
    if (k === 'titel') { y -= 16 * schritt; text(t, L, 15, true); y -= 22 * schritt; return; }
    if (k === 'text' || k === 'warnung') { absatz(t, 11, false, k === 'warnung' ? '0.64 0.13 0.11' : '0.35 0.35 0.35'); y -= 6; return; }
    const fett = !!k, g = (k.startsWith('verdient') ? 20 : 13) * Math.max(0.6, schritt);
    if (k) { y -= (k.startsWith('verdient') ? 8 : 2) * schritt; strich(g * 1.15, k.startsWith('verdient') ? 1.6 : 0.6); }
    const wb = breite(w, g, fett); let tt = t; while (tt.length > 4 && breite(tt, g, fett) > R - L - wb - 12) tt = tt.replace(/…$/, '').slice(0, -1) + '…';
    text(tt, L, g, fett); text(w, R - wb, g, fett); y -= 23 * schritt + (k.startsWith('verdient') ? 8 : 0);
  });
  const teile = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R/F2 6 0 R>>>>>>',
    '<</Length ' + inhaltPdf.length + '>>\nstream\n' + inhaltPdf + 'endstream', ...['Helvetica', 'Helvetica-Bold'].map((f) => '<</Type/Font/Subtype/Type1/BaseFont/' + f + '/Encoding/WinAnsiEncoding>>')];
  let pdf = '%PDF-1.4\n'; const stellen = teile.map((t, i) => { const p = pdf.length; pdf += (i + 1) + ' 0 obj\n' + t + '\nendobj\n'; return p; }), start0 = pdf.length;
  pdf += 'xref\n0 ' + (teile.length + 1) + '\n0000000000 65535 f \n' + stellen.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<</Size ' + (teile.length + 1) + '/Root 1 0 R>>\nstartxref\n' + start0 + '\n%%EOF';
  return new File([pdf], ('Endabrechnung_' + x.datum + '_' + x.name).replace(/[^\p{L}\p{N}._ -]/gu, '').replace(/ /g, '_') + '.pdf', { type: 'application/pdf' });
}
async function abrechnungPdf(x) {
  const datei = abrechnungPdfDatei(x), handgeraet = navigator.maxTouchPoints > 1;
  if (handgeraet && navigator.canShare && navigator.canShare({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = el('a', { href: URL.createObjectURL(datei), download: datei.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------- Neue Fassung: Hinweis zum Antippen; kommt man zur App zurück, lädt sie sich von selbst neu ----------
const FASSUNG = Number((/verwaltung\.js\?v=(\d+)/.exec(document.documentElement.innerHTML) || [])[1]) || 0;
let neueFassung = 0;
const neuLaden = () => location.replace(location.pathname + '?v=' + neueFassung);
async function fassungPruefen(zurueck) {
  if (document.hidden) return;
  try {
    const t = await (await fetch(location.pathname + '?t=' + Date.now(), { cache: 'no-store' })).text(), n = Number((/verwaltung\.js\?v=(\d+)/.exec(t) || [])[1]) || 0;
    if (n <= FASSUNG) return;
    neueFassung = n;
    if (zurueck && !fenster.open && !/^(INPUT|SELECT)$/.test(document.activeElement.tagName)) { neuLaden(); return; }
    if (!document.getElementById('neuefassung')) document.body.append(el('button', { type: 'button', id: 'neuefassung', onclick: neuLaden }, 'Neue Version da – hier tippen'));
  } catch { /* später noch einmal */ }
}
setInterval(fassungPruefen, 60000);
document.addEventListener('visibilitychange', () => fassungPruefen(true));
window.addEventListener('pageshow', (e) => { if (e.persisted) fassungPruefen(true); });
start();
