import assert from 'node:assert/strict';
import test from 'node:test';
import { translations } from '../i18n/translations.js';
import { generateChantierCode } from './chantierCode.js';
import {
  EMPTY_SIGNUP, SIGNUP_ROLES, formatSignupPhone, isValidSignupCode, normalizeSignupCode, passwordStrength,
  reachableSignupStep, signupSearch, signupSpecialty, signupStepErrors, signupStepFromSearch, signupSteps, stepForSignupError,
} from './signupWizard.js';

const join = { ...EMPTY_SIGNUP, projectCode: 'CHT-K7M2QX' };
const create = { ...EMPTY_SIGNUP, type: 'create', siteName: 'Les Oliviers', siteRole: 'conductor' };
const contact = { firstName: 'Ana', lastName: 'Silva', email: 'ana@demo.test' };

test('le code chantier est remis en forme, puis son format est contrôlé', () => {
  for (const typed of ['cht-k7m2qx', ' CHT K7M2QX ', 'CHTK7M2QX', 'k7m2qx', 'cht–k7m2qx']) {
    assert.equal(normalizeSignupCode(typed), 'CHT-K7M2QX', typed);
  }
  assert.ok(isValidSignupCode(generateChantierCode()));
  assert.ok(isValidSignupCode('CH-01'), 'ancien code');
  assert.ok(isValidSignupCode('CHT-DEMOB2'), 'code avec un O : le serveur décide');
  for (const typed of ['', 'CHT-K7M2Q', 'CHT-K7M2QXX', 'CHT-K7M2Q!', 'BONJOUR', 'CHT-K7M2QX/..']) {
    assert.ok(!isValidSignupCode(typed), typed);
  }
});

test('créer ajoute l’usage au parcours ; l’entreprise n’est demandée que pour Entreprise', () => {
  assert.deepEqual(signupSteps('join'), ['path', 'join', 'contact', 'password']);
  assert.deepEqual(signupSteps('create'), ['path', 'usage', 'site', 'contact', 'password']);
  assert.deepEqual(signupStepErrors(2, create), {}, 'Essentiel par défaut');
  assert.deepEqual(signupStepErrors(2, { ...create, usage: 'company' }), { legalName: 'required' });
  assert.deepEqual(signupStepErrors(2, { ...create, usage: 'company', legalName: 'Bati SAS', siret: '123' }), { siret: 'siretInvalid' });
  assert.deepEqual(signupStepErrors(2, { ...create, usage: 'company', legalName: 'Bati SAS', siret: '123 456 789 00012' }), {});
  assert.deepEqual(signupStepErrors(2, { ...create, siret: '123' }), {}, 'saisie masquée ignorée');
  assert.deepEqual(signupStepErrors(2, { ...create, usage: 'autre' }), { usage: 'choose' });
});

test('contexte chantier : le code pour rejoindre, le nom et le rôle pour créer', () => {
  assert.deepEqual(signupStepErrors(2, EMPTY_SIGNUP), { projectCode: 'codeRequired' });
  assert.deepEqual(signupStepErrors(2, { ...join, projectCode: 'CHT-1' }), { projectCode: 'codeInvalid' });
  assert.deepEqual(signupStepErrors(2, join), {});
  assert.deepEqual(signupStepErrors(3, { ...EMPTY_SIGNUP, type: 'create' }), { siteName: 'required', siteRole: 'choose' });
  assert.deepEqual(signupStepErrors(3, create), {});
  assert.deepEqual(signupStepErrors(3, { ...create, siteName: 'x'.repeat(121) }), { siteName: 'tooLong' });
});

test('étape 3 : téléphone facultatif, mais valide s’il est rempli', () => {
  assert.deepEqual(signupStepErrors(3, { ...join, ...contact }), {});
  for (const phone of ['06 12 34 56 78', '+351 912 345 678', '0040712345678']) {
    assert.deepEqual(signupStepErrors(3, { ...join, ...contact, phone }), {}, phone);
  }
  assert.deepEqual(signupStepErrors(3, { ...join, ...contact, phone: '06 12' }), { phone: 'phoneInvalid' });
  assert.deepEqual(signupStepErrors(3, { ...join, ...contact, email: 'ana@demo' }), { email: 'emailInvalid' });
  assert.equal(formatSignupPhone('0612345678'), '06 12 34 56 78');
  assert.equal(formatSignupPhone('+351 912 345 678'), '+351 912 345 678');
});

test('étape 4 : mot de passe et conditions', () => {
  assert.deepEqual(signupStepErrors(4, EMPTY_SIGNUP), { password: 'required', acceptTerms: 'terms' });
  assert.deepEqual(signupStepErrors(4, { ...EMPTY_SIGNUP, password: '12345', acceptTerms: true }), { password: 'passwordShort' });
  assert.deepEqual(['abc', 'abcdef', 'abcdefgh', 'Abcdefgh', 'Abcdefg1', 'Abcdefg1!xyz'].map(passwordStrength), [0, 1, 1, 2, 3, 4]);
});

test('une étape n’est accessible que si les précédentes sont remplies', () => {
  assert.equal(reachableSignupStep(4, EMPTY_SIGNUP), 2);
  assert.equal(reachableSignupStep(4, join), 3);
  assert.equal(reachableSignupStep(4, { ...join, ...contact }), 4);
  assert.equal(reachableSignupStep(99, { ...create, ...contact }), 5);
  assert.equal(reachableSignupStep('x', join), 1);
});

test('l’URL ne porte que le numéro d’étape', () => {
  assert.equal(signupStepFromSearch('?inscription=3'), 3);
  for (const search of ['', '?inscription=6', '?inscription=abc']) assert.equal(signupStepFromSearch(search), 0);
  assert.equal(signupSearch('?billing=cancel', 2), '?billing=cancel&inscription=2');
  assert.equal(signupSearch('?inscription=2', 0), '');
});

test('un refus du serveur rouvre l’étape à corriger', () => {
  assert.equal(stepForSignupError('auth.errors.joinDenied', 'join'), 2);
  assert.equal(stepForSignupError('auth.errors.emailInUse', 'join'), 3);
  assert.equal(stepForSignupError('auth.errors.emailInUse', 'create'), 4);
  assert.equal(stepForSignupError('auth.errors.weakPassword', 'create'), 5);
});

test('textes présents dans les 4 langues, mêmes clés partout', () => {
  const keys = (value, prefix = '') => Object.entries(value).flatMap(([key, item]) => (
    typeof item === 'object' ? keys(item, `${prefix}${key}.`) : [`${prefix}${key}`]));
  const reference = keys(translations.fr.signup);
  const read = (language, path) => path.split('.').reduce((value, key) => value?.[key], translations[language]);
  for (const language of ['fr', 'en', 'pt', 'ro']) {
    assert.deepEqual(keys(translations[language].signup), reference, language);
    for (const role of SIGNUP_ROLES) assert.ok(read(language, role.label), `${language} ${role.label}`);
  }
  assert.equal(signupSpecialty('conductor'), 'conducteur de travaux');
  assert.equal(signupSpecialty(''), 'intervenant');
});
