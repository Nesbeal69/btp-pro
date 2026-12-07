import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPlanAssignments, groupPlanningAssignments, planRecipientName, planSelectedIds, searchPlanningMembers } from './planningAssignments.js';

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
