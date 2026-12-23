import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isTeamWidePlan,
  plansForDay,
  buildPlanAssignments, canManagePlan, groupPlanningAssignments, planRecipientName, planSelectedIds, searchPlanningMembers,
  nextPlanDate, planDuplicateDraft, teamLeadAssignment,
} from './planningAssignments.js';

test('one personal document per recipient retains the shared team and grouping', () => {
  const docs = buildPlanAssignments({ date: '2026-03-01' }, 'group-1', [1, 2], ['Lucas MARTIN', 'Nora PETIT'], '');
  assert.deepEqual(docs.map(doc => doc.targetUserIds), [[1], [2]]);
  assert.deepEqual(docs.map(doc => doc.targetUserId), [1, 2]);
  assert.equal(planRecipientName(docs[1]), 'Lucas MARTIN, Nora PETIT');
  assert.deepEqual(planSelectedIds(docs[0]), [1, 2]);
  assert.deepEqual(planSelectedIds({ targetUserId: 4 }), [4]);
  assert.equal(planRecipientName({ targetName: 'Ancien nom' }), 'Ancien nom');
  const all = docs.map((doc, index) => ({ ...doc, firestoreId: String(index) }));
  const grouped = groupPlanningAssignments([all[1]], all);
  assert.deepEqual(grouped[0].sourcePlanIds, ['0', '1']);
  assert.equal(groupPlanningAssignments(all).length, 1);
  assert.equal(groupPlanningAssignments([{ firestoreId: 'old-1' }, { firestoreId: 'old-2' }]).length, 2);
});

test('broadcasts and accent-insensitive member search preserve their semantics', () => {
  const [broadcast] = buildPlanAssignments({}, 'group', ['all'], [], 'Toute l’équipe');
  assert.deepEqual(broadcast.targetUserIds, ['all']);
  assert.equal(planRecipientName(broadcast), 'Toute l’équipe');
  const members = [
    { firstName: 'Samir', name: 'Ibrahim' },
    { firstName: 'Émile', name: 'Dupont' },
    { firstName: 'Ilyes', name: 'Amer' },
    { firstName: 'Karim', name: 'Test' },
  ];
  assert.deepEqual(searchPlanningMembers(members, 'i').map(member => member.firstName), ['Samir', 'Ilyes', 'Émile', 'Karim']);
  assert.deepEqual(searchPlanningMembers(members, 'emile').map(member => member.firstName), ['Émile']);
});

test('a team lead manages only the team plans he created, administrators manage every plan', () => {
  const own = { scopeType: 'team', teamId: 'team-a', createdByUid: 'lead-a' };
  const lead = { isTeamLead: true, teamId: 'team-a', uid: 'lead-a' };
  assert.equal(canManagePlan(own, lead), true);
  assert.equal(canManagePlan({ ...own, createdByUid: 'admin' }, lead), false);
  assert.equal(canManagePlan({ ...own, teamId: 'team-b' }, lead), false);
  assert.equal(canManagePlan({ ...own, scopeType: 'project', teamId: null }, lead), false);
  assert.equal(canManagePlan(own, { ...lead, teamId: null }), false);
  assert.equal(canManagePlan(own, { uid: 'lead-a' }), false);
  assert.equal(canManagePlan({ scopeType: 'project' }, { isAdmin: true }), true);
  assert.equal(canManagePlan(null, { isAdmin: true }), false);
});

test('team lead personal sheets keep one group per recipient and carry the recipient UID', () => {
  const [sheet] = buildPlanAssignments({ teamId: 'team-a' }, 'group-1', [301], ['Ilyes'], '');
  const first = teamLeadAssignment(sheet, { uid: 'uid-301', legacyId: 301, name: 'Ilyes' });
  assert.equal(first.assignmentGroupId, 'group-1_uid-301');
  assert.equal(first.targetUserUid, 'uid-301');
  assert.deepEqual(first.assignedUserIds, [301]);
  assert.deepEqual(first.assignedUserNames, ['Ilyes']);
  assert.equal(teamLeadAssignment(first, { uid: 'uid-301', legacyId: 301, name: 'Ilyes' }).assignmentGroupId, 'group-1_uid-301');
});

test('dupliquer : prochain jour travaillé proposé', () => {
  const weekday = date => ![0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
  assert.equal(nextPlanDate('2026-12-15', weekday), '2026-12-16');
  assert.equal(nextPlanDate('2026-12-18', weekday), '2026-12-21');
  assert.equal(nextPlanDate('2026-12-18', () => false), '2026-12-19');
});

test('dupliquer : mêmes compagnons, tâches, créneaux, consignes et catégories, sans rappel ni PDF', () => {
  const plan = {
    firestoreId: 'a', assignmentGroupId: 'g1', date: '2026-12-15', teamId: 'team-1',
    assignedUserIds: [12, 15, 99], targetUserId: 12,
    files: [{ name: 'plan.pdf', data: 'x' }],
    tasksList: [
      { slotType: 'morning', timeLabel: '08:00 - 12:00', title: 'LGT 12', description: 'Pose radiateur', category: 'Radiateurs', color: 'red', reminderTaskId: 'r1' },
      { slotType: 'afternoon', timeLabel: '13:00 - 17:00', title: 'LGT 14', description: '', color: 'nope', reminderTaskId: 'r2' },
    ],
  };
  const draft = planDuplicateDraft(plan, { date: '2026-12-16', availableIds: ['12', '15'] });
  assert.deepEqual(draft.targetUserIds, [12, 15]);
  assert.equal(draft.targetUserId, 12);
  assert.equal(draft.droppedRecipients, 1, 'compagnon parti du chantier retiré');
  assert.equal(draft.teamId, 'team-1');
  assert.equal(draft.date, '2026-12-16');
  assert.equal(draft.duplicatedFrom, '2026-12-15');
  assert.deepEqual(draft.files, []);
  assert.deepEqual(draft.tasksList, [
    { slotType: 'morning', timeLabel: '08:00 - 12:00', title: 'LGT 12', description: 'Pose radiateur', category: 'Radiateurs', color: 'red' },
    { slotType: 'afternoon', timeLabel: '13:00 - 17:00', title: 'LGT 14', description: '' },
  ]);
  assert.equal(plan.tasksList[0].reminderTaskId, 'r1', 'feuille d’origine intacte');
});

test('dupliquer : diffusion conservée, ancienne feuille sans liste de tâches', () => {
  const draft = planDuplicateDraft({ date: '2026-12-15', targetUserId: 'all', teamId: '', title: 'Réunion', description: 'Base vie', timeLabel: '08:00' }, { availableIds: [] });
  assert.deepEqual(draft.targetUserIds, ['all']);
  assert.equal(draft.droppedRecipients, 0);
  assert.equal(draft.date, '');
  assert.deepEqual(draft.tasksList, [{ slotType: 'Journée complète', timeLabel: '08:00', title: 'Réunion', description: 'Base vie' }]);
});

test('accueil : mêmes tâches que Planning, équipe comprise, avec étiquette d\'équipe', () => {
  const base = { projectCode: 'SITE', date: '2026-12-23' };
  const plans = [
    { ...base, firestoreId: 'mine', scopeType: 'user', targetUserId: 7, targetUserIds: [7] },
    { ...base, firestoreId: 'team', scopeType: 'team', teamId: 'a', targetUserId: 'all', targetUserIds: ['all'] },
    { ...base, firestoreId: 'mate', scopeType: 'team', teamId: 'a', targetUserId: 8, targetUserIds: [8] },
    { ...base, firestoreId: 'other-team', scopeType: 'team', teamId: 'b', targetUserId: 'all', targetUserIds: ['all'] },
    { ...base, firestoreId: 'site', scopeType: 'project', isGlobalAdminBroadcast: true, targetUserId: 'all', targetUserIds: ['all'] },
    { ...base, firestoreId: 'tomorrow', date: '2026-12-24', scopeType: 'team', teamId: 'a', targetUserId: 'all' },
  ];
  const ids = options => plansForDay(plans, { date: '2026-12-23', projectCode: 'SITE', userId: '7', ...options }).map(plan => plan.firestoreId);
  assert.deepEqual(ids({ teamId: 'a' }), ['mine', 'team', 'site']);
  assert.deepEqual(ids({ teamId: null }), ['mine', 'site']);
  assert.deepEqual(ids({ teamId: 'a', isTeamLead: true }), ['mine', 'team', 'mate', 'site']);
  assert.equal(ids({ canViewAll: true }).length, 5);
  assert.deepEqual(plans.filter(isTeamWidePlan).map(plan => plan.firestoreId), ['team', 'other-team', 'tomorrow']);
});
