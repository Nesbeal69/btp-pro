const assert = require('node:assert/strict');
const test = require('node:test');
const { personalPushEligible, selectEligibleRecipients } = require('./notificationRecipients');

const member = (uid, teamId, extra = {}) => ({
  firestoreId: `${uid}_SITE-1`, userUid: uid, projectCode: 'SITE-1',
  status: 'approved', teamId, ...extra,
});
const profile = (userIdNum, extra = {}) => ({
  status: 'approved', userIdNum, canViewPlanning: true, restModeEnabled: false, ...extra,
});
const base = {
  projectCode: 'SITE-1',
  project: { mode: 'company', companyId: 'company-a' },
  tabName: 'planning',
  targetUserId: 'all',
  memberships: [
    member('worker-a', 'a'), member('worker-b', 'b'),
    member('admin-b', 'b', { chantierRole: 'admin' }),
    member('pending', 'a', { status: 'pending' }),
    member('noncanonical', 'a', { firestoreId: 'old-id' }),
    member('unapproved', 'a'),
  ],
  usersByUid: new Map([
    ['worker-a', profile(1)], ['worker-b', profile(2)],
    ['admin-b', profile(3)], ['pending', profile(4)],
    ['noncanonical', profile(5)], ['unapproved', profile(6, { status: 'pending' })],
  ]),
};

test('team broadcasts include only approved canonical members of that team, including for all tabs', () => {
  for (const tabName of ['planning', 'requests', 'reclamations', 'workers', 'tools', 'pointage', 'security']) {
    const usersByUid = new Map([...base.usersByUid].map(([uid, user]) => [uid, {
      ...user, canViewRequests: true, canViewReclamations: true, canViewWorkers: true,
      canViewTools: true, canViewPointage: true,
    }]));
    assert.deepEqual(selectEligibleRecipients({
      ...base, usersByUid, tabName, targetTeamId: 'a', scopeType: 'team',
      ...(tabName === 'security' ? { targetUserUid: 'worker-a' } : {}),
    }), ['worker-a']);
  }
  assert.deepEqual(selectEligibleRecipients({ ...base, targetTeamId: 'b' }), ['worker-b', 'admin-b']);
  assert.deepEqual(selectEligibleRecipients({ ...base, scopeType: 'team' }), []);
  assert.deepEqual(selectEligibleRecipients({ ...base, targetTeamId: 1 }), []);
});

test('team reclamation and tool notifications also reach authorised dispatchers and equipment managers only', () => {
  const memberships = [
    member('worker-a', 'a'), member('worker-b', 'b'),
    member('office', null, { terrainRole: 'bureau_coordination', canDispatchReclamations: true }),
    member('direction', null, { terrainRole: 'direction_chantier', canDispatchReclamations: true }),
    member('office-no-dispatch', null, { terrainRole: 'bureau_coordination' }),
    member('dispatcher-a', 'b', { canDispatchReclamations: true, allowedTeamIds: ['a'] }),
    member('dispatcher-c', 'c', { canDispatchReclamations: true, allowedTeamIds: ['c'] }),
    member('tools-manager', 'c', { canManageEquipment: true }),
  ];
  const usersByUid = new Map(memberships.map((item, index) => [item.userUid, profile(index + 1, {
    canViewReclamations: true, canViewTools: true,
  })]));
  usersByUid.set('office', profile(3, { canViewReclamations: false }));
  const run = (tabName, extra = {}) => selectEligibleRecipients({
    ...base, memberships, usersByUid, tabName, targetTeamId: 'a', scopeType: 'team', ...extra,
  });
  assert.deepEqual(run('reclamations'), ['worker-a', 'office', 'direction', 'dispatcher-a']);
  assert.deepEqual(run('tools'), ['worker-a', 'tools-manager']);
  assert.deepEqual(run('planning'), ['worker-a']);
  assert.deepEqual(run('reclamations', { scopeType: undefined }), ['worker-a']);
  usersByUid.set('direction', profile(4, { canViewReclamations: true, notifTabs: { reclamations: false } }));
  assert.deepEqual(run('reclamations'), ['worker-a', 'office', 'dispatcher-a']);
  usersByUid.set('office', profile(3, { canViewReclamations: false, restModeEnabled: true }));
  assert.deepEqual(run('reclamations', { eventTime: '2026-12-12T20:00:00Z' }), ['worker-a', 'dispatcher-a']);
});

test('supports string and numeric recipient IDs without changing Firestore type-sensitive authorization', () => {
  const usersByUid = new Map(base.usersByUid);
  usersByUid.set('worker-b', profile('2'));
  assert.deepEqual(selectEligibleRecipients({ ...base, usersByUid, targetUserId: [1, '2'] }), ['worker-a', 'worker-b']);
  assert.deepEqual(selectEligibleRecipients({ ...base, usersByUid, targetUserId: ['1', 2] }), []);
  usersByUid.set('worker-a', { ...profile(null), id: 'legacy-id' });
  assert.deepEqual(selectEligibleRecipients({ ...base, usersByUid, targetUserId: 'legacy-id' }), ['worker-a']);
  assert.deepEqual(selectEligibleRecipients({ ...base, targetUserId: 'all', targetUserUid: 'worker-b', targetTeamId: 'a' }), []);
});

test('project administrators get permissions only within their approved project and company', () => {
  const memberships = [
    member('company-admin', 'a'),
    member('other-company', 'a'),
    member('project-admin', 'a', { chantierRole: 'admin' }),
    member('direction', 'a', { terrainRole: 'direction_chantier' }),
    member('conductor', 'a', { chantierRole: 'conducteur_travaux' }),
  ];
  const usersByUid = new Map([
    ['company-admin', profile(10, { canViewPlanning: false, companyId: 'company-a', companyRole: 'company_admin' })],
    ['other-company', profile(11, { canViewPlanning: false, companyId: 'company-b', companyRole: 'company_admin' })],
    ['project-admin', profile(12, { canViewPlanning: false })],
    ['direction', profile(14, { canViewPlanning: false })],
    ['conductor', profile(13, { canViewPlanning: false, companyId: 'company-a', companyRole: 'conducteur_travaux' })],
  ]);
  assert.deepEqual(selectEligibleRecipients({ ...base, memberships, usersByUid, targetTeamId: 'a' }),
    ['company-admin', 'project-admin', 'direction', 'conductor']);
});

test('respects user preferences and working hours', () => {
  const usersByUid = new Map(base.usersByUid);
  usersByUid.set('worker-a', profile(1, { restModeEnabled: true }));
  assert.deepEqual(selectEligibleRecipients({
    ...base, usersByUid, targetTeamId: 'a', eventTime: '2026-03-08T10:00:00Z',
  }), []);
  usersByUid.set('worker-a', profile(1, { notifTabs: { planning: false } }));
  assert.deepEqual(selectEligibleRecipients({ ...base, usersByUid, targetTeamId: 'a' }), []);
});

test('team leads receive reclamation push for their team without an explicit tab flag', () => {
  const memberships = [member('lead', 'a', {
    terrainRole: 'chef_equipe', canDispatchReclamations: true, allowedTeamIds: ['b'],
  })];
  const usersByUid = new Map([['lead', profile(1, { canViewReclamations: false })]]);
  const input = { ...base, memberships, usersByUid, tabName: 'reclamations', targetTeamId: 'a', scopeType: 'team' };
  assert.deepEqual(selectEligibleRecipients(input), ['lead']);
  assert.deepEqual(selectEligibleRecipients({ ...input, targetTeamId: 'b' }), []);
  usersByUid.set('lead', profile(1, { notifTabs: { reclamations: false } }));
  assert.deepEqual(selectEligibleRecipients(input), []);
});

test('rest mode follows the chantier schedule and can be disabled for the chantier', () => {
  const usersByUid = new Map(base.usersByUid);
  usersByUid.set('worker-a', profile(1, { restModeEnabled: true }));
  const fridayAfternoon = '2026-12-18T14:00:00Z'; // 15:00 à Paris
  const input = { ...base, usersByUid, targetTeamId: 'a', eventTime: fridayAfternoon };
  assert.deepEqual(selectEligibleRecipients(input), []);
  const schedule = {
    days: {
      mon: { start: '08:00', end: '17:00' }, tue: { start: '08:00', end: '17:00' },
      wed: { start: '08:00', end: '17:00' }, thu: { start: '08:00', end: '17:00' },
      fri: { start: '08:00', end: '16:00' }, sat: null, sun: null,
    },
    lunchStart: '12:00', breakMinutes: 60, quietHours: 'workingHours',
  };
  assert.deepEqual(selectEligibleRecipients({ ...input, project: { ...base.project, workSchedule: schedule } }), ['worker-a']);
  const night = { ...input, eventTime: '2026-12-19T22:00:00Z' };
  assert.deepEqual(selectEligibleRecipients({ ...night, project: { ...base.project, workSchedule: schedule } }), []);
  assert.deepEqual(selectEligibleRecipients({
    ...night, project: { ...base.project, workSchedule: { ...schedule, quietHours: 'off' } },
  }), ['worker-a']);

  const personal = {
    projectCode: 'SITE-1', tabName: 'planning', uid: 'worker-a', eventTime: fridayAfternoon,
    membership: member('worker-a', 'a'), user: profile(1, { restModeEnabled: true }),
  };
  assert.equal(personalPushEligible(personal), false);
  assert.equal(personalPushEligible({ ...personal, workSchedule: schedule }), true);
  assert.equal(personalPushEligible({ ...personal, eventTime: night.eventTime, workSchedule: schedule }), false);
  assert.equal(personalPushEligible({
    ...personal, eventTime: night.eventTime, workSchedule: { ...schedule, quietHours: 'off' },
  }), true);
});
