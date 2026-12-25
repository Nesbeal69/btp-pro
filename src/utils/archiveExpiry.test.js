import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { daysLeft, deletionDate, firstDeletion, isDeletionSoon, RETENTION_DAYS, START } from './archiveExpiry.js';

test('30 jours après l’archivage, comptés depuis la mise en service pour les anciennes archives', () => {
  assert.equal(deletionDate('2027-03-01T10:00:00.000Z').toISOString(), '2027-03-31T10:00:00.000Z');
  assert.equal(deletionDate('2026-01-01T10:00:00.000Z').toISOString(), '2027-01-24T00:00:00.000Z');
  assert.equal(deletionDate({ toMillis: () => START }).toISOString(), '2027-01-24T00:00:00.000Z');
  for (const value of [null, undefined, '', 'inconnue']) assert.equal(deletionDate(value), null);
  assert.equal(firstDeletion([{}, { archivedAt: '2027-03-05T00:00:00.000Z' }, { archivedAt: '2027-03-01T00:00:00.000Z' }]).toISOString(), '2027-03-31T00:00:00.000Z');
});

test('compteur : jours restants, rouge pour les 10 derniers', () => {
  const date = deletionDate('2027-03-01T10:00:00.000Z');
  const at = value => daysLeft(date, Date.parse(value));
  assert.deepEqual([at('2027-03-01T10:00:00.000Z'), at('2027-03-20T10:00:00.000Z'), at('2027-03-21T10:00:00.000Z'), at('2027-03-31T09:00:00.000Z'), at('2027-04-01T00:00:00.000Z')], [30, 11, 10, 1, 0]);
  assert.deepEqual([30, 11, 10, 0].map(isDeletionSoon), [false, false, true, true]);
});

test('mêmes valeurs que la fonction serveur', () => {
  const server = readFileSync(new URL('../../functions/archivePurge.js', import.meta.url), 'utf8');
  assert.equal(Number(server.match(/RETENTION_DAYS = (\d+)/)[1]), RETENTION_DAYS);
  assert.equal(Date.parse(server.match(/START = Date\.parse\("([^"]+)"\)/)[1]), START);
});
