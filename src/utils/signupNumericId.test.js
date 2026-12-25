import assert from 'node:assert/strict';
import test from 'node:test';
import { signupNumericId } from './signupNumericId.js';

const created = 'Thu, 24 Dec 2026 10:00:00 GMT';

test('the numeric id follows the server creation time, even with a wrong device clock', () => {
  const server = Date.parse(created);
  assert.equal(signupNumericId(created, server + 1234), server + 234);
  assert.equal(signupNumericId(created, server - 86400000 + 7), server + 7);
});

test('without a readable creation time, the device clock is used', () => {
  assert.equal(signupNumericId(undefined, 1700000000123), 1700000000123);
  assert.equal(signupNumericId('?', 1700000000123), 1700000000123);
});
