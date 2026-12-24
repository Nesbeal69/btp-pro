const assert = require('node:assert/strict');
const test = require('node:test');
const { buildRecipientNotifications, notificationDocumentId, selectRecipients } = require('./notificationAudience');
const { reclamationCreatedIntent } = require('./businessNotifications');
const { mergeAssignedTool } = require('./notificationDispatch');
const { renderNotification } = require('./notificationCopy');

const member = (uid, teamId, extra = {}) => ({
  firestoreId: `${uid}_SITE-1`, userUid: uid, projectCode: 'SITE-1', status: 'approved', teamId, ...extra,
});
const user = (extra = {}) => ({
  status: 'approved', canViewPlanning: true, canViewRequests: true, canViewReclamations: true, canViewTools: true, ...extra,
});
const context = {
  projectCode: 'SITE-1',
  project: { mode: 'company', companyId: 'company-a' },
  memberships: [
    member('worker-a', 'a'), member('worker-b', 'b'),
    member('lead-a', 'a', { terrainRole: 'chef_equipe' }),
    member('admin', null, { chantierRole: 'admin' }),
    member('manager', null, { canManageEquipment: true }),
    member('dispatcher', null, { canDispatchReclamations: true, allowedTeamIds: ['a'] }),
    member('pending', 'a', { status: 'pending' }),
    member('stale', 'a', { firestoreId: 'legacy-id' }),
    member('muted', 'a'),
    member('noplanning', 'a'),
  ],
  usersByUid: new Map([
    ['worker-a', user({ language: 'pt' })], ['worker-b', user({ userIdNum: 302 })], ['lead-a', user()],
    ['admin', user({ canViewRequests: false })], ['manager', user({ canViewTools: false })],
    ['dispatcher', user({ canViewReclamations: false, language: 'ro' })], ['pending', user()], ['stale', user()],
    ['muted', user({ notifTabs: { planning: false } })], ['noplanning', user({ canViewPlanning: false })],
  ]),
};
const uids = recipients => recipients.map(recipient => recipient.uid).sort();

test('team audiences reach approved members with tab access, minus muted tabs and the author', () => {
  const team = selectRecipients({ ...context, tabName: 'planning', include: { teamIds: ['a'] }, excludeUids: ['lead-a'] });
  assert.deepEqual(uids(team), ['worker-a']);
  assert.equal(team.find(recipient => recipient.uid === 'worker-a').language, 'pt');
  const everyone = selectRecipients({ ...context, tabName: 'planning', include: { everyone: true } });
  assert.deepEqual(uids(everyone), ['admin', 'dispatcher', 'lead-a', 'manager', 'worker-a', 'worker-b']);
});

test('role audiences: administrators, team leads, equipment managers and reclamation dispatchers', () => {
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'requests', include: { admins: true, teamLeadsOf: ['a'] } })),
    ['admin', 'lead-a']);
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'tools', include: { admins: true, equipmentManagers: true } })),
    ['admin', 'manager']);
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'reclamations', include: { teamIds: ['a'], teamDispatchers: true } })),
    ['dispatcher', 'lead-a', 'muted', 'noplanning', 'worker-a']);
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'reclamations', include: { teamIds: ['b'], teamDispatchers: true } })),
    ['worker-b']);
});

test('a reclamation without team reaches only administrators and the dispatching office, never workers or leads', () => {
  const office = member('office', null, { terrainRole: 'bureau_coordination', canDispatchReclamations: true });
  const officeReader = member('office-reader', null, { terrainRole: 'bureau_coordination' });
  const intent = reclamationCreatedIntent({
    projectCode: 'SITE-1', observation: 'Fuite', scopeType: 'project', teamId: null, targetTeamIds: [], createdByUid: 'author',
  }, 'c1', '2026-12-17T10:00:00.000Z');
  const recipients = selectRecipients({
    ...context, tabName: intent.tabName, include: intent.include, excludeUids: intent.excludeUids,
    memberships: [...context.memberships, office, officeReader],
    usersByUid: new Map([...context.usersByUid, ['office', user()], ['office-reader', user()]]),
  });
  assert.deepEqual(uids(recipients), ['admin', 'office']);
});

test('explicit recipients by UID or by legacy numeric ID resolve to the same single person', () => {
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'planning', include: { uids: ['worker-b'] } })), ['worker-b']);
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'planning', include: { legacyUserIds: [302] } })), ['worker-b']);
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'planning', include: { legacyUserIds: ['302'] } })), ['worker-b']);
  assert.deepEqual(uids(selectRecipients({ ...context, tabName: 'planning', include: { uids: ['pending', 'stale'] } })), []);
});

test('one document per recipient, in their language, unread, expiring and identified by UID', () => {
  const recipients = [{ uid: 'worker-a', language: 'pt' }, { uid: 'worker-b', language: 'fr' }];
  const built = buildRecipientNotifications({
    projectCode: 'SITE-1', tabName: 'planning', kind: 'plan', eventParts: ['plan', 'SITE-1', 'p1'],
    textKey: 'planning.assigned', textParams: { date: '2026-12-17', unused: undefined },
    createdByUid: 'lead-a', createdAt: '2026-12-17T10:00:00.000Z', recipients,
  });
  assert.equal(built.length, 2);
  assert.equal(built[0].id, notificationDocumentId('plan', ['plan', 'SITE-1', 'p1'], 'worker-a'));
  assert.notEqual(built[0].id, built[1].id);
  assert.deepEqual(built[0].data.textParams, { date: '2026-12-17' });
  assert.equal(built[0].data.targetUserUid, 'worker-a');
  assert.equal(built[0].data.scopeType, 'user');
  assert.equal(built[0].data.teamId, null);
  assert.equal('targetUserId' in built[0].data, false);
  assert.equal(built[0].data.message, renderNotification('planning.assigned', { date: '2026-12-17' }, 'pt').message);
  assert.equal(built[1].data.message, renderNotification('planning.assigned', { date: '2026-12-17' }, 'fr').message);
  assert.deepEqual(built[0].data.readBy, []);
  assert.ok(built[0].data.expireAt instanceof Date);
});

test('grouped tool assignments add each tool once and re-render the text', () => {
  const existing = {
    textKey: 'tools.assigned', language: 'en',
    textParams: { count: 1, items: [{ name: 'Perfo', serial: 'P-1' }] },
  };
  const merged = mergeAssignedTool(existing, { name: 'Perfo', serial: 'P-2' });
  assert.equal(merged.textParams.count, 2);
  assert.equal(merged.title, '2 tools assigned');
  assert.equal(mergeAssignedTool(existing, { name: 'Perfo', serial: 'P-1' }), null);
});

test('a team lead receives his active team notifications even when the tab boxes are not ticked', () => {
  const leadContext = {
    projectCode: 'SITE-1',
    project: { mode: 'company', companyId: 'company-a' },
    memberships: [
      member('lead-unticked', 'a', { terrainRole: 'chef_equipe' }),
      member('lead-inactive', 'old', { terrainRole: 'chef_equipe' }),
      member('lead-no-team', null, { terrainRole: 'chef_equipe' }),
      member('worker-unticked', 'a'),
    ],
    usersByUid: new Map([
      ['lead-unticked', { status: 'approved', canViewPlanning: false }],
      ['lead-inactive', { status: 'approved' }],
      ['lead-no-team', { status: 'approved' }],
      ['worker-unticked', { status: 'approved' }],
    ]),
    activeTeamIds: new Set(['a']),
  };
  assert.deepEqual(uids(selectRecipients({ ...leadContext, tabName: 'planning', include: { teamIds: ['a', 'old'] } })),
    ['lead-unticked']);
  assert.deepEqual(uids(selectRecipients({ ...leadContext, tabName: 'requests', include: { admins: true, teamLeadsOf: ['a', 'old'] } })),
    ['lead-unticked']);
  assert.deepEqual(uids(selectRecipients({ ...leadContext, tabName: 'tools', include: { everyone: true } })), ['lead-unticked']);
  // Le choix explicite de couper l'onglet dans ses préférences reste respecté.
  const muted = new Map(leadContext.usersByUid);
  muted.set('lead-unticked', { status: 'approved', notifTabs: { requests: false } });
  assert.deepEqual(uids(selectRecipients({ ...leadContext, usersByUid: muted, tabName: 'requests', include: { teamLeadsOf: ['a'] } })), []);
});
