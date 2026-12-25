import test from 'node:test';
import assert from 'node:assert/strict';
import { isAppCheckError } from './appCheckError.js';

test('refus App Check reconnu, avec ou sans le point final de Firebase', () => {
  for (const code of ['auth/firebase-app-check-token-is-invalid.', 'auth/firebase-app-check-token-is-invalid', 'appcheck/recaptcha-error']) {
    assert.equal(isAppCheckError({ code }), true, code);
  }
  for (const error of [{ code: 'auth/network-request-failed' }, { code: 'auth/invalid-credential' }, {}, null]) {
    assert.equal(isAppCheckError(error), false);
  }
});
