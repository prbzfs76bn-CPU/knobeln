// Bewusst einfach gehalten, damit auch ältere Smart-TV-Browser es können.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var daten = null, alt = {}, seite = 0, seiten = 1, letzte = Date.now(), timer = null, logo = -1;

  function zeile(t, hoehe, neu) {
    var z = document.createElement('div');
    z.className = 'zeile' + (t.platz <= 3 && t.gesamt > 0 ? ' p' + t.platz : '') + (neu ? ' neu' : '');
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
    $('r1').textContent = r ? (r.offen ? 'Runde ' + r.offen + ' von ' + r.anzahl : 'Endstand') : '';
    $('r2').textContent = r && r.offen ? r.beginnt + ' beginnt' : tag;
    if (daten.logo !== logo) { logo = daten.logo; $('logo').hidden = true; knobel.logo(logo).then(function (b) { if (b) { $('logo').src = b; $('logo').hidden = false; } }, function () { logo = -1; }); }
    $('spalten').style.visibility = l.length ? '' : 'hidden';
    $('leer').hidden = l.length > 0;
    $('leer').textContent = v ? 'Gleich geht es los – noch keine Teilnehmer.' : 'Zurzeit läuft keine Knobelrunde.';
    box.innerHTML = ''; $('seite').textContent = '';
    seiten = 1;
    if (klein) { l.forEach(function (t) { box.appendChild(zeile(t, 0, neue[t.nr])); }); return; }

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
    oben.forEach(function (t) { box.appendChild(zeile(t, Math.floor(h * gross), neue[t.nr])); });
    rest.forEach(function (t) { box.appendChild(zeile(t, Math.floor(h), neue[t.nr])); });
  }

  function uebernehmen(d) {
    var neue = {}, stand = {}, erst = !daten;
    d.liste.forEach(function (t) {
      stand[t.nr] = t.gesamt;
      if (!erst && alt[t.nr] !== t.gesamt) neue[t.nr] = true;
    });
    alt = stand; daten = d; zeichnen(neue);
  }
  function lebt() { letzte = Date.now(); $('stoerung').hidden = true; }

  // Alle paar Sekunden bei Google nachfragen: Fernseher schnell, Handys seltener.
  function abfragen() {
    if (document.hidden) { setTimeout(abfragen, 2000); return; }
    knobel.rufen('GET', 'rangliste').then(function (d) {
      lebt();
      if (JSON.stringify(d) !== JSON.stringify(daten)) uebernehmen(d);
    }, function (e) {
      if (!window.KNOBEL_API) { $('leer').hidden = false; $('leer').textContent = e.message; }
    }).then(function () { setTimeout(abfragen, window.innerWidth < 760 ? 9000 : 2000); });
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
  zeigen(); abfragen();
}());
