import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REPORT_MAX_DAYS, REPORT_PERIODS, buildPointageReport, daysInclusive, recentMonths, reportFileName, reportToCsv,
  resolveReportPeriod,
} from './pointageReport.js';
import { pdfSafe } from './pointageReportPdf.js';

const workers = [
  { key: '1', name: 'Alice Test', teamId: 'T1' },
  { key: '2', name: 'Bruno Test', teamId: 'T2' },
];

const records = [
  { userId: 1, date: '2026-11-30', status: 'Présent', hours: 8, state: 'validated', isValidated: true },
  { userId: 1, date: '2026-12-01', status: 'Présent', hours: 7.5, state: 'submitted' },
  { userId: 1, date: '2026-12-02', status: 'Congés', hours: 0, state: 'validated', isValidated: true },
  { userId: 2, date: '2026-12-01', status: 'Présent', hours: 9, state: 'rejected', rejectReason: 'Heures à revoir' },
  { userId: 2, date: '2026-12-03', status: 'Absence', hours: 0, state: 'submitted', absenceReason: 'Malade' },
  { userId: 2, date: '2026-12-31', status: 'Présent', hours: 8, state: 'validated', isValidated: true },
  { userId: 2, date: '2027-01-01', status: 'Présent', hours: 8, state: 'validated', isValidated: true },
  { userId: 3, date: '2026-12-04', status: 'Présent', hours: 4, state: 'submitted', userName: 'Ancien Membre', teamId: 'T1' },
];

test('période : semaine ISO, mois complet, plage de dates', () => {
  assert.deepEqual(resolveReportPeriod({ kind: REPORT_PERIODS.WEEK, year: 2026, week: 49 }), { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(resolveReportPeriod({ kind: REPORT_PERIODS.WEEK, year: 2026, week: 53 }), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(resolveReportPeriod({ kind: REPORT_PERIODS.MONTH, year: 2026, month: 12 }), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(resolveReportPeriod({ kind: REPORT_PERIODS.MONTH, year: 2028, month: 2 }), { from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(resolveReportPeriod({ kind: REPORT_PERIODS.RANGE, from: '2026-11-23', to: '2026-12-13' }), { from: '2026-11-23', to: '2026-12-13' });
});

test('période invalide : dates inversées, date impossible, plus de 366 jours, mois ou semaine hors bornes', () => {
  assert.equal(resolveReportPeriod({ kind: REPORT_PERIODS.RANGE, from: '2026-12-10', to: '2026-12-01' }), null);
  assert.equal(resolveReportPeriod({ kind: REPORT_PERIODS.RANGE, from: '2026-02-30', to: '2026-03-02' }), null);
  assert.equal(resolveReportPeriod({ kind: REPORT_PERIODS.RANGE, from: '', to: '2026-03-02' }), null);
  assert.equal(resolveReportPeriod({ kind: REPORT_PERIODS.RANGE, from: '2025-01-01', to: '2026-01-02' }), null);
  assert.equal(daysInclusive('2025-01-01', '2026-01-01'), REPORT_MAX_DAYS);
  assert.ok(resolveReportPeriod({ kind: REPORT_PERIODS.RANGE, from: '2025-01-01', to: '2026-01-01' }));
  assert.equal(resolveReportPeriod({ kind: REPORT_PERIODS.MONTH, year: 2026, month: 13 }), null);
  assert.equal(resolveReportPeriod({ kind: REPORT_PERIODS.WEEK, year: 2026, week: 0 }), null);
  assert.equal(resolveReportPeriod({ kind: 'autre' }), null);
});

test('rapport du mois : bornes incluses, totaux par membre et global', () => {
  const report = buildPointageReport({ records, workers, from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(report.members.map(member => member.name), ['Alice Test', 'Ancien Membre', 'Bruno Test']);
  const [alice, ancien, bruno] = report.members;
  assert.deepEqual(alice.days.map(day => day.date), ['2026-12-01', '2026-12-02']);
  assert.deepEqual(alice.totals, {
    hours: 7.5, validatedHours: 0, presentDays: 1, leaveDays: 1, absenceDays: 0, pending: 1, rejected: 0, days: 2,
  });
  assert.equal(ancien.teamId, 'T1');
  assert.deepEqual(bruno.totals, {
    hours: 8, validatedHours: 8, presentDays: 2, leaveDays: 0, absenceDays: 1, pending: 1, rejected: 1, days: 3,
  });
  assert.equal(bruno.days[0].reason, 'Heures à revoir');
  assert.deepEqual(report.totals, {
    hours: 19.5, validatedHours: 8, presentDays: 4, leaveDays: 1, absenceDays: 1, pending: 3, rejected: 1, days: 6,
  });
});

test('filtres équipe et membre', () => {
  const t1 = buildPointageReport({ records, workers, from: '2026-11-30', to: '2026-12-31', teamId: 'T1' });
  assert.deepEqual(t1.members.map(member => member.key), ['1', '3']);
  assert.equal(t1.totals.hours, 19.5);
  const bruno = buildPointageReport({ records, workers, from: '2026-11-30', to: '2026-12-31', memberKey: '2' });
  assert.deepEqual(bruno.members.map(member => member.key), ['2']);
  const none = buildPointageReport({ records, workers, from: '2026-10-01', to: '2026-10-31' });
  assert.equal(none.members.length, 0);
  assert.equal(none.totals.hours, 0);
});

test('compagnon : ses journées seules, avec son nom quand aucun membre n’est fourni', () => {
  const own = records.filter(record => record.userId === 1);
  const report = buildPointageReport({ records: own, from: '2026-11-30', to: '2026-12-06', fallbackName: 'Moi Test' });
  assert.equal(report.members.length, 1);
  assert.equal(report.members[0].name, 'Moi Test');
  assert.equal(report.totals.hours, 15.5);
  assert.equal(report.totals.validatedHours, 8);
});

test('CSV : BOM UTF-8, séparateur « ; », virgule décimale, échappement et protection des formules', () => {
  const report = buildPointageReport({
    records: [
      { userId: 9, date: '2026-12-01', status: 'Absence', hours: 0, state: 'submitted', absenceReason: '=SOMME(A1); "rdv"' },
      { userId: 9, date: '2026-12-02', status: 'Présent', hours: 7.5, state: 'validated', isValidated: true, startTime: '08:00', endTime: '16:00' },
    ],
    workers: [{ key: '9', name: 'Équipier Test', teamId: 'T1' }],
    from: '2026-12-01',
    to: '2026-12-31',
  });
  const labels = {
    columns: { member: 'Membre', team: 'Équipe', date: 'Date', type: 'Type', status: 'Statut', hours: 'Heures', start: 'Début', end: 'Fin', reason: 'Motif' },
    summaryTitle: 'Récapitulatif',
    summaryColumns: { member: 'Membre', team: 'Équipe', presentDays: 'Présent', leaveDays: 'Congés', absenceDays: 'Absences', hours: 'Heures', validatedHours: 'Validées', pending: 'En attente' },
    total: 'Total',
    dayType: value => value,
    state: day => day.state,
    teamName: id => (id === 'T1' ? 'Plomberie' : ''),
    date: date => date,
  };
  const csv = reportToCsv(report, labels);
  assert.ok(csv.startsWith('\uFEFFMembre;Équipe;Date;'));
  const lines = csv.split('\r\n');
  assert.equal(lines[1], `Équipier Test;Plomberie;2026-12-01;Absence;submitted;0;;;"'=SOMME(A1); ""rdv"""`);
  assert.equal(lines[2], 'Équipier Test;Plomberie;2026-12-02;Présent;validated;7,5;08:00;16:00;');
  assert.ok(lines.includes('Équipier Test;Plomberie;1;0;1;7,5;7,5;1'));
  assert.ok(lines.includes('Total;;1;0;1;7,5;7,5;1'));
  assert.ok(reportToCsv(report, labels, { decimal: '.' }).includes(';7.5;08:00;'));
  assert.equal(reportFileName(report, 'csv'), 'pointage_2026-12-01_2026-12-31.csv');
});

test('mois proposés et texte PDF', () => {
  assert.deepEqual(recentMonths('2026-01-15', 3), [{ year: 2026, month: 1 }, { year: 2025, month: 12 }, { year: 2025, month: 11 }]);
  assert.equal(pdfSafe('Équipe Plombier – été'), 'Équipe Plombier – été');
  assert.equal(pdfSafe('Echipă șantier'), 'Echipa santier');
});
