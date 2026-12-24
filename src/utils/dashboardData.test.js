import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFieldTeam, buildReclamationAppointments, buildWeekHours } from './dashboardData.js';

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

test('RDV réclamation : du jour et à venir, triés, limités ; terminés et sans date exclus, retards comptés à part', () => {
  const rdv = (firestoreId, rdvDate, rdvTime, extra = {}) => ({ firestoreId, hasRdv: true, rdvDate, rdvTime, status: 'En cours', ...extra });
  const { items, more, overdue } = buildReclamationAppointments([
    rdv('d', '2026-12-28', '08:00'), rdv('b', today, '14:00'), rdv('c', '2026-12-26', ''),
    rdv('a', today, '09:30', { building: 'B', apartment: 12, observation: ' Fuite\n  évier ' }),
    rdv('retard', '2026-12-20', '10:00'), rdv('fait', today, '08:00', { status: 'Fait' }),
    rdv('sans', today, '08:00', { hasRdv: false }), rdv('vide', '', ''),
  ], { today });
  assert.deepEqual(items.map(item => item.id), ['a', 'b', 'c']);
  assert.deepEqual(items[0], { id: 'a', date: today, isToday: true, time: '09:30', building: 'B', apartment: '12', summary: 'Fuite évier' });
  assert.equal(items[2].isToday, false);
  assert.deepEqual([more, overdue], [1, 1]);
  assert.deepEqual(buildReclamationAppointments(undefined, { today }), { items: [], more: 0, overdue: 0 });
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
