import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { createServer } from 'vite';

let server;
let readSpreadsheetFile;
let readSpreadsheetSheets;
let rowsToDrafts;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ readSpreadsheetFile, readSpreadsheetSheets, rowsToDrafts } = await server.ssrLoadModule('/src/modules/rehab/csv.ts'));
});

after(async () => {
  await server?.close();
});

for (const bookType of ['xlsx', 'xls']) {
  test(`lit la première feuille ${bookType} et prépare l’aperçu avec validation`, async () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Bâtiment', 'Étage', 'Numéro', 'Typologie', 'Locataire', 'Téléphone', 'Consignes'],
      ['A', 2, '021', 'T3', 'Martin', 612345678, 'Sonner'],
      ['', 2, '022', '', '', '', ''],
    ]);
    sheet.F2.z = '0000000000';
    XLSX.utils.book_append_sheet(workbook, sheet, 'Logements');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Autre feuille']]), 'Autre');
    const bytes = XLSX.write(workbook, { type: 'array', bookType: bookType === 'xls' ? 'biff8' : 'xlsx' });
    const file = new File([bytes], `logements.${bookType}`);
    const { preview } = rowsToDrafts(await readSpreadsheetFile(file));

    assert.equal(preview.length, 2);
    assert.deepEqual(preview[0].draft, {
      batiment: 'A', cage: '', etage: '2', numero: '021', typologie: 'T3',
      locataire: 'Martin', telephone: '0612345678', consignes: 'Sonner',
    });
    assert.deepEqual(preview[0].erreurs, []);
    assert.deepEqual(preview[1].erreurs, ['Bâtiment manquant']);
  });
}

test('préserve l’import CSV et son aperçu', async () => {
  const file = new File(['Bâtiment;Numéro;Locataire\nB;101;Dupont'], 'logements.csv');
  const { preview } = rowsToDrafts(await readSpreadsheetFile(file));
  assert.equal(preview[0].draft.numero, '101');
  assert.equal(preview[0].draft.locataire, 'Dupont');
  assert.deepEqual(preview[0].erreurs, []);
});

test('extrait les logements de blocs synoptiques CSV sans importer les totaux', async () => {
  const file = new File([
    'LOGEMENTS BAT 70;;;LOGEMENTS BAT 69;;\n' +
    'ETAGE;LGT A GAUCHE;LGT AU CENTRE;LGT A DROITE;LGT A GAUCHE;ETAGE\n' +
    'R+2;290 T5 MOUSSA RV LE 17/09/26;275 T3 RESTRUCTURATION => 275;Lgt n° 272 T4 RESTRUCTURATION;-;R+2\n' +
    'RDC;;-;300 T3 DUPONT;;;RDC\n' +
    '9 LOGEMENTS;999 T3 NE PAS IMPORTER;;;;\n' +
    'MISE EN EAU RADIATEURS;998 T3 NE PAS IMPORTER;;;;\n' +
    'LOGEMENTS BAT 61;;;;;\n' +
    'ETAGE;LGT A GAUCHE;LGT A DROITE;;;\n' +
    'R+1;LGT 217 T4 RESTRUCTURATION;occupant sans numéro;;;;\n',
  ], 'synoptique.csv');
  const { preview, format } = rowsToDrafts(await readSpreadsheetFile(file));
  assert.equal(format, 'synoptique');
  assert.equal(preview.length, 6);
  assert.deepEqual(preview[0].draft, { batiment: '70', cage: 'Gauche', etage: 'R+2', numero: '290', typologie: 'T5', locataire: 'MOUSSA', telephone: '', consignes: 'RV LE 17/09/26' });
  assert.deepEqual(preview[1].draft, { batiment: '70', cage: 'Centre', etage: 'R+2', numero: '275', typologie: 'T3', locataire: '', telephone: '', consignes: 'RESTRUCTURATION => 275' });
  assert.equal(preview[2].draft.numero, '272');
  assert.equal(preview[2].draft.batiment, '69');
  assert.equal(preview[3].ligne, 4);
  assert.equal(preview[4].draft.batiment, '61');
  assert.equal(preview[5].texteSource, 'occupant sans numéro');
  assert.deepEqual(preview[5].erreurs, ['Numéro manquant']);
});

test('lit chaque feuille Excel et conserve les lignes et colonnes des cellules fusionnées', async () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    [],
    ['LOGEMENTS BAT 70', '', '', 'LOGEMENTS BAT 69'],
    ['ETAGE', 'LGT A GAUCHE', 'LGT A DROITE', 'LGT A GAUCHE', 'LGT A DROITE', 'ETAGE'],
    ['R+1', '290 T5 MOUSSA RV LE 17/09/26', '-', '275 T3 RESTRUCTURATION => 275', '', 'R+1'],
  ]);
  sheet['!merges'] = [{ s: { r: 1, c: 0 }, e: { r: 1, c: 2 } }, { s: { r: 1, c: 3 }, e: { r: 1, c: 4 } }];
  XLSX.utils.book_append_sheet(workbook, sheet, 'Bâtiments 70 et 69');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Bâtiment', 'Numéro'], ['68', '100']]), 'Autre');
  const file = new File([XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })], 'synoptique.xlsx');
  const sheets = await readSpreadsheetSheets(file);
  assert.equal(sheets.length, 2);
  const { preview, format } = rowsToDrafts(sheets[0].rows);
  assert.equal(format, 'synoptique');
  assert.deepEqual(preview.map((row) => [row.ligne, row.colonne, row.draft.batiment, row.draft.numero]), [[4, 2, '70', '290'], [4, 4, '69', '275']]);
  assert.equal(rowsToDrafts(sheets[1].rows).preview[0].draft.batiment, '68');
});
