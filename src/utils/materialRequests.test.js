import assert from 'node:assert/strict';
import test from 'node:test';
import { isOwnRequest, legacyRequesterId } from './materialRequests.js';

test('the legacy numeric id is optional and follows the profile, as in the Firestore rules', () => {
  assert.equal(legacyRequesterId({ userIdNum: 301, id: 'x' }), 301);
  assert.equal(legacyRequesterId({ userIdNum: 0, id: 'legacy-7' }), 'legacy-7');
  assert.equal(legacyRequesterId({ userIdNum: '', id: '' }), null);
  assert.equal(legacyRequesterId({}), null);
  assert.equal(legacyRequesterId(null), null);
});

test('own requests are recognised by UID, and by the legacy id for older requests', () => {
  assert.equal(isOwnRequest({ requesterUid: 'alice' }, { uid: 'alice', legacyId: null }), true);
  assert.equal(isOwnRequest({ requesterUid: 'bob', requesterId: 302 }, { uid: 'alice', legacyId: null }), false);
  assert.equal(isOwnRequest({ requesterId: 301 }, { uid: 'alice', legacyId: 301 }), true);
  assert.equal(isOwnRequest({ requesterId: '301' }, { uid: 'alice', legacyId: 301 }), true);
  assert.equal(isOwnRequest({ requesterId: null }, { uid: '', legacyId: null }), false);
  assert.equal(isOwnRequest(null, { uid: 'alice' }), false);
});
