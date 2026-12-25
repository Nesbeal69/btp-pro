import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_FILES_MAX_ENCODED, PLAN_FILE_MAX_BYTES, selectPlanFiles } from './planAttachments.js';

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
