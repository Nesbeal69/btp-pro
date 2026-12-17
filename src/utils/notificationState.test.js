import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LEGACY_NOTIFICATIONS_UNTIL,
  NOTIFICATION_MAX_READERS,
  isNotificationForUser,
  isNotificationRead,
  isPersonalNotification,
  legacyNotificationsActive,
  notificationsToMarkRead,
} from './notificationState.js';

test('a shared notification is read per recipient, legacy read flags stay read', () => {
  const shared = { firestoreId: 'n1', read: false, readBy: ['alice'] };
  assert.equal(isNotificationRead(shared, 'alice'), true);
  assert.equal(isNotificationRead(shared, 'bob'), false);
  assert.equal(isNotificationRead({ firestoreId: 'n2', read: false }, 'bob'), false);
  assert.equal(isNotificationRead({ firestoreId: 'legacy', read: true }, 'bob'), true);
  assert.equal(isNotificationRead({ firestoreId: 'n3', read: false, readBy: ['alice'] }, ''), false);
});

test('mark-all only targets unread notifications once, and skips full reader lists', () => {
  const full = Array.from({ length: NOTIFICATION_MAX_READERS }, (_, index) => `u${index}`);
  const list = [
    { firestoreId: 'a', read: false, readBy: [] },
    { firestoreId: 'a', read: false, readBy: [] },
    { firestoreId: 'b', read: false, readBy: ['bob'] },
    { firestoreId: 'c', read: true },
    { firestoreId: 'd', read: false, readBy: full },
    { read: false },
  ];
  assert.deepEqual(notificationsToMarkRead(list, 'bob').map(notification => notification.firestoreId), ['a']);
  assert.deepEqual(notificationsToMarkRead(list, ''), []);
});

test('a personal notification is shown to the UID it targets only', () => {
  const personal = { firestoreId: 'p', targetUserUid: 'alice', targetUserId: 301 };
  assert.equal(isPersonalNotification(personal), true);
  assert.equal(isNotificationForUser(personal, 'alice'), true);
  assert.equal(isNotificationForUser(personal, 'bob'), false);
  assert.equal(isNotificationForUser(personal, ''), false);
  assert.equal(isPersonalNotification({ targetUserId: 'all', teamId: 'a' }), false);
  assert.equal(isPersonalNotification({ targetUserUid: '' }), false);
});

test('legacy shared notifications are only queried until their last expiry date', () => {
  const end = Date.parse(LEGACY_NOTIFICATIONS_UNTIL);
  assert.equal(legacyNotificationsActive(new Date('2026-12-17T10:00:00.000Z')), true);
  assert.equal(legacyNotificationsActive(new Date(end - 1)), true);
  assert.equal(legacyNotificationsActive(new Date(end)), false);
});
