import assert from 'node:assert/strict';
import test from 'node:test';
import { translations } from '../i18n/translations.js';
import { googleErrorKey, googleSignupFields, hasGoogle, hasPassword } from './googleAccount.js';
import { EMPTY_SIGNUP, reachableSignupStep, signupStepErrors, signupSteps, stepForSignupError } from './signupWizard.js';

const google = { email: 'ana@gmail.test', displayName: 'Ana Da Silva', providerData: [{ providerId: 'google.com' }] };

test('fournisseurs du compte', () => {
  assert.equal(hasGoogle(google), true);
  assert.equal(hasPassword(google), false);
  assert.equal(hasPassword({ providerData: [{ providerId: 'google.com' }, { providerId: 'password' }] }), true);
  assert.equal(hasGoogle(null), false);
});

test('inscription préremplie : la saisie déjà faite est gardée, jamais le mot de passe', () => {
  const fields = googleSignupFields(google, { ...EMPTY_SIGNUP, type: 'create', firstName: 'Anna', password: 'secret1' });
  assert.deepEqual([fields.google, fields.email, fields.firstName, fields.lastName, fields.password, fields.type],
    [true, 'ana@gmail.test', 'Anna', 'Da Silva', '', 'create']);
  assert.equal(googleSignupFields({ email: 'x@y.test' }, EMPTY_SIGNUP).firstName, '');
});

test('inscription Google : pas de mot de passe, mais les conditions restent à accepter', () => {
  const form = { ...googleSignupFields(google, EMPTY_SIGNUP), projectCode: 'CHT-K7M2QX' };
  assert.deepEqual(signupSteps('join', true), ['path', 'join', 'contact', 'terms']);
  assert.deepEqual(signupSteps('create', true), ['path', 'usage', 'site', 'contact', 'terms']);
  assert.equal(reachableSignupStep(4, form), 4);
  assert.deepEqual(signupStepErrors(4, form), { acceptTerms: 'terms' });
  assert.deepEqual(signupStepErrors(4, { ...form, acceptTerms: true }), {});
  assert.equal(stepForSignupError('auth.errors.joinDenied', 'join', true), 2);
  assert.equal(stepForSignupError('auth.errors.signupFailed', 'create', true), 5);
});

test('erreurs : fenêtre refermée sans message, les autres traduites dans les 4 langues', () => {
  assert.equal(googleErrorKey('auth/popup-closed-by-user'), '');
  const codes = ['auth/popup-blocked', 'auth/account-exists-with-different-credential', 'auth/operation-not-allowed', 'autre'];
  for (const language of ['fr', 'en', 'pt', 'ro']) {
    for (const code of codes) {
      const text = googleErrorKey(code).split('.').reduce((value, key) => value?.[key], translations[language]);
      assert.equal(typeof text, 'string', `${language} ${code}`);
    }
    assert.deepEqual(Object.keys(translations[language].auth.google), Object.keys(translations.fr.auth.google), language);
  }
});
