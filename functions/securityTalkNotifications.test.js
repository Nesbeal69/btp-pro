const assert = require('node:assert/strict');
const test = require('node:test');
const {
  buildSecurityTalkNotifications,
  getNotificationLanguage,
} = require('./securityTalkNotifications');

const memberships = [
  {
    firestoreId: 'worker-a_SITE-1',
    userUid: 'worker-a',
    projectCode: 'SITE-1',
    status: 'approved',
    teamId: 'team-a',
    userIdNum: 301,
  },
  {
    firestoreId: 'worker-b_SITE-1',
    userUid: 'worker-b',
    projectCode: 'SITE-1',
    status: 'approved',
    teamId: 'team-b',
    userIdNum: 302,
  },
  {
    firestoreId: 'pending_SITE-1',
    userUid: 'pending',
    projectCode: 'SITE-1',
    status: 'pending',
    teamId: 'team-a',
  },
  {
    firestoreId: 'admin_SITE-1',
    userUid: 'admin',
    projectCode: 'SITE-1',
    status: 'approved',
    chantierRole: 'admin',
  },
  {
    firestoreId: 'muted_SITE-1',
    userUid: 'muted',
    projectCode: 'SITE-1',
    status: 'approved',
    teamId: 'team-a',
  },
  {
    firestoreId: 'no-number_SITE-1',
    userUid: 'no-number',
    projectCode: 'SITE-1',
    status: 'approved',
    teamId: 'team-a',
  },
  {
    firestoreId: 'legacy-worker_SITE-1-copy',
    userUid: 'legacy-worker',
    projectCode: 'SITE-1',
    status: 'approved',
    teamId: 'team-a',
  },
];

const usersByUid = new Map([
  ['worker-a', { status: 'approved', userIdNum: 301, language: 'fr' }],
  ['worker-b', { status: 'approved', userIdNum: 302, language: 'en' }],
  ['pending', { status: 'approved', userIdNum: 303 }],
  ['legacy-worker', { status: 'approved', userIdNum: 304 }],
  ['admin', { status: 'approved', userIdNum: 1 }],
  ['muted', { status: 'approved', userIdNum: 305, notifTabs: { security: false } }],
  ['no-number', { status: 'approved', language: 'ro' }],
]);

test('global safety talk notifications target approved members individually, except the author and muted members', () => {
  const notifications = buildSecurityTalkNotifications({
    projectCode: 'SITE-1',
    talkId: 'talk-1',
    talk: {
      projectCode: 'SITE-1',
      title: 'EPI',
      shareScope: 'all',
      teamId: null,
      authorUid: 'admin',
    },
    memberships,
    usersByUid,
    createdAt: '2026-03-01T10:00:00.000Z',
  });

  assert.deepEqual(notifications.map(({ documentId }) => documentId), [
    'security-talk-1-worker-a',
    'security-talk-1-worker-b',
    'security-talk-1-no-number',
  ]);
  const withoutNumber = notifications[2].data;
  assert.equal(withoutNumber.targetUserUid, 'no-number');
  assert.equal('targetUserId' in withoutNumber, false);
  assert.equal(withoutNumber.language, 'ro');
  assert.equal(notifications[0].data.targetUserId, 301);
  assert.equal(notifications[0].data.targetUserUid, 'worker-a');
  assert.equal(notifications[0].data.scopeType, 'user');
  assert.equal(notifications[0].data.title, 'Nouvelle causerie sécurité');
  assert.equal(notifications[1].data.message, 'New briefing to review: EPI');
  assert.equal(notifications[0].data.read, false);
});

test('team safety talk notifications exclude other teams and use the team scope', () => {
  const notifications = buildSecurityTalkNotifications({
    projectCode: 'SITE-1',
    talkId: 'talk-2',
    talk: {
      projectCode: 'SITE-1',
      title: 'Protection auditive',
      shareScope: 'team',
      teamId: 'team-a',
      authorUid: 'lead-a',
    },
    memberships,
    usersByUid,
    createdAt: '2026-03-01T10:00:00.000Z',
  });

  assert.deepEqual(notifications.map(({ documentId }) => documentId), [
    'security-talk-2-worker-a',
    'security-talk-2-no-number',
  ]);
  const authorInTeam = buildSecurityTalkNotifications({
    projectCode: 'SITE-1', talkId: 'talk-4',
    talk: { projectCode: 'SITE-1', title: 'EPI', shareScope: 'team', teamId: 'team-a', authorUid: 'worker-a' },
    memberships, usersByUid, createdAt: '2026-03-01T10:00:00.000Z',
  });
  assert.deepEqual(authorInTeam.map(({ documentId }) => documentId), ['security-talk-4-no-number']);
  assert.equal(notifications[0].data.scopeType, 'team');
  assert.equal(notifications[0].data.teamId, 'team-a');
});

test('invalid security talks do not produce notifications', () => {
  assert.deepEqual(buildSecurityTalkNotifications({
    projectCode: 'SITE-1',
    talkId: 'talk-3',
    talk: { projectCode: 'SITE-2', shareScope: 'all', teamId: null },
    memberships,
    usersByUid,
    createdAt: '2026-03-01T10:00:00.000Z',
  }), []);
});

test('notification language supports regional tags and falls back for unknown locales', () => {
  assert.equal(getNotificationLanguage({ language: 'pt-BR' }), 'pt');
  assert.equal(getNotificationLanguage({ locale: 'ro_RO' }), 'ro');
  assert.equal(getNotificationLanguage({ language: 'de-DE' }), 'fr');
});
