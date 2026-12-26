// Gemeinsam für Gäste, Leinwand und Verwaltung: Verbindung, Serveruhr, Prozente, Konfetti
(function () {
  'use strict';
  var versatz = 0, besteRtt = Infinity, besteZeit = 0;
  function fehler(text, status) { var e = new Error(text); e.status = status; return e; }
  function rufen(weg, daten, token) {
    return new Promise(function (ok, nein) {
      var x = new XMLHttpRequest(), los = Date.now();
      x.open('POST', window.ZEITREISE_API); x.timeout = 40000;
      x.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
      x.onload = function () {
        var d; try { d = JSON.parse(x.responseText); } catch (e) { d = null; }
        if (!d) return nein(fehler('Der Server antwortet gerade nicht. Bitte noch einmal versuchen.', 0));
        if (d.status !== 200) return nein(fehler(d.fehler, d.status));
        if (d.daten && d.daten.jetzt) { // Uhr mit dem Server abgleichen; die schnellste Antwort ist die genaueste
          var rtt = Date.now() - los, sprung = Math.abs(d.daten.jetzt + rtt / 2 - Date.now() - versatz) > rtt + 1500; // Geräteuhr verstellt oder aus dem Schlaf erwacht
          if (sprung || rtt <= besteRtt || Date.now() - besteZeit > 600000) { besteRtt = rtt; besteZeit = Date.now(); versatz = d.daten.jetzt + rtt / 2 - Date.now(); }
        }
        ok(d.daten);
      };
      x.onerror = x.ontimeout = function () { nein(fehler('Keine Verbindung. Bitte Internet prüfen.', 0)); };
      x.send(JSON.stringify({ weg: weg, daten: daten, token: token }));
    });
  }
  var jetzt = function () { return Date.now() + versatz; };
  // Ganze Prozente, die zusammen immer 100 ergeben
  function prozente(v, wer) {
    var k = wer || ['80', '90', '00'], n = k.reduce(function (a, w) { return a + v[w]; }, 0), p = { 80: 0, 90: 0, '00': 0 };
    if (!n) return p;
    var l = k.map(function (w) { var g = v[w] * 100 / n; p[w] = Math.floor(g); return { w: w, r: g - Math.floor(g) }; }).sort(function (a, b) { return b.r - a.r || v[b.w] - v[a.w]; });
    var rest = 100 - k.reduce(function (a, w) { return a + p[w]; }, 0);
    for (var i = 0; i < rest; i++) p[l[i].w]++;
    return p;
  }
  function vorn(v) { var m = Math.max(v['80'], v['90'], v['00']); if (!m) return null; var l = ['80', '90', '00'].filter(function (w) { return v[w] === m; }); return l.length === 1 ? l[0] : 'gleich'; }
  function zeit(ms) { var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), z = function (n) { return ('0' + n).slice(-2); }; return (h ? h + ':' + z(m) : m) + ':' + z(s % 60); }
  var nummer = function (n) { return ('00' + n).slice(-Math.max(3, String(n).length)); };
  var fotos = {};
  function foto(id) { if (!id) return Promise.resolve(''); if (!fotos[id]) fotos[id] = rufen('foto', { id: id }).then(function (d) { return d.bild; }, function () { delete fotos[id]; return ''; }); return fotos[id]; }
  // Fragt immer weiter nach, auch nach Unterbrechungen; abstand() liefert die Pause in Millisekunden
  function wache(abstand, da, weg) {
    var t, fehl = 0, laeuft = false;
    function los() {
      clearTimeout(t); if (laeuft) return; laeuft = true;
      rufen('stand').then(function (p) { laeuft = false; fehl = 0; da(p); plan(abstand(p)); }, function (e) { laeuft = false; fehl++; if (weg) weg(e, fehl); plan(Math.min(15000, 1500 * fehl) * (0.7 + Math.random() * 0.6)); });
    }
    function plan(ms) { clearTimeout(t); t = setTimeout(los, ms); }
    addEventListener('online', los);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) los(); });
    los(); return los;
  }
  // Konfetti und Feuerwerk auf einer Zeichenfläche
  function Effekte(cv) {
    var c = cv.getContext('2d'), teile = [], an = false, modus = null, bis = 0, letzte = 0, W, H, farben = ['#ff2d95', '#9d4dff', '#1fa8ff', '#ffd23e', '#fff'];
    function mass() { var f = Math.min(1, 1920 / innerWidth) * Math.min(1.5, devicePixelRatio || 1); W = cv.width = Math.round(cv.clientWidth * f); H = cv.height = Math.round(cv.clientHeight * f); }
    function kon(n, x, y, stoss) { for (var i = 0; i < n && teile.length < 420; i++) { var a = Math.random() * 6.283, s = (stoss || 0) * Math.random(); teile.push({ a: 1, x: x === undefined ? Math.random() * W : x, y: y === undefined ? -20 : y, vx: Math.cos(a) * s + (Math.random() - 0.5) * W * 0.05, vy: Math.sin(a) * s + H * 0.12, g: H * 0.12, r: Math.random() * 6, vr: (Math.random() - 0.5) * 9, b: W * (0.004 + Math.random() * 0.006), f: farben[Math.floor(Math.random() * farben.length)], l: 9 }); } }
    function rakete() { var x = W * (0.12 + Math.random() * 0.76), y = H * (0.1 + Math.random() * 0.4), f = farben[Math.floor(Math.random() * farben.length)], n = 46; for (var i = 0; i < n; i++) { var a = i / n * 6.283, s = H * (0.24 + Math.random() * 0.12); teile.push({ a: 2, x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: H * 0.16, b: W * 0.0022, f: f, l: 1.5, m: 1.5 }); } }
    var nk = 0, nr = 0;
    function bild(t) {
      if (!an) return;
      var d = Math.min(0.05, (t - letzte) / 1000 || 0.016); letzte = t;
      if (Date.now() < bis) { nk -= d; nr -= d; if (nk <= 0) { kon(5); nk = 0.06; } if (modus === 'feuer' && nr <= 0) { rakete(); nr = 0.55 + Math.random() * 0.5; } }
      c.clearRect(0, 0, W, H);
      teile = teile.filter(function (p) {
        p.l -= d; if (p.l <= 0 || p.y > H + 40) return false;
        p.vy += p.g * d; p.vx *= 1 - (p.a === 2 ? 1.1 : 0.4) * d; if (p.a === 2) p.vy *= 1 - 1.1 * d; else p.vy = Math.min(p.vy, H * 0.32);
        p.x += p.vx * d; p.y += p.vy * d;
        c.fillStyle = p.f;
        if (p.a === 2) { c.globalAlpha = Math.max(0, p.l / p.m); c.beginPath(); c.arc(p.x, p.y, p.b * 1.3, 0, 7); c.fill(); c.globalAlpha *= 0.35; c.beginPath(); c.arc(p.x - p.vx * 0.03, p.y - p.vy * 0.03, p.b, 0, 7); c.fill(); }
        else { p.r += p.vr * d; c.globalAlpha = Math.min(1, p.l); c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(1, Math.cos(p.r * 1.7)); c.fillRect(-p.b, -p.b * 0.55, p.b * 2, p.b * 1.1); c.restore(); }
        return true;
      });
      c.globalAlpha = 1;
      if (!teile.length && Date.now() >= bis) { an = false; cv.hidden = true; return; }
      requestAnimationFrame(bild);
    }
    return { start: function (art, dauer, f) { farben = f || ['#ff2d95', '#9d4dff', '#1fa8ff', '#ffd23e', '#ffffff']; cv.hidden = false; mass(); modus = art; bis = Date.now() + dauer; kon(90, W / 2, H * 0.45, H * 0.9); if (!an) { an = true; letzte = performance.now(); requestAnimationFrame(bild); } }, stop: function () { bis = 0; teile = []; } };
  }
  window.ZR = { rufen: rufen, jetzt: jetzt, prozente: prozente, vorn: vorn, zeit: zeit, nummer: nummer, foto: foto, wache: wache, Effekte: Effekte, WAHL: ['80', '90', '00'], NAME: { 80: '80er', 90: '90er', '00': '2000er' } };
}());
