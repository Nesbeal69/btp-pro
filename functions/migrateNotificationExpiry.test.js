const assert = require('node:assert/strict');
const test = require('node:test');
const { GRACE_DAYS, legacyNotificationExpiry } = require('./migrateNotificationExpiry');
const { notificationExpiry } = require('./notificationExpiry');

const DAY_MS = 86400000;
const now = new Date('2026-12-17T10:00:00.000Z');
const graceEnd = new Date(now.getTime() + GRACE_DAYS * DAY_MS);

test('existing notifications get creation + retention, never before the grace period', () => {
  const recent = '2026-12-10T08:00:00.000Z';
  assert.deepEqual(legacyNotificationExpiry({ createdAt: recent }, now), notificationExpiry(recent));
  assert.deepEqual(legacyNotificationExpiry({ createdAt: '2025-01-01T08:00:00.000Z' }, now), graceEnd);
  assert.deepEqual(legacyNotificationExpiry({ createdAt: { toDate: () => new Date(recent) } }, now), notificationExpiry(recent));
  assert.deepEqual(legacyNotificationExpiry({ createdAt: 'n/a' }, now), graceEnd);
  assert.deepEqual(legacyNotificationExpiry({}, now), graceEnd);
});

test('notifications that already expire are left untouched', () => {
  assert.equal(legacyNotificationExpiry({ createdAt: '2026-12-10', expireAt: new Date() }, now), null);
  assert.equal(legacyNotificationExpiry(null, now), null);
});
