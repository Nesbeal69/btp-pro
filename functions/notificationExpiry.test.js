const assert = require('node:assert/strict');
const test = require('node:test');
const { NOTIFICATION_RETENTION_DAYS, notificationExpiry, notificationLifecycle } = require('./notificationExpiry');
const { buildRecipientNotifications } = require('./notificationAudience');
const { buildSecurityTalkNotifications } = require('./securityTalkNotifications');

const DAY_MS = 86400000;

test('server notifications expire after the retention period, even from an invalid date', () => {
  const createdAt = '2026-12-17T10:00:00.000Z';
  assert.equal(NOTIFICATION_RETENTION_DAYS, 7);
  assert.equal((notificationExpiry(createdAt) - new Date(createdAt)) / DAY_MS, 7);
  assert.equal((notificationExpiry(new Date(createdAt)) - new Date(createdAt)) / DAY_MS, NOTIFICATION_RETENTION_DAYS);
  const fallback = notificationExpiry('not-a-date').getTime() - Date.now();
  assert.ok(Math.abs(fallback - NOTIFICATION_RETENTION_DAYS * DAY_MS) < 60000);
  assert.deepEqual(Object.keys(notificationLifecycle(createdAt)), ['read', 'readBy', 'expireAt']);
});

test('server notifications start unread for everyone and carry an expiry', () => {
  const eventTime = '2026-12-17T10:00:00.000Z';
  const [transfer] = buildRecipientNotifications({
    projectCode: 'SITE-1', tabName: 'reclamations', kind: 'transfer', eventParts: ['event-1', 'team-b'],
    textKey: 'reclamations.transferred', textParams: { apartment: '12' }, createdByUid: null, createdAt: eventTime,
    recipients: [{ uid: 'w', language: 'fr' }],
  });
  assert.equal(transfer.data.read, false);
  assert.deepEqual(transfer.data.readBy, []);
  assert.deepEqual(transfer.data.expireAt, notificationExpiry(eventTime));

  const [safety] = buildSecurityTalkNotifications({
    projectCode: 'SITE-1',
    talkId: 'talk-1',
    talk: { projectCode: 'SITE-1', title: 'EPI', shareScope: 'all', teamId: null, authorUid: 'admin' },
    memberships: [{ firestoreId: 'w_SITE-1', userUid: 'w', projectCode: 'SITE-1', status: 'approved', teamId: 'team-a' }],
    usersByUid: new Map([['w', { status: 'approved', userIdNum: 301 }]]),
    createdAt: eventTime,
  });
  assert.deepEqual(safety.data.readBy, []);
  assert.deepEqual(safety.data.expireAt, notificationExpiry(eventTime));
});
