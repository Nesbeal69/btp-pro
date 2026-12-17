const assert = require('node:assert/strict');
const test = require('node:test');
const { GRACE_DAYS, legacyNotificationExpiry } = require('./migrateNotificationExpiry');
const { notificationExpiry } = require('./notificationExpiry');

const DAY_MS = 86400000;
const now = new Date('2026-12-17T10:00:00.000Z');
const graceEnd = new Date(now.getTime() + GRACE_DAYS * DAY_MS);

test('existing notifications keep at least the 7-day grace period before expiring', () => {
  assert.equal(GRACE_DAYS, 7);
  assert.deepEqual(legacyNotificationExpiry({ createdAt: '2026-12-16T08:00:00.000Z' }, now), graceEnd);
  assert.deepEqual(legacyNotificationExpiry({ createdAt: '2025-01-01T08:00:00.000Z' }, now), graceEnd);
  assert.deepEqual(legacyNotificationExpiry({ createdAt: { toDate: () => new Date('2024-05-01') } }, now), graceEnd);
  assert.deepEqual(legacyNotificationExpiry({ createdAt: 'n/a' }, now), graceEnd);
  assert.deepEqual(legacyNotificationExpiry({}, now), graceEnd);
});

test('a notification dated after the grace start keeps creation + retention', () => {
  const later = '2026-12-20T08:00:00.000Z';
  assert.deepEqual(legacyNotificationExpiry({ createdAt: later }, now), notificationExpiry(later));
});

test('notifications that already expire are left untouched', () => {
  assert.equal(legacyNotificationExpiry({ createdAt: '2026-12-10', expireAt: new Date() }, now), null);
  assert.equal(legacyNotificationExpiry(null, now), null);
});
