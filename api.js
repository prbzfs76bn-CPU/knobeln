// Verbindung zur Google-Web-App (gemeinsam für Fernseher, Verwaltung und Druck)
(function () {
  'use strict';
  var KEY = 'knobel-token', notfall = '';
  function token(neu) {
    try {
      if (neu === undefined) return localStorage.getItem(KEY) || notfall;
      notfall = neu; if (neu) localStorage.setItem(KEY, neu); else localStorage.removeItem(KEY);
    } catch (e) { return notfall; }
  }
  function fehler(text, status) { var e = new Error(text); e.status = status; return e; }
  function rufen(methode, weg, daten) {
    if (!window.KNOBEL_API) return Promise.reject(fehler('Die App ist noch nicht mit Google verbunden.', 0));
    return new Promise(function (ok, nein) {
      var x = new XMLHttpRequest();
      x.open('POST', window.KNOBEL_API); x.timeout = 40000;
      x.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
      x.onload = function () {
        var d; try { d = JSON.parse(x.responseText); } catch (e) { d = null; }
        if (!d) nein(fehler('Google antwortet gerade nicht. Bitte noch einmal versuchen.', 0));
        else if (d.status !== 200) nein(fehler(d.fehler, d.status));
        else ok(d.daten);
      };
      x.onerror = x.ontimeout = function () { nein(fehler('Keine Verbindung. Nicht gespeichert – bitte Internet prüfen und erneut versuchen.', 0)); };
      x.send(JSON.stringify({ methode: methode, weg: weg, daten: daten, token: weg === 'rangliste' ? undefined : token() }));
    });
  }
  // Logo nur neu laden, wenn es sich geändert hat
  function logo(version) {
    if (!version) return Promise.resolve('');
    try { var g = JSON.parse(localStorage.getItem('knobel-logo')); if (g && g.v === version) return Promise.resolve(g.b); } catch (e) { /* egal */ }
    return rufen('GET', 'logo').then(function (d) {
      try { localStorage.setItem('knobel-logo', JSON.stringify({ v: version, b: d.bild })); } catch (e) { /* egal */ }
      return d.bild;
    });
  }
  window.knobel = { rufen: rufen, token: token, logo: logo };
}());
