// Bewusst einfach gehalten, damit auch ältere Smart-TV-Browser es können.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var daten = null, alt = {}, seite = 0, seiten = 1, letzte = Date.now(), timer = null, logo = -1, siegTimer = null;

  function zeile(t, hoehe, neu, ende) {
    var z = document.createElement('div');
    z.className = 'zeile' + (t.platz <= 3 && t.gesamt > 0 ? ' p' + t.platz : '') + (neu ? ' neu' : '') + (ende && t.platz === 1 && t.gesamt > 0 ? ' sieger' : '');
    if (hoehe) { z.style.height = hoehe + 'px'; z.style.fontSize = Math.round(hoehe * 0.56) + 'px'; }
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
    var proGesamt = l.length, gr = r && proGesamt ? Math.ceil((r.offen || r.anzahl) / proGesamt) : 0;
    $('r1').textContent = v && v.beendet ? 'Endstand' : gr ? 'Gesamtrunde ' + gr + ' von ' + Math.ceil(r.anzahl / proGesamt) : '';
    $('r2').textContent = tag;
    var ende = istEnde(daten);
    if (daten.logo !== logo) { logo = daten.logo; $('logo').hidden = true; knobel.logo(logo).then(function (b) { if (b) { $('logo').src = b; $('logo').hidden = false; } }, function () { logo = -1; }); }
    $('spalten').style.visibility = l.length ? '' : 'hidden';
    $('leer').hidden = l.length > 0;
    $('leer').textContent = v ? 'Gleich geht es los – noch keine Teilnehmer.' : 'Zurzeit läuft keine Knobelrunde.';
    box.innerHTML = ''; $('seite').textContent = '';
    seiten = 1;
    if (klein) { l.forEach(function (t) { box.appendChild(zeile(t, 0, neue[t.nr], ende)); }); return; }

    var H = box.clientHeight, luft = window.innerHeight * 0.007, gross = 1.25;
    // Die drei obersten Zeilen bleiben immer stehen, der Rest blättert.
    var oben = l.slice(0, 3), rest = l.slice(3);
    var h = (H - l.length * luft) / (oben.length * gross + rest.length);
    var min = H / 11.5, max = H / 7.5;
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
  }

  function uebernehmen(d) {
    var neue = {}, stand = {}, erst = !daten;
    d.liste.forEach(function (t) {
      stand[t.nr] = t.gesamt;
      if (!erst && alt[t.nr] !== t.gesamt) neue[t.nr] = true;
    });
    var vorher = daten;
    alt = stand; daten = d; zeichnen(neue);
    if (vorher) feiern(vorher, d);
  }

  /* ---------- Sieger-Anzeige mit Feuerwerk ---------- */
  function gleicheRunde(a, b) { return a.veranstaltung && b.veranstaltung && a.veranstaltung.name === b.veranstaltung.name && a.veranstaltung.datum === b.veranstaltung.datum; }
  // Krönung nur über „Spiel beenden“
  function istEnde(d) { return !!(d.veranstaltung && d.liste.length && d.veranstaltung.beendet); }
  function feiern(a, b) {
    if (!gleicheRunde(a, b) || (istEnde(a) && !istEnde(b))) { siegWeg(); return; }
    var s = b.runden && b.runden.sieger, v = a.runden && a.runden.sieger, folge = [];
    if (s && (!v || s.runde > v.runde)) folge.push(['Rundensieger', s.namen, s.punkte + ' Punkte', 9000]);
    if (istEnde(b) && !istEnde(a)) {
      var erste = b.liste.filter(function (t) { return t.platz === 1; });
      folge.push([erste.length > 1 ? 'Gesamtsieger (Gleichstand)' : 'Gesamtsieger', erste.map(function (t) { return t.name; }), erste[0].gesamt + ' Punkte', 25000]);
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
