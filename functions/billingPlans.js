// Formules Essentiel / Pro : règles appliquées côté serveur (source de vérité).
// La copie navigateur (src/utils/billingPlans.js) sert seulement à prévenir l'utilisateur ;
// src/utils/billingPlans.test.js vérifie que les deux restent alignées.

const PLAN_IDS = Object.freeze({ ESSENTIEL: "essentiel", PRO: "pro" });
// Essentiel est gratuit (sans abonnement) ; Pro est la seule formule payante.
const PAID_PLAN_IDS = Object.freeze([PLAN_IDS.PRO]);

// null = illimité.
// maxMembersPerProject : membres approuvés hors administrateur (chef d'équipe compris).
// Essentiel (gratuit) : 1 administrateur + 5 membres, soit 6 comptes au plus.
// maxMissionsPerProject : intérimaires / externes actifs (sans place de membre, date de fin obligatoire).
// Garde-fou Essentiel : la mission ne doit pas servir à contourner la limite de membres.
const PLAN_LIMITS = Object.freeze({
  essentiel: Object.freeze({
    maxActiveProjects: 1, maxActiveTeamsPerProject: 1, maxTeamLeadsPerProject: 1, maxMembersPerProject: 5, maxMissionsPerProject: 3,
  }),
  pro: Object.freeze({
    maxActiveProjects: null, maxActiveTeamsPerProject: null, maxTeamLeadsPerProject: null, maxMembersPerProject: null, maxMissionsPerProject: null,
  }),
});

// Rôles terrain attribuables selon la formule. L'administrateur (chantierRole « admin ») est à part.
const ALL_TERRAIN_ROLES = Object.freeze([
  "chef_equipe", "compagnon", "compagnon_interimaire", "intervenant", "direction_chantier", "bureau_coordination",
]);
const ESSENTIEL_TERRAIN_ROLES = Object.freeze(["chef_equipe", "compagnon", "compagnon_interimaire", "intervenant"]);

// Rôles de pilotage : administrent le chantier. Seul un administrateur (chantier ou entreprise) les
// attribue, les retire ou révoque la personne.
const PILOT_TERRAIN_ROLES = Object.freeze(["direction_chantier"]);
// Rôles sans équipe.
const NON_FIELD_TERRAIN_ROLES = Object.freeze(["direction_chantier", "bureau_coordination"]);

// Chantiers antérieurs aux formules (sans billingPlan) : Pro pour eux-mêmes seulement. Ils restent isolés :
// ils ne donnent pas Pro au compte (donc aux nouveaux chantiers) et ne comptent pas dans son quota.
const LEGACY_PLAN_ID = PLAN_IDS.PRO;

const clean = value => String(value ?? "").trim();

function planId(value) {
  const id = clean(value).toLowerCase();
  return PLAN_LIMITS[id] ? id : null;
}

function projectPlanId(project) {
  if (!project) return null;
  return planId(project.billingPlan) || LEGACY_PLAN_ID;
}

function isLegacyProject(project) {
  return Boolean(project) && !planId(project.billingPlan);
}

// Chantiers actifs du compte comptés dans le quota (les chantiers historiques sont exclus).
function countsTowardQuota(project) {
  return Boolean(project) && !isArchived(project) && !isLegacyProject(project);
}

function isArchived(project) {
  return clean(project?.status).toLowerCase() === "archived";
}

// Formule d'un compte d'après les chantiers qu'il a créés (archivés compris, historiques exclus) :
// Pro si l'un l'est.
function accountPlanId(ownedProjects) {
  const ids = (ownedProjects || []).filter(project => project && !isLegacyProject(project)).map(projectPlanId);
  if (ids.includes(PLAN_IDS.PRO)) return PLAN_IDS.PRO;
  return ids.length ? PLAN_IDS.ESSENTIEL : null;
}

// Abonnement Stripe d'une entreprise : seuls ces statuts donnent la formule payée ; tout autre statut
// (paiement en retard ou échoué, résilié, inachevé) ramène aux limites Essentiel.
const PAID_SUBSCRIPTION_STATUSES = Object.freeze(["active", "trialing"]);

function subscriptionPlanId(plan, status) {
  return PAID_SUBSCRIPTION_STATUSES.includes(clean(status)) ? (planId(plan) || PLAN_IDS.ESSENTIEL) : PLAN_IDS.ESSENTIEL;
}

// Formule d'une entreprise déjà passée par Stripe (subscriptionStatus renseigné), sinon null :
// les comptes qui n'ont jamais souscrit gardent la règle d'avant (formule de leurs chantiers).
function companyPlanId(company) {
  if (!company || !clean(company.subscriptionStatus)) return null;
  return subscriptionPlanId(company.plan, company.subscriptionStatus);
}

function allowedTerrainRoles(plan) {
  return projectPlanIdOrPro(plan) === PLAN_IDS.ESSENTIEL ? ESSENTIEL_TERRAIN_ROLES : ALL_TERRAIN_ROLES;
}

function projectPlanIdOrPro(plan) {
  return planId(plan) || PLAN_IDS.PRO;
}

function exceeds(plan, limitKey, used, adding = 1) {
  const limit = PLAN_LIMITS[projectPlanIdOrPro(plan)][limitKey];
  return { limit, exceeded: limit != null && Number(used) + Number(adding) > limit };
}

// Codes d'erreur stables, lus par le navigateur pour afficher le bon message et le lien vers Pro.
const LIMIT_REASONS = Object.freeze({
  PROJECTS: "limit-projects",
  TEAMS: "limit-teams",
  TEAM_LEADS: "limit-team-leads",
  MEMBERS: "limit-members",
  MISSIONS: "limit-missions",
  ROLE: "role-requires-pro",
  DELEGATION: "delegation-requires-pro",
});

module.exports = {
  PLAN_IDS,
  PAID_PLAN_IDS,
  PLAN_LIMITS,
  ALL_TERRAIN_ROLES,
  ESSENTIEL_TERRAIN_ROLES,
  PILOT_TERRAIN_ROLES,
  NON_FIELD_TERRAIN_ROLES,
  LEGACY_PLAN_ID,
  LIMIT_REASONS,
  PAID_SUBSCRIPTION_STATUSES,
  planId,
  subscriptionPlanId,
  companyPlanId,
  projectPlanId,
  isArchived,
  isLegacyProject,
  countsTowardQuota,
  accountPlanId,
  allowedTerrainRoles,
  exceeds,
};
