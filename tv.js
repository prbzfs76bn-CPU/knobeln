// Bewusst einfach gehalten, damit auch ältere Smart-TV-Browser es können.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var daten = null, alt = {}, seite = 0, seiten = 1, letzte = Date.now(), timer = null, logo = -1, siegTimer = null;

  function zeile(t, hoehe, neu, ende) {
    var z = document.createElement('div');
    z.className = 'zeile' + (t.platz <= 3 && t.gesamt > 0 ? ' p' + t.platz : '') + (neu ? ' neu' : '') + (ende && t.platz === 1 && t.gesamt > 0 ? ' sieger' : '') + (t.platz === letztePlatzNr && t.platz > 3 ? ' letzter' : '');
    if (hoehe) { z.style.height = hoehe + 'px'; z.style.fontSize = Math.round(Math.min(hoehe * 0.56, window.innerWidth * 0.042)) + 'px'; }
    [['platz', t.platz + '.'], ['name', t.name], ['punkte', t.gesamt]].forEach(function (s) {
      var e = document.createElement('span'); e.className = s[0]; e.textContent = s[1]; z.appendChild(e);
    });
    return z;
  }

  function zeichnen(neue) {
    if (!daten) return;
    neue = neue || {};
    var l = daten.liste, v = daten.veranstaltung, klein = window.innerWidth < 760, box = $('liste');
    document.body.className = document.body.className.replace(/\bklein\b/g, '').trim() + (klein ? ' klein' : '');
    $('titel').textContent = v ? v.name : 'Knobeln';
    var r = daten.runden, tag = v ? v.datum.split('-').reverse().join('.') : '';
    // Auf dem Fernseher steht nur die Gesamtrunde (jeder hat einmal angefangen), nicht die Spielrunde.
    var proGesamt = daten.anzahl || l.length, gr = r && proGesamt ? Math.ceil((r.offen || r.anzahl) / proGesamt) : 0;
    $('r1').textContent = v && v.beendet ? 'Endstand' : gr ? 'Gesamtrunde ' + gr : '';
    $('r2').textContent = tag;
    var ende = istEnde(daten);
    if (daten.logo !== logo) { logo = daten.logo; $('logo').hidden = true; knobel.logo(logo).then(function (b) { if (b) logoZeigen(b); }, function () { logo = -1; }); }
    var zu = !!daten.verborgen && daten.kandidaten.length > 0;
    $('spalten').style.visibility = l.length || zu ? '' : 'hidden';
    $('leer').hidden = l.length > 0 || zu;
    box.style.display = zu ? 'none' : '';
    raten(zu ? daten.kandidaten : null);
    wuerfeln(v && v.beendet ? 0 : zu || (daten.springen && l.length) ? 3 : 0, zu);
    if (zu) { $('seite').textContent = ''; seiten = 1; return; }
    $('leer').textContent = v ? 'Gleich geht es los – noch keine Teilnehmer.' : 'Zurzeit läuft keine Knobelrunde.';
    letztenBestimmen(l);
    box.innerHTML = ''; $('seite').textContent = '';
    seiten = 1;
    if (klein) { l.forEach(function (t) { box.appendChild(zeile(t, 0, neue[t.nr], ende)); }); letzter(l, box, true); return; }

    // Steht der letzte Platz allein unter den Ersten, bekommt er etwas Abstand
    var letzteZeile = l[l.length - 1], spalt = letzteZeile && letzteZeile.extra ? window.innerHeight * 0.035 : 0;
    var H = box.clientHeight - spalt, luft = window.innerHeight * 0.007, gross = l.length && l[0].platz > 1 ? 1 : 1.25;
    // Die drei obersten Zeilen bleiben immer stehen, der Rest blättert.
    var oben = l.slice(0, 3), rest = l.slice(3);
    var h = (H - l.length * luft) / (oben.length * gross + rest.length);
    var min = H / 11.5, max = H / (l.length <= 6 ? 5.2 : 7.5);
    if (h > max) h = max;
    if (h < min) {
      h = min;
      var frei = H - oben.length * (h * gross + luft), pro = Math.max(1, Math.floor(frei / (h + luft)));
      seiten = Math.ceil(rest.length / pro);
      if (seite >= seiten) seite = 0;
      var ab = seite * pro, teil = rest.slice(ab, ab + pro);
      $('seite').textContent = 'Zeile ' + (ab + 4) + ' bis ' + (ab + 3 + teil.length) + ' von ' + l.length + ' Teilnehmern';
      rest = teil;
    }
    oben.forEach(function (t) { box.appendChild(zeile(t, Math.floor(h * gross), neue[t.nr], ende)); });
    rest.forEach(function (t) { box.appendChild(zeile(t, Math.floor(h), neue[t.nr], ende)); });
    if (spalt && (!rest.length || rest[rest.length - 1] === letzteZeile)) box.lastChild.style.marginTop = Math.round(spalt) + 'px';
    letzter(l, box, !rest.length || rest[rest.length - 1] === l[l.length - 1]);
  }

  /* ---------- Letzter Platz: rot, und ein trauriger kleiner Schütze trägt die rote Laterne durch die Zeile ---------- */
  var mann = null, letztePlatzNr = 0;
  // Erst wenn die erste Runde durch ist und es einen Unterschied gibt, steht ein Letzter fest
  function letztenBestimmen(l) {
    var r = daten.runden, v = daten.veranstaltung;
    letztePlatzNr = l.length && daten.letzterPlatz && (!r || r.offen !== 1 || v.beendet) ? daten.letzterPlatz : 0;
  }
  function letzter(l, box, zuSehen) {
    if (!zuSehen || !letztePlatzNr || l[l.length - 1].platz !== letztePlatzNr) return;
    if (!mann) {
      mann = document.createElement('div'); mann.className = 'mann';
// Trauriger kleiner Schütze mit der roten Laterne: Hut mit Feder, grüne Jacke mit Schnur und Orden, helle Hose
      mann.innerHTML = '<svg viewBox="6 0 70 80"><g class="koerper">' +
        '<g class="bein b1"><path d="M28 54 h8 v17 h-8z" fill="#f4efe2"/><path d="M28 70 h11 q3 0 3 5 h-14z" fill="#1b1b1b"/></g>' +
        '<g class="bein b2"><path d="M28 54 h8 v17 h-8z" fill="#fffdf6"/><path d="M28 70 h11 q3 0 3 5 h-14z" fill="#1b1b1b"/></g>' +
        '<g class="arm a2"><path d="M24 41 L17 54" stroke="#1f7a43" stroke-width="7"/><circle cx="16" cy="57" r="3.600" fill="#f3c9a0"/></g>' +
        '<path d="M21 37 q11 -5 22 0 l2.500 20 h-27z" fill="#259150" stroke="#fff" stroke-width="1.300"/>' +
        '<path d="M32 35.500 v21" stroke="#0f4d29" stroke-width="1.300"/><path d="M28 34 l4 6 l4 -6z" fill="#fff"/>' +
        '<path d="M23 38 q3 10 9 8" stroke="#e8e8ee" stroke-width="1.700" fill="none"/>' + // Schützenschnur
        '<circle cx="35" cy="45" r=".900" fill="#ffd94a"/><circle cx="35" cy="50" r=".900" fill="#ffd94a"/>' +
        '<path d="M38.500 41 h4 l-.600 4 h-2.800z" fill="#fff"/><circle cx="40.500" cy="47.500" r="2.600" fill="#ffd23c" stroke="#a87400" stroke-width=".700"/>' + // Orden
        '<g class="arm a1"><g class="laterne"><circle class="schein" cx="62" cy="57" r="14" fill="#ffd27a" opacity=".550"/>' +
        '<path d="M56 48 q6 -9 12 0" stroke="#fff" stroke-width="1.600" fill="none"/><path d="M55 48 h14 l-2 -3.500 h-10z" fill="#1b1b1b" stroke="#fff" stroke-width="1"/>' +
        '<path d="M56 48.500 h12 v15 h-12z" fill="#ff2a1f" stroke="#fff" stroke-width="1.600"/><path d="M60 48.500 v15 M64 48.500 v15" stroke="#8d0f0a" stroke-width=".900"/>' +
        '<path d="M62 52 q4 5 0 9 q-4 -4 0 -9z" fill="#ffe27a"/><path d="M54.500 63.500 h15 v3 h-15z" fill="#1b1b1b" stroke="#fff" stroke-width="1"/></g>' +
        '<path d="M40 41 L59 42.500" stroke="#259150" stroke-width="7"/><circle cx="62" cy="42.500" r="3.600" fill="#f7d3ad"/></g><g class="kopf">' +
        '<circle cx="32" cy="23" r="12" fill="#f7d3ad" stroke="#7a4a22" stroke-width=".900"/>' +
        '<circle cx="24" cy="26" r="2.300" fill="#f09a86"/><circle cx="40" cy="26" r="2.300" fill="#f09a86"/>' +
        '<circle cx="27.500" cy="22.500" r="1.900" fill="#1b1b1b"/><circle cx="37" cy="22.500" r="1.900" fill="#1b1b1b"/>' +
        '<path d="M23.500 19.800 l5.500 -2.200 M41 19.800 l-5.500 -2.200" stroke="#5a3416" stroke-width="1.700" fill="none"/>' + // Sorgenfalten
        '<path class="mund" d="M26.500 31.200 q5.500 -5.500 11 0" stroke="#7a1020" stroke-width="2" fill="none"/>' +
        '<path class="traene" d="M39.500 24.500 q2.600 3.600 0 5 q-2.600 -1.400 0 -5z" fill="#5cc4ff" stroke="#fff" stroke-width=".500"/>' +
        '<path d="M20.500 14 q1 -12 11.500 -12 q10.500 0 11.500 12z" fill="#1f7a43" stroke="#fff" stroke-width="1.300"/>' + // Hut
        '<path d="M20.700 11 h22.600 l.300 3 h-23.200z" fill="#0f4d29"/><path d="M14.500 15.500 q17.500 -5 35 0 q-17.500 4 -35 0z" fill="#259150" stroke="#fff" stroke-width="1.200"/>' +
        '<path class="feder" d="M41 12 q1 -9 10 -11 q-1 8 -8.500 12z" fill="#fff" stroke="#c9ced3" stroke-width=".700"/>' +
        '</g></g></svg><b>Och nö …</b>';
    }
    // Die Zeilen werden oft neu gezeichnet: Der Start richtet sich nach der Uhr, damit er nicht jedes Mal von vorn losläuft
    var z = -((Date.now() / 1000) % 24) + 's';
    mann.style.webkitAnimationDelay = mann.style.animationDelay = z;
    mann.firstChild.style.webkitAnimationDelay = mann.firstChild.style.animationDelay = z;
    box.lastChild.appendChild(mann);
  }

  function uebernehmen(d) {
    var neue = {}, stand = {}, erst = !daten;
    d.liste.forEach(function (t) {
      stand[t.nr] = t.gesamt;
      if (!erst && alt[t.nr] !== undefined && alt[t.nr] !== t.gesamt) neue[t.nr] = true;
    });
    var vorher = daten;
    alt = stand; daten = d; zeichnen(neue);
    if (vorher) feiern(vorher, d);
  }

  function logoZeigen(b) {
    var i = new Image();
    i.onload = function () {
      var w = null; try { w = weissesLogo(i); } catch (e) { /* dann eben unverändert */ }
      $('logo').src = w || b; $('logo').className = w ? '' : 'feld'; $('logo').hidden = false;
    };
    i.src = b;
  }
  /* ---------- Vereinslogo in Weiß für den grünen Fernseher-Hintergrund ----------
   * Das Grün wird durchsichtig, alles Helle (Rahmen, Schrift, Scheibe, Gewehre) weiß, der schwarze Adler ebenfalls weiß.
   * Das hochgeladene Logo bleibt unverändert und wird weiter für den Druck benutzt. */
  function weissesLogo(bild) {
    var c = document.createElement('canvas'), W = c.width = bild.naturalWidth, H = c.height = bild.naturalHeight, g = c.getContext('2d');
    g.drawImage(bild, 0, 0);
    var o = g.getImageData(0, 0, W, H), d = o.data, i, gruen = 0, voll = 0;
    for (i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { voll++; if (d[i] < 70 && d[i + 1] > 60 && d[i + 1] < 150 && d[i + 2] < 90) gruen++; }
    if (!voll || gruen / voll < 0.35) return null; // anderes Logo: unverändert auf weißem Feld zeigen
    var x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      i = (y * W + x) * 4;
      var a = Math.min(1, d[i] / 255 * 1.25), u = x / W, v = y / H, dx = u - 0.5035, dy = v - 0.4955;
      if (u > 0.31 && u < 0.73 && v > 0.235 && v < 0.395 && dx * dx + dy * dy > 0.0149 && !(d[i + 2] > 120)) a = Math.max(0, Math.min(1, 1.15 - d[i + 1] / 80)); // Adler
      a = a < 0.08 ? 0 : a * d[i + 3];
      d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a;
      if (a > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    g.putImageData(o, 0, 0);
    var z = document.createElement('canvas'); z.width = x1 - x0 + 1; z.height = y1 - y0 + 1;
    z.getContext('2d').drawImage(c, -x0, -y0);
    return z.toDataURL('image/png');
  }

  /* ---------- Springende Würfel (räumlich gezeichnet) ---------- */
  var SEITEN = [ // Normale, Achse u, Achse v, Augen – gegenüberliegende Seiten ergeben 7
    [[0, 0, 1], [1, 0, 0], [0, 1, 0], 1], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 6],
    [[1, 0, 0], [0, 0, -1], [0, 1, 0], 2], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 5],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1], 3], [[0, -1, 0], [1, 0, 0], [0, 0, 1], 4]];
  var PUNKT = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  var steine = [], hoch = false, wLaeuft = false, wZeit = 0;
  function wuerfeln(anzahl, hoeher) {
    hoch = hoeher;
    $('wuerfel').hidden = !anzahl;
    if (!anzahl) { wLaeuft = false; steine = []; return; }
    var c = $('wuerfel'), b = Math.min(1600, window.innerWidth), h = Math.round(b * window.innerHeight / window.innerWidth);
    if (c.width !== b || c.height !== h) { c.width = b; c.height = h; }
    while (steine.length > anzahl) steine.pop();
    while (steine.length < anzahl) {
      var links = steine.length % 2 === 0; // abwechselnd von links und rechts hereinspringen
      steine.push({ x: links ? -0.1 : 1.1, y: 0.5 + Math.random() * 0.3, vx: (links ? 1 : -1) * (0.13 + Math.random() * 0.12), vy: 0, w: [Math.random() * 6, Math.random() * 6], d: [2 + Math.random() * 2, 1.5 + Math.random() * 2] });
    }
    if (!wLaeuft) { wLaeuft = true; wZeit = Date.now(); requestAnimationFrame(wBild); }
  }
  function drehen(p, w) {
    var a = Math.cos(w[0]), b = Math.sin(w[0]), c = Math.cos(w[1]), d = Math.sin(w[1]), y = p[1] * a - p[2] * b, z = p[1] * b + p[2] * a;
    return [p[0] * c + z * d, y, -p[0] * d + z * c];
  }
  function ecke(g, r) {
    g.beginPath(); g.moveTo(-1 + r, -1); g.arcTo(1, -1, 1, 1, r); g.arcTo(1, 1, -1, 1, r); g.arcTo(-1, 1, -1, -1, r); g.arcTo(-1, -1, 1, -1, r); g.closePath();
  }
  function wBild() {
    if (!wLaeuft) return;
    var c = $('wuerfel'), g = c.getContext('2d'), B = c.width, H = c.height, r = Math.min(B, H) * 0.05, jetzt = Date.now(), dt = Math.min(0.05, (jetzt - wZeit) / 1000);
    wZeit = jetzt; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, B, H);
    var rand = r * 1.5 / B, boden = 1 - r * 1.5 / H;
    steine.forEach(function (s) {
      s.vy += 1.7 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.w[0] += s.d[0] * dt; s.w[1] += s.d[1] * dt;
      if ((s.x < rand && s.vx < 0) || (s.x > 1 - rand && s.vx > 0)) { s.vx = -s.vx; s.d[1] = -s.d[1]; }
      if (s.y > boden) { // Aufprall: neuer Sprung mit zufälliger Höhe, Weite und Drehung
        var hoehe = hoch ? 0.25 + Math.random() * 0.45 : 0.12 + Math.random() * 0.3;
        s.y = boden; s.vy = -Math.sqrt(2 * 1.7 * hoehe); s.vx = (s.vx < 0 ? -1 : 1) * (0.1 + Math.random() * 0.17);
        s.d = [(Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 3.5), (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 3.5)];
      }
      var X = s.x * B, Y = s.y * H, nah = Math.max(0.25, 1 - (boden - s.y) * 1.4);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.35 * nah; g.fillStyle = '#000';
      g.save(); g.translate(X, H - r * 0.25); g.scale(1, 0.18); g.beginPath(); g.arc(0, 0, r * (1.7 - 0.5 * nah), 0, 6.3); g.fill(); g.restore(); g.globalAlpha = 1;
      SEITEN.forEach(function (f) {
        var n = drehen(f[0], s.w); if (n[2] <= 0.02) return;
        var u = drehen(f[1], s.w), v = drehen(f[2], s.w), hell = Math.round(168 + 87 * Math.max(0, n[2] * 0.75 - n[1] * 0.45));
        g.setTransform(u[0] * r, u[1] * r, v[0] * r, v[1] * r, X + n[0] * r, Y + n[1] * r);
        hell = Math.min(255, hell); g.fillStyle = 'rgb(' + hell + ',' + hell + ',' + Math.round(hell * 0.96) + ')';
        ecke(g, 0.24); g.fill(); g.lineWidth = 0.05; g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke();
        g.fillStyle = f[3] === 1 || f[3] === 6 ? '#b3261a' : '#17211b'; // 1 und 6 sind die guten Würfe
        PUNKT[f[3]].forEach(function (p) { g.beginPath(); g.arc(p[0] * 0.52, p[1] * 0.52, f[3] === 1 ? 0.25 : 0.18, 0, 6.3); g.fill(); });
      });
    });
    requestAnimationFrame(wBild);
  }

  /* ---------- Rangliste verborgen: die besten fünf tauschen zufällig die Plätze ---------- */
  var SPRUECHE = [
    'Wer wird das Rennen machen?', 'Hier ist noch alles drin!', 'Die Spannung steigt …', 'Wer hat heute das goldene Händchen?',
    'Zittert da etwa jemand?', 'Jetzt bloß keine Zweier!', 'Drei Einser und der Saal tobt!', 'Glück oder Können? Gleich wissen wir es.',
    'Der Würfel hat das letzte Wort.', 'Nur die Ruhe bewahren …', 'Wer lacht zuletzt?', 'Noch ist nichts entschieden!',
    'Behält {n} die Nerven?', 'Kann {n} das noch drehen?', 'Hat {n} heute den besten Wurf?', '{n} schaut schon ganz nervös …',
    'Holt sich {n} den Sieg?', 'Achtung, {n} kommt!', 'Wer stoppt {n}?', '{n} oder {m}?', 'Schafft es {n} vor {m}?', 'Kopf an Kopf: {n} und {m}!',
    'Wer zahlt eigentlich die nächste Runde?', 'Einmal tief durchatmen und würfeln!'];
  var laeufer = [], folgeNr = [], rennen = null, rateNamen = '', letzterSpruch = -1;
  function zufall(n) { return Math.floor(Math.random() * n); }
  function mischen(a) { for (var i = a.length - 1; i > 0; i--) { var j = zufall(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function raten(namen) {
    $('raten').hidden = !namen;
    if (!namen) { clearInterval(rennen); rennen = null; rateNamen = ''; return; }
    if (namen.join('|') !== rateNamen) {
      rateNamen = namen.join('|'); $('rennen').innerHTML = '';
      laeufer = namen.map(function (n) {
        var z = document.createElement('div');
        ['platz', 'name', 'punkte'].forEach(function (k) { var e = document.createElement('span'); e.className = k; if (k === 'name') e.textContent = n; if (k === 'punkte') e.textContent = '???'; z.appendChild(e); });
        $('rennen').appendChild(z); return z;
      });
      folgeNr = mischen(laeufer.map(function (x, i) { return i; }));
      neuerSpruch(namen);
    }
    aufstellen();
    if (!rennen) rennen = setInterval(function () {
      var vorher = folgeNr.join();
      if (folgeNr.length > 1) do { mischen(folgeNr); } while (folgeNr.join() === vorher);
      aufstellen(); neuerSpruch(daten.kandidaten);
    }, 5000);
  }
  function aufstellen() {
    var n = laeufer.length, H = $('rennen').clientHeight, h = Math.min(H / n, window.innerWidth < 760 ? 64 : H / 4);
    folgeNr.forEach(function (wer, platz) {
      var z = laeufer[wer];
      z.className = 'zeile p' + (platz + 1);
      z.style.height = Math.floor(h * 0.9) + 'px'; z.style.fontSize = Math.round(h * 0.5) + 'px';
      z.style.webkitTransform = z.style.transform = 'translateY(' + Math.round(platz * h) + 'px)';
      z.firstChild.textContent = (platz + 1) + '.';
    });
  }
  function neuerSpruch(namen) {
    var i; do { i = zufall(SPRUECHE.length); } while (i === letzterSpruch || (namen.length < 2 && SPRUECHE[i].indexOf('{m}') >= 0));
    letzterSpruch = i;
    var a = zufall(namen.length), b = (a + 1 + zufall(Math.max(1, namen.length - 1))) % namen.length, e = $('spruch'), k = $('balken');
    e.textContent = SPRUECHE[i].split('{n}').join(namen[a]).split('{m}').join(namen[b]);
    e.className = ''; k.className = ''; void e.offsetWidth; e.className = 'auf'; k.className = 'auf'; // Einblendung neu starten
  }

  /* ---------- Sieger-Anzeige mit Feuerwerk ---------- */
  function gleicheRunde(a, b) { return a.veranstaltung && b.veranstaltung && a.veranstaltung.name === b.veranstaltung.name && a.veranstaltung.datum === b.veranstaltung.datum; }
  // Krönung nur über „Spiel beenden“
  function istEnde(d) { return !!(d.veranstaltung && d.liste.length && d.veranstaltung.beendet); }
  function feiern(a, b) {
    if (!gleicheRunde(a, b) || (istEnde(a) && !istEnde(b))) { siegWeg(); return; }
    var folge = [];
    if (istEnde(b) && !istEnde(a)) {
      var g = b.sieger;
      if (g) folge.push([g.namen.length > 1 ? 'Gesamtsieger (Gleichstand)' : 'Gesamtsieger', g.namen, g.punkte + ' Punkte', 25000]);
    }
    if (folge.length) siegZeigen(folge);
  }
  function siegWeg() { clearTimeout(siegTimer); $('sieg').hidden = true; feuerAus(); }
  function siegZeigen(folge) {
    var f = folge[0], namen = f[1].join(' & ');
    $('s1').textContent = f[0]; $('s2').textContent = namen; $('s3').textContent = f[2];
    $('s2').style.fontSize = Math.min(13, 200 / Math.max(8, namen.length)) + 'vmin';
    $('sieg').hidden = false; feuerAn();
    clearTimeout(siegTimer);
    siegTimer = setTimeout(function () { if (folge.length > 1) siegZeigen(folge.slice(1)); else siegWeg(); }, f[3]);
  }
  var funken = [], laeuft = false, naechste = 0, zuletzt = 0;
  function feuerAn() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var c = $('feuer'); c.hidden = false; c.width = Math.min(1280, window.innerWidth); c.height = Math.round(c.width * window.innerHeight / window.innerWidth);
    naechste = 0; if (!laeuft) { laeuft = true; zuletzt = Date.now(); requestAnimationFrame(bild); }
  }
  function feuerAus() { laeuft = false; funken = []; $('feuer').hidden = true; }
  function bild() {
    if (!laeuft) return;
    var c = $('feuer'), g = c.getContext('2d'), jetzt = Date.now(), dt = Math.min(0.05, (jetzt - zuletzt) / 1000), i, p;
    zuletzt = jetzt; g.clearRect(0, 0, c.width, c.height);
    if (jetzt > naechste) {
      naechste = jetzt + 380;
      var x = c.width * (0.1 + Math.random() * 0.8), y = c.height * (0.1 + Math.random() * 0.45), farbe = ['#f2c230', '#ffffff', '#ff7a59', '#7fd4ff', '#8ee08e'][Math.floor(Math.random() * 5)];
      for (i = 0; i < 60; i++) { var w = i / 60 * Math.PI * 2, t = c.width * (0.08 + Math.random() * 0.11); funken.push({ x: x, y: y, vx: Math.cos(w) * t, vy: Math.sin(w) * t, rest: 1.6, f: farbe }); }
    }
    funken = funken.filter(function (q) { return q.rest > 0; });
    for (i = 0; i < funken.length; i++) {
      p = funken[i]; p.rest -= dt; p.vy += c.height * 0.12 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = Math.max(0, Math.min(1, p.rest)); g.fillStyle = p.f; g.beginPath(); g.arc(p.x, p.y, c.width * 0.0048, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1; requestAnimationFrame(bild);
  }
  function lebt() { letzte = Date.now(); $('stoerung').hidden = true; $('punkt').className = $('punkt').className ? '' : 'an'; }

  // Fernseher: jede Sekunde nachfragen, ohne auf die vorige Antwort zu warten. Handys alle 5 Sekunden.
  var unterwegs = 0, nummer = 0, gezeigt = 0, sekunde = 0;
  function abfragen() {
    var nr = ++nummer; unterwegs++;
    knobel.rufen('GET', 'rangliste').then(function (d) {
      unterwegs--; lebt();
      if (nr < gezeigt) return; // eine neuere Antwort ist schon da
      gezeigt = nr;
      if (JSON.stringify(d) !== JSON.stringify(daten)) uebernehmen(d);
    }, function (e) {
      unterwegs--;
      if (!window.KNOBEL_API) { $('leer').hidden = false; $('leer').textContent = e.message; }
    });
  }
  function takt() {
    $('uhr').textContent = new Date().toLocaleTimeString('de-DE');
    if (!document.hidden && unterwegs < 4 && (window.innerWidth >= 760 || sekunde % 5 === 0)) abfragen();
    sekunde++;
  }
  setInterval(function () { if (window.KNOBEL_API && !document.hidden && Date.now() - letzte > 20000) $('stoerung').hidden = false; }, 4000);
  setInterval(function () { if (seiten > 1) { seite = (seite + 1) % seiten; zeichnen(); } }, 10000);
  window.addEventListener('resize', function () { zeichnen(); });

  var wurzel = document.documentElement, voll = wurzel.requestFullscreen || wurzel.webkitRequestFullscreen;
  if (!voll) $('vollbild').style.display = 'none';
  $('vollbild').onclick = function () {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else voll.call(wurzel);
  };
  function zeigen() {
    $('vollbild').textContent = (document.fullscreenElement || document.webkitFullscreenElement) ? 'Vollbild beenden' : 'Vollbild';
    $('vollbild').className = ''; document.body.className = document.body.className.replace(/\bstill\b/g, '').trim();
    clearTimeout(timer);
    timer = setTimeout(function () { $('vollbild').className = 'weg'; document.body.className += ' still'; }, 5000);
  }
  ['mousemove', 'touchstart', 'keydown', 'fullscreenchange', 'webkitfullscreenchange'].forEach(function (e) { document.addEventListener(e, zeigen); });
  zeigen(); takt(); setInterval(takt, 1000);
}());
