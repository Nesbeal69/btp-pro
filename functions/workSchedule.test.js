const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_WORK_SCHEDULE, isWithinWorkingHours, normalizeWorkSchedule, planSlotLabel,
  restModeAllowsDelivery, weeklyTargetHours, workedHoursForDate,
} = require('./workSchedule');

const custom = {
  days: {
    mon: { start: '07:30', end: '16:30' }, tue: { start: '07:30', end: '16:30' },
    wed: { start: '07:30', end: '16:30' }, thu: { start: '07:30', end: '16:30' },
    fri: { start: '07:30', end: '15:30' }, sat: null, sun: null,
  },
  lunchStart: '12:00', breakMinutes: 60, quietHours: 'workingHours',
};

test('default schedule keeps the historical hours', () => {
  assert.equal(weeklyTargetHours(null), 37);
  assert.equal(workedHoursForDate(null, '2026-12-14'), 8);
  assert.equal(workedHoursForDate(null, '2026-12-18'), 5);
  assert.equal(planSlotLabel(null, '2026-12-18', 'Journée complète'), '08h00 - 13h00');
  assert.equal(planSlotLabel(null, '2026-12-18', 'Après-midi'), '');
});

test('rest mode follows the chantier schedule in Paris time, bounds included', () => {
  // Lundi 14/12/2026 (UTC+1)
  assert.equal(isWithinWorkingHours(new Date('2026-12-14T06:59:00Z'), null), false);
  assert.equal(isWithinWorkingHours(new Date('2026-12-14T07:00:00Z'), null), true);
  assert.equal(isWithinWorkingHours(new Date('2026-12-14T16:00:00Z'), null), true);
  assert.equal(isWithinWorkingHours(new Date('2026-12-14T16:01:00Z'), null), false);
  // Vendredi 18/12/2026 : fin à 13:00
  assert.equal(isWithinWorkingHours(new Date('2026-12-18T12:00:00Z'), null), true);
  assert.equal(isWithinWorkingHours(new Date('2026-12-18T12:01:00Z'), null), false);
  // Samedi, puis lundi après le passage à l'heure d'été (UTC+2)
  assert.equal(isWithinWorkingHours(new Date('2026-12-19T10:00:00Z'), null), false);
  assert.equal(isWithinWorkingHours(new Date('2026-03-30T05:59:00Z'), null), false);
  assert.equal(isWithinWorkingHours(new Date('2026-03-30T06:00:00Z'), null), true);
  // Horaire du chantier : vendredi jusqu'à 15:30
  assert.equal(isWithinWorkingHours(new Date('2026-12-18T14:30:00Z'), custom), true);
  assert.equal(isWithinWorkingHours(new Date('2026-12-14T06:30:00Z'), custom), true);
});

test('rest mode can be switched off for a chantier, and invalid schedules fall back to the default', () => {
  const night = new Date('2026-12-19T22:00:00Z');
  assert.equal(restModeAllowsDelivery({ restModeEnabled: true, schedule: null, instant: night }), false);
  assert.equal(restModeAllowsDelivery({ restModeEnabled: false, schedule: null, instant: night }), true);
  assert.equal(restModeAllowsDelivery({ restModeEnabled: undefined, schedule: null, instant: night }), false);
  assert.equal(restModeAllowsDelivery({
    restModeEnabled: true, schedule: { ...custom, quietHours: 'off' }, instant: night,
  }), true);
  assert.equal(normalizeWorkSchedule({ ...custom, extra: 1 }), DEFAULT_WORK_SCHEDULE);
  assert.equal(normalizeWorkSchedule({ ...custom, quietHours: 'never' }), DEFAULT_WORK_SCHEDULE);
});
