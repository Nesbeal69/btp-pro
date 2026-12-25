import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFieldTeam, buildWeekHours, countReclamationAppointments } from './dashboardData.js';

const today = '2026-12-24'; // jeudi
const day = (userId, date, hours, extra = {}) => ({ userId, date, hours, status: 'Présent', state: 'submitted', ...extra });

test('heures de la semaine : semaine en cours, présences non refusées, une fiche par personne et par jour', () => {
  const { days, total } = buildWeekHours([
    day(1, '2026-12-21', 8), day(2, '2026-12-21', 7.5),
    day(1, '2026-12-22', 8), day(1, '2026-12-22', 8), // doublon d'ancien format
    day(1, '2026-12-23', 8, { state: 'rejected' }),
    day(2, '2026-12-23', 8, { status: 'Congés' }),
    day(1, '2026-12-14', 8), // semaine précédente
  ], { today });
  assert.deepEqual(days.map(item => item.hours), [15.5, 8, 0, 0, 0]);
  assert.equal(total, 23.5);
  assert.deepEqual(days.filter(item => item.isToday).map(item => item.date), [today]);
});

test('heures : samedi affiché seulement s’il est pointé ; effectif limité comme dans l’onglet Pointage', () => {
  const records = [day(1, '2026-12-26', 4), day(9, '2026-12-21', 8)];
  const { days, total } = buildWeekHours(records, { today, workerKeys: ['1'] });
  assert.equal(days.length, 6);
  assert.equal(total, 4);
  assert.equal(buildWeekHours([], { today }).total, 0);
});

test('RDV réclamation : du jour, au total et en retard ; terminés et sans date exclus', () => {
  const rdv = (rdvDate, extra = {}) => ({ hasRdv: true, rdvDate, status: 'En cours', ...extra });
  assert.deepEqual(countReclamationAppointments([
    rdv('2026-12-28'), rdv(today), rdv('2026-12-26'), rdv(today), rdv('2026-12-20'),
    rdv(today, { status: 'Fait' }), rdv(today, { hasRdv: false }), rdv(''),
  ], today), { total: 4, today: 2, overdue: 1 });
  assert.deepEqual(countReclamationAppointments(undefined, today), { total: 0, today: 0, overdue: 0 });
});

test('équipe terrain : rôles hors terrain exclus, responsables d’abord, équipe du chef seulement', () => {
  const roster = [
    { uid: 'c', firstName: 'João', name: 'Ferreira', isFieldWorker: true, terrainRole: 'compagnon', teamId: 't1' },
    { uid: 'b', firstName: 'Bureau', name: 'X', isFieldWorker: false, terrainRole: 'bureau_coordination' },
    { uid: 'l', firstName: 'Sophie', name: 'Laurent', isFieldWorker: true, terrainRole: 'chef_equipe', teamId: 't2' },
    { uid: 'a', firstName: 'Claire', name: 'Martin', isFieldWorker: true, terrainRole: 'compagnon', chantierRole: 'admin' },
  ];
  assert.deepEqual(buildFieldTeam(roster).map(member => [member.initials, member.role]), [['CM', 'admin'], ['SL', 'chef_equipe'], ['JF', 'compagnon']]);
  assert.deepEqual(buildFieldTeam(roster, { teamId: 't1' }).map(member => member.uid), ['c']);
  assert.equal(buildFieldTeam(roster, { teamId: 't1' })[0].teamId, 't1');
  assert.equal(buildFieldTeam([{ uid: 'z', isFieldWorker: true }])[0].name, '—');
});
