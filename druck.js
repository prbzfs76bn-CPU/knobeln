'use strict';
// Knobeln: Runden untereinander, Spieler nebeneinander (höchstens 10 je Tabelle)
function rundenTabellen(d, el) {
  const P = { 1: 100, 2: 2, 3: 3, 4: 4, 5: 5, 6: 60 }, l = [...d.teilnehmer].sort((a, b) => a.nr - b.nr), aus = [];
  for (let i = 0; i < l.length; i += 10) {
    const teil = l.slice(i, i + 10), tab = el('table'), th = el('thead'), tb = el('tbody'), tf = el('tr'); tab.className = 'runden';
    const reihe = (z, erstes, art, fn) => { z.append(el('th', erstes)); for (const t of teil) z.append(el(art, fn(t))); return z; };
    th.append(reihe(el('tr'), '', 'th', (t) => t.name));
    for (let r = 1; r <= d.runden.anzahl; r++) {
      if ((r - 1) % l.length === 0) { const g = el('tr'), h = el('th', 'Gesamtrunde ' + ((r - 1) / l.length + 1)); h.colSpan = teil.length + 1; g.append(h); tb.append(g); }
      tb.append(reihe(el('tr'), 'Runde ' + ((r - 1) % l.length + 1), 'td', (t) => { const w = t.werte['r' + r]; return typeof w === 'number' ? w : w ? [...w].reduce((s, x) => s + P[x], 0) : ''; }));
    }
    tf.className = 'summe'; tb.append(reihe(tf, 'Gesamt', 'td', (t) => t.gesamt)); tab.append(th, tb); aus.push(tab);
  }
  return aus;
}
(async () => {
  const p = new URLSearchParams(location.search), rang = p.get('art') !== 'liste', blatt = document.getElementById('blatt');
  document.getElementById('los').onclick = () => window.print();
  let d;
  let logo = '';
  try {
    d = await knobel.rufen('GET', 'veranstaltungen/' + p.get('id'));
    logo = await knobel.rufen('GET', 'rangliste').then((x) => knobel.logo(x.logo)).catch(() => '');
  } catch (e) { blatt.textContent = e.status === 401 ? 'Bitte zuerst in der Verwaltung anmelden.' : e.message; return; }
  const v = d.veranstaltung;
  const s = document.createElement('style');
  s.textContent = '@page{size:A4 ' + (rang || v.art === 'knobeln' ? 'portrait' : 'landscape') + ';margin:12mm}'; document.head.append(s);
  const el = (a, t) => { const e = document.createElement(a); if (t !== undefined) e.textContent = t; return e; };
  const kopf = el('div'); kopf.className = 'kopf';
  const bild = el('img'); bild.alt = ''; bild.src = logo || ''; if (!logo) bild.hidden = true;
  const tt = el('div'); tt.append(el('h1', v.name), el('p', 'Schützenverein Concordia Husen-Nettelstedt e.V. · ' + v.datum.split('-').reverse().join('.')));
  kopf.append(bild, tt);
  if (!rang && v.art === 'knobeln') { blatt.replaceChildren(kopf, ...rundenTabellen(d, el)); return; }
  const tab = el('table'), kz = el('tr'), th = el('thead'), tb = el('tbody'); tab.className = rang ? 'rang' : 'liste';
  for (const x of rang ? ['Platz', 'Name', 'Gesamt'] : ['Nr.', 'Name', ...d.felder.map((f) => f.name), 'Gesamt']) kz.append(el('th', x));
  th.append(kz);
  for (const t of rang ? d.teilnehmer : [...d.teilnehmer].sort((a, b) => a.nr - b.nr)) {
    const z = el('tr');
    for (const x of rang ? [t.platz + '.', t.name, t.gesamt] : [t.nr, t.name, ...d.felder.map((f) => t.werte[f.id] ?? ''), t.gesamt]) z.append(el('td', x));
    tb.append(z);
  }
  tab.append(th, tb); blatt.replaceChildren(kopf, tab);
})();
