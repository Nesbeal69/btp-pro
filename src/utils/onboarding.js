// Parcours d'accueil d'un compte créateur (page /onboarding). Les décisions sont prises côté serveur
// (functions/onboarding.js) ; ce module gère l'affichage : étapes, brouillon local, attente du webhook.
import { PAID_SUBSCRIPTION_STATUSES } from './billingSubscription.js';
import { EMPTY_CHANTIER_DETAILS } from './chantierDetails.js';

export const ONBOARDING_PATHS = Object.freeze(['solo', 'company']);
// Formule proposée par défaut selon le parcours (l'autre reste possible).
export const DEFAULT_PLAN_BY_PATH = Object.freeze({ solo: 'essentiel', company: 'pro' });
export const OPEN_ONBOARDING_STATUSES = Object.freeze(['pending', 'awaiting_payment']);
// Au-delà, l'écran de synchronisation propose de continuer (l'écoute de l'abonnement se poursuit).
export const PAYMENT_SYNC_TIMEOUT_MS = 60_000;
export const COMPANY_LIMITS = Object.freeze({ legalName: 120 });

const clean = value => String(value ?? '').trim();

// Compte créateur dont l'accueil n'est pas terminé. Les comptes invités et ceux créés avant
// l'accueil n'ont pas de champ `onboarding` : ils vont directement au tableau de bord.
export function onboardingPending(user) {
  return Boolean(user)
    && clean(user.status) === 'approved'
    && OPEN_ONBOARDING_STATUSES.includes(clean(user.onboarding?.status));
}

// L'abonnement ne fait pas partie de l'accueil : il se choisit ensuite dans l'application.
export function onboardingSteps(path) {
  return path === 'company' ? ['path', 'company', 'chantier'] : ['path', 'chantier'];
}

// Même contrôle que parseCompany (functions/onboarding.js) : { legalName?, siret? } → motif.
export function companyErrors({ legalName, siret } = {}, path) {
  const errors = {};
  const name = clean(legalName);
  const digits = String(siret ?? '').replace(/\s+/g, '');
  if (path === 'company' && !name) errors.legalName = 'required';
  else if (name.length > COMPANY_LIMITS.legalName) errors.legalName = 'tooLong';
  if (digits && !/^\d{14}$/.test(digits)) errors.siret = 'invalid';
  return errors;
}

// État de l'attente après Stripe : 'paid' (abonnement actif), 'slow' (webhook pas encore arrivé
// après le délai), 'waiting'. Le paiement n'est jamais déduit de l'adresse de retour.
export function paymentSyncState(company, { startedAt, now }) {
  if (PAID_SUBSCRIPTION_STATUSES.includes(clean(company?.subscriptionStatus))) return 'paid';
  return Number(now) - Number(startedAt) >= PAYMENT_SYNC_TIMEOUT_MS ? 'slow' : 'waiting';
}

// ---------- Brouillon (navigateur seulement) ----------

const DRAFT_PREFIX = 'batirplus_onboarding_';
export const draftKey = uid => `${DRAFT_PREFIX}${clean(uid)}`;

export function emptyDraft(chantier = {}) {
  return {
    step: 'path',
    path: '',
    legalName: '',
    siret: '',
    chantier: { ...EMPTY_CHANTIER_DETAILS, ...chantier },
  };
}

// Brouillon relu tel quel s'il est cohérent ; sinon un brouillon vide (jamais d'erreur).
export function loadDraft(storage, uid, fallbackChantier = {}) {
  const base = emptyDraft(fallbackChantier);
  try {
    const parsed = JSON.parse(storage?.getItem(draftKey(uid)) || 'null');
    if (!parsed || typeof parsed !== 'object') return base;
    const path = ONBOARDING_PATHS.includes(parsed.path) ? parsed.path : '';
    const steps = onboardingSteps(path);
    return {
      ...base,
      path,
      // Ancienne étape « plan » (brouillon antérieur) : retour à la dernière étape du parcours.
      step: !path ? 'path' : parsed.step === 'plan' ? steps.at(-1) : steps.includes(parsed.step) ? parsed.step : 'path',
      legalName: clean(parsed.legalName).slice(0, COMPANY_LIMITS.legalName),
      siret: clean(parsed.siret).slice(0, 20),
      chantier: { ...base.chantier, ...Object.fromEntries(Object.keys(EMPTY_CHANTIER_DETAILS)
        .filter(key => typeof parsed.chantier?.[key] === 'string')
        .map(key => [key, parsed.chantier[key]])) },
    };
  } catch {
    return base;
  }
}

export function saveDraft(storage, uid, draft) {
  try {
    storage?.setItem(draftKey(uid), JSON.stringify(draft));
  } catch {
    // Stockage plein ou désactivé : le parcours continue sans brouillon.
  }
}

export function clearDraft(storage, uid) {
  try {
    storage?.removeItem(draftKey(uid));
  } catch {
    // Rien à faire.
  }
}

const ERROR_KEYS = Object.freeze({
  'invalid-details': 'onboarding.errors.invalid',
  'onboarding-closed': 'onboarding.errors.closed',
  'project-not-found': 'onboarding.errors.projectMissing',
  'company-not-owned': 'onboarding.errors.notOwner',
  'not-company-admin': 'onboarding.errors.notOwner',
  'not-company-owner': 'onboarding.errors.notOwner',
});

export function onboardingErrorKey(error) {
  return ERROR_KEYS[clean(error?.details?.reason)] || 'onboarding.errors.failed';
}
