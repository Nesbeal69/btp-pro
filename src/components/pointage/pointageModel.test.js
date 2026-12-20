import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAY_TYPES,
  STATES,
  buildAcceptChange,
  buildChangeRequest,
  buildRejectChange,
  buildRejection,
  buildValidation,
  buildWorkerSubmission,
  countPendingReviews,
  splitPendingReviews,
  defaultHoursFor,
  entryFromRecord,
  isWorkingDay,
  normalizeDayType,
  normalizePointage,
  parseHours,
  pointageState,
  suggestedEndTime,
  summarizeWeek,
  validateEntry,
  workerCanEditDate,
} from './pointageModel.js';

const NOW = '2026-12-17T10:00:00.000Z';

test('les heures décimales acceptent virgule, point et format 7h30', () => {
  assert.equal(parseHours('7,5'), 7.5);
  assert.equal(parseHours('7.5'), 7.5);
  assert.equal(parseHours('7h30'), 7.5);
  assert.equal(parseHours('8h'), 8);
  assert.equal(parseHours(' 8 '), 8);
  assert.equal(parseHours('abc'), null);
  assert.equal(parseHours('-3'), null);
  assert.equal(parseHours('7h75'), null);
});

test('une journée présente exige des heures valides au quart d’heure', () => {
  assert.equal(validateEntry({ dayType: DAY_TYPES.PRESENT, hours: '7,5' }).ok, true);
  assert.equal(validateEntry({ dayType: DAY_TYPES.PRESENT, hours: '' }).errors.hours, 'hoursInvalid');
  assert.equal(validateEntry({ dayType: DAY_TYPES.PRESENT, hours: '30' }).errors.hours, 'hoursInvalid');
  assert.equal(validateEntry({ dayType: DAY_TYPES.PRESENT, hours: '7.1' }).errors.hours, 'hoursStep');
  assert.equal(
    validateEntry({ dayType: DAY_TYPES.PRESENT, hours: '8', startTime: '17:00', endTime: '08:00' }).errors.times,
    'timesOrder'
  );
  assert.equal(
    validateEntry({ dayType: DAY_TYPES.PRESENT, hours: '8', startTime: '08:00', endTime: '' }).errors.times,
    'timesBoth'
  );
});

test('une absence n’exige pas de motif et ne compte aucune heure', () => {
  const result = validateEntry({ dayType: DAY_TYPES.ABSENCE, hours: '8', reason: '' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.value, { status: 'Absence', hours: 0, startTime: '', endTime: '', absenceReason: '' });
  assert.equal(validateEntry({ dayType: 'Maladie' }).ok, false);
});

test('les anciennes natures d’absence deviennent « Absence » et la demande héritée reste validée', () => {
  assert.equal(normalizeDayType('Maladie'), DAY_TYPES.ABSENCE);
  assert.equal(normalizeDayType('Absent'), DAY_TYPES.ABSENCE);
  assert.equal(normalizeDayType('Congés'), DAY_TYPES.LEAVE);
  const legacy = normalizePointage({
    date: '2026-12-14', status: 'DemandeModification', hours: 8, isValidated: false, absenceReason: 'Oubli 1h',
  });
  assert.equal(legacy.state, STATES.VALIDATED);
  assert.equal(legacy.dayType, DAY_TYPES.PRESENT);
  assert.equal(legacy.changeRequest.reason, 'Oubli 1h');
  assert.equal(legacy.absenceReason, '');
});

test('la fenêtre de saisie du compagnon couvre aujourd’hui et les 6 jours précédents', () => {
  assert.ok(workerCanEditDate('2026-12-17', '2026-12-17'));
  assert.ok(workerCanEditDate('2026-12-11', '2026-12-17'));
  assert.ok(!workerCanEditDate('2026-12-10', '2026-12-17'));
  assert.ok(!workerCanEditDate('2026-12-18', '2026-12-17'));
});

test('l’envoi par le compagnon remet la journée en attente et efface une ancienne décision', () => {
  const payload = buildWorkerSubmission({ status: 'Présent', hours: 8 }, NOW);
  assert.equal(payload.state, STATES.SUBMITTED);
  assert.equal(payload.isValidated, false);
  assert.equal(payload.rejectReason, null);
  assert.equal(payload.changeRequest, null);
});

test('une demande de correction ne touche jamais les valeurs validées', () => {
  const payload = buildChangeRequest({ status: 'Présent', hours: 9, startTime: '', endTime: '', absenceReason: '' }, ' Oubli ', NOW);
  assert.deepEqual(Object.keys(payload).sort(), ['changeRequest', 'updatedAt']);
  assert.equal(payload.changeRequest.reason, 'Oubli');
  assert.equal(payload.changeRequest.hours, 9);
});

test('accepter ou refuser une correction laisse la journée validée sans demande', () => {
  const record = {
    status: 'Présent', hours: 8, state: 'validated', isValidated: true,
    changeRequest: { status: 'Présent', hours: 9, startTime: '08:00', endTime: '18:00', reason: 'Oubli' },
  };
  const accepted = buildAcceptChange(record, 'admin', NOW);
  assert.equal(accepted.hours, 9);
  assert.equal(accepted.state, STATES.VALIDATED);
  assert.equal(accepted.changeRequest, null);
  const refused = buildRejectChange(record, 'Non justifié', 'admin', NOW);
  assert.equal(refused.state, STATES.VALIDATED);
  assert.equal(refused.isValidated, true);
  assert.equal(refused.changeRequest, null);
  assert.equal(refused.hours, undefined);
  const legacyAccepted = buildAcceptChange({ status: 'DemandeModification', hours: 8, absenceReason: 'x' }, 'admin', NOW);
  assert.equal(legacyAccepted.status, 'Présent');
});

test('valider et refuser une journée posent un état cohérent', () => {
  assert.equal(buildValidation({ status: 'Absent' }, 'lead', NOW).status, 'Absence');
  const rejected = buildRejection('Heures incohérentes', 'lead', NOW);
  assert.equal(rejected.state, STATES.REJECTED);
  assert.equal(rejected.isValidated, false);
});

test('la synthèse repère oublis, demandes et absences sans compter une demande comme absence', () => {
  const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const records = [
    { date: '2026-12-14', status: 'Présent', hours: 8, state: 'validated', isValidated: true },
    { date: '2026-12-15', status: 'DemandeModification', hours: 8, isValidated: false },
    { date: '2026-12-16', status: 'Absence', hours: 0, state: 'submitted' },
  ];
  const summary = summarizeWeek(records, week, '2026-12-18');
  assert.equal(summary.counts.missing, 1);
  assert.equal(summary.counts.changes, 1);
  assert.equal(summary.counts.absences, 1);
  assert.equal(summary.totalHours, 16);
  assert.equal(summary.validatedHours, 16);
  assert.equal(countPendingReviews(records), 2);
});

test('valeurs par défaut de saisie', () => {
  assert.equal(suggestedEndTime('08:00', 8), '17:00');
  assert.equal(suggestedEndTime('08:00', 5), '13:00');
  assert.equal(entryFromRecord(null, '2026-12-18').hours, '5');
  assert.equal(pointageState(null), STATES.MISSING);
});

test('le pointage suit l’horaire du chantier : heures proposées, début, pause et jours travaillés', () => {
  const schedule = {
    days: {
      mon: { start: '07:00', end: '15:30' }, tue: { start: '07:00', end: '15:30' },
      wed: { start: '07:00', end: '15:30' }, thu: { start: '07:00', end: '15:30' },
      fri: null, sat: { start: '07:00', end: '11:00' }, sun: null,
    },
    lunchStart: '12:00', breakMinutes: 30, quietHours: 'workingHours',
  };
  const monday = entryFromRecord(null, '2026-12-14', schedule);
  assert.deepEqual([monday.hours, monday.startTime, monday.endTime], ['8', '07:00', '15:30']);
  const saturday = entryFromRecord(null, '2026-12-19', schedule);
  assert.deepEqual([saturday.hours, saturday.startTime, saturday.endTime], ['4', '07:00', '11:00']);
  assert.equal(suggestedEndTime('07:00', 8, schedule), '15:30');
  assert.equal(isWorkingDay('2026-12-18', schedule), false);
  assert.equal(isWorkingDay('2026-12-19', schedule), true);
  assert.equal(defaultHoursFor('2026-12-18', schedule), 8); // jour non travaillé : jour de référence

  const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  // Vendredi non travaillé : pas d'oubli ; samedi travaillé : oubli.
  assert.equal(summarizeWeek([], week, '2026-12-21', schedule).counts.missing, 5);
  assert.equal(summarizeWeek([], week, '2026-12-21').counts.missing, 5);
  assert.deepEqual(
    summarizeWeek([], week, '2026-12-21', schedule).days.filter(day => day.missing).map(day => day.date).slice(-1),
    ['2026-12-19'],
  );
});

test('rappel pointage : seules les journées des 7 derniers jours sont comptées', () => {
  const records = [
    { date: '2026-12-20', status: 'Présent', hours: 8, state: 'submitted' },
    { date: '2026-12-14', status: 'Présent', hours: 8, state: 'submitted' },
    { date: '2026-12-13', status: 'Présent', hours: 8, state: 'submitted' },
    { date: '2026-10-02', status: 'Absence', hours: 0, state: 'submitted' },
    { date: '2026-12-18', status: 'Présent', hours: 8, state: 'validated', isValidated: true },
    { date: '2026-09-01', status: 'Présent', hours: 8, state: 'validated', isValidated: true },
  ];
  assert.deepEqual(splitPendingReviews(records, '2026-12-20'), { recent: 2, older: 2 });
  assert.equal(countPendingReviews(records), 4);
  assert.deepEqual(splitPendingReviews([], '2026-12-20'), { recent: 0, older: 0 });
});
