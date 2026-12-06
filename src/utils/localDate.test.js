import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatUtcDateString,
  getTodayDateString,
  parseDateOnly,
} from './localDate.js';

test('gets the business date in the Paris timezone on either side of UTC midnight', () => {
  assert.equal(getTodayDateString(new Date('2026-03-01T22:30:00.000Z')), '2026-03-01');
  assert.equal(getTodayDateString(new Date('2026-03-01T23:30:00.000Z')), '2026-03-02');
});

test('parses and formats date-only values without the runtime timezone shifting the day', () => {
  const date = parseDateOnly('2026-03-02');
  assert.equal(date.toISOString(), '2026-03-02T00:00:00.000Z');
  assert.equal(formatUtcDateString(date), '2026-03-02');
  assert.equal(Number.isNaN(parseDateOnly('not-a-date').getTime()), true);
});
