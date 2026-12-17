import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDays,
  isoWeekDates,
  isoWeekOf,
  isoWeekStart,
  isoWeeksInYear,
  isoWeekday,
  sameIsoWeek,
  shiftIsoWeek,
} from './isoWeek.js';

test('2026 compte 53 semaines ISO et la semaine 53 déborde sur janvier 2027', () => {
  assert.equal(isoWeeksInYear(2026), 53);
  assert.equal(isoWeeksInYear(2027), 52);
  assert.deepEqual(isoWeekOf('2026-12-28'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeekOf('2027-01-01'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeekOf('2027-01-03'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeekOf('2027-01-04'), { year: 2027, week: 1 });
  assert.deepEqual(isoWeekDates(2026, 53), [
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
});

test('les derniers jours de décembre peuvent appartenir à la semaine 1 suivante', () => {
  assert.deepEqual(isoWeekOf('2025-12-29'), { year: 2026, week: 1 });
  assert.deepEqual(isoWeekOf('2025-12-31'), { year: 2026, week: 1 });
  assert.equal(isoWeekStart(2026, 1), '2025-12-29');
  assert.ok(sameIsoWeek('2025-12-31', { year: 2026, week: 1 }));
  assert.ok(!sameIsoWeek('2025-12-31', { year: 2025, week: 1 }));
});

test('la navigation par semaine passe par la semaine 53 dans les deux sens', () => {
  assert.deepEqual(shiftIsoWeek({ year: 2026, week: 52 }, 1), { year: 2026, week: 53 });
  assert.deepEqual(shiftIsoWeek({ year: 2026, week: 53 }, 1), { year: 2027, week: 1 });
  assert.deepEqual(shiftIsoWeek({ year: 2027, week: 1 }, -1), { year: 2026, week: 53 });
  assert.deepEqual(shiftIsoWeek({ year: 2025, week: 52 }, 1), { year: 2026, week: 1 });
  assert.deepEqual(shiftIsoWeek({ year: 2026, week: 1 }, -1), { year: 2025, week: 52 });
});

test('jours ISO et ajout de jours', () => {
  assert.equal(isoWeekday('2026-12-17'), 4);
  assert.equal(isoWeekday('2026-12-20'), 7);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(isoWeekOf('pas-une-date'), null);
});
