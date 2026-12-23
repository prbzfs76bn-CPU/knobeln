'use strict';
// Kleiner Excel-Schreiber ohne Zusatzpakete.
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const spalte = (i) => (i >= 26 ? spalte(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

function crc32(d) {
  let c = ~0;
  for (const b of d) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  return ~c >>> 0;
}
function zip(dateien) {
  const teile = [], verz = [], en = new TextEncoder(); let pos = 0, laenge = 0;
  const kopf = (n, felder) => { const v = new DataView(new ArrayBuffer(n)); for (const [o, w, g] of felder) g === 4 ? v.setUint32(o, w, true) : v.setUint16(o, w, true); return v; };
  for (const [name, text] of dateien) {
    const n = en.encode(name), d = en.encode(text), c = crc32(d), l = d.length;
    teile.push(kopf(30, [[0, 0x04034b50, 4], [4, 20], [6, 0x800], [12, 0x21], [14, c, 4], [18, l, 4], [22, l, 4], [26, n.length]]), n, d);
    verz.push(kopf(46, [[0, 0x02014b50, 4], [4, 20], [6, 20], [8, 0x800], [14, 0x21], [16, c, 4], [20, l, 4], [24, l, 4], [28, n.length], [42, pos, 4]]), n);
    pos += 30 + n.length + l; laenge += 46 + n.length;
  }
  return new Blob([...teile, ...verz, kopf(22, [[0, 0x06054b50, 4], [8, dateien.length], [10, dateien.length], [12, laenge, 4], [16, pos, 4]])],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// blaetter: [{name, breiten:[], quer:bool, zeilen:[[wert | {f, v}]]}] – erste Zeile = Überschrift
function xlsx(blaetter) {
  const kopf = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const blatt = (b) => kopf + `<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<cols>' + b.breiten.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols><sheetData>' +
    b.zeilen.map((z, r) => `<row r="${r + 1}">` + z.map((w, i) => {
      const a = `r="${spalte(i)}${r + 1}" s="${r === 0 ? 1 : 0}"`;
      if (w === null || w === undefined || w === '') return `<c ${a}/>`;
      if (typeof w === 'number') return `<c ${a}><v>${w}</v></c>`;
      if (typeof w === 'object') return `<c ${a}><f>${esc(w.f)}</f><v>${w.v}</v></c>`;
      return `<c ${a} t="inlineStr"><is><t xml:space="preserve">${esc(w)}</t></is></c>`;
    }).join('') + '</row>').join('') +
    `</sheetData><pageSetup paperSize="9" orientation="${b.quer ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  return zip([
    ['[Content_Types].xml', kopf + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      blaetter.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'],
    ['_rels/.rels', kopf + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', kopf + `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>` + blaetter.map((b, i) => `<sheet name="${esc(b.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', kopf + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + blaetter.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${blaetter.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', kopf + `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14492F"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/><xf fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/></cellXfs></styleSheet>`],
    ...blaetter.map((b, i) => [`xl/worksheets/sheet${i + 1}.xml`, blatt(b)]),
  ]);
}

function excelLaden(d) {
  const P = { 1: 100, 2: 2, 3: 3, 4: 4, 5: 5, 6: 60 }, v = d.veranstaltung, kn = v.art === 'knobeln', l = d.teilnehmer;
  const felder = kn ? Array.from({ length: d.runden.anzahl }, (_, i) => ({ id: 'r' + (i + 1), name: 'G' + (Math.floor(i / l.length) + 1) + ' Runde ' + (i % l.length + 1) })) : d.felder, letzte = spalte(Math.max(2, felder.length + 1));
  const wert = (w) => (kn && typeof w === 'string' ? [...w].reduce((s, z) => s + P[z], 0) : w);
  const blob = xlsx([
    { name: 'Ranking', breiten: [10, 36, 12], zeilen: [['Platz', 'Name', 'Gesamt'], ...l.map((t) => [t.platz, t.name, t.gesamt])] },
    { name: 'Knobelliste', quer: true, breiten: [6, 28, ...felder.map(() => (kn ? 10 : 14)), 11], zeilen: [['Nr.', 'Name', ...felder.map((f) => f.name), 'Gesamt'],
      ...[...l].sort((a, b) => a.nr - b.nr).map((t, i) => [t.nr, t.name, ...felder.map((f) => wert(t.werte[f.id])), { f: `SUM(C${i + 2}:${letzte}${i + 2})`, v: t.gesamt }])] },
  ]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `Knobeln_${v.datum}_${v.name}`.replace(/[^\p{L}\p{N}._ -]/gu, '').replace(/ /g, '_') + '.xlsx';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
