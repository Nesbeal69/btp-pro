import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  XLSX_STYLES, buildXlsx, columnName, crc32, excelDateSerial, sheetName, xmlEscape,
} from './xlsxWriter.js';

// Lecture d'une archive ZIP « stored » (sans compression) à partir du répertoire central.
function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  const count = view.getUint16(end + 10, true);
  let position = view.getUint32(end + 16, true);
  const files = {};
  const decoder = new TextDecoder();
  for (let index = 0; index < count; index += 1) {
    assert.equal(view.getUint32(position, true), 0x02014b50);
    const crc = view.getUint32(position + 16, true);
    const size = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const offset = view.getUint32(position + 42, true);
    const name = decoder.decode(bytes.subarray(position + 46, position + 46 + nameLength));
    assert.equal(view.getUint32(offset, true), 0x04034b50);
    assert.equal(view.getUint16(offset + 8, true), 0, 'méthode stored');
    const dataStart = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    const data = bytes.subarray(dataStart, dataStart + size);
    assert.equal(crc32(data), crc, `CRC de ${name}`);
    files[name] = decoder.decode(data);
    position += 46 + nameLength;
  }
  return files;
}

test('utilitaires : colonnes, dates Excel, noms d’onglet, échappement XML, CRC32', () => {
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(columnName), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  assert.equal(excelDateSerial('1900-03-01'), 61);
  assert.equal(excelDateSerial('2026-12-02'), 46358);
  assert.equal(sheetName('Récap: [équipe]/semaine?', 'Feuil1'), 'Récap   équipe  semaine');
  assert.equal(sheetName('x'.repeat(40), 'Feuil1').length, 31);
  assert.equal(sheetName('  ', 'Feuil1'), 'Feuil1');
  assert.equal(xmlEscape('a<b>&"c"\u0001'), 'a&lt;b&gt;&amp;&quot;c&quot;');
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('classeur : archive valide, onglets, styles, valeurs numériques et texte, filtres et volet figé', () => {
  const bytes = buildXlsx([
    {
      name: 'Récapitulatif',
      columns: [{ width: 30 }, { width: 12 }],
      freezeRows: 1,
      autoFilter: { row: 1, columns: 2, lastRow: 3 },
      rowHeights: { 0: 30 },
      rows: [
        [{ v: 'Membre', s: XLSX_STYLES.HEADER }, { v: 'Heures', s: XLSX_STYLES.HEADER }],
        [{ v: 'Équipier <Test> & co', s: XLSX_STYLES.TEXT }, { v: 7.5, s: XLSX_STYLES.HOURS }],
        [{ v: 'Autre', s: XLSX_STYLES.TEXT }, { v: '', s: XLSX_STYLES.HOURS }],
      ],
    },
    { name: 'Détail', rows: [['seul']] },
  ], new Date(2026, 11, 20, 10, 30));
  assert.equal(String.fromCharCode(bytes[0], bytes[1]), 'PK');
  const files = readZip(bytes);
  assert.deepEqual(Object.keys(files).sort(), [
    '[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml',
    'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml',
  ]);
  assert.match(files['xl/workbook.xml'], /<sheet name="Récapitulatif" sheetId="1" r:id="rId1"\/><sheet name="Détail" sheetId="2" r:id="rId2"\/>/);
  assert.match(files['xl/_rels/workbook.xml.rels'], /Id="rId3"[^>]*styles/);
  assert.match(files['[Content_Types].xml'], /\/xl\/worksheets\/sheet2\.xml/);
  assert.match(files['xl/styles.xml'], /<cellXfs count="11">/);
  const sheet = files['xl/worksheets/sheet1.xml'];
  assert.match(sheet, /<sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);
  assert.match(sheet, /<col min="1" max="1" width="30" customWidth="1"\/>/);
  assert.match(sheet, /<row r="1" ht="30" customHeight="1"><c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Membre<\/t>/);
  assert.match(sheet, /<c r="A2" s="2" t="inlineStr"><is><t xml:space="preserve">Équipier &lt;Test&gt; &amp; co<\/t><\/is><\/c><c r="B2" s="3"><v>7.5<\/v><\/c>/);
  assert.match(sheet, /<c r="B3" s="3"\/>/);
  assert.match(sheet, /<autoFilter ref="A1:B3"\/>/);
  assert.doesNotMatch(files['xl/worksheets/sheet2.xml'], /tabSelected|autoFilter|<pane/);
});
