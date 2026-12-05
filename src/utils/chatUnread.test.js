import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countUnreadChatMessages,
  getChatReadMarkerKey,
  getLatestChatMessageTimestamp,
  parseChatReadMarker,
} from './chatUnread.js';

test('chat read markers are scoped to a user, project, and channel', () => {
  const generalKey = getChatReadMarkerKey('user/1', 'SITE-1', 'general');

  assert.notEqual(generalKey, getChatReadMarkerKey('user/2', 'SITE-1', 'general'));
  assert.notEqual(generalKey, getChatReadMarkerKey('user/1', 'SITE-2', 'general'));
  assert.notEqual(generalKey, getChatReadMarkerKey('user/1', 'SITE-1', 'team-a'));
  assert.ok(!generalKey.includes('/'));
});

test('chat read markers reject missing or malformed timestamps', () => {
  assert.equal(parseChatReadMarker(null), null);
  assert.equal(parseChatReadMarker('not-a-timestamp'), null);
  assert.equal(parseChatReadMarker('-1'), null);
  assert.equal(parseChatReadMarker('1765000000000'), 1765000000000);
});

test('latest chat timestamp uses server message timestamps and defaults empty channels to zero', () => {
  assert.equal(getLatestChatMessageTimestamp([
    { createdAt: new Date(999) },
    { createdAt: { toMillis: () => 1002 } },
    { createdAt: 'invalid' },
  ]), 1002);
  assert.equal(getLatestChatMessageTimestamp([]), 0);
});

test('unread chat counting excludes own, read, and invalidly timestamped messages', () => {
  const readAt = 1000;
  const messages = [
    { authorUid: 'other-user', createdAt: new Date(999) },
    { authorUid: 'current-user', createdAt: new Date(1001) },
    { authorUid: 'other-user', createdAt: new Date(1000) },
    { authorUid: 'other-user', createdAt: new Date(1001) },
    { authorUid: 'other-user', createdAt: { toMillis: () => 1002 } },
    { authorUid: 'other-user', createdAt: 'invalid' },
  ];

  assert.equal(countUnreadChatMessages(messages, 'current-user', readAt), 2);
  assert.equal(countUnreadChatMessages(messages, null, readAt), 0);
});
