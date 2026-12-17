import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPlanAssignments, canManagePlan, groupPlanningAssignments, planRecipientName, planSelectedIds, searchPlanningMembers,
  teamLeadAssignment,
} from './planningAssignments.js';

test('one personal document per recipient retains the shared team and grouping', () => {
  const docs = buildPlanAssignments({ date: '2026-03-01' }, 'group-1', [1, 2], ['Ilyes GUENAOUI', 'Samir BOURIDJ'], '');
  assert.deepEqual(docs.map(doc => doc.targetUserIds), [[1], [2]]);
  assert.deepEqual(docs.map(doc => doc.targetUserId), [1, 2]);
  assert.equal(planRecipientName(docs[1]), 'Ilyes GUENAOUI, Samir BOURIDJ');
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
