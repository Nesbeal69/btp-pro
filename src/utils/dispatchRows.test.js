import assert from 'node:assert/strict';
import test from 'node:test';
import { planRow, rowCounts, searchRows, splitTaskTitle } from './dispatchRows.js';

test('titre : lieu et travail séparés seulement si le lieu est reconnaissable', () => {
  assert.deepEqual(splitTaskTitle('Zone 15, lieu 361 - Pose des nourrices'), { place: 'Zone 15, lieu 361', work: 'Pose des nourrices' });
  assert.deepEqual(splitTaskTitle('LGT 12 : pose  radiateur'), { place: 'LGT 12', work: 'pose radiateur' });
  assert.deepEqual(splitTaskTitle('Logement 14'), { place: 'Logement 14', work: '' });
  assert.deepEqual(splitTaskTitle('Raccordement chauffe-eau'), { place: '', work: 'Raccordement chauffe-eau' });
  assert.deepEqual(splitTaskTitle('Livraison - cuivre'), { place: '', work: 'Livraison - cuivre' });
  assert.deepEqual(splitTaskTitle(undefined), { place: '', work: '' });
});

const plan = {
  firestoreId: 'p', projectCode: 'CHT-1', date: '2026-12-15', teamId: 'a', assignedUserNames: ['Alice Test', 'Bruno Test'],
  tasksList: [{ slotType: 'Matin', timeLabel: '08:00', title: 'LGT 12 - Radiateur', description: 'Attention au plancher', category: 'Étanchéité' }, { title: 'Nettoyage' }],
  files: [{ name: 'plan.pdf' }],
};

test('ligne : garde son chantier et la feuille d’origine ; ancienne feuille sans liste de tâches lue aussi', () => {
  const row = planRow(plan);
  assert.equal(row.kind, 'plan');
  assert.equal(row.projectCode, 'CHT-1');
  assert.equal(row.source, plan);
  assert.equal(row.people, 'Alice Test, Bruno Test');
  assert.deepEqual(row.tasks.map(task => task.place), ['LGT 12', '']);
  const legacy = planRow({ firestoreId: 'l', date: '2026-12-15', title: 'Pose', targetName: 'Chloé' }, { fallbackTime: () => '08h-16h' });
  assert.equal(legacy.tasks[0].time, '08h-16h');
  assert.deepEqual(legacy.files, []);
});

test('recherche sans accent, sur personnes, équipe, lot, consigne et PDF ; compteurs', () => {
  const rows = [planRow(plan), planRow({ firestoreId: 'q', date: '2026-12-16', title: 'Peinture', targetName: 'Chloé' })];
  const names = new Map([['a', 'Équipe Nord']]);
  for (const query of ['bruno', 'etanch', 'plancher radiateur', 'plan.pdf', 'nord']) {
    assert.deepEqual(searchRows(rows, query, names).map(row => row.key), ['p'], query);
  }
  assert.equal(searchRows(rows, ' ').length, 2);
  assert.equal(searchRows(rows, 'introuvable').length, 0);
  assert.deepEqual(rowCounts(rows), { sheets: 2, tasks: 3, days: 2, files: 1 });
});
