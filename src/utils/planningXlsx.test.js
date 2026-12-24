import assert from 'node:assert/strict';
import test from 'node:test';
import { planRow } from './dispatchRows.js';
import { planningSheets } from './planningXlsx.js';
import { buildXlsx, excelDateSerial } from './xlsxWriter.js';

test('export : une ligne par tâche, autant de cellules que de colonnes, classeur valide', () => {
  const rows = [planRow({ firestoreId: 'p', date: '2026-12-15', targetName: 'Alice', tasksList: [{ slotType: 'Matin', title: 'LGT 12 - Radiateur', description: 'Détail' }, { title: 'Nettoyage' }], files: [{ name: 'a.pdf' }] })];
  const columns = Array.from({ length: 9 }, (_, index) => `C${index}`);
  const [sheet] = planningSheets(rows, { title: 'Planning', subtitle: 'S51', columns, slotLabel: slot => slot || '' });
  const lines = sheet.rows.slice(4);
  assert.equal(lines.length, 2);
  for (const line of lines) assert.equal(line.length, columns.length);
  assert.equal(lines[0][0].v, excelDateSerial('2026-12-15'));
  assert.deepEqual(lines[0].slice(6).map(cell => cell.v), ['LGT 12', 'Radiateur\nDétail', 'a.pdf']);
  assert.ok(buildXlsx([sheet]).length > 500);
});
