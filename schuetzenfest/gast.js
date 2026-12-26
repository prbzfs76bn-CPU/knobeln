'use strict';
const $ = (id) => document.getElementById(id), W = ZR.WAHL;
const el = (art, klasse, text) => { const e = document.createElement(art); if (klasse) e.className = klasse; if (text !== undefined) e.textContent = text; return e; };
// ---------- Gerät wiedererkennen: Speicher und Cookie sichern sich gegenseitig ----------
const speicher = { lesen(k) { try { return localStorage.getItem(k); } catch { return null; } }, schreiben(k, w) { try { localStorage.setItem(k, w); } catch { /* privat */ } } };
const cookie = (/(?:^|; )zr_g=(g[a-z0-9]{19,39})/.exec(document.cookie) || [])[1];
let geraet = speicher.lesen('zr-g') || cookie; const bekannt = !!geraet;
if (!geraet) { const b = new Uint8Array(15); (window.crypto || window.msCrypto).getRandomValues(b); geraet = 'g' + Array.from(b, (x) => ('0' + x.toString(16)).slice(-2)).join(''); }
speicher.schreiben('zr-g', geraet); document.cookie = 'zr_g=' + geraet + ';max-age=34560000;path=/schuetzenfest;samesite=lax' + (location.protocol === 'https:' ? ';secure' : '');

let p = null, ich = null, sendet = null, gefragt = '', gefeiert = new Set();
const fx = ZR.Effekte($('effekte'));
const laden = (key) => { try { return JSON.parse(speicher.lesen('zr-' + key)) || {}; } catch { return {}; } };
const merken = () => speicher.schreiben('zr-' + p.key, JSON.stringify({ nr: ich.nr, runde: ich.runde, wahl: ich.wahl, dabei: ich.dabei }));
const melde = (t) => { $('meldung').textContent = t || ''; };

const TEXT = { 80: 'Kassetten, Neon, Synthie-Pop', 90: 'Eurodance, Techno, CDs', '00': 'MP3, Y2K, Partyhits' };
W.forEach((w) => { const k = el('button', 'karte j' + w), i = el('img'); k.type = 'button'; i.src = 'bild/marke-' + w + '.webp'; i.alt = ZR.NAME[w]; k.append(i, el('span', '', TEXT[w])); k.onclick = () => stimme(w, k); k.dataset.w = w; $('karten').append(k); });

// ---------- Abstimmen: wird bei schlechtem Netz automatisch wiederholt, zählt aber nur einmal ----------
async function stimme(w, k) {
  if (sendet || !p || p.r.phase !== 'laeuft') return;
  const key = p.key, rid = p.r.id, name = $('name').value.trim();
  sendet = w; k.classList.add('sende'); document.body.classList.add('karten-aus'); melde('Deine Stimme wird übertragen …');
  for (let i = 0; ; i++) {
    try {
      const d = await ZR.rufen('stimme', { g: geraet, w, r: rid, key, n: p.cfg.namen ? name : '' });
      ich = { ...ich, runde: rid, wahl: d.wahl || (i ? w : ''), dabei: true, nr: d.nr || ich.nr || 0 }; merken(); melde('');
      if (d.wahl) danke(d.wahl); else melde('Du hast in dieser Runde schon abgestimmt.');
      if (!ich.nr) setTimeout(holeMich, 4000);
      break;
    } catch (e) {
      if (e.status && e.status !== 503 && e.status !== 500) { melde(e.message); pruefen(); break; }
      if (ZR.jetzt() > p.r.ende || i > 40) { melde('Das hat leider nicht geklappt. Bitte prüfe dein Internet.'); break; }
      melde('Schlechtes Netz – wir versuchen es weiter …'); await new Promise((r) => setTimeout(r, Math.min(6000, 800 + i * 900) + Math.random() * 1200));
    }
  }
  sendet = null; k.classList.remove('sende'); zeichnen();
}
function danke(w) {
  const d = $('danke'); d.className = 'j' + w; d.style.backgroundImage = 'url(bild/sieg-' + w + '.jpg)'; d.querySelector('img').src = 'bild/marke-' + w + '.webp'; d.querySelector('img').alt = ZR.NAME[w];
  d.querySelector('.d2').textContent = ich.nr ? 'Deine Teilnehmernummer: ' + ZR.nummer(ich.nr) : 'Deine Stimme ist angekommen.'; d.hidden = false;
  fx.start('konfetti', 2200); clearTimeout(danke.t); danke.t = setTimeout(() => { d.hidden = true; }, 6000); d.querySelector('button').focus({ preventScroll: true });
}
$('danke').querySelector('button').onclick = () => { $('danke').hidden = true; scrollTo({ top: 0 }); };
if (speicher.lesen('zr-name')) $('name').value = speicher.lesen('zr-name');
$('name').onchange = () => speicher.schreiben('zr-name', $('name').value.trim());

// ---------- Eigene Nummer und Gewinne ----------
async function holeMich() {
  const key = p.key;
  try { const d = await ZR.rufen('ich', { g: geraet }); if (d.key !== p.key) return; ich = { nr: d.nr, runde: d.runde, wahl: d.wahl || (ich.runde === d.runde ? ich.wahl : ''), dabei: d.dabei }; merken(); gewinne(d.gewinne, d.abholung); zeichnen(); } catch { if (gefragt.startsWith(key)) gefragt = ''; }
}
function gewinne(l, abholung) {
  $('gewinne').replaceChildren(...l.map((g) => {
    const k = el('section', 'gewinn'), c = el('p', 'code', 'Dein Gewinncode'); c.append(el('b', '', g.code));
    k.append(el('p', 'w1', 'Herzlichen Glückwunsch!'), el('p', 'w2', 'Du hast gewonnen!'));
    if (g.foto) { const i = el('img'); i.alt = ''; i.hidden = true; k.append(i); ZR.foto(g.foto).then((b) => { if (b) { i.src = b; i.hidden = false; } }); }
    k.append(el('p', 'preis', g.preis)); if (g.text) k.append(el('p', '', g.text));
    k.append(c, el('p', 'hin', 'Teilnehmer Nr. ' + ZR.nummer(ich.nr)), el('p', 'hin', abholung)); return k;
  }));
  const neu = l.filter((g) => !gefeiert.has(g.id)); neu.forEach((g) => gefeiert.add(g.id));
  if (neu.length) { $('danke').hidden = true; scrollTo({ top: 0, behavior: 'smooth' }); fx.start('feuer', 7000); if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([200, 100, 200, 100, 500]); }
}

// ---------- Anzeige ----------
function zeichnen() {
  if (!p || !ich) return;
  const r = p.r, an = r.phase === 'laeuft', dabei = ich.dabei && ich.runde === r.id, wahl = an && !dabei;
  document.body.classList.toggle('ruhig', !p.cfg.animation); $('testband').hidden = !p.test;
  $('frage').hidden = !wahl; $('frage').textContent = r.stich ? 'Stichwahl! Wer gewinnt?' : 'Welches Jahrzehnt ist deins?';
  $('namefeld').hidden = !wahl || !p.cfg.namen; $('karten').hidden = !wahl;
  document.body.classList.toggle('karten-aus', !!sendet);
  [...$('karten').children].forEach((k) => { k.hidden = !!r.stich && !r.stich.includes(k.dataset.w); });
  $('nummer').hidden = !ich.nr; $('nummer').querySelector('b').textContent = ZR.nummer(ich.nr || 0);
  const e = $('ergebnis'), n = W.reduce((a, w) => a + r.v[w], 0), sieg = r.phase === 'sieg' && r.sieger, zeigen = dabei || (!an && n > 0);
  e.hidden = !zeigen; e.className = 'kasten';
  if (zeigen) {
    const l = []; if (sieg) { const g = el('p', 'gewaehlt', 'Gewonnen:'), i = el('img'); i.src = 'bild/marke-' + r.sieger + '.webp'; i.alt = ZR.NAME[r.sieger]; g.append(i); l.push(g); }
    else if (dabei && ich.wahl) { const g = el('p', 'gewaehlt', 'Deine Stimme:'), i = el('img'); i.src = 'bild/marke-' + ich.wahl + '.webp'; i.alt = ZR.NAME[ich.wahl]; g.append(i); l.push(g); }
    else if (dabei) l.push(el('p', 'gewaehlt', 'Du hast schon abgestimmt.'));
    if (p.cfg.ergebnisse) { const q = ZR.prozente(r.v, r.stich || W); l.push(el('h3', '', an ? 'So steht es gerade' : 'Ergebnis')); W.forEach((w) => { const z = el('div', 'balken j' + w), b = el('i'); const alt = zeichnen['b' + w] || 0; b.style.setProperty('--b', alt + '%'); requestAnimationFrame(() => requestAnimationFrame(() => b.style.setProperty('--b', q[w] + '%'))); zeichnen['b' + w] = q[w]; z.append(el('span', '', ZR.NAME[w]), b, el('b', '', q[w] + ' %')); l.push(z); }); if (p.cfg.stimmenzahl) l.push(el('p', '', n + (n === 1 ? ' Stimme' : ' Stimmen') + ' in dieser Runde')); }
    else if (dabei && !sieg) l.push(el('p', '', 'Das Ergebnis siehst du gleich auf der Leinwand!'));
    e.replaceChildren(...l);
  }
  uhr();
}
function uhr() {
  if (!p) return;
  const r = p.r, t = ZR.jetzt(), u = $('uhr'); let l = 'Gleich geht’s los!', z = '', knapp = false;
  if (r.phase === 'laeuft') { const rest = r.ende - t; l = r.stich ? 'Stichwahl läuft' : 'Runde ' + r.nr + ' läuft'; z = ZR.zeit(rest); knapp = rest < 60000; if (rest <= 0) { l = 'Runde beendet – Auszählung'; z = ''; } }
  else if (r.phase === 'pause') { l = 'Kurze Pause'; z = ZR.zeit(r.rest); }
  else if (r.phase === 'gleichstand') l = 'Gleichstand! Gleich geht es weiter.';
  else if (r.phase === 'sieg') { if (p.cfg.auto) { l = 'Nächste Runde in'; z = ZR.zeit(r.siegBis - t); } else l = 'Runde beendet'; }
  else if (r.phase === 'ende') l = 'Die nächste Runde startet bald.';
  $('lage').textContent = l; if (u.textContent !== z) u.textContent = z; u.className = knapp ? 'knapp' : '';
}
setInterval(uhr, 500);
let letzteTat = Date.now(); ['touchstart', 'click', 'scroll'].forEach((x) => addEventListener(x, () => { letzteTat = Date.now(); }, { passive: true }));
const pruefen = ZR.wache(() => {
  // Je mehr Gäste, desto ruhiger; kurz nach Rundenende zufällig verteilt, damit nicht alle gleichzeitig fragen
  const t = ZR.jetzt(), r = p.r; let ms = p.takt * 1000 * (Date.now() - letzteTat > 300000 ? 2 : 1);
  const bald = p.gewonnen.filter((g) => ich.nr && g[0] === ich.nr && g[2] > t).map((g) => g[2] - t + 400)[0]; if (bald) ms = Math.min(ms, bald);
  const wechsel = r.phase === 'laeuft' ? r.ende + 2500 : r.phase === 'sieg' ? r.siegBis + 800 : 0; if (wechsel > t) ms = Math.min(ms, wechsel - t + Math.random() * 4000);
  return document.hidden ? 120000 : ms * (0.85 + Math.random() * 0.3);
}, (n) => {
  const wechsel = !p || p.key !== n.key; p = n;
  if (wechsel) { ich = { nr: 0, runde: 0, wahl: '', dabei: false, ...laden(n.key) }; gefragt = ''; gefeiert = new Set(); $('gewinne').replaceChildren(); }
  // Der Server sagt nur Nummern; Details und Code holt sich ausschließlich das eigene Gerät
  const t = ZR.jetzt(), mein = n.gewonnen.filter((g) => ich.nr && g[0] === ich.nr && g[2] <= t).map((g) => g[1]).join(), k = n.key + '|' + mein;
  if (gefragt !== k) { const erst = !gefragt; gefragt = k; if ((erst && bekannt) || mein || $('gewinne').children.length) holeMich(); }
  if ($('meldung').dataset.netz) { melde(''); delete $('meldung').dataset.netz; }
  zeichnen();
}, (e, n) => { if (n > 1) { if (!p) $('lage').textContent = 'Keine Verbindung – wir versuchen es weiter …'; else if (!sendet) { melde('Verbindung unterbrochen – wird wiederhergestellt …'); $('meldung').dataset.netz = 1; } } });
