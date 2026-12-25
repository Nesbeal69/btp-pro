// Formules Essentiel / Équipe / Pro / Entreprise — copie navigateur des règles appliquées par le serveur.
//
// La source de vérité est côté serveur : Cloud Functions (functions/billingPlans.js,
// functions/projectAdmin.js) et règles Firestore. Ce module sert seulement à prévenir
// l'utilisateur avant d'envoyer une action qui serait refusée (bouton verrouillé, message,
// lien vers Pro). Il n'existe plus d'interrupteur d'environnement : les limites sont toujours
// actives, et le serveur les impose de toute façon.
// src/utils/billingPlans.test.js vérifie que cette copie reste alignée sur celle du serveur.

import { countsAsMission, countsAsSeat } from './projectAssignments.js';

export const BILLING_PLAN_IDS = Object.freeze({
  ESSENTIEL: 'essentiel', EQUIPE: 'equipe', PRO: 'pro', ENTREPRISE: 'entreprise',
});
// Essentiel est gratuit (sans abonnement) ; les autres formules sont payantes. Du plus petit au plus grand.
export const PAID_BILLING_PLAN_IDS = Object.freeze([BILLING_PLAN_IDS.EQUIPE, BILLING_PLAN_IDS.PRO, BILLING_PLAN_IDS.ENTREPRISE]);
const PLAN_ORDER = Object.freeze([BILLING_PLAN_IDS.ESSENTIEL, ...PAID_BILLING_PLAN_IDS]);
// Formules complètes : multi-équipes, rôles de pilotage et de bureau, délégation d'administrateurs.
export const FULL_BILLING_PLAN_IDS = Object.freeze([BILLING_PLAN_IDS.PRO, BILLING_PLAN_IDS.ENTREPRISE]);

// Outils terrain inclus dans toutes les formules.
export const FIELD_FEATURES = Object.freeze([
  'planning', 'pointage', 'reclamations', 'requests', 'security', 'chat', 'help',
]);
// Onglets ouverts dès la première formule payante (Équipe). Contrôle réel : firestore.rules, storage.rules, Cloud Functions.
export const PAID_FEATURES = Object.freeze(['tools', 'quitus']);
export const FIRST_PAID_PLAN_ID = PAID_BILLING_PLAN_IDS[0];
const PAID_PLAN_FEATURES = Object.freeze([...FIELD_FEATURES, ...PAID_FEATURES]);

const GIGABYTE = 1024 ** 3;

// null = illimité.
export const BILLING_PLANS = Object.freeze({
  essentiel: Object.freeze({
    id: 'essentiel',
    maxActiveProjects: 1,
    maxTeamsPerProject: 1,
    maxTeamLeadsPerProject: 1,
    // Membres approuvés hors administrateur (chef d'équipe compris) : 1 admin + 5 = 6 comptes.
    maxMembersPerProject: 5,
    // Intérimaires / externes en cours (sans place de membre) : garde-fou contre le contournement.
    maxMissionsPerProject: 3,
    // Personnes de l'entreprise, administrateurs compris (compté par le serveur seulement).
    maxAccounts: 6,
    maxStorageBytes: 1 * GIGABYTE,
    features: FIELD_FEATURES,
  }),
  equipe: Object.freeze({
    id: 'equipe',
    maxActiveProjects: 3,
    maxTeamsPerProject: 1,
    maxTeamLeadsPerProject: 1,
    maxMembersPerProject: null,
    maxMissionsPerProject: null,
    maxAccounts: 12,
    maxStorageBytes: 10 * GIGABYTE,
    features: PAID_PLAN_FEATURES,
  }),
  // Pro souscrit avant les plafonds de comptes : sans limite (décidé par le serveur, accountLimit).
  pro: Object.freeze({
    id: 'pro',
    maxActiveProjects: null,
    maxTeamsPerProject: null,
    maxTeamLeadsPerProject: null,
    maxMembersPerProject: null,
    maxMissionsPerProject: null,
    maxAccounts: 30,
    maxStorageBytes: 50 * GIGABYTE,
    features: PAID_PLAN_FEATURES,
  }),
  entreprise: Object.freeze({
    id: 'entreprise',
    maxActiveProjects: null,
    maxTeamsPerProject: null,
    maxTeamLeadsPerProject: null,
    maxMembersPerProject: null,
    maxMissionsPerProject: null,
    maxAccounts: 75,
    maxStorageBytes: 200 * GIGABYTE,
    features: PAID_PLAN_FEATURES,
  }),
});

// Rôles terrain attribuables. Essentiel et Équipe : ni direction de chantier ni bureau de coordination.
export const ALL_TERRAIN_ROLES = Object.freeze([
  'chef_equipe', 'compagnon', 'compagnon_interimaire', 'intervenant', 'direction_chantier', 'bureau_coordination',
]);
export const ESSENTIEL_TERRAIN_ROLES = Object.freeze(['chef_equipe', 'compagnon', 'compagnon_interimaire', 'intervenant']);

export const BILLING_ACTIONS = Object.freeze({
  CREATE_PROJECT: 'createProject',
  CREATE_TEAM: 'createTeam',
  ASSIGN_TEAM_LEAD: 'assignTeamLead',
  ASSIGN_PRO_ROLE: 'assignProRole',
  ADD_MEMBER: 'addMember',
  ADD_MISSION: 'addMission',
  DELEGATE_ADMIN: 'delegateAdmin',
  ADD_ACCOUNT: 'addAccount',
  ADD_COMPANY_MISSION: 'addCompanyMission',
  ADD_STORAGE: 'addStorage',
  USE_PAID_FEATURE: 'usePaidFeature',
});

const LIMIT_BY_ACTION = {
  createProject: 'maxActiveProjects',
  createTeam: 'maxTeamsPerProject',
  assignTeamLead: 'maxTeamLeadsPerProject',
  addMember: 'maxMembersPerProject',
  addMission: 'maxMissionsPerProject',
};

// Codes renvoyés par les Cloud Functions (details.reason) → action affichée à l'utilisateur.
export const LIMIT_REASON_ACTIONS = Object.freeze({
  'limit-projects': BILLING_ACTIONS.CREATE_PROJECT,
  'limit-teams': BILLING_ACTIONS.CREATE_TEAM,
  'limit-team-leads': BILLING_ACTIONS.ASSIGN_TEAM_LEAD,
  'role-requires-pro': BILLING_ACTIONS.ASSIGN_PRO_ROLE,
  'limit-members': BILLING_ACTIONS.ADD_MEMBER,
  'limit-missions': BILLING_ACTIONS.ADD_MISSION,
  'delegation-requires-pro': BILLING_ACTIONS.DELEGATE_ADMIN,
  'limit-accounts': BILLING_ACTIONS.ADD_ACCOUNT,
  'limit-company-missions': BILLING_ACTIONS.ADD_COMPANY_MISSION,
  'limit-storage': BILLING_ACTIONS.ADD_STORAGE,
  'feature-requires-paid-plan': BILLING_ACTIONS.USE_PAID_FEATURE,
});

// Chantier sans champ `billingPlan` : Essentiel, compté comme les autres (comme le serveur).
export const DEFAULT_BILLING_PLAN_ID = BILLING_PLAN_IDS.ESSENTIEL;

const clean = value => String(value ?? '').trim();
const upper = value => clean(value).toUpperCase();

export function billingPlanId(value) {
  const id = clean(value).toLowerCase();
  return BILLING_PLANS[id] ? id : null;
}

// Formule d'un chantier : la sienne, sinon Essentiel ; null sans chantier.
export function projectBillingPlanId(project) {
  if (!project) return null;
  return billingPlanId(project.billingPlan) || DEFAULT_BILLING_PLAN_ID;
}

export function resolveBillingPlan({ project = null } = {}) {
  const id = projectBillingPlanId(project);
  return id ? BILLING_PLANS[id] : null;
}

export function isArchivedProject(project) {
  return clean(project?.status).toLowerCase() === 'archived';
}

// Lecture seule : chantier en trop après la fin d'un abonnement (functions/projectLock.js).
export function isReadOnlyProject(project) {
  return clean(project?.status).toLowerCase() === 'readonly';
}

// Archivé ou en lecture seule : consultable, plus aucune écriture (règles et fonctions refusent aussi).
export function isClosedProject(project) {
  return isArchivedProject(project) || isReadOnlyProject(project);
}

export function canUpgradeToPro(planId) {
  return billingPlanId(planId) === BILLING_PLAN_IDS.ESSENTIEL;
}

export function isFeatureIncluded(plan, feature) {
  return !plan || plan.features.includes(feature);
}

// Onglet fermé par la formule du chantier. Ne dit rien des droits de la personne (hasAccess, canManageQuitus).
export function isPaidFeatureLocked(project, feature) {
  return PAID_FEATURES.includes(feature) && !isFeatureIncluded(resolveBillingPlan({ project }), feature);
}

export function allowedTerrainRoles(planId) {
  return hasFullPlan(planId) ? ALL_TERRAIN_ROLES : ESSENTIEL_TERRAIN_ROLES;
}

// Sans formule connue (chargement) : comme Pro, le serveur décide.
export function hasFullPlan(planId) {
  return FULL_BILLING_PLAN_IDS.includes(billingPlanId(planId) || BILLING_PLAN_IDS.PRO);
}

// Formule à mettre en avant quand une limite est atteinte : la plus petite qui la lève.
const NEEDS_FULL_PLAN = [BILLING_ACTIONS.CREATE_TEAM, BILLING_ACTIONS.ASSIGN_TEAM_LEAD, BILLING_ACTIONS.ASSIGN_PRO_ROLE, BILLING_ACTIONS.DELEGATE_ADMIN];
export function suggestedPlanId(action, currentPlanId) {
  const current = billingPlanId(currentPlanId) || BILLING_PLAN_IDS.ESSENTIEL;
  if (NEEDS_FULL_PLAN.includes(action) && !hasFullPlan(current)) return BILLING_PLAN_IDS.PRO;
  return PLAN_ORDER[Math.min(PLAN_ORDER.indexOf(current) + 1, PLAN_ORDER.length - 1)];
}

export function isTerrainRoleAllowed(planId, role) {
  return allowedTerrainRoles(planId).includes(clean(role).toLowerCase());
}

// ---- Comptages (mêmes périmètres que le serveur) ----

// Chantiers comptés ensemble, archivés compris : ceux de l'entreprise (rattachés, payés par elle ou créés par son
// propriétaire), sinon ceux du compte. Un chantier d'une autre entreprise n'en fait pas partie (companyScope.js).
function ownedProjects(projects, { uid, companyId, ownerUid } = {}) {
  const company = clean(companyId);
  const creator = clean(company ? ownerUid || uid : uid);
  return (projects || []).filter(project => {
    if (!project) return false;
    const links = [project.companyId, project.billingCompanyId].map(clean).filter(Boolean);
    if (company && links.some(id => id !== company)) return false;
    return Boolean((company && links.length) || (creator && clean(project.createdByUid) === creator));
  });
}

// Chantiers actifs comptés dans le quota (ni archivés, ni en lecture seule).
export function countActiveProjects(projects, scope = {}) {
  return ownedProjects(projects, scope).filter(project => !isClosedProject(project)).length;
}

// Formule du compte : la plus grande de ses chantiers,
// null s'il n'en a créé aucun.
export function accountBillingPlanId(projects, scope = {}) {
  const ids = ownedProjects(projects, scope).map(projectBillingPlanId);
  return [...PLAN_ORDER].reverse().find(id => ids.includes(id)) || null;
}

export function countActiveTeams(teams, projectCode) {
  const code = upper(projectCode);
  return (teams || []).filter(team => team && upper(team.projectCode) === code
    && clean(team.status).toLowerCase() === 'active').length;
}

// Membres du chantier occupant une place : adhésions approuvées, hors administrateur, salariés
// (sans type = salarié, anciens membres). Intérimaires et externes n'occupent pas de place.
export function countApprovedMembers(memberships, projectCode) {
  const code = upper(projectCode);
  return (memberships || []).filter(membership => membership
    && upper(membership.projectCode) === code
    && countsAsSeat(membership)).length;
}

// Missions en cours du chantier (intérimaires / externes), comptées dans le garde-fou Essentiel.
export function countActiveMissions(memberships, projectCode) {
  const code = upper(projectCode);
  return (memberships || []).filter(membership => membership
    && upper(membership.projectCode) === code
    && countsAsMission(membership)).length;
}

// Chefs d'équipe du chantier : adhésions approuvées, non administrateur, terrainRole chef_equipe.
export function countTeamLeads(memberships, projectCode) {
  const code = upper(projectCode);
  return (memberships || []).filter(membership => membership
    && upper(membership.projectCode) === code
    && clean(membership.status).toLowerCase() === 'approved'
    && clean(membership.chantierRole).toLowerCase() !== 'admin'
    && clean(membership.terrainRole).toLowerCase() === 'chef_equipe').length;
}

// ---- Contrôle centralisé ----

/**
 * Vérifie une action au regard de la formule. `used` = nombre actuel, `adding` = nombre ajouté par l'action.
 * Toujours appliqué ; le serveur refuse de toute façon une action au-delà de la limite.
 */
export function checkBillingLimit({ action, plan, used = 0, adding = 1 } = {}) {
  const limitKey = LIMIT_BY_ACTION[action];
  if (!limitKey) throw new TypeError(`Unknown billing action: ${action}`);
  const limit = plan ? plan[limitKey] : null;
  const exceeded = limit != null && Number(used) + Number(adding) > limit;
  return { action, planId: plan?.id ?? null, limit, used: Number(used), allowed: !exceeded };
}

// Comptes renvoyés par le serveur après un ajout : { used, limit } à signaler dès 80 %, sinon null.
export function accountsNearLimit(accounts) {
  const { used, limit } = accounts || {};
  return limit > 0 && used >= limit * 0.8 ? { used, limit } : null;
}

// Erreur d'une Cloud Function → action de formule concernée (ou null si ce n'est pas une limite).
export function billingActionFromError(error) {
  const reason = clean(error?.details?.reason);
  return LIMIT_REASON_ACTIONS[reason] || null;
}

// ---- Formule réelle du compte (même ordre que le serveur, functions/projectAdmin.js accountPlan) ----

// Statuts Stripe qui appliquent la formule payée (copie de functions/billingPlans.js).
// Jours de grâce en cas de retard de paiement (affichés dans les CGU), alignés sur le serveur.
// Délai pour choisir les chantiers gardés actifs après la fin d'un abonnement (functions/projectLock.js).
export const PROJECT_CHOICE_DAYS = 15;
export const PAYMENT_GRACE_DAYS = Object.freeze({ charge_automatically: 15, send_invoice: 30 });

export const PAID_SUBSCRIPTION_STATUSES = Object.freeze(['active', 'trialing']);

// Entreprise déjà passée par Stripe : formule de l'abonnement (Essentiel si impayé / résilié), sinon null.
// Paiement en retard : la formule payée reste appliquée jusqu'à la fin du délai de grâce (graceUntil).
export function paymentGraceEnd(company, now = Date.now()) {
  const value = company?.graceUntil;
  const end = typeof value?.toMillis === 'function' ? value.toMillis() : Number(value?.seconds) * 1000;
  return clean(company?.subscriptionStatus) === 'past_due' && end > now ? new Date(end) : null;
}

export function companyBillingPlanId(company) {
  const status = clean(company?.subscriptionStatus);
  if (!status) return null;
  return PAID_SUBSCRIPTION_STATUSES.includes(status) || paymentGraceEnd(company) ? (billingPlanId(company.plan) || BILLING_PLAN_IDS.ESSENTIEL) : BILLING_PLAN_IDS.ESSENTIEL;
}

// Source unique pour l'affichage et le quota de création : abonnement de l'entreprise, sinon formule
// des chantiers créés par le compte, sinon Essentiel.
export function effectiveAccountPlanId({ company = null, projects = [], uid = '' } = {}) {
  return companyBillingPlanId(company) || accountBillingPlanId(projects, { uid }) || BILLING_PLAN_IDS.ESSENTIEL;
}
