import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_FILES_MAX_ENCODED, PLAN_FILE_MAX_BYTES, checkPlanFiles, pdfFileName, planFileBlob, selectPlanFiles, toPdfDataUrl,
} from './planAttachments.js';

const KB = 1024;
const file = (name, size) => ({ name, size });
const names = list => list.map(item => item.name);

test('un fichier trop lourd est refusé sans bloquer les autres', () => {
  const result = selectPlanFiles([file('lourd', PLAN_FILE_MAX_BYTES + 1), file('ok', 100 * KB)]);
  assert.deepEqual(names(result.tooLarge), ['lourd']);
  assert.deepEqual(names(result.accepted), ['ok']);
  assert.deepEqual(result.overTotal, []);
});

test('un fichier à la limite passe, un second dépasse la place totale', () => {
  const result = selectPlanFiles([file('a', PLAN_FILE_MAX_BYTES), file('b', 590 * KB)]);
  assert.deepEqual(names(result.accepted), ['a']);
  assert.deepEqual(names(result.overTotal), ['b']);
});

test('les pièces déjà jointes comptent dans la place totale', () => {
  const current = [{ name: 'avant', data: 'x'.repeat(PLAN_FILES_MAX_ENCODED - 10 * KB) }];
  assert.deepEqual(names(selectPlanFiles([file('b', 50 * KB)], current).overTotal), ['b']);
  assert.deepEqual(names(selectPlanFiles([file('b', 5 * KB)], current).accepted), ['b']);
});

// ---------- P0-02 : seul un vrai PDF est joint ou ouvert ----------

const base64 = text => Buffer.from(text).toString('base64');
const PDF_BODY = base64('%PDF-1.7\ncontenu');
const PDF_DATA = `data:application/pdf;base64,${PDF_BODY}`;
const SCRIPT = base64('<script>alert(document.domain)</script>');

test('un vrai PDF est reconnu à son contenu, et son type est toujours réécrit en application/pdf', () => {
  assert.equal(toPdfDataUrl(PDF_DATA), PDF_DATA);
  for (const type of ['application/octet-stream', 'text/html', '', 'text/html;charset=utf-8']) {
    assert.equal(toPdfDataUrl(`data:${type};base64,${PDF_BODY}`), PDF_DATA, type);
  }
});

test('HTML, SVG, faux PDF, adresse ou donnée absente : refusés', () => {
  for (const data of [
    `data:text/html;base64,${SCRIPT}`, `data:application/pdf;base64,${SCRIPT}`, `data:image/svg+xml;base64,${SCRIPT}`,
    'data:text/html,%PDF-1.7<script>', 'https://exemple.test/a.pdf', '', null, undefined, 42, {},
  ]) assert.equal(toPdfDataUrl(data), null, String(data));
});

test('à l’ouverture : Blob application/pdf seulement, jamais le type enregistré', async () => {
  const blob = planFileBlob({ name: 'plan.pdf', data: `data:text/html;base64,${PDF_BODY}` });
  assert.equal(blob.type, 'application/pdf');
  assert.equal(await blob.text(), '%PDF-1.7\ncontenu');
  assert.equal(planFileBlob({ name: 'plan.pdf', data: `data:text/html;base64,${SCRIPT}` }), null);
  assert.equal(planFileBlob({ name: 'plan.pdf', data: `data:application/pdf;base64,${SCRIPT}` }), null);
  assert.equal(planFileBlob({ name: 'plan.pdf', data: `${PDF_DATA}*illisible*` }), null);
  assert.equal(planFileBlob(null), null);
});

test('le fichier téléchargé porte toujours l’extension .pdf', () => {
  assert.equal(pdfFileName('Plan R+1.PDF'), 'Plan R+1.PDF');
  assert.equal(pdfFileName('piege.html'), 'piege.html.pdf');
  assert.equal(pdfFileName(''), 'document.pdf');
  assert.equal(pdfFileName(undefined), 'document.pdf');
});

test('avant l’enregistrement : vrais PDF normalisés, autres fichiers signalés et jamais retirés en silence', () => {
  const { files, refused } = checkPlanFiles([
    { name: 'ancien.pdf', data: `data:application/octet-stream;base64,${PDF_BODY}` },
    { name: 'piege.pdf', data: `data:text/html;base64,${SCRIPT}` },
  ]);
  assert.deepEqual(files, [{ name: 'ancien.pdf', data: PDF_DATA }]);
  assert.deepEqual(names(refused), ['piege.pdf']);
  assert.deepEqual(checkPlanFiles(undefined), { files: [], refused: [] });
});
