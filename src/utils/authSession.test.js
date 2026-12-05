import assert from 'node:assert/strict';
import test from 'node:test';
import { getAuthCurrentUser } from './authSession.js';

test('auth session lookup is safe before Firebase Auth initializes', () => {
  assert.equal(getAuthCurrentUser(undefined), null);
  assert.equal(getAuthCurrentUser(null), null);
  assert.equal(getAuthCurrentUser({}), null);

  const user = { uid: 'user-1' };
  assert.equal(getAuthCurrentUser({ currentUser: user }), user);
});
