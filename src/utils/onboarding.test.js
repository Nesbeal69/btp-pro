import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import {
  PAYMENT_SYNC_TIMEOUT_MS, clearDraft, companyErrors, draftKey, emptyDraft, loadDraft, onboardingErrorKey,
  onboardingPending, onboardingSteps, paymentSyncState, saveDraft,
} from './onboarding.js';

const require = createRequire(import.meta.url);
const server = require('../../functions/onboarding.js');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}

test('only approved creators with an open onboarding are sent to /onboarding', () => {
  assert.equal(onboardingPending({ status: 'approved', onboarding: { status: 'pending' } }), true);
  assert.equal(onboardingPending({ status: 'approved', onboarding: { status: 'awaiting_payment' } }), true);
  assert.equal(onboardingPending({ status: 'approved', onboarding: { status: 'completed' } }), false);
  // Comptes invités et comptes antérieurs à l'accueil : pas de champ onboarding.
  assert.equal(onboardingPending({ status: 'approved', accountTier: 'member' }), false);
  assert.equal(onboardingPending({ status: 'pending', onboarding: { status: 'pending' } }), false);
  assert.equal(onboardingPending(null), false);
});

test('steps depend on the path (no plan step: the subscription is chosen in the app); company details are checked like on the server', () => {
  assert.deepEqual(onboardingSteps('solo'), ['path', 'chantier']);
  assert.deepEqual(onboardingSteps('company'), ['path', 'company', 'chantier']);
  assert.deepEqual(onboardingSteps(''), ['path', 'chantier']);
  const cases = [
    [{}, 'solo'], [{}, 'company'], [{ legalName: 'A', siret: '123' }, 'company'],
    [{ legalName: 'A', siret: '123 456 789 00012' }, 'company'], [{ legalName: 'x'.repeat(121) }, 'company'],
  ];
  for (const [input, path] of cases) {
    const client = Object.entries(companyErrors(input, path)).map(([key, reason]) => `${key}:${reason}`);
    assert.deepEqual(client, server.parseCompany(input, path).errors, JSON.stringify(input));
  }
  assert.deepEqual(server.PATHS, ['solo', 'company']);
});

test('payment sync waits for the webhook and never trusts the return URL', () => {
  const startedAt = 1_000;
  assert.equal(paymentSyncState(null, { startedAt, now: startedAt + 10 }), 'waiting');
  assert.equal(paymentSyncState({ subscriptionStatus: 'incomplete' }, { startedAt, now: startedAt + 10 }), 'waiting');
  assert.equal(paymentSyncState({ subscriptionStatus: 'past_due' }, { startedAt, now: startedAt + PAYMENT_SYNC_TIMEOUT_MS }), 'slow');
  assert.equal(paymentSyncState({ subscriptionStatus: 'active' }, { startedAt, now: startedAt }), 'paid');
  assert.equal(paymentSyncState({ subscriptionStatus: 'trialing' }, { startedAt, now: startedAt }), 'paid');
});

test('the draft survives a reload and ignores corrupted or foreign values', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadDraft(storage, 'u1', { name: 'Chantier de test' }), emptyDraft({ name: 'Chantier de test' }));
  const draft = { ...emptyDraft(), step: 'chantier', path: 'company', legalName: 'Entreprise Démo',
    chantier: { ...emptyDraft().chantier, name: 'Résidence', city: 'Lyon' } };
  saveDraft(storage, 'u1', draft);
  assert.deepEqual(loadDraft(storage, 'u1'), draft);
  assert.deepEqual(loadDraft(storage, 'u2'), emptyDraft(), 'per account');

  storage.setItem(draftKey('u3'), JSON.stringify({ step: 'company', path: 'solo', plan: 'gold', interval: 'week', chantier: { name: 5, evil: 'x' } }));
  const repaired = loadDraft(storage, 'u3', { name: 'Défaut' });
  assert.equal(repaired.step, 'path', 'company step does not exist on the solo path');
  assert.equal('plan' in repaired, false, 'no subscription choice in the draft');
  assert.equal(repaired.chantier.name, 'Défaut');
  assert.equal('evil' in repaired.chantier, false);
  // Brouillon d'avant la suppression de l'étape « plan » : reprise à la dernière étape du parcours.
  storage.setItem(draftKey('u5'), JSON.stringify({ step: 'plan', path: 'company', plan: 'pro' }));
  assert.equal(loadDraft(storage, 'u5').step, 'chantier');
  storage.setItem(draftKey('u4'), '{not json');
  assert.deepEqual(loadDraft(storage, 'u4'), emptyDraft());

  clearDraft(storage, 'u1');
  assert.deepEqual(loadDraft(storage, 'u1'), emptyDraft());
  assert.doesNotThrow(() => saveDraft({ setItem: () => { throw new Error('quota'); } }, 'u1', draft));
});

test('server reasons map to onboarding messages', () => {
  assert.equal(onboardingErrorKey({ details: { reason: 'onboarding-closed' } }), 'onboarding.errors.closed');
  assert.equal(onboardingErrorKey({ details: { reason: 'not-company-owner' } }), 'onboarding.errors.notOwner');
  assert.equal(onboardingErrorKey(new Error('network')), 'onboarding.errors.failed');
});
