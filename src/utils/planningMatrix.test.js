import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATRIX_FILTERS, absencesFromPointages, buildPlanningMatrix, cellTaskList, isBroadcastPlan, memberWeeklyAssignments,
  planNominativeTargets, scopeMatrixMembers,
} from './planningMatrix.js';

// Semaine ISO 51 de 2026 : du lundi 14 au dimanche 20 décembre.
const WEEK = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
const weekdays = date => !['2026-12-19', '2026-12-20'].includes(date);

const members = [
  { uid: 'u1', userIdNum: 1, firstName: 'Alice', name: 'Test', teamId: 'T1', isFieldWorker: true },
  { uid: 'u2', userIdNum: 2, firstName: 'Bruno', name: 'Test', teamId: 'T1', isFieldWorker: true },
  { uid: 'u3', userIdNum: 3, firstName: 'Chloé', name: 'Test', teamId: 'T2', isFieldWorker: true },
  { uid: 'u4', userIdNum: 4, firstName: 'Denis', name: 'Test', teamId: '', specialty: 'électricité', isFieldWorker: true },
  { uid: 'u5', userIdNum: 5, firstName: 'Bureau', name: 'Test', teamId: '', isFieldWorker: false },
];

const plans = [
  // Feuille nominative regroupée (une feuille par destinataire, même assignmentGroupId).
  { firestoreId: 'p1a', assignmentGroupId: 'g1', date: '2026-12-14', targetUserId: 1, targetUserIds: [1], assignedUserIds: [1, 2], tasksList: [{ title: 'Logement 12', slotType: 'Matin', timeLabel: '08:00 - 12:00' }] },
  { firestoreId: 'p1b', assignmentGroupId: 'g1', date: '2026-12-14', targetUserId: 2, targetUserIds: [2], assignedUserIds: [1, 2], tasksList: [{ title: 'Logement 12', slotType: 'Matin', timeLabel: '08:00 - 12:00' }] },
  // Doublon du même groupe pour Alice (ne doit pas être compté deux fois).
  { firestoreId: 'p1c', assignmentGroupId: 'g1', date: '2026-12-14', targetUserIds: [1], tasksList: [{ title: 'Logement 12' }] },
  // Deux tâches le même jour pour Alice.
  { firestoreId: 'p2', date: '2026-12-15', targetUserIds: [1], tasksList: [{ title: 'Pose radiateur' }, { title: 'Essais' }] },
  // Ancien format sans tasksList.
  { firestoreId: 'p3', date: '2026-12-16', targetUserId: 3, title: 'Réseau EU' },
  // Diffusion d'équipe T1 et diffusion chantier : jamais dans les cases des membres.
  { firestoreId: 'p4', date: '2026-12-17', teamId: 'T1', scopeType: 'team', targetUserId: 'all', targetUserIds: ['all'], tasksList: [{ title: 'Réunion équipe' }] },
  { firestoreId: 'p5', date: '2026-12-18', scopeType: 'project', isGlobalAdminBroadcast: true, targetUserIds: ['all'], tasksList: [{ title: 'Causerie chantier' }] },
  // Hors semaine, et destinataire hors périmètre.
  { firestoreId: 'p6', date: '2026-12-21', targetUserIds: [1], tasksList: [{ title: 'Semaine suivante' }] },
  { firestoreId: 'p7', date: '2026-12-14', targetUserIds: [99], tasksList: [{ title: 'Inconnu' }] },
];

const cellOf = (matrix, key, date) => matrix.groups.flatMap(group => group.members).find(row => row.key === key)?.cells.find(cell => cell.date === date);

test('destinataires : nominatifs vs diffusion', () => {
  assert.deepEqual(planNominativeTargets(plans[0]), ['1']);
  assert.equal(isBroadcastPlan(plans[0]), false);
  assert.equal(isBroadcastPlan(plans[5]), true);
  assert.equal(isBroadcastPlan({ targetUserIds: [] }), true);
});

test('périmètre des lignes selon le rôle (rôles terrain seulement)', () => {
  const keys = rows => rows.map(member => String(member.userIdNum));
  assert.deepEqual(keys(scopeMatrixMembers(members, { isAdmin: true })), ['1', '2', '3', '4']);
  assert.deepEqual(keys(scopeMatrixMembers(members, { isAdmin: true, teamFilter: 'T2' })), ['3']);
  assert.deepEqual(keys(scopeMatrixMembers(members, { canViewAll: true })), ['1', '2', '3', '4']);
  assert.deepEqual(keys(scopeMatrixMembers(members, { isTeamLead: true, teamId: 'T1', selfUid: 'u1' })), ['1', '2']);
  assert.deepEqual(keys(scopeMatrixMembers(members, { isTeamLead: true, teamId: '', selfUid: 'u1' })), ['1']);
  assert.deepEqual(keys(scopeMatrixMembers(members, { selfUid: 'u3' })), ['3']);
  assert.deepEqual(keys(scopeMatrixMembers(members, { selfId: 4 })), ['4']);
  assert.deepEqual(keys(scopeMatrixMembers(members, {})), []);
});

test('cases : uniquement les tâches nominatives, sans doublon ni remplissage', () => {
  const matrix = buildPlanningMatrix({
    plans, members: scopeMatrixMembers(members, { isAdmin: true }), dates: WEEK,
    teamNames: { T1: 'Plomberie', T2: 'Chauffage' }, isWorkingDay: weekdays, labels: { noTeam: 'Sans équipe' },
  });
  assert.deepEqual(cellOf(matrix, '1', '2026-12-14').tasks.map(task => task.title), ['Logement 12']);
  assert.deepEqual(cellOf(matrix, '2', '2026-12-14').tasks.map(task => task.title), ['Logement 12']);
  assert.deepEqual(cellOf(matrix, '1', '2026-12-15').tasks.map(task => task.title), ['Pose radiateur', 'Essais']);
  assert.deepEqual(cellOf(matrix, '3', '2026-12-16').tasks.map(task => task.title), ['Réseau EU']);
  // La diffusion d'équipe du jeudi ne remplit pas les cases d'Alice et Bruno.
  assert.equal(cellOf(matrix, '1', '2026-12-17').tasks.length, 0);
  assert.equal(cellOf(matrix, '1', '2026-12-17').empty, true);
  const plomberie = matrix.groups.find(group => group.teamId === 'T1');
  assert.equal(plomberie.hasTeamTasks, true);
  assert.deepEqual(plomberie.teamCells.find(cell => cell.date === '2026-12-17').tasks.map(task => task.title), ['Réunion équipe']);
  assert.equal(matrix.groups.find(group => group.teamId === 'T2').hasTeamTasks, false);
  assert.equal(matrix.hasProjectTasks, true);
  assert.deepEqual(matrix.projectCells.find(cell => cell.date === '2026-12-18').tasks.map(task => task.title), ['Causerie chantier']);
});

test('colonnes : lundi–vendredi par défaut, samedi sur option ou s’il porte une tâche, dimanche seulement avec une tâche', () => {
  const base = { members: scopeMatrixMembers(members, { isAdmin: true }), dates: WEEK, isWorkingDay: weekdays };
  assert.deepEqual(buildPlanningMatrix({ ...base, plans }).dates, WEEK.slice(0, 5));
  assert.deepEqual(buildPlanningMatrix({ ...base, plans, showSaturday: true }).dates, WEEK.slice(0, 6));
  const weekend = [...plans, { firestoreId: 'p8', date: '2026-12-19', targetUserIds: [2], tasksList: [{ title: 'Astreinte' }] },
    { firestoreId: 'p9', date: '2026-12-20', targetUserIds: [2], tasksList: [{ title: 'Urgence' }] }];
  const matrix = buildPlanningMatrix({ ...base, plans: weekend });
  assert.deepEqual(matrix.dates, WEEK);
  assert.equal(matrix.saturdayHasTasks, true);
  // Samedi / dimanche non ouvrés : une case vide n'y compte pas comme un trou.
  assert.equal(cellOf(matrix, '1', '2026-12-19').working, false);
});

test('trous : compteur de jours ouvrés vides, membres incomplets et filtre « Sans tâche / incomplets »', () => {
  const full = [1, 2].flatMap(id => WEEK.slice(0, 5).map(date => ({
    firestoreId: `f${id}${date}`, date, targetUserIds: [id], tasksList: [{ title: 'Chantier' }],
  })));
  const scoped = scopeMatrixMembers(members, { isAdmin: true });
  const matrix = buildPlanningMatrix({ plans: full, members: scoped, dates: WEEK, isWorkingDay: weekdays });
  // Alice et Bruno complets ; Chloé et Denis : 5 jours vides chacun.
  assert.equal(matrix.emptyCount, 10);
  assert.equal(matrix.incompleteMembers, 2);
  assert.equal(matrix.memberCount, 4);
  const incomplete = buildPlanningMatrix({ plans: full, members: scoped, dates: WEEK, isWorkingDay: weekdays, filter: MATRIX_FILTERS.INCOMPLETE });
  assert.deepEqual(incomplete.groups.flatMap(group => group.members.map(row => row.key)), ['3', '4']);
  assert.equal(incomplete.groups.some(group => group.teamId === 'T1'), false);
  const none = buildPlanningMatrix({ plans: [], members: [], dates: WEEK, isWorkingDay: weekdays, filter: MATRIX_FILTERS.INCOMPLETE });
  assert.equal(none.groups.length, 0);
  assert.equal(none.emptyCount, 0);
});

test('absences : seules les absences et congés déjà saisis au pointage s’affichent', () => {
  const absences = absencesFromPointages([
    { userId: 3, date: '2026-12-14', status: 'Congés', state: 'validated' },
    { userId: 3, date: '2026-12-15', status: 'Absence', state: 'submitted' },
    { userId: 3, date: '2026-12-16', status: 'Absence', state: 'rejected' },
    { userId: 3, date: '2026-12-17', status: 'Présent', hours: 8, state: 'validated' },
  ]);
  const matrix = buildPlanningMatrix({
    plans, members: scopeMatrixMembers(members, { isAdmin: true, teamFilter: 'T2' }), dates: WEEK, absences, isWorkingDay: weekdays,
  });
  assert.equal(cellOf(matrix, '3', '2026-12-14').absence, 'leave');
  assert.equal(cellOf(matrix, '3', '2026-12-14').empty, false);
  assert.equal(cellOf(matrix, '3', '2026-12-15').absence, 'absence');
  // Absence refusée ignorée ; mercredi garde sa tâche nominative ; jeudi « Présent » sans tâche reste vide.
  assert.deepEqual(cellOf(matrix, '3', '2026-12-16').tasks.map(task => task.title), ['Réseau EU']);
  assert.equal(cellOf(matrix, '3', '2026-12-16').absence, null);
  assert.equal(cellOf(matrix, '3', '2026-12-17').empty, true);
  assert.equal(matrix.emptyCount, 2);
});

test('regroupement : équipes d’abord, puis métiers, puis sans équipe ; diffusion d’une équipe hors périmètre ignorée', () => {
  const matrix = buildPlanningMatrix({
    plans,
    members: [...scopeMatrixMembers(members, { isAdmin: true }), { uid: 'u6', userIdNum: 6, firstName: 'Eva', name: 'Test', isFieldWorker: true }],
    dates: WEEK,
    teamNames: { T1: 'Plomberie', T2: 'Chauffage' },
    isWorkingDay: weekdays,
    labels: { noTeam: 'Sans équipe' },
  });
  assert.deepEqual(matrix.groups.map(group => group.label), ['Chauffage', 'Plomberie', 'Électricité', 'Sans équipe']);
  const teamLeadView = buildPlanningMatrix({
    plans, members: scopeMatrixMembers(members, { isTeamLead: true, teamId: 'T2', selfUid: 'u3' }), dates: WEEK, isWorkingDay: weekdays,
  });
  assert.deepEqual(teamLeadView.groups.map(group => group.teamId), ['T2']);
  assert.equal(teamLeadView.groups[0].hasTeamTasks, false);
  assert.equal(cellOf(teamLeadView, '1', '2026-12-14'), undefined);
});

test('badge « +N » : la liste de la case contient toutes les tâches, dans l’ordre, pour un membre ou une diffusion', () => {
  const matrix = buildPlanningMatrix({
    plans, members: scopeMatrixMembers(members, { isAdmin: true }), dates: WEEK, isWorkingDay: weekdays,
  });
  const tasks = cellTaskList(matrix, '1', '2026-12-15');
  assert.deepEqual(tasks.map(task => task.title), ['Pose radiateur', 'Essais']);
  assert.deepEqual(tasks.map(task => task.index), [0, 1]);
  assert.equal(tasks[1].plan.firestoreId, 'p2');
  assert.deepEqual(cellTaskList(matrix, 'team:T1', '2026-12-17').map(task => task.title), ['Réunion équipe']);
  assert.deepEqual(cellTaskList(matrix, 'project', '2026-12-18').map(task => task.title), ['Causerie chantier']);
  assert.deepEqual(cellTaskList(matrix, '2', '2026-12-15'), []);
  assert.deepEqual(cellTaskList(matrix, '99', '2026-12-14'), []);
  assert.deepEqual(cellTaskList(null, '1', '2026-12-15'), []);
});

test('fiche membre : tâches nominatives et absences regroupées par semaine ISO (données chargées seulement)', () => {
  const absences = absencesFromPointages([
    { userId: 1, date: '2026-12-16', status: 'Congés', state: 'validated' },
    { userId: 2, date: '2026-12-16', status: 'Absence', state: 'submitted' },
    { userId: 1, date: '2026-12-07', status: 'Absence', state: 'rejected' },
  ]);
  const mondayToFriday = date => ![0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
  const data = memberWeeklyAssignments({ plans, memberKey: 1, absences, isWorkingDay: mondayToFriday });
  // Semaine 52 (21/12) puis 51 : la plus récente d'abord ; la diffusion d'équipe du 17 n'est pas comptée.
  assert.deepEqual(data.weeks.map(week => week.id), ['2026-W52', '2026-W51']);
  const [w52, w51] = data.weeks;
  assert.deepEqual(w52.days.map(day => day.date), ['2026-12-21']);
  assert.equal(w52.assignments, 1);
  assert.equal(w52.emptyDays, 4);
  assert.deepEqual(w51.days.map(day => day.date), ['2026-12-14', '2026-12-15', '2026-12-16']);
  assert.deepEqual(w51.days[0].tasks.map(task => task.title), ['Logement 12']);
  assert.equal(w51.days[2].absence, 'leave');
  assert.equal(w51.assignments, 3);
  assert.equal(w51.emptyDays, 2);
  assert.deepEqual(data.totals, { weeks: 2, assignments: 4, taskDays: 3, absenceDays: 1, emptyDays: 6 });
  assert.equal(w51.dates[0], '2026-12-14');
});

test('fiche membre : aucune donnée, membre absent ou clé vide', () => {
  assert.deepEqual(memberWeeklyAssignments({ plans, memberKey: 4 }).weeks, []);
  assert.deepEqual(memberWeeklyAssignments({ plans: [], memberKey: '' }).totals, { weeks: 0, assignments: 0, taskDays: 0, absenceDays: 0, emptyDays: 0 });
  const onlyBroadcast = memberWeeklyAssignments({ plans: [plans[5], plans[6]], memberKey: 1 });
  assert.equal(onlyBroadcast.totals.assignments, 0);
});
