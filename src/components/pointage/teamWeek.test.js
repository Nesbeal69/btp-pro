import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeWeek } from './pointageModel.js';
import { filterTotals, matchesFilter, missedDays, olderPendingWeeks, sentDays, splitByEntry } from './teamWeek.js';

const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
const today = '2026-12-23';
const day = (date, extra = {}) => ({ firestoreId: date, date, status: 'Présent', hours: 8, state: 'submitted', ...extra });
const row = (key, records) => ({ worker: { key, name: key }, summary: summarizeWeek(records, week, today) });
const change = { status: 'Présent', hours: 9, reason: 'retard' };
const rows = [
  row('karim', [day(week[0], { state: 'validated' }), day(week[1]), day(week[2])]),
  row('hugo', []),
  row('nora', [day(week[0], { state: 'validated', changeRequest: change }), day(week[1], { changeRequest: change }), day(week[2], { status: 'Congés', hours: 0 })]),
];
const ids = days => days.map(item => item.id);

test('journées à valider en groupe : envoyées, jamais celles avec une correction demandée', () => {
  assert.deepEqual(ids(sentDays(rows)), ['karim|2026-12-22', 'karim|2026-12-23', 'nora|2026-12-23']);
});

test('oublis : jours travaillés passés sans saisie, ni aujourd’hui, ni à venir, ni le week-end', () => {
  assert.deepEqual(ids(missedDays(rows)), ['hugo|2026-12-21', 'hugo|2026-12-22']);
});

test('absence groupée : une journée déjà saisie n’est jamais proposée à l’écriture', () => {
  const { free, taken } = splitByEntry(rows, ['2026-12-23', '2026-12-24']);
  assert.deepEqual(ids(free), ['karim|2026-12-24', 'hugo|2026-12-23', 'hugo|2026-12-24', 'nora|2026-12-24']);
  assert.deepEqual(ids(taken), ['karim|2026-12-23', 'nora|2026-12-23']);
  assert.ok(free.every(item => item.record === null));
  assert.deepEqual(splitByEntry(rows, []), { free: [], taken: [] });
});

test('filtres et compteurs', () => {
  assert.deepEqual(filterTotals(rows), { all: 3, toReview: 4, changes: 2, missing: 2, absences: 1, rejected: 0 });
  const matching = filter => rows.filter(item => matchesFilter(filter, item.summary.counts)).map(item => item.worker.key);
  assert.deepEqual(matching('all'), ['karim', 'hugo', 'nora']);
  assert.deepEqual(matching('missing'), ['hugo']);
  assert.deepEqual(matching('absences'), ['nora']);
  assert.deepEqual(matching('rejected'), []);
});

test('journées anciennes : regroupées par semaine, hors 7 derniers jours et journées traitées', () => {
  const records = [
    day('2026-12-22'), day('2026-12-10'), day('2026-12-11'), day('2026-12-01'), day('2025-12-30'),
    day('2026-12-09', { state: 'validated' }), day('2026-12-08', { state: 'validated', changeRequest: change }),
  ];
  assert.deepEqual(olderPendingWeeks(records, today), [
    { year: 2026, week: 50, count: 3 }, { year: 2026, week: 49, count: 1 }, { year: 2026, week: 1, count: 1 },
  ]);
  assert.deepEqual(olderPendingWeeks([], today), []);
});
