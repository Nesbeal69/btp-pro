import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NOTIFICATION_MAX_READERS,
  NOTIFICATION_MESSAGE_MAX,
  NOTIFICATION_RETENTION_DAYS,
  NOTIFICATION_TITLE_MAX,
  boundedNotificationText,
  isNotificationRead,
  notificationExpiry,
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

test('notifications expire after the retention period and texts are bounded', () => {
  const now = new Date('2026-12-17T10:00:00.000Z');
  const expiry = notificationExpiry(now);
  assert.equal(NOTIFICATION_RETENTION_DAYS, 7);
  assert.equal((expiry - now) / 86400000, 7);
  const { title, message } = boundedNotificationText('x'.repeat(500), 'y'.repeat(5000));
  assert.equal(title.length, NOTIFICATION_TITLE_MAX);
  assert.equal(message.length, NOTIFICATION_MESSAGE_MAX);
  assert.deepEqual(boundedNotificationText(null, undefined), { title: '', message: '' });
});
