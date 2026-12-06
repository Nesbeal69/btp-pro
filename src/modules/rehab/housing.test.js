import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let server;
let housing;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  housing = await server.ssrLoadModule('/src/modules/rehab/housing.ts');
});

after(async () => {
  await server?.close();
});

test('classe les logements selon les étapes et les interventions terminées', () => {
  const task = { id: '1', titre: 'Marché', type: 'standard', faite: false, sousEtapes: [{ id: 'a', faite: false }, { id: 'b', faite: false }] };
  assert.equal(housing.housingStatus({ taches: [] }), 'sans-tache');
  assert.equal(housing.housingStatus({ taches: [task] }), 'a-faire');
  task.sousEtapes[0].faite = true;
  assert.equal(housing.housingStatus({ taches: [task] }), 'en-cours');
  assert.equal(housing.housingProgress({ taches: [task] }), 50);
  task.sousEtapes[1].faite = true;
  assert.equal(housing.housingStatus({ taches: [task] }), 'termine');
  assert.equal(housing.housingStatus({ taches: [{ ...task, sousEtapes: [], faite: false }] }), 'a-faire');
  assert.equal(housing.housingStatus({ taches: [{ ...task, sousEtapes: [], faite: true }] }), 'termine');
});

test('ne présente pas une intervention inachevée comme terminée par arrondi', () => {
  const task = { sousEtapes: Array.from({ length: 200 }, (_, index) => ({ id: String(index), faite: index !== 199 })), faite: false };
  assert.equal(housing.taskProgress(task), 99);
  assert.equal(housing.housingStatus({ taches: [task] }), 'en-cours');
  assert.equal(housing.housingProgress({ taches: [task, ...Array(199).fill({ sousEtapes: [], faite: true })] }), 99);
});

test('repère les logements avec preuve ou quitus à signer, y compris les anciennes données', () => {
  const task = { sousEtapes: [], faite: false };
  assert.equal(housing.housingHasUnsignedQuitus({ taches: [] }), false);
  assert.equal(housing.housingHasUnsignedQuitus({ taches: [task] }), true);
  assert.equal(housing.housingHasUnsignedQuitus({ taches: [{ ...task, quitus: {} }] }), false);
  assert.equal(housing.housingHasEvidence({ taches: [task] }), false);
  assert.equal(housing.housingHasEvidence({ taches: [{ ...task, photoDataUrl: 'ancienne-photo' }] }), true);
  assert.equal(housing.housingHasEvidence({ taches: [{ ...task, quitusBrouillon: { sections: [{ photos: [{ id: 'p' }] }] } }] }), true);
  assert.equal(housing.housingHasEvidence({ taches: [{ ...task, quitus: { contenu: { photos: [], sections: [{ photos: [{ id: 'p' }] }] } } }] }), true);
});
