// Bewusst einfach gehalten, damit auch ältere Smart-TV-Browser es können.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var daten = null, alt = {}, seite = 0, seiten = 1, letzte = Date.now(), timer = null, logo = -1, siegTimer = null;

  function zeile(t, hoehe, neu, ende) {
    var z = document.createElement('div');
    z.className = 'zeile' + (t.platz <= 3 && t.gesamt > 0 ? ' p' + t.platz : '') + (neu ? ' neu' : '') + (ende && t.platz === 1 && t.gesamt > 0 ? ' sieger' : '') + (t.platz === letztePlatzNr && t.platz > 3 ? ' letzter' : '');
    z.setAttribute('data-nr', t.nr);
    if (hoehe) { z.style.height = hoehe + 'px'; z.style.fontSize = Math.round(Math.min(hoehe * 0.56, window.innerWidth * 0.042)) + 'px'; }
    [['platz', t.platz + '.'], ['name', t.name], ['punkte', t.gesamt]].forEach(function (s) {
      var e = document.createElement('span'); e.className = s[0]; e.textContent = s[1]; z.appendChild(e);
    });
    return z;
  }

  /* ---------- Farben aus den Einstellungen ---------- */
  var STANDARD = { grund: '#0c2f1f', zeile: '#17452f', schrift: '#ffffff' }, farbStand = '', schriftRgb = [255, 255, 255];
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function helligkeit(h) { var c = rgb(h).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function kontrast(a, b) { var x = helligkeit(a), y = helligkeit(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mischfarbe(a, b, t) { var x = rgb(a), y = rgb(b); return 'rgb(' + x.map(function (w, i) { return Math.round(w + (y[i] - w) * t); }).join(',') + ')'; }
  function faerben() {
    var f = (daten.aussehen && daten.aussehen.farben) || STANDARD, k = [f.grund, f.zeile, f.schrift].join();
    if (k === farbStand) return;
    var e = document.documentElement.style, neu = farbStand !== '' || k !== [STANDARD.grund, STANDARD.zeile, STANDARD.schrift].join();
    farbStand = k; schriftRgb = rgb(f.schrift);
    e.setProperty('--grund', f.grund); e.setProperty('--zeile', f.zeile); e.setProperty('--schrift', f.schrift);
    e.setProperty('--neben', mischfarbe(f.schrift, f.grund, 0.22)); e.setProperty('--akzent', kontrast('#f2c230', f.grund) >= 3 ? '#f2c230' : f.schrift);
    if (neu) logo = -1; // Logo in der Schriftfarbe neu zeichnen
  }

  function zeichnen(neue) { malen(neue); zwSetzen(); }
  function malen(neue) {
    if (!daten) return;
    faerben();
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
  // Schütze und Mädchen mit der roten Laterne, von der Seite gezeichnet; Beine, Zopf und Laterne bewegt tv.css
  var mannArt = '';
  var FIGUR = {
    mann: '<svg viewBox="8 -7 124 175"><defs> <linearGradient id="mj" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#174f30"/><stop offset=".55" '+
      'stop-color="#2f8552"/><stop offset="1" stop-color="#1f663d"/></linearGradient> <linearGradient id="mh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" '+
      'stop-color="#cfc8b6"/><stop offset=".6" stop-color="#fbf8ef"/><stop offset="1" stop-color="#ded7c6"/></linearGradient> <linearGradient id="mw" x1="0" '+
      'y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c7a4b"/><stop offset="1" stop-color="#123f26"/></linearGradient> <radialGradient id="mk" cx=".62" '+
      'cy=".42" r=".7"><stop offset="0" stop-color="#fbdcbc"/><stop offset="1" stop-color="#dba27a"/></radialGradient> <radialGradient id="ml"><stop '+
      'offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset=".45" stop-color="#ffb347" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a3c" '+
      'stop-opacity="0"/></radialGradient> <linearGradient id="mg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c4120d"/><stop offset=".5" '+
      'stop-color="#ff4a34"/><stop offset="1" stop-color="#a80d0a"/></linearGradient></defs> <g class="koerper"> <g class="arm hinten"><path d="M47 66 Q38 80 '+
      '37 92" stroke="#123f26" stroke-width="12" fill="none"/><path d="M37 90 L38 102" stroke="#123f26" stroke-width="10.500"/><ellipse cx="38.500" cy="108" '+
      'rx="4.600" ry="5.600" fill="#d59d76"/></g> <g class="bein hinten"><path d="M46 102 h19 l-3.500 31 h-12z" fill="#b8b09c"/><g class="wade"><path '+
      'd="M49.500 130 h12 l-1.500 27 h-9z" fill="#b8b09c"/><path d="M49.500 155 h11.500 q9 2 12 5.500 q1.500 3.500 -1 4.500 h-22.500z" '+
      'fill="#0e0e10"/></g></g> <g class="bein vorne"><path d="M46 102 h20 l-3.500 31 h-13z" fill="url(#mh)"/><g class="wade"><path d="M49 130 h13.500 '+
      'l-1.500 27 h-10z" fill="url(#mh)"/><path d="M49.500 155 h11.500 q9 2 12 5.500 q1.500 3.500 -1 4.500 h-22.500z" fill="#1d1d21"/><path d="M50 163.500 '+
      'h23" stroke="#4a4a50" stroke-width="1"/></g></g> <path d="M44 58 Q52 51 63 53 Q74 55 77 68 L79 95 Q79.500 108 77 113 Q58 117 37 113 Q35 84 44 58z" '+
      'fill="url(#mj)" stroke="#0c2e1b" stroke-width="1"/> <path d="M69 57 Q73 82 71 114" stroke="#0f3a22" stroke-width="1.200" fill="none"/> <path d="M62 52 '+
      'L71 56 L70 74 L60 58z" fill="#0f3a22"/><path d="M66 53 L73 55 L71.500 66z" fill="#fff"/><path d="M70 57 l3 -1 l.5 11 l-2 3z" fill="#20242a"/> <g '+
      'fill="#e9edf0" stroke="#7d868c" stroke-width=".500"><circle cx="74" cy="78" r="1.500"/><circle cx="74.500" cy="88" r="1.500"/><circle cx="74.500" '+
      'cy="98" r="1.500"/></g> <path d="M44 95 h13 v3 h-13z" fill="#0f3a22"/><path d="M37 110 Q58 114 77 110" stroke="#0f3a22" stroke-width="1.600" '+
      'fill="none"/> <path d="M48 60 Q53 80 68 76" stroke="#eef1f3" stroke-width="2" fill="none"/><path d="M48 60 Q53 80 68 76" stroke="#8d979d" '+
      'stroke-width="2" stroke-dasharray="1.200 1.600" fill="none"/><path d="M50 62 Q57 74 69 70" stroke="#dfe4e7" stroke-width="1.300" fill="none"/> '+
      '<g><path d="M57 80 h3.500 v5 h-3.500z" fill="#1f6bbd"/><path d="M62 80 h3.500 v5 h-3.500z" fill="#c62828"/><circle cx="58.800" cy="87.500" r="2.500" '+
      'fill="#e8b830" stroke="#8a6410" stroke-width=".600"/><circle cx="63.800" cy="87.500" r="2.500" fill="#dfe4e8" stroke="#7d868c" '+
      'stroke-width=".600"/></g> <g class="kopf"><path d="M55 44 h13 v12 q-7 4 -13 -1z" fill="#c98f68"/> <path d="M50 32 Q50 18 64 18 Q78 19 78.500 31 '+
      'L82.500 38.500 Q83 40.500 79.500 41 Q80 50 72 52.500 Q62 54 55 48 Q50 42 50 32z" fill="url(#mk)" stroke="#8a5a3a" stroke-width=".700"/> <path '+
      'd="M49.500 28 Q48 40 53 46 Q56 44 56 38 L58 28z" fill="#8f9296"/><path d="M56 34 q5 -2 5.500 3 q0 5 -4.500 5z" fill="#e9b68f" stroke="#a87350" '+
      'stroke-width=".700"/> <path d="M66.800 33 Q71 31.400 75.800 27.600" stroke="#6d7074" stroke-width="2" fill="none"/> <path d="M69 37.200 Q72.500 34.400 '+
      '76 34.600 Q75 39 69 37.200z" fill="#fff"/><circle cx="73.300" cy="36.700" r="1.500" fill="#2b1c12"/><path d="M68 37.400 Q72 34.200 76.600 33.800" '+
      'stroke="#4d2f1c" stroke-width="1.100" fill="none"/><path d="M70 38.600 Q73 40 75.500 38.600" stroke="#b27a56" stroke-width=".800" fill="none"/> '+
      '<ellipse cx="69" cy="42" rx="3.400" ry="2.300" fill="#e88f78" opacity=".550"/> <path d="M68 45.800 Q73 41.300 80.500 43.200 Q79 47.200 73.500 46.400 '+
      'Q70 46.200 68 45.800z" fill="#9b9ea2"/><path d="M71.500 49.200 Q75 47 78 49" stroke="#8a2f2a" stroke-width="1.300" fill="none"/> <path class="traene" '+
      'd="M74.500 38.500 q2.400 3.600 0 5 q-2.400 -1.400 0 -5z" fill="#6fd0ff" stroke="#fff" stroke-width=".400"/> <g transform="translate(0 -3.500)"><path '+
      'd="M48.500 25 Q48 9 58 7.500 Q64 9.500 70 7 Q79 9 79.500 25z" fill="url(#mw)" stroke="#0c2e1b" stroke-width=".900"/><path d="M58 8 Q64 13 70 7.500" '+
      'stroke="#0c2e1b" stroke-width="1" fill="none"/> <path d="M48.300 20 Q64 23.500 79.600 20 L79.800 25.500 H48.200z" fill="#0b2a19"/><path d="M48.300 '+
      '22.500 Q64 26 79.700 22.500" stroke="#d9b64a" stroke-width="1.200" fill="none"/> <path d="M40.500 27.500 Q64 19.500 89 28.500 Q64 32.500 40.500 '+
      '27.500z" fill="#266f44" stroke="#0c2e1b" stroke-width=".900"/> <g class="feder"><path d="M54 21 Q46 12 45 3 Q54 7 57.500 20z" fill="#f4f1e6" '+
      'stroke="#b9b29c" stroke-width=".600"/><path d="M55.500 20 Q50 11 46 4.500" stroke="#b9b29c" stroke-width=".700" fill="none"/><path d="M57 21 Q53 12 '+
      '54.500 5 Q59.500 11 59.500 20z" fill="#c9553d"/></g><circle cx="57.500" cy="21.500" r="2.500" fill="#e8c24a" stroke="#8a6410" '+
      'stroke-width=".600"/></g></g> <g class="arm vorne"><path d="M56 66 Q62 80 74 86" stroke="#0c2e1b" stroke-width="14.500" fill="none"/><path d="M73 '+
      '85.500 L97 81" stroke="#0c2e1b" stroke-width="12.500" fill="none"/><path d="M56 66 Q62 80 74 86" stroke="#2f8552" stroke-width="13" fill="none"/><path '+
      'd="M73 85.500 L97 81" stroke="#2a7a4a" stroke-width="11" fill="none"/><path d="M95.500 75.500 L97.500 86.500" stroke="#e8c24a" stroke-width="2.200"/> '+
      '<g class="laterne"><circle class="schein" cx="104" cy="109" r="25" fill="url(#ml)"/> <path d="M96.500 96 Q97 82 104 82 Q111 82 111.500 96" '+
      'stroke="#2a2a2e" stroke-width="1.800" fill="none"/><path d="M99 90 h10 l5 6.500 h-20z" fill="#26262b" stroke="#77777f" stroke-width=".700"/><path '+
      'd="M101 87.500 h6 v3 h-6z" fill="#26262b"/> <path d="M95.500 96.500 h17 l1.500 22 h-20z" fill="url(#mg)" stroke="#26262b" stroke-width="1.400"/><path '+
      'd="M104 101 q5.500 7 0 14 q-5.500 -7 0 -14z" fill="#ffd44d"/><path d="M104 107 q2.400 4 0 8 q-2.400 -4 0 -8z" fill="#fff6cf"/><path d="M100 96.500 l-1 '+
      '22 M108 96.500 l1 22" stroke="#26262b" stroke-width="1.100"/><path d="M97 98.500 l-.8 17" stroke="#fff" stroke-width="1.100" opacity=".500"/><path '+
      'd="M92 118.500 h24 v4.500 h-24z" fill="#26262b" stroke="#77777f" stroke-width=".700"/></g> <ellipse cx="102.500" cy="80.500" rx="5.600" ry="4.700" '+
      'fill="#f0c49e" stroke="#a87350" stroke-width=".700"/><path d="M101 83.500 q3 1.500 5.500 -.5" stroke="#a87350" stroke-width=".800" '+
      'fill="none"/></g></g></svg>',
    maedchen: '<svg viewBox="8 -7 124 175"><defs> <linearGradient id="fmj" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#174f30"/><stop offset=".55" '+
      'stop-color="#2f8552"/><stop offset="1" stop-color="#1f663d"/></linearGradient> <linearGradient id="fmh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" '+
      'stop-color="#cfc8b6"/><stop offset=".6" stop-color="#fbf8ef"/><stop offset="1" stop-color="#ded7c6"/></linearGradient> <linearGradient id="fmw" x1="0" '+
      'y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c7a4b"/><stop offset="1" stop-color="#123f26"/></linearGradient> <radialGradient id="fmk" cx=".62" '+
      'cy=".42" r=".7"><stop offset="0" stop-color="#fbdcbc"/><stop offset="1" stop-color="#dba27a"/></radialGradient> <radialGradient id="fml"><stop '+
      'offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset=".45" stop-color="#ffb347" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a3c" '+
      'stop-opacity="0"/></radialGradient> <linearGradient id="fmg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c4120d"/><stop offset=".5" '+
      'stop-color="#ff4a34"/><stop offset="1" stop-color="#a80d0a"/></linearGradient></defs> <g class="koerper"> <g class="arm hinten"><path d="M47 66 Q38 80 '+
      '37 92" stroke="#123f26" stroke-width="12" fill="none"/><path d="M37 90 L38 102" stroke="#123f26" stroke-width="10.500"/><ellipse cx="38.500" cy="108" '+
      'rx="4.600" ry="5.600" fill="#d59d76"/></g> <g class="bein hinten"><path d="M48 102 h15 l-2.500 31 h-10z" fill="#c3bba8"/><g class="wade"><path d="M50 '+
      '129 h11 l-1.500 14 h-8z" fill="#c3bba8"/><path d="M49.500 141 h11 l.5 14 q8 2 11 5.500 q1.500 3.500 -1 4.500 h-21.500z" fill="#2b1a12"/><path d="M49 '+
      '141 h12" stroke="#6a4630" stroke-width="2"/></g></g> <g class="bein vorne"><path d="M48 102 h15 l-2.500 31 h-10z" fill="url(#fmh)"/><g '+
      'class="wade"><path d="M50 129 h11 l-1.500 14 h-8z" fill="url(#fmh)"/><path d="M49.500 141 h11 l.5 14 q8 2 11 5.500 q1.500 3.500 -1 4.500 h-21.500z" '+
      'fill="#4a2e20"/><path d="M49 141 h12" stroke="#6a4630" stroke-width="2"/></g></g> <path d="M41 100 H75 L84 134 Q58 141 32 134z" fill="#26282d" '+
      'stroke="#101114" stroke-width="1"/><path d="M50 108 L45 136 M60 108 L60 137.500 M69 108 L74 136" stroke="#44474e" stroke-width="1.200" fill="none"/> '+
      '<path d="M45 58 Q52 52 62 53.500 Q73 55 75.500 68 Q73 82 76.500 104 Q58 109 38.500 104 Q43 82 45 58z" fill="url(#fmj)" stroke="#0c2e1b" '+
      'stroke-width="1"/> <path d="M69 57 Q71 82 70.500 105" stroke="#0f3a22" stroke-width="1.200" fill="none"/> <path d="M62 52 L71 56 L70 74 L60 58z" '+
      'fill="#0f3a22"/><path d="M66 53 L73 55 L71.500 66z" fill="#fff"/><path d="M70 57 l3 -1 l.5 11 l-2 3z" fill="#20242a"/> <g fill="#e9edf0" '+
      'stroke="#7d868c" stroke-width=".500"><circle cx="74" cy="78" r="1.500"/><circle cx="73.500" cy="88" r="1.500"/><circle cx="74" cy="98" r="1.500"/></g> '+
      '<path d="M45 92 h12 v2.800 h-12z" fill="#0f3a22"/><path d="M39 101 Q58 105.500 76 101" stroke="#0f3a22" stroke-width="1.600" fill="none"/> <path '+
      'd="M48 60 Q53 80 68 76" stroke="#eef1f3" stroke-width="2" fill="none"/><path d="M48 60 Q53 80 68 76" stroke="#8d979d" stroke-width="2" '+
      'stroke-dasharray="1.200 1.600" fill="none"/><path d="M50 62 Q57 74 69 70" stroke="#dfe4e7" stroke-width="1.300" fill="none"/> <g><path d="M57 80 '+
      'h3.500 v5 h-3.500z" fill="#1f6bbd"/><path d="M62 80 h3.500 v5 h-3.500z" fill="#c62828"/><circle cx="58.800" cy="87.500" r="2.500" fill="#e8b830" '+
      'stroke="#8a6410" stroke-width=".600"/><circle cx="63.800" cy="87.500" r="2.500" fill="#dfe4e8" stroke="#7d868c" stroke-width=".600"/></g> <g '+
      'class="kopf"><path d="M56 44 h10.500 v11 q-6 4 -10.500 0z" fill="#d79d78"/> <g class="zopf"><path d="M52 40 Q43 46 44 56 Q46 64 42 74 Q50 72 52.500 62 '+
      'Q55 52 57 44z" fill="#b9772f" stroke="#7a4a18" stroke-width=".800"/><path d="M45 51 Q50 53 54 50 M45.500 58 Q50 60 53 57 M45 65 Q48.500 67 51.500 64" '+
      'stroke="#7a4a18" stroke-width=".900" fill="none"/><path d="M43.500 68.500 L50.500 70.500" stroke="#c62828" stroke-width="3"/></g> <path d="M50 32 Q50 '+
      '18 64 18 Q77.500 19 77.500 31 Q77.500 34 79 36 L81.500 38.800 Q81.500 40.500 78.500 40.800 Q79 48.500 72 51 Q62 53 55.500 47 Q50 42 50 32z" '+
      'fill="url(#fmk)" stroke="#a06a48" stroke-width=".700"/> <path d="M49 25 Q46.500 40 53 48 Q59 45 60 36 Q66 32 71 24z" fill="#c9852f" stroke="#7a4a18" '+
      'stroke-width=".700"/><path d="M51 28 Q50.500 38 54 45 M55 27 Q55 36 56 42" stroke="#9a6224" stroke-width=".800" fill="none"/> <path d="M67 31.800 Q71 '+
      '30.600 75.300 27.400" stroke="#8a5a22" stroke-width="1.300" fill="none"/> <path d="M68.200 37 Q71.500 32.800 75.600 34 Q75.600 40 71.500 39.600 Q69 '+
      '39.300 68.200 37z" fill="#fff"/><circle cx="73" cy="36.800" r="2" fill="#3c6ea5"/><circle cx="73.200" cy="36.800" r="1.100" fill="#16212c"/><circle '+
      'cx="73.800" cy="36" r=".550" fill="#fff"/><path d="M66.200 36.600 Q71 31.800 76.400 33.600 M67.200 35.600 l-1.900 -.5" stroke="#4d2f1c" '+
      'stroke-width="1.200" fill="none"/> <ellipse cx="68" cy="42.800" rx="3.600" ry="2.300" fill="#ee8f82" opacity=".600"/><path d="M72.500 47.200 Q75.500 '+
      '44.800 78 46.600" stroke="#b5413c" stroke-width="1.500" fill="none"/> <path class="traene" d="M73.500 39.500 q2.400 3.600 0 5 q-2.400 -1.400 0 -5z" '+
      'fill="#6fd0ff" stroke="#fff" stroke-width=".400"/> <g transform="translate(0 -3.500)"><path d="M48.500 25 Q48 9 58 7.500 Q64 9.500 70 7 Q79 9 79.500 '+
      '25z" fill="url(#fmw)" stroke="#0c2e1b" stroke-width=".900"/><path d="M58 8 Q64 13 70 7.500" stroke="#0c2e1b" stroke-width="1" fill="none"/> <path '+
      'd="M48.300 20 Q64 23.500 79.600 20 L79.800 25.500 H48.200z" fill="#0b2a19"/><path d="M48.300 22.500 Q64 26 79.700 22.500" stroke="#d9b64a" '+
      'stroke-width="1.200" fill="none"/> <path d="M40.500 27.500 Q64 19.500 89 28.500 Q64 32.500 40.500 27.500z" fill="#266f44" stroke="#0c2e1b" '+
      'stroke-width=".900"/> <g class="feder"><path d="M54 21 Q46 12 45 3 Q54 7 57.500 20z" fill="#f4f1e6" stroke="#b9b29c" stroke-width=".600"/><path '+
      'd="M55.500 20 Q50 11 46 4.500" stroke="#b9b29c" stroke-width=".700" fill="none"/><path d="M57 21 Q53 12 54.500 5 Q59.500 11 59.500 20z" '+
      'fill="#c9553d"/></g><circle cx="57.500" cy="21.500" r="2.500" fill="#e8c24a" stroke="#8a6410" stroke-width=".600"/></g></g> <g class="arm vorne"><path '+
      'd="M56 66 Q62 80 74 86" stroke="#0c2e1b" stroke-width="14.500" fill="none"/><path d="M73 85.500 L97 81" stroke="#0c2e1b" stroke-width="12.500" '+
      'fill="none"/><path d="M56 66 Q62 80 74 86" stroke="#2f8552" stroke-width="13" fill="none"/><path d="M73 85.500 L97 81" stroke="#2a7a4a" '+
      'stroke-width="11" fill="none"/><path d="M95.500 75.500 L97.500 86.500" stroke="#e8c24a" stroke-width="2.200"/> <g class="laterne"><circle '+
      'class="schein" cx="104" cy="109" r="25" fill="url(#fml)"/> <path d="M96.500 96 Q97 82 104 82 Q111 82 111.500 96" stroke="#2a2a2e" stroke-width="1.800" '+
      'fill="none"/><path d="M99 90 h10 l5 6.500 h-20z" fill="#26262b" stroke="#77777f" stroke-width=".700"/><path d="M101 87.500 h6 v3 h-6z" '+
      'fill="#26262b"/> <path d="M95.500 96.500 h17 l1.500 22 h-20z" fill="url(#fmg)" stroke="#26262b" stroke-width="1.400"/><path d="M104 101 q5.500 7 0 14 '+
      'q-5.500 -7 0 -14z" fill="#ffd44d"/><path d="M104 107 q2.400 4 0 8 q-2.400 -4 0 -8z" fill="#fff6cf"/><path d="M100 96.500 l-1 22 M108 96.500 l1 22" '+
      'stroke="#26262b" stroke-width="1.100"/><path d="M97 98.500 l-.8 17" stroke="#fff" stroke-width="1.100" opacity=".500"/><path d="M92 118.500 h24 v4.500 '+
      'h-24z" fill="#26262b" stroke="#77777f" stroke-width=".700"/></g> <ellipse cx="102.500" cy="80.500" rx="5.600" ry="4.700" fill="#f0c49e" '+
      'stroke="#a87350" stroke-width=".700"/><path d="M101 83.500 q3 1.500 5.500 -.5" stroke="#a87350" stroke-width=".800" fill="none"/></g></g></svg>'
  };
  function letztenBestimmen(l) {
    var r = daten.runden, v = daten.veranstaltung;
    letztePlatzNr = l.length && daten.letzterPlatz && (!r || r.offen !== 1 || v.beendet) ? daten.letzterPlatz : 0;
  }
  function letzter(l, box, zuSehen) {
    if (!zuSehen || !letztePlatzNr || (daten.aussehen && daten.aussehen.figur === 'aus') || l[l.length - 1].platz !== letztePlatzNr) return;
    var figur = daten.aussehen && daten.aussehen.figur === 'maedchen' ? 'maedchen' : 'mann';
    if (!mann) { mann = document.createElement('div'); mann.className = 'mann'; }
    if (mannArt !== figur) { mannArt = figur; mann.innerHTML = FIGUR[figur] + '<b>Och nö …</b>'; }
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
    wuerfeSammeln(vorher, d);
    // Läuft gerade ein Wurf, leuchten die geänderten Zeilen erst danach auf
    if (wurfLaeuft) { Object.keys(neue).forEach(function (k) { spaeter[k] = true; }); neue = {}; }
    alt = stand; daten = d; zeichnen(neue);
    if (vorher) feiern(vorher, d);
    umlagePruefen(vorher, d.umlage);
    umlageEndeSetzen(istEnde(d) ? '' : d.umlageEnde || '');
    var oben = typeof d.umlageOben === 'number';
    $('uoben').hidden = !oben; if (oben) $('uoben').lastChild.textContent = euro(d.umlageOben);
  }

  /* ---------- Umlagestand: 10 Sekunden groß, wenn in der Verwaltung darauf getippt wird ---------- */
  var umlageNr = 0, umlageUhr = null;
  function euro(c) { var a = Math.abs(c), ct = String(a % 100); return (c < 0 ? '- ' : '') + String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, '.') + ',' + (ct.length < 2 ? '0' : '') + ct + ' €'; }
  function umlagePruefen(vorher, u) {
    if (!u || u.id <= umlageNr) return;
    umlageNr = u.id;
    if (!vorher) return; // nach dem Neuladen nichts Altes zeigen
    $('umlage').className = '';
    $('utext').textContent = u.cent > 0 ? 'Es ist noch was in der Umlage!' : 'Die Umlage ist leer!';
    $('ustand').textContent = euro(u.cent); $('umlage').hidden = false;
    clearTimeout(umlageUhr); umlageUhr = setTimeout(function () { $('umlage').hidden = true; }, 10000);
  }

  /* ---------- Sprüche, wenn die Umlage zu Ende geht: sofort und dann alle 2 Minuten, je 8 Sekunden ---------- */
  var UMLAGE_SPRUECHE = {
    knapp: ['Die Umlage wird dünn!', 'Man sieht schon den Boden der Kasse!', 'Achtung: Die Umlage läuft auf Reserve!', 'Die Umlage braucht Nachschub!', 'Unser Kassenwart wird langsam nervös!',
      'Die Umlage hat Durst nach Kleingeld!', 'Letzte Runde für diese Umlage!', 'Wer findet noch einen Schein in der Tasche?', 'Die Kasse klingelt nur noch ganz leise!', 'Bald ist hier Ebbe!'],
    leer: ['Umlage leer! Wer macht den Anfang?', 'Ebbe in der Kasse!', 'Das war’s! Zeit für eine neue Umlage!', 'In der Kasse wohnt jetzt eine Motte!', 'Nichts mehr drin, nur noch gute Laune!', 'Hut ab! Oder besser: Hut rum!', 'Die Umlage ist im Feierabend!']
  };
  var umlageEnde = '', umlageTakt = null, letzterUSpruch = '';
  function umlageEndeSetzen(ende) {
    if (ende === umlageEnde) return;
    umlageEnde = ende; clearTimeout(umlageTakt); umlageSpruchWeg();
    if (ende) umlageTakt = setTimeout(umlageSpruch, 1500);
  }
  function umlageSpruchWeg() { if ($('umlage').className === 'spruch') $('umlage').hidden = true; }
  function umlageSpruch() {
    // Ein Wurf oder die Siegerehrung geht vor
    if (wurfLaeuft || zw.length || !$('sieg').hidden || !$('umlage').hidden) { umlageTakt = setTimeout(umlageSpruch, 2000); return; }
    var l = UMLAGE_SPRUECHE[umlageEnde], s; do { s = l[zufall(l.length)]; } while (s === letzterUSpruch);
    letzterUSpruch = s; $('umlage').className = 'spruch'; $('utext').textContent = s; $('ustand').textContent = ''; $('umlage').hidden = false;
    clearTimeout(umlageUhr); umlageUhr = setTimeout(umlageSpruchWeg, 8000);
    umlageTakt = setTimeout(umlageSpruch, 120000);
  }

  /* ---------- Neuer Wurf: in der Zeile der Person oder als großes Feld im Vordergrund ---------- */
  var wurfNr = 0, wurfListe = [], wurfLaeuft = false, wurfUhr = null, spaeter = {};
  var ZAEHLT = { 1: 100, 2: 2, 3: 3, 4: 4, 5: 5, 6: 60 };
  function wuerfeSammeln(vorher, d) {
    var l = d.wuerfe || [], hoechste = wurfNr, a = d.aussehen || {};
    var zeigen = vorher && gleicheRunde(vorher, d) && !istEnde(d), klein = window.innerWidth < 760;
    // Auf dem Handy immer in der Zeile, damit die Liste nicht verdeckt wird
    var gross = zeigen && a.wurfGross && !klein, inZeile = zeigen && (a.wurfZeile || (a.wurfGross && klein));
    if (!gross) wurfWeg();
    if (!inZeile) while (zw.length) zwWeg(zw[0]);
    l.forEach(function (x) {
      if (x.id <= wurfNr) return;
      hoechste = Math.max(hoechste, x.id);
      x.wuerfel = typeof x.w === 'string' ? x.w : d.runden ? ausZahl(x.w, d.wuerfel) : ''; // '?' = Augen nicht bekannt
      x.sek = a.wurf || 5;
      if (gross) wurfListe.push(x); else if (inZeile) zwDazu(x);
    });
    wurfNr = hoechste;
    // Zurückgenommene Eingaben nicht mehr zeigen
    var gibtEs = function (x) { return l.some(function (y) { return y.id === x.id; }); };
    wurfListe = wurfListe.filter(gibtEs);
    if (l.length) zw.filter(function (z) { return !gibtEs(z.x) && Date.now() - z.x.id < 60000; }).forEach(zwWeg);
    if (wurfListe.length && !wurfLaeuft) wurfZeigen();
  }
  function wurfWeg() { clearTimeout(wurfUhr); wurfListe = []; wurfLaeuft = false; spaeter = {}; $('wurf').hidden = true; }
  // Wurde nur die Gesamtzahl eingetippt: Augen nur zeigen, wenn genau eine Kombination passt (162 = 1, 6 und 2).
  // Sonst rollen die Würfel weiter, damit nie falsche Augen da stehen.
  function ausZahl(zahl, n) {
    var gefunden = [];
    if (!n || n > 6) return '';
    (function weiter(folge, ab, rest) {
      if (gefunden.length > 1) return;
      if (folge.length === n) { if (!rest) gefunden.push(folge); return; }
      for (var i = ab; i < 6; i++) { var a = '165432'.charAt(i); if (ZAEHLT[a] <= rest) weiter(folge + a, i, rest - ZAEHLT[a]); }
    }('', 0, zahl));
    return gefunden.length === 1 ? gefunden[0] : '??????'.substr(0, n);
  }
  function gesicht(a) {
    var punkte = '';
    PUNKT[a].forEach(function (p) { punkte += '<circle cx="' + (50 + p[0] * 25) + '" cy="' + (50 + p[1] * 25) + '" r="' + (a === '1' ? 14 : 10) + '"/>'; });
    return '<svg viewBox="-4 -4 108 112"><rect x="0" y="4" width="100" height="100" rx="19" fill="#000" opacity=".28"/><rect width="100" height="100" rx="19" fill="#d9d5c7"/><rect x="2" y="1" width="96" height="94" rx="18" fill="#fffef9"/>' +
      '<g fill="' + (a === '1' || a === '6' ? '#b3261a' : '#17211b') + '">' + punkte + '</g></svg>';
  }
  function augen(a) { return a === '?' ? String(1 + zufall(6)) : a; }
  function drehe(e, t) { e.style.webkitTransform = e.style.transform = t; }

  function wuerfelBild(a, i, n) {
    var m = i - (n - 1) / 2, winkel = n === 1 ? -6 : Math.round(m * 15 + (i % 2 ? -4 : 4)), tief = Math.round(Math.abs(m) * 14);
    return '<div class="stein" style="margin-top:' + tief + '%;-webkit-animation-delay:' + i * 0.13 + 's;animation-delay:' + i * 0.13 + 's"><div style="-webkit-transform:rotate(' + winkel + 'deg);transform:rotate(' + winkel + 'deg)">' + gesicht(augen(a)) + '</div></div>';
  }
  function punkteText(p) { return '+ ' + p; }
  function wurfZeigen() {
    var x = wurfListe.shift(), kasten = $('wurf'), w = x.wuerfel;
    if (w.charAt(0) === '?') w = ''; // Augen nicht bekannt: lieber die Zahl ganz groß als falsche Würfel
    wurfLaeuft = true; umlageSpruchWeg();
    $('w1').innerHTML = w.split('').map(function (a, i) { return wuerfelBild(a, i, w.length); }).join('');
    $('w1').style.fontSize = Math.min(21, 72 / Math.max(1, w.length)) + 'vmin';
    $('w1').style.display = w ? '' : 'none';
    $('w2').textContent = x.name; $('w2').style.fontSize = Math.min(13, 190 / Math.max(8, x.name.length)) + 'vmin';
    $('w3').textContent = punkteText(x.punkte) + (x.punkte === 1 ? ' Punkt' : ' Punkte');
    $('w3').style.fontSize = w ? '' : '21vmin';
    $('w4').textContent = x.nr < 0 ? 'Gesamt: 345' : 'Gesamt: ' + (x.gesamt === undefined ? '???' : x.gesamt);
    kasten.hidden = false; kasten.className = ''; void kasten.offsetWidth; kasten.className = 'auf';
    // Warten viele Eingaben, geht es schneller weiter, damit der Fernseher nicht hinterherhinkt
    var s = x.sek; if (wurfListe.length > 2) s = Math.min(s, 2);
    wurfUhr = setTimeout(function () {
      if (wurfListe.length) { wurfZeigen(); return; }
      var neu = spaeter; wurfWeg(); zeichnen(neu);
    }, s * 1000);
  }

  // In der Zeile: Die Würfel springen zwischen Name und Gesamtzahl hin und her, daneben steht die eingegebene Zahl.
  // Steht die Person gerade nicht im Bild, erscheint unten für diese Zeit eine eigene Zeile.
  var zw = [], zwLaeuft = false;
  function zwDazu(x) {
    zw.filter(function (z) { return z.x.nr === x.nr; }).forEach(zwWeg);
    var e = document.createElement('div'), feld = document.createElement('div'), zahl = document.createElement('b');
    e.className = 'zw'; feld.className = 'zwfeld'; zahl.textContent = punkteText(x.punkte);
    var steine = x.wuerfel.split('').map(function (a) {
      var s = document.createElement('i'); s.innerHTML = gesicht(augen(a)); feld.appendChild(s); return s;
    });
    e.appendChild(feld); e.appendChild(zahl);
    zw.push({ x: x, e: e, feld: feld, zahl: zahl, steine: steine, start: 0, rollt: 0, zeile: null });
  }
  function zwWeg(z) {
    var i = zw.indexOf(z); if (i >= 0) zw.splice(i, 1);
    if (z.zeile) zwLoesen(z);
  }
  function zwLoesen(z) {
    if (z.e.parentNode) z.e.parentNode.removeChild(z.e);
    var n = z.zeile.querySelector('.name'); if (n) n.style.paddingRight = '';
    z.zeile.className = z.zeile.className.replace(/ ?\bhatwurf\b/g, '');
    if (z.zeile === $('extra')) z.zeile.hidden = true;
    z.zeile = null;
  }
  function zwZeileFinden(x) {
    var l, i;
    if (daten.verborgen && daten.kandidaten.length) { l = laeufer; for (i = 0; i < l.length; i++) if (l[i].children[1].textContent === x.name) return l[i]; return null; }
    l = $('liste').children; for (i = 0; i < l.length; i++) if (l[i].getAttribute('data-nr') === String(x.nr)) return l[i];
    return null;
  }
  function zwSetzen() {
    if (!zw.length || !daten) return;
    var extra = $('extra'), belegt = false;
    zw.forEach(function (z) {
      var ziel = zwZeileFinden(z.x);
      if (z.zeile && (z.zeile !== ziel || !z.e.parentNode)) { if (z.zeile !== extra || ziel) zwLoesen(z); }
      if (!ziel) {
        if (z.zeile === extra) { belegt = true; return; }
        if (belegt || !extra.hidden) return; // wartet, bis die Zeile unten frei ist
        extra.children[1].textContent = z.x.name; extra.hidden = false; belegt = true; ziel = extra;
      }
      if (z.zeile === ziel) return;
      z.zeile = ziel; ziel.appendChild(z.e);
      if (ziel.className.indexOf('hatwurf') < 0) ziel.className += ' hatwurf';
      if (!z.start) z.start = Date.now();
      zwMessen(z);
    });
    if (!zwLaeuft) { zwLaeuft = true; requestAnimationFrame(zwBild); }
  }
  function zwMessen(z) {
    if (window.innerWidth < 760) { // Handy: Würfel unter dem Namen
      z.h = z.e.clientHeight; z.gr = z.h * 0.72; z.b = z.feld.clientWidth;
      var m = z.steine.length || 1; z.gr = Math.min(z.gr, z.b / (m * 1.18));
      z.steine.forEach(function (s) { s.style.width = z.gr + 'px'; });
      return;
    }
    var r = z.zeile.getBoundingClientRect(), name = z.zeile.querySelector('.name'), p = z.zeile.querySelector('.punkte'), b = document.createRange();
    z.h = r.height; z.gr = r.height * 0.68;
    b.selectNodeContents(p); var rechts = r.right - (p.textContent ? b.getBoundingClientRect().left : r.right - r.height * 0.3) + r.height * 0.3;
    b.selectNodeContents(name); var n0 = name.getBoundingClientRect().left, breite = Math.min(b.getBoundingClientRect().width, name.scrollWidth);
    var hoechstens = r.right - rechts - n0 - r.width * 0.42; // so viel Platz brauchen Würfel und Zahl mindestens
    if (breite > hoechstens) { name.style.paddingRight = Math.round(name.getBoundingClientRect().width - hoechstens) + 'px'; breite = hoechstens; }
    z.e.style.left = Math.round(n0 - r.left + breite + r.height * 0.35) + 'px'; z.e.style.right = Math.round(rechts) + 'px';
    z.steine.forEach(function (s) { s.style.width = z.gr + 'px'; });
    z.b = z.feld.clientWidth;
    // Viele Würfel: so klein machen, dass sie alle nebeneinander passen
    var n = z.steine.length || 1, passt = z.b / (n * 1.18);
    if (passt < z.gr) { z.gr = Math.max(12, passt); z.steine.forEach(function (s) { s.style.width = z.gr + 'px'; }); }
  }
  function zwBild() {
    var jetzt = Date.now(), frei = false;
    zw.slice().forEach(function (z) {
      if (!z.start) return;
      if (jetzt - z.start > z.x.sek * 1000) { zwWeg(z); frei = true; return; }
      if (!z.zeile) return;
      var t = (jetzt - z.start) / 1000, n = z.steine.length, abstand = z.gr * 1.18, weg = Math.max(0, z.b - n * abstand);
      var x0 = weg * (0.5 - 0.5 * Math.cos(t * Math.PI / 1.5)); // 1,5 Sekunden hin, 1,5 Sekunden zurück
      if (z.x.wuerfel.charAt(0) === '?' && jetzt - z.rollt > 200) { z.rollt = jetzt; z.steine.forEach(function (s) { s.innerHTML = gesicht(augen('?')); }); }
      z.steine.forEach(function (s, i) {
        var sprung = Math.abs(Math.sin(t * 5.4 - i * 0.7)), dreh = Math.sin(t * 5.4 - i * 0.7) * 16;
        if (t < 0.7) dreh += (0.7 - t) * 900;
        drehe(s, 'translate(' + (x0 + i * abstand).toFixed(1) + 'px,' + ((z.h - z.gr) * (0.94 - 0.88 * sprung)).toFixed(1) + 'px) rotate(' + dreh.toFixed(1) + 'deg)');
      });
    });
    if (frei) zwSetzen();
    if (zw.length) requestAnimationFrame(zwBild); else zwLaeuft = false;
  }

  function logoZeigen(b) {
    var i = new Image();
    i.onload = function () {
      var w = null; try { w = weissesLogo(i); } catch (e) { /* dann eben unverändert */ }
      $('logo').src = w || b; $('logo').className = w ? '' : 'feld'; $('logo').hidden = false;
    };
    i.src = b;
  }
  /* ---------- Vereinslogo in der Schriftfarbe (normal Weiß) für den Fernseher ----------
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
      d[i] = schriftRgb[0]; d[i + 1] = schriftRgb[1]; d[i + 2] = schriftRgb[2]; d[i + 3] = a;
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
  // Neue Fassung der App: Die Anzeige lädt sich dann von selbst neu
  function fassung(text) { var m = /tv\.js\?v=(\d+)/.exec(text); return m ? m[1] : ''; }
  setInterval(function () {
    if (document.hidden || wurfLaeuft || zw.length || !$('umlage').hidden || !$('sieg').hidden) return;
    var x = new XMLHttpRequest(); x.open('GET', location.pathname + '?t=' + Date.now());
    x.onload = function () { var neu = x.status === 200 && fassung(x.responseText); if (neu && Number(neu) > Number(fassung(document.documentElement.innerHTML))) location.reload(); };
    x.send();
  }, 60000);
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
