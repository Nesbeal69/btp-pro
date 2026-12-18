// Formules Essentiel / Pro : règles appliquées côté serveur (source de vérité).
// La copie navigateur (src/utils/billingPlans.js) sert seulement à prévenir l'utilisateur ;
// src/utils/billingPlans.test.js vérifie que les deux restent alignées.

const PLAN_IDS = Object.freeze({ ESSENTIEL: "essentiel", PRO: "pro" });

// null = illimité.
const PLAN_LIMITS = Object.freeze({
  essentiel: Object.freeze({ maxActiveProjects: 1, maxActiveTeamsPerProject: 1, maxTeamLeadsPerProject: 1 }),
  pro: Object.freeze({ maxActiveProjects: null, maxActiveTeamsPerProject: null, maxTeamLeadsPerProject: null }),
});

// Rôles terrain attribuables selon la formule. L'administrateur (chantierRole « admin ») est à part.
const ALL_TERRAIN_ROLES = Object.freeze([
  "chef_equipe", "compagnon", "compagnon_interimaire", "intervenant", "direction_chantier", "bureau_coordination",
]);
const ESSENTIEL_TERRAIN_ROLES = Object.freeze(["chef_equipe", "compagnon", "compagnon_interimaire", "intervenant"]);

// Chantiers antérieurs aux formules (sans billingPlan) : Pro.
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

function isArchived(project) {
  return clean(project?.status).toLowerCase() === "archived";
}

// Formule d'un compte d'après les chantiers qu'il a créés (archivés compris) : Pro si l'un l'est.
function accountPlanId(ownedProjects) {
  const ids = (ownedProjects || []).filter(Boolean).map(projectPlanId);
  if (ids.includes(PLAN_IDS.PRO)) return PLAN_IDS.PRO;
  return ids.length ? PLAN_IDS.ESSENTIEL : null;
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
  ROLE: "role-requires-pro",
});

module.exports = {
  PLAN_IDS,
  PLAN_LIMITS,
  ALL_TERRAIN_ROLES,
  ESSENTIEL_TERRAIN_ROLES,
  LEGACY_PLAN_ID,
  LIMIT_REASONS,
  planId,
  projectPlanId,
  isArchived,
  accountPlanId,
  allowedTerrainRoles,
  exceeds,
};
