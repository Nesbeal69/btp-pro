import assert from 'node:assert/strict';
import test from 'node:test';
import { SEARCH_LIMIT, searchEntries } from './globalSearch.js';

const entries = [
  { id: 'a', label: 'Fuite salle de bain', detail: 'Bât. B - 31' },
  { id: 'b', label: 'Bénali Karim', detail: 'Chef d’équipe' },
  { id: 'c', label: 'Karim Salle', detail: '' },
];

test('recherche : sans accents ni majuscules, tous les mots, début de libellé d’abord', () => {
  assert.deepEqual(searchEntries(entries, 'BENALI').map(entry => entry.id), ['b']);
  assert.deepEqual(searchEntries(entries, 'karim').map(entry => entry.id), ['c', 'b']);
  assert.deepEqual(searchEntries(entries, 'fuite bat. b').map(entry => entry.id), ['a']);
});

test('recherche : rien sous deux lettres, nombre de résultats limité', () => {
  assert.deepEqual(searchEntries(entries, ' k '), []);
  assert.equal(searchEntries(Array.from({ length: 30 }, (_, id) => ({ id, label: 'Lot' })), 'lot').length, SEARCH_LIMIT);
});
