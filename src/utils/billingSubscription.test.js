import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import {
  OPEN_SUBSCRIPTION_STATUSES, PAID_SUBSCRIPTION_STATUSES, annualSavings, billingErrorKey, billingReturnState,
  findOffer, formatAmount, subscriptionView,
} from './billingSubscription.js';

const require = createRequire(import.meta.url);
const server = require('../../functions/stripeBilling.js');
const plans = require('../../functions/billingPlans.js');

const offers = [
  { plan: 'essentiel', interval: 'month', amount: 3900, currency: 'EUR' },
  { plan: 'essentiel', interval: 'year', amount: 39000, currency: 'EUR' },
  { plan: 'pro', interval: 'month', amount: 8900, currency: 'EUR' },
  { plan: 'pro', interval: 'year', amount: 89000, currency: 'EUR' },
];

test('status lists match the server', () => {
  assert.deepEqual([...PAID_SUBSCRIPTION_STATUSES], [...plans.PAID_SUBSCRIPTION_STATUSES]);
  assert.deepEqual([...OPEN_SUBSCRIPTION_STATUSES], [...server.OPEN_SUBSCRIPTION_STATUSES]);
});

test('subscription view', () => {
  assert.equal(subscriptionView(null), null);
  assert.equal(subscriptionView({ name: 'Sans abonnement' }), null);
  const active = subscriptionView({
    plan: 'pro', billingInterval: 'year', subscriptionStatus: 'active', cancelAtPeriodEnd: true,
    currentPeriodEnd: { seconds: 1_900_000_000 },
  });
  assert.equal(active.paid, true);
  assert.equal(active.open, true);
  assert.equal(active.tone, 'success');
  assert.equal(active.interval, 'year');
  assert.equal(active.cancelAtPeriodEnd, true);
  assert.equal(active.periodEnd.getTime(), 1_900_000_000_000);
  const failing = subscriptionView({ plan: 'pro', subscriptionStatus: 'past_due' });
  assert.equal(failing.paid, false);
  assert.equal(failing.failing, true);
  assert.equal(failing.open, true, 'fixed through the portal, not a new checkout');
  assert.equal(failing.tone, 'danger');
  const canceled = subscriptionView({ plan: 'pro', subscriptionStatus: 'canceled' });
  assert.equal(canceled.open, false);
  assert.equal(canceled.tone, 'neutral');
});

test('prices come from Stripe offers', () => {
  assert.equal(findOffer(offers, 'pro', 'year').amount, 89000);
  assert.equal(findOffer(offers, 'pro', 'week'), null);
  assert.equal(formatAmount(3900, 'EUR', 'fr-FR').replace(/\s/g, ' '), '39 €');
  assert.equal(formatAmount(3950, 'EUR', 'en-GB'), '€39.50');
  assert.equal(formatAmount(Number.NaN, 'EUR', 'fr-FR'), '');
  assert.deepEqual(annualSavings(offers, 'pro'), { amount: 17800, currency: 'EUR' });
  assert.deepEqual(annualSavings(offers, 'essentiel'), { amount: 7800, currency: 'EUR' });
  assert.equal(annualSavings([offers[0], { ...offers[1], amount: 50000 }], 'essentiel'), null);
  assert.equal(annualSavings(offers.slice(0, 1), 'essentiel'), null);
});

test('errors and return from Stripe', () => {
  assert.equal(billingErrorKey({ details: { reason: 'subscription-exists' } }), 'billing.subscription.errors.exists');
  assert.equal(billingErrorKey(new Error('network')), 'billing.subscription.errors.failed');
  assert.equal(billingReturnState('?billing=success&x=1'), 'success');
  assert.equal(billingReturnState('?billing=hack'), null);
  assert.equal(billingReturnState(''), null);
});

test('late payment during the grace period stays paid, with its end date', () => {
  const end = Date.now() + 60_000;
  const view = subscriptionView({ plan: 'pro', subscriptionStatus: 'past_due', graceUntil: { toMillis: () => end } });
  assert.equal(view.paid, true);
  assert.equal(view.failing, true);
  assert.equal(view.tone, 'warning');
  assert.equal(view.graceUntil.getTime(), end);
});
