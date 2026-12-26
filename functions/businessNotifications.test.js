const assert = require('node:assert/strict');
const test = require('node:test');
const {
  equipmentCreatedIntent, equipmentEventIntents, planCreatedIntent, reclamationCreatedIntent,
  reclamationTransferIntents, requestCreatedIntent, requestReceivedIntent,
} = require('./businessNotifications');

const at = '2026-12-17T10:00:00.000Z';

test('plans notify their team, the whole site for admin broadcasts, or the assigned person', () => {
  const team = planCreatedIntent({ projectCode: 'SITE-1', date: '2026-12-18', targetUserId: 'all', teamId: 'a', createdByUid: 'lead' }, 'p1', at);
  assert.deepEqual(team.include, { teamIds: ['a'] });
  assert.equal(team.textKey, 'planning.plan');
  assert.equal(team.teamNameFor, 'a');
  assert.deepEqual(team.excludeUids, ['lead']);
  const site = planCreatedIntent({ projectCode: 'SITE-1', date: '2026-12-18', targetUserId: 'all', scopeType: 'project', isGlobalAdminBroadcast: true }, 'p2', at);
  assert.deepEqual(site.include, { everyone: true });
  assert.equal(planCreatedIntent({ projectCode: 'SITE-1', date: '2026-12-18', targetUserId: 'all' }, 'p3', at), null);
  const byUid = planCreatedIntent({ projectCode: 'SITE-1', date: '2026-12-18', targetUserId: 301, targetUserUid: 'worker' }, 'p4', at);
  assert.deepEqual(byUid.include, { uids: ['worker'] });
  assert.equal(byUid.textKey, 'planning.assigned');
  const legacy = planCreatedIntent({ projectCode: 'SITE-1', date: '2026-12-18', targetUserId: 301 }, 'p5', at);
  assert.deepEqual(legacy.include, { legacyUserIds: [301] });
  assert.notDeepEqual(byUid.eventParts, planCreatedIntent({ projectCode: 'SITE-1', date: '2026-12-18', targetUserId: 302 }, 'p6', at).eventParts);
});

test('material requests notify administrators and the team lead, then the requester once received', () => {
  const created = requestCreatedIntent({
    projectCode: 'SITE-1', items: ' Vis ', quantity: 3, requester: 'Reda', requesterUid: 'reda', teamId: 'a',
  }, 'r1', at);
  assert.deepEqual(created.include, { admins: true, teamLeadsOf: ['a'] });
  assert.deepEqual(created.excludeUids, ['reda']);
  assert.deepEqual(created.textParams, { requester: 'Reda', items: 'Vis', quantity: 3 });
  const before = { projectCode: 'SITE-1', items: 'Vis', quantity: 3, requesterUid: 'reda', receivedDate: null };
  const received = requestReceivedIntent(before, { ...before, receivedDate: '2026-12-17' }, 'r1', at);
  assert.deepEqual(received.include, { uids: ['reda'] });
  assert.equal(received.textParams.date, '2026-12-17');
  assert.equal(requestReceivedIntent({ ...before, receivedDate: '2026-12-16' }, { ...before, receivedDate: '2026-12-17' }, 'r1', at), null);
  assert.deepEqual(requestReceivedIntent(before, { ...before, requesterUid: undefined, requesterId: 301, receivedDate: '2026-12-17' }, 'r1', at).include,
    { legacyUserIds: [301] });
});

test('reclamations notify the targeted teams with their dispatchers, or the site, and transfers only new teams', () => {
  const created = reclamationCreatedIntent({
    projectCode: 'SITE-1', apartment: '12', observation: 'Fuite', teamId: 'a', targetTeamIds: ['a', 'b'],
    hasRdv: true, rdvDate: '2026-12-18', rdvTime: '09:00', createdByUid: 'admin',
  }, 'c1', at);
  assert.deepEqual(created.include, { teamIds: ['a', 'b'], teamDispatchers: true });
  assert.equal(created.textParams.rdvTime, '09:00');
  assert.deepEqual(reclamationCreatedIntent({ projectCode: 'SITE-1', observation: 'Fuite', scopeType: 'project' }, 'c2', at).include, { everyone: true });
  assert.equal(reclamationCreatedIntent({ projectCode: 'SITE-1', observation: 'Fuite', scopeType: 'user' }, 'c3', at), null);
  const transfers = reclamationTransferIntents(
    { projectCode: 'SITE', teamId: 'a', targetTeamIds: ['a', 'c'] },
    { projectCode: 'SITE', teamId: 'c', targetTeamIds: ['c', 'b'], apartment: '42' }, 'claim', 'event-1', at,
  );
  assert.equal(transfers.length, 1);
  assert.deepEqual(transfers[0].include, { teamIds: ['b'], teamDispatchers: true });
  assert.deepEqual(reclamationTransferIntents({ projectCode: 'SITE' }, { projectCode: 'OTHER', teamId: 'b' }, 'claim', 'event-1', at), []);
});

test('tools notify managers on creation, the new holder on assignment and managers on problems', () => {
  const tool = { projectCode: 'SITE-1', brand: 'Bosch', name: 'Perfo', id: 'P-1', createdByUid: 'admin', assignedUid: 'reda', teamId: 'a', notes: [] };
  const created = equipmentCreatedIntent(tool, 't1', at);
  assert.deepEqual(created.include, { admins: true, equipmentManagers: true, uids: ['reda'], teamLeadsOf: ['a'] });
  assert.deepEqual(created.textParams, { name: 'Bosch Perfo', serial: 'P-1' });

  const assigned = { id: 'e1', type: 'assigned', at, byUid: 'lead', to: 'Reda' };
  const problem = { id: 'e2', type: 'condition', at, byUid: 'reda', condition: 'broken', note: 'Ne charge plus' };
  const repaired = { id: 'e3', type: 'condition', at, byUid: 'reda', condition: 'ok' };
  const intents = equipmentEventIntents(tool, { ...tool, notes: [assigned, problem, repaired] }, 't1');
  assert.deepEqual(intents.map(intent => intent.kind), ['tool-assigned', 'tool-problem']);
  assert.deepEqual(intents[0].include, { uids: ['reda'] });
  assert.equal(intents[0].aggregate, true);
  assert.deepEqual(intents[1].include, { admins: true, equipmentManagers: true, teamLeadsOf: ['a'] });
  assert.equal(intents[1].textParams.detail, 'Ne charge plus');
  const teamOnly = equipmentEventIntents(tool, { ...tool, assignedUid: null, notes: [assigned] }, 't1');
  assert.deepEqual(teamOnly[0].include, { teamLeadsOf: ['a'] });
  assert.equal(teamOnly[0].teamNameFor, 'a');
  assert.deepEqual(equipmentEventIntents({ ...tool, notes: [assigned] }, { ...tool, notes: [assigned] }, 't1'), []);
  assert.deepEqual(equipmentEventIntents(tool, { ...tool, archivedAt: at, notes: [problem] }, 't1'), []);
  // Deux outils attribués dans le même geste partagent la même notification regroupée.
  const other = equipmentEventIntents({ ...tool, id: 'P-2', notes: [] }, { ...tool, id: 'P-2', notes: [{ ...assigned, id: 'e9' }] }, 't2');
  assert.deepEqual(other[0].eventParts, intents[0].eventParts);
});

test('P2-06 : demande d’accès annoncée aux administrateurs, acceptation annoncée à la personne', () => {
  const { membershipIntent } = require('./businessNotifications');
  const pending = { projectCode: 'SITE-1', userUid: 'ana', userName: 'Ana Silva', status: 'pending', chantierRole: 'member' };
  const approved = { ...pending, status: 'approved', approvedBy: 'patron' };
  const asked = membershipIntent(null, pending, 'evt-1', '2026-12-26T10:00:00Z');
  assert.deepEqual([asked.tabName, asked.textKey, asked.textParams.name], ['accounts', 'accounts.requested', 'Ana Silva']);
  assert.deepEqual(asked.include, { admins: true });
  const accepted = membershipIntent(pending, approved, 'evt-2', '2026-12-26T10:05:00Z');
  assert.deepEqual([accepted.tabName, accepted.textKey], ['dashboard', 'accounts.approved']);
  assert.deepEqual(accepted.include, { uids: ['ana'] });
  assert.ok(membershipIntent({ ...pending, status: 'revoked' }, pending, 'evt-3', '2026-12-26T11:00:00Z'), 'nouvelle demande après un retrait');
  assert.equal(membershipIntent(approved, { ...approved, teamId: 'a' }, 'evt-4', 'x'), null);
  assert.equal(membershipIntent(null, { ...approved, chantierRole: 'admin' }, 'evt-5', 'x'), null);
  assert.equal(membershipIntent(null, { ...approved }, 'evt-6', 'x'), null, 'ajout direct : pas de demande acceptée');
  assert.equal(membershipIntent(pending, { ...pending, status: 'rejected' }, 'evt-7', 'x'), null);
});
