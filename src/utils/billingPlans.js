// Structure d'abonnement — EN VEILLE.
//
// Deux formules (« essentiel », « pro ») et un contrôle centralisé des limites. Tant que
// l'interrupteur global est désactivé (par défaut), aucune limite ne bloque quoi que ce soit :
// `checkBillingLimit` renvoie toujours `allowed: true` et indique seulement si la limite serait
// dépassée (`wouldExceed`).
//
// Activation (plus tard, après décision) : VITE_BILLING_ENFORCEMENT_ENABLED=true au build Vite.
// Ce contrôle est un confort d'interface : une vraie limite devra aussi être imposée côté serveur
// (règles Firestore / Cloud Functions) à partir d'une formule que l'utilisateur ne peut pas modifier.

export const BILLING_PLAN_IDS = Object.freeze({ ESSENTIEL: 'essentiel', PRO: 'pro' });

// Outils terrain inclus dans les deux formules, sans retrait de fonctionnalité.
export const FIELD_FEATURES = Object.freeze([
  'planning', 'pointage', 'reclamations', 'requests', 'tools', 'security', 'chat', 'help',
]);

// null = illimité.
export const BILLING_PLANS = Object.freeze({
  essentiel: Object.freeze({
    id: 'essentiel',
    maxActiveProjects: 1,
    maxTeamsPerProject: 1,
    maxTeamLeadsPerProject: 1,
    features: FIELD_FEATURES,
  }),
  pro: Object.freeze({
    id: 'pro',
    maxActiveProjects: null,
    maxTeamsPerProject: null,
    maxTeamLeadsPerProject: null,
    features: FIELD_FEATURES,
  }),
});

export const BILLING_ACTIONS = Object.freeze({
  CREATE_PROJECT: 'createProject',
  CREATE_TEAM: 'createTeam',
  ASSIGN_TEAM_LEAD: 'assignTeamLead',
});

const LIMIT_BY_ACTION = {
  createProject: 'maxActiveProjects',
  createTeam: 'maxTeamsPerProject',
  assignTeamLead: 'maxTeamLeadsPerProject',
};

function viteEnv() {
  try {
    return import.meta.env || {};
  } catch {
    return {};
  }
}

// Interrupteur global : seule la valeur exacte « true » l'active. Absent, vide ou autre → désactivé.
export function isBillingEnforcementEnabled(env = viteEnv()) {
  return String(env?.VITE_BILLING_ENFORCEMENT_ENABLED ?? '').trim().toLowerCase() === 'true';
}

export const BILLING_ENFORCEMENT_ENABLED = isBillingEnforcementEnabled();

// Chantiers créés avant les formules (sans champ `billingPlan`) : formule Pro, sans rien écrire en base.
// Tout nouveau chantier enregistre une formule explicite, ce repli ne vaut donc que pour l'existant.
export const LEGACY_BILLING_PLAN_ID = BILLING_PLAN_IDS.PRO;

export function billingPlanId(value) {
  const id = String(value ?? '').trim().toLowerCase();
  return BILLING_PLANS[id] ? id : null;
}

// Formule d'un chantier : la sienne, sinon Pro s'il est antérieur aux formules ; null sans chantier.
export function projectBillingPlanId(project) {
  if (!project) return null;
  return billingPlanId(project.billingPlan) || LEGACY_BILLING_PLAN_ID;
}

// Formule applicable : chantier (explicite), puis compte, puis repli « existant » du chantier.
// Ni chantier ni formule → null, c'est-à-dire aucune limite.
export function resolveBillingPlan({ project = null, user = null } = {}) {
  const id = billingPlanId(project?.billingPlan) || billingPlanId(user?.billingPlan)
    || projectBillingPlanId(project);
  return id ? BILLING_PLANS[id] : null;
}

export function canUpgradeToPro(planId) {
  return billingPlanId(planId) === BILLING_PLAN_IDS.ESSENTIEL;
}

export function isFeatureIncluded(plan, feature) {
  return !plan || plan.features.includes(feature);
}

// ---- Comptages (données déjà chargées par l'application) ----

const clean = value => String(value ?? '').trim();
const upper = value => clean(value).toUpperCase();

// Chantiers actifs rattachés au même périmètre : même entreprise (mode entreprise),
// sinon créés ou possédés par l'utilisateur. Un chantier sans statut est actif.
function ownedActiveProjects(projects, { uid, companyId = null } = {}) {
  const ownerUid = clean(uid);
  const company = clean(companyId);
  return (projects || []).filter(project => {
    if (!project || ['archived', 'closed', 'inactive'].includes(clean(project.status).toLowerCase())) return false;
    if (company && clean(project.companyId) === company) return true;
    return Boolean(ownerUid) && (clean(project.ownerId) === ownerUid || clean(project.createdByUid) === ownerUid);
  });
}

export function countActiveProjects(projects, scope = {}) {
  return ownedActiveProjects(projects, scope).length;
}

// Formule du compte, déduite des chantiers actifs qu'il possède : Pro si l'un d'eux l'est (ou est
// antérieur aux formules), Essentiel si tous le sont, null s'il n'en possède aucun.
export function accountBillingPlanId(projects, scope = {}) {
  const ids = ownedActiveProjects(projects, scope).map(projectBillingPlanId);
  if (ids.includes(BILLING_PLAN_IDS.PRO)) return BILLING_PLAN_IDS.PRO;
  return ids.length ? BILLING_PLAN_IDS.ESSENTIEL : null;
}

export function countActiveTeams(teams, projectCode) {
  const code = upper(projectCode);
  return (teams || []).filter(team => team && upper(team.projectCode) === code
    && clean(team.status).toLowerCase() === 'active').length;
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
 * Interrupteur désactivé (défaut) : toujours autorisé ; `wouldExceed` indique seulement ce qui bloquerait.
 */
export function checkBillingLimit({
  action, plan, used = 0, adding = 1, enforced = BILLING_ENFORCEMENT_ENABLED,
} = {}) {
  const limitKey = LIMIT_BY_ACTION[action];
  if (!limitKey) throw new TypeError(`Unknown billing action: ${action}`);
  const limit = plan ? plan[limitKey] : null;
  const wouldExceed = limit != null && Number(used) + Number(adding) > limit;
  return {
    action,
    planId: plan?.id ?? null,
    limit,
    used: Number(used),
    wouldExceed,
    enforced: Boolean(enforced),
    allowed: !(enforced && wouldExceed),
  };
}
