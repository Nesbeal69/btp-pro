import assert from 'node:assert/strict';
import test from 'node:test';
import { registerOwnedToken, removeOwnedToken } from './fcmTokenLifecycle.js';

test('registers an existing owned token without rotating it', async () => {
  const calls = [];
  const token = await registerOwnedToken({
    getToken: async () => 'owned',
    saveToken: async value => calls.push(['save', value]),
    revokeToken: async () => calls.push(['revoke']),
  });
  assert.equal(token, 'owned');
  assert.deepEqual(calls, [['save', 'owned']]);
});

test('a token owned by another user is revoked and replaced, never reassigned', async () => {
  const calls = [];
  const tokens = ['old', 'new'];
  const token = await registerOwnedToken({
    getToken: async () => tokens.shift(),
    saveToken: async value => {
      calls.push(['save', value]);
      if (value === 'old') throw Object.assign(new Error('denied'), { code: 'permission-denied' });
    },
    revokeToken: async () => calls.push(['revoke']),
  });
  assert.equal(token, 'new');
  assert.deepEqual(calls, [['save', 'old'], ['revoke'], ['save', 'new']]);
});

test('registration failures and unsuccessful rotation are reported', async () => {
  await assert.rejects(registerOwnedToken({
    getToken: async () => 'old',
    saveToken: async () => { throw Object.assign(new Error('offline'), { code: 'unavailable' }); },
    revokeToken: async () => assert.fail('must not revoke for unrelated errors'),
  }), /offline/);
  await assert.rejects(registerOwnedToken({
    getToken: async () => 'old',
    saveToken: async () => { throw Object.assign(new Error('denied'), { code: 'permission-denied' }); },
    revokeToken: async () => {},
  }), /remplacer/);
});

test('logout removes the Firestore document before revoking the device token', async () => {
  const calls = [];
  assert.deepEqual(await removeOwnedToken({
    token: 'owned',
    deleteDocument: async value => calls.push(['delete', value]),
    revokeToken: async () => calls.push(['revoke']),
  }), { documentDenied: false });
  assert.deepEqual(calls, [['delete', 'owned'], ['revoke']]);
});

test('logout fails on cleanup errors; a foreign or missing document requires successful revocation', async () => {
  let revoked = false;
  await assert.rejects(removeOwnedToken({
    token: 'owned',
    deleteDocument: async () => { throw new Error('offline'); },
    revokeToken: async () => { revoked = true; },
  }), /offline/);
  assert.equal(revoked, false);
  const denied = async () => { throw Object.assign(new Error('denied'), { code: 'permission-denied' }); };
  assert.deepEqual(await removeOwnedToken({ token: 'old', deleteDocument: denied, revokeToken: async () => {} }),
    { documentDenied: true });
  await assert.rejects(removeOwnedToken({
    token: 'old', deleteDocument: denied, revokeToken: async () => { throw new Error('revocation failed'); },
  }), /revocation failed/);
});

test('P2-09 : la déconnexion n’est jamais bloquée, et l’appareil est désinscrit en cas d’échec', async () => {
  const { releaseDevice } = await import('./fcmTokenLifecycle.js');
  const calls = [];
  const device = { deactivate: async () => { calls.push('serveur'); }, unsubscribe: async () => { calls.push('local'); } };
  assert.equal(await releaseDevice({ ...device, online: true }), true);
  assert.equal(await releaseDevice({ ...device, online: false }), false);
  assert.deepEqual(calls, ['serveur', 'local']);
  assert.equal(await releaseDevice({ online: true, timeoutMs: 10, deactivate: () => new Promise(() => {}), unsubscribe: async () => { throw new Error('refus'); } }), false);
});
