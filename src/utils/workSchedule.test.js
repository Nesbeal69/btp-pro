import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as client from './workSchedule.js';
import { translations } from '../i18n/translations.js';

const require = createRequire(import.meta.url);
const server = require('../../functions/workSchedule.js');

const {
  DAY_KEYS,
  DEFAULT_WORK_SCHEDULE,
  PLAN_SLOT_TYPES,
  defaultDayHours,
  fallbackPlanTimeLabel,
  isPlanSlotAvailable,
  isWithinWorkingHours,
  isWorkingDate,
  normalizeWorkSchedule,
  planSlotLabel,
  restModeAllowsDelivery,
  retimePlanTasks,
  suggestedEndTime,
  weeklyTargetHours,
  workScheduleDraft,
  workScheduleErrors,
  workScheduleFromDraft,
  workedHoursForDate,
  workingDayGroups,
} = client;

const MONDAY = '2026-12-14';
const FRIDAY = '2026-12-18';
const SATURDAY = '2026-12-19';
const day = (start, end) => ({ start, end });
// Horaire de 35 h : 07:30–16:00 avec 1 h de pause du lundi au jeudi (7,5 h), vendredi 07:30–12:30 (5 h).
const schedule35 = {
  days: {
    mon: day('07:30', '16:00'), tue: day('07:30', '16:00'), wed: day('07:30', '16:00'),
    thu: day('07:30', '16:00'), fri: day('07:30', '12:30'), sat: null, sun: null,
  },
  lunchStart: '12:00',
  breakMinutes: 60,
  quietHours: 'workingHours',
};

test('the default schedule reproduces the historical hours exactly', () => {
  assert.equal(weeklyTargetHours(null), 37);
  assert.equal(workedHoursForDate(null, MONDAY), 8);
  assert.equal(workedHoursForDate(null, FRIDAY), 5);
  assert.equal(workedHoursForDate(null, SATURDAY), 0);
  assert.equal(planSlotLabel(null, MONDAY, PLAN_SLOT_TYPES.MORNING), '08h00 - 12h00');
  assert.equal(planSlotLabel(null, MONDAY, PLAN_SLOT_TYPES.AFTERNOON), '13h00 - 17h00');
  assert.equal(planSlotLabel(null, MONDAY, PLAN_SLOT_TYPES.FULL_DAY), '08h00 - 17h00');
  assert.equal(suggestedEndTime(null, '08:00', 8), '17:00');
  assert.equal(suggestedEndTime(null, '08:00', 5), '13:00');
  assert.equal(suggestedEndTime(null, '13:00', 4), '17:00');
});

test('Friday full day follows the Friday end time and Friday has no afternoon', () => {
  assert.equal(planSlotLabel(null, FRIDAY, PLAN_SLOT_TYPES.FULL_DAY), '08h00 - 13h00');
  assert.equal(fallbackPlanTimeLabel(null, FRIDAY), '08h00 - 13h00');
  assert.equal(planSlotLabel(null, FRIDAY, PLAN_SLOT_TYPES.MORNING), '08h00 - 12h00');
  assert.equal(planSlotLabel(null, FRIDAY, PLAN_SLOT_TYPES.AFTERNOON), '');
  assert.equal(isPlanSlotAvailable(null, FRIDAY, PLAN_SLOT_TYPES.AFTERNOON), false);
  assert.equal(isPlanSlotAvailable(null, FRIDAY, PLAN_SLOT_TYPES.CUSTOM), true);
  assert.equal(planSlotLabel(null, FRIDAY, PLAN_SLOT_TYPES.CUSTOM), null);
});

test('non-working days are planned and suggested from the first working day', () => {
  assert.equal(isWorkingDate(null, SATURDAY), false);
  assert.equal(planSlotLabel(null, SATURDAY, PLAN_SLOT_TYPES.FULL_DAY), '08h00 - 17h00');
  assert.equal(defaultDayHours(null, SATURDAY), 8);
});

test('changing a plan date retimes computed slots and keeps hand-written ones', () => {
  const tasks = [
    { slotType: PLAN_SLOT_TYPES.FULL_DAY, timeLabel: '08h00 - 17h00', title: 'a' },
    { slotType: PLAN_SLOT_TYPES.MORNING, timeLabel: '08h00 - 12h00', title: 'b' },
    { slotType: PLAN_SLOT_TYPES.FULL_DAY, timeLabel: '07h00 - 18h00', title: 'c' },
    { slotType: PLAN_SLOT_TYPES.AFTERNOON, timeLabel: '13h00 - 17h00', title: 'd' },
    { slotType: PLAN_SLOT_TYPES.CUSTOM, timeLabel: '06h00 - 09h00', title: 'e' },
  ];
  const friday = retimePlanTasks(tasks, null, MONDAY, FRIDAY);
  assert.deepEqual(friday.map(task => task.timeLabel), [
    '08h00 - 13h00', '08h00 - 12h00', '07h00 - 18h00', '13h00 - 17h00', '06h00 - 09h00',
  ]);
  assert.deepEqual(retimePlanTasks(friday, null, FRIDAY, MONDAY).map(task => task.timeLabel),
    ['08h00 - 17h00', '08h00 - 12h00', '07h00 - 18h00', '13h00 - 17h00', '06h00 - 09h00']);
});

test('a custom 35 h schedule drives every derived value', () => {
  assert.equal(weeklyTargetHours(schedule35), 35);
  assert.equal(workedHoursForDate(schedule35, MONDAY), 7.5);
  assert.equal(workedHoursForDate(schedule35, FRIDAY), 5);
  assert.equal(planSlotLabel(schedule35, MONDAY, PLAN_SLOT_TYPES.MORNING), '07h30 - 12h00');
  assert.equal(planSlotLabel(schedule35, MONDAY, PLAN_SLOT_TYPES.AFTERNOON), '13h00 - 16h00');
  assert.equal(planSlotLabel(schedule35, FRIDAY, PLAN_SLOT_TYPES.FULL_DAY), '07h30 - 12h30');
  assert.equal(planSlotLabel(schedule35, FRIDAY, PLAN_SLOT_TYPES.AFTERNOON), '');
  assert.equal(suggestedEndTime(schedule35, '07:30', 7.5), '16:00');
  assert.deepEqual(workingDayGroups(schedule35), [
    { from: 'mon', to: 'thu', start: '07:30', end: '16:00' },
    { from: 'fri', to: 'fri', start: '07:30', end: '12:30' },
  ]);
  const sixDays = { ...schedule35, days: { ...schedule35.days, sat: day('08:00', '12:00') }, breakMinutes: 30 };
  assert.equal(weeklyTargetHours(sixDays), 4 * 8 + 5 + 4);
});

test('rest mode follows the schedule in Paris time, bounds included, across daylight saving', () => {
  const at = iso => new Date(iso);
  assert.equal(isWithinWorkingHours(at('2026-12-14T06:59:00Z'), null), false); // lundi 07:59
  assert.equal(isWithinWorkingHours(at('2026-12-14T07:00:00Z'), null), true); // lundi 08:00
  assert.equal(isWithinWorkingHours(at('2026-12-14T16:00:00Z'), null), true); // lundi 17:00
  assert.equal(isWithinWorkingHours(at('2026-12-14T16:01:00Z'), null), false); // lundi 17:01
  assert.equal(isWithinWorkingHours(at('2026-12-18T12:00:00Z'), null), true); // vendredi 13:00
  assert.equal(isWithinWorkingHours(at('2026-12-18T12:01:00Z'), null), false); // vendredi 13:01
  assert.equal(isWithinWorkingHours(at('2026-12-19T10:00:00Z'), null), false); // samedi
  assert.equal(isWithinWorkingHours(at('2026-03-30T05:59:00Z'), null), false); // lundi 07:59, heure d'été
  assert.equal(isWithinWorkingHours(at('2026-03-30T06:00:00Z'), null), true); // lundi 08:00, heure d'été
  assert.equal(isWithinWorkingHours(at('2026-12-14T06:30:00Z'), schedule35), true); // lundi 07:30
});

test('rest mode applies only when the user enables it and the chantier keeps it', () => {
  const night = new Date('2026-12-19T22:00:00Z');
  assert.equal(restModeAllowsDelivery({ restModeEnabled: true, schedule: null, instant: night }), false);
  assert.equal(restModeAllowsDelivery({ restModeEnabled: undefined, schedule: null, instant: night }), false);
  assert.equal(restModeAllowsDelivery({ restModeEnabled: false, schedule: null, instant: night }), true);
  assert.equal(restModeAllowsDelivery({
    restModeEnabled: true, schedule: { ...schedule35, quietHours: 'off' }, instant: night,
  }), true);
});

test('invalid schedules are rejected like the Firestore rules and fall back to the default', () => {
  const invalid = [
    { ...schedule35, days: { ...schedule35.days, mon: day('17:00', '08:00') } },
    { ...schedule35, days: { ...schedule35.days, mon: day('8:00', '17:00') } },
    { ...schedule35, days: { ...schedule35.days, mon: day('08:00', '24:00') } },
    { ...schedule35, days: Object.fromEntries(DAY_KEYS.map(key => [key, null])) },
    { ...schedule35, days: { ...schedule35.days, holiday: null } },
    { ...schedule35, breakMinutes: 121 },
    { ...schedule35, breakMinutes: 30.5 },
    { ...schedule35, lunchStart: '12h00' },
    { ...schedule35, quietHours: 'never' },
    { ...schedule35, timeZone: 'Europe/Paris' },
    null,
    'lundi-vendredi',
  ];
  invalid.forEach(value => {
    assert.notDeepEqual(workScheduleErrors(value), []);
    assert.equal(normalizeWorkSchedule(value), DEFAULT_WORK_SCHEDULE);
  });
  assert.deepEqual(workScheduleErrors(schedule35), []);
  assert.deepEqual(workScheduleErrors(DEFAULT_WORK_SCHEDULE), []);
});

test('the admin form round-trips a schedule and keeps the hours of an unticked day', () => {
  assert.deepEqual(workScheduleFromDraft(workScheduleDraft(schedule35)), schedule35);
  assert.deepEqual(workScheduleFromDraft(workScheduleDraft(null)), DEFAULT_WORK_SCHEDULE);
  const draft = workScheduleDraft(null);
  assert.deepEqual(draft.days.sat, { worked: false, start: '08:00', end: '17:00' });
  draft.days.fri.worked = false;
  draft.breakMinutes = '45';
  draft.quietHoursOff = true;
  const saved = workScheduleFromDraft(draft);
  assert.equal(saved.days.fri, null);
  assert.equal(saved.breakMinutes, 45);
  assert.equal(saved.quietHours, 'off');
  assert.ok(Number.isNaN(workScheduleFromDraft({ ...draft, breakMinutes: '' }).breakMinutes));
  assert.deepEqual(workScheduleErrors(workScheduleFromDraft({ ...draft, breakMinutes: '' })), ['breakMinutes']);
});

test('the Cloud Functions copy behaves exactly like the client module', () => {
  assert.deepEqual(Object.keys(server).sort(), Object.keys(client).sort());
  const schedules = [null, DEFAULT_WORK_SCHEDULE, schedule35, { ...schedule35, quietHours: 'off', breakMinutes: 0 }, { bad: true }];
  const dates = ['2026-12-14', '2026-12-15', '2026-12-18', '2026-12-19', '2026-12-20', 'not-a-date'];
  const instants = [];
  for (let hour = 0; hour < 24 * 7; hour += 1) {
    instants.push(new Date(Date.UTC(2026, 11, 14, hour, 0)), new Date(Date.UTC(2026, 2, 30, hour, 1)));
  }
  for (const schedule of schedules) {
    assert.equal(server.weeklyTargetHours(schedule), client.weeklyTargetHours(schedule));
    assert.deepEqual(server.workingDayGroups(schedule), client.workingDayGroups(schedule));
    assert.deepEqual(server.workScheduleErrors(schedule), client.workScheduleErrors(schedule));
    for (const date of dates) {
      assert.deepEqual(server.planSlotTimes(schedule, date), client.planSlotTimes(schedule, date));
      assert.equal(server.workedHoursForDate(schedule, date), client.workedHoursForDate(schedule, date));
    }
    for (const instant of instants) {
      assert.equal(server.isWithinWorkingHours(instant, schedule), client.isWithinWorkingHours(instant, schedule));
      assert.equal(
        server.restModeAllowsDelivery({ restModeEnabled: true, schedule, instant }),
        client.restModeAllowsDelivery({ restModeEnabled: true, schedule, instant }),
      );
    }
  }
});

test('work schedule texts exist in French, English, Portuguese and Romanian', () => {
  const flatten = (value, prefix = '') => Object.entries(value).flatMap(([key, child]) => (
    child && typeof child === 'object' ? flatten(child, `${prefix}${key}.`) : [`${prefix}${key}`]
  ));
  const reference = flatten(translations.fr.workSchedule).sort();
  for (const language of ['en', 'pt', 'ro']) {
    assert.deepEqual(flatten(translations[language].workSchedule).sort(), reference, language);
    for (const key of ['slotUnavailable', 'slotUnavailableHelp', 'customSlot']) {
      assert.equal(typeof translations[language].planning[key], 'string', `${language}.planning.${key}`);
    }
  }
  DAY_KEYS.forEach(key => {
    assert.ok(reference.includes(`days.${key}`));
    assert.ok(reference.includes(`dayShort.${key}`));
  });
});
