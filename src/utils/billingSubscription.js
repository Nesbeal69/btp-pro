// Affichage de l'abonnement Stripe de l'entreprise (companies/{companyId}). Les décisions sont prises
// côté serveur (functions/stripeBilling.js) ; ces fonctions ne servent qu'à présenter l'état.

import { paymentGraceEnd } from './billingPlans.js';

// Mêmes listes que le serveur (vérifié par src/utils/billingSubscription.test.js).
export const PAID_SUBSCRIPTION_STATUSES = Object.freeze(['active', 'trialing']);
export const OPEN_SUBSCRIPTION_STATUSES = Object.freeze(['active', 'trialing', 'past_due', 'unpaid', 'paused']);
export const BILLING_INTERVALS = Object.freeze(['month', 'year']);

const clean = value => String(value ?? '').trim();

// tone : couleur du badge ; open : abonnement en cours (changement via le portail client) ;
// paid : formule payée appliquée ; failing : paiement à régulariser ; graceUntil : date jusqu'à laquelle la
// formule payée reste appliquée malgré le retard (null : limites Essentiel en attendant).
export function subscriptionView(company) {
  const status = clean(company?.subscriptionStatus);
  if (!status) return null;
  const graceUntil = paymentGraceEnd(company);
  const paid = PAID_SUBSCRIPTION_STATUSES.includes(status) || Boolean(graceUntil);
  const failing = ['past_due', 'unpaid'].includes(status);
  const periodEnd = company?.currentPeriodEnd;
  const periodEndDate = typeof periodEnd?.toDate === 'function'
    ? periodEnd.toDate()
    : Number.isFinite(periodEnd?.seconds) ? new Date(periodEnd.seconds * 1000) : null;
  return {
    status,
    plan: clean(company?.plan) || null,
    interval: BILLING_INTERVALS.includes(clean(company?.billingInterval)) ? clean(company.billingInterval) : null,
    open: OPEN_SUBSCRIPTION_STATUSES.includes(status),
    paid,
    failing,
    graceUntil,
    tone: graceUntil ? 'warning' : paid ? 'success' : failing ? 'danger' : status === 'incomplete' ? 'warning' : 'neutral',
    cancelAtPeriodEnd: company?.cancelAtPeriodEnd === true,
    periodEnd: periodEndDate,
  };
}

export function findOffer(offers, plan, interval) {
  return (offers || []).find(offer => offer.plan === plan && offer.interval === interval) || null;
}

// Montant Stripe en centimes → « 39 € » (sans décimales si le montant est rond).
export function formatAmount(amount, currency, locale) {
  if (!Number.isFinite(amount) || !clean(currency)) return '';
  const value = amount / 100;
  return new Intl.NumberFormat(locale || undefined, {
    style: 'currency',
    currency: clean(currency).toUpperCase(),
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

// Économie de l'annuel par rapport à 12 mensualités, calculée sur les tarifs réels ; null sinon.
export function annualSavings(offers, plan) {
  const month = findOffer(offers, plan, 'month');
  const year = findOffer(offers, plan, 'year');
  if (!month || !year || month.currency !== year.currency) return null;
  const saving = month.amount * 12 - year.amount;
  return saving > 0 ? { amount: saving, currency: year.currency } : null;
}

const ERROR_KEYS = Object.freeze({
  'checkout-in-progress': 'billing.subscription.errors.inProgress',
  'subscription-exists': 'billing.subscription.errors.exists',
  'not-company-admin': 'billing.subscription.errors.notAdmin',
  'billing-not-configured': 'billing.subscription.errors.notConfigured',
  'no-billing-account': 'billing.subscription.errors.noAccount',
  'email-not-verified': 'emailCheck.required',
});

export function billingErrorKey(error) {
  return ERROR_KEYS[clean(error?.details?.reason)] || 'billing.subscription.errors.failed';
}

// Retour depuis Stripe : ?billing=success|cancel|portal (puis retiré de l'adresse).
export function billingReturnState(search) {
  const value = new URLSearchParams(search || '').get('billing');
  return ['success', 'cancel', 'portal'].includes(value) ? value : null;
}
