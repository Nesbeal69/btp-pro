// Formules Essentiel / Équipe / Pro / Entreprise : règles appliquées côté serveur (source de vérité).
// La copie navigateur (src/utils/billingPlans.js) sert seulement à prévenir l'utilisateur ;
// src/utils/billingPlans.test.js vérifie que les deux restent alignées.

const PLAN_IDS = Object.freeze({ ESSENTIEL: "essentiel", EQUIPE: "equipe", PRO: "pro", ENTREPRISE: "entreprise" });
// Essentiel est gratuit (sans abonnement) ; les autres formules sont payantes. Du plus petit au plus grand.
const PAID_PLAN_IDS = Object.freeze([PLAN_IDS.EQUIPE, PLAN_IDS.PRO, PLAN_IDS.ENTREPRISE]);
const PLAN_ORDER = Object.freeze([PLAN_IDS.ESSENTIEL, ...PAID_PLAN_IDS]);

// Formules complètes : multi-équipes, rôles de pilotage et de bureau, délégation d'administrateurs.
const FULL_PLAN_IDS = Object.freeze([PLAN_IDS.PRO, PLAN_IDS.ENTREPRISE]);

// Onglets Outillage et Quitus : inclus dès la première formule payante (Équipe). Même contrôle dans firestore.rules
// (projectHasPaidTabs) et storage.rules.
const PAID_FEATURES = Object.freeze(["tools", "quitus"]);

function hasPaidFeatures(plan) {
  return planOrDefault(plan) !== PLAN_IDS.ESSENTIEL;
}

// Version des offres portée par l'abonnement Stripe (metadata.offersVersion). Les abonnements Pro souscrits
// avant les plafonds de comptes n'en ont pas : ils gardent « membres sans limite », comme promis à l'achat.
const OFFERS_VERSION = "2";

const GIGABYTE = 1024 ** 3;

// null = illimité.
// maxMembersPerProject : membres approuvés hors administrateur (chef d'équipe compris).
// Essentiel (gratuit) : 1 administrateur + 5 membres, soit 6 comptes au plus.
// maxAccounts : personnes de l'entreprise, tous chantiers confondus, administrateurs compris (accountQuota.js).
// maxMissionsPerProject : intérimaires / externes actifs (sans place de membre, date de fin obligatoire).
// maxStorageBytes : fichiers de l'entreprise, tous chantiers confondus (storageQuota.js).
// Garde-fou Essentiel : la mission ne doit pas servir à contourner la limite de membres.
const PLAN_LIMITS = Object.freeze({
  essentiel: Object.freeze({
    maxActiveProjects: 1, maxActiveTeamsPerProject: 1, maxTeamLeadsPerProject: 1, maxMembersPerProject: 5, maxMissionsPerProject: 3, maxAccounts: 6, maxStorageBytes: 1 * GIGABYTE,
  }),
  equipe: Object.freeze({
    maxActiveProjects: 3, maxActiveTeamsPerProject: 1, maxTeamLeadsPerProject: 1, maxMembersPerProject: null, maxMissionsPerProject: null, maxAccounts: 12, maxStorageBytes: 10 * GIGABYTE,
  }),
  pro: Object.freeze({
    maxActiveProjects: null, maxActiveTeamsPerProject: null, maxTeamLeadsPerProject: null, maxMembersPerProject: null, maxMissionsPerProject: null, maxAccounts: 30, maxStorageBytes: 50 * GIGABYTE,
  }),
  entreprise: Object.freeze({
    maxActiveProjects: null, maxActiveTeamsPerProject: null, maxTeamLeadsPerProject: null, maxMembersPerProject: null, maxMissionsPerProject: null, maxAccounts: 75, maxStorageBytes: 200 * GIGABYTE,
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

// Chantier sans billingPlan (antérieur aux formules) : Essentiel, compté comme les autres. Les recenser et leur donner
// une formule AVANT le déploiement : auditBillingPlans.js. Même valeur par défaut dans firestore.rules et storage.rules.
const DEFAULT_PLAN_ID = PLAN_IDS.ESSENTIEL;

const clean = value => String(value ?? "").trim();

function planId(value) {
  const id = clean(value).toLowerCase();
  return PLAN_LIMITS[id] ? id : null;
}

function projectPlanId(project) {
  if (!project) return null;
  return planOrDefault(project.billingPlan);
}

// Chantiers comptés dans le quota : ni archivés, ni en lecture seule.
function countsTowardQuota(project) {
  return Boolean(project) && !isClosed(project);
}

function isArchived(project) {
  return clean(project?.status).toLowerCase() === "archived";
}

// Lecture seule : chantier au-delà de la limite de la formule après la fin d'un abonnement (projectLock.js).
function isReadOnly(project) {
  return clean(project?.status).toLowerCase() === "readonly";
}

// Archivé ou en lecture seule : consultable, plus aucune écriture.
function isClosed(project) {
  return isArchived(project) || isReadOnly(project);
}

// Formule d'un compte d'après les chantiers qu'il a créés (archivés compris) :
// la plus grande d'entre elles.
function accountPlanId(ownedProjects) {
  const ids = (ownedProjects || []).filter(Boolean).map(projectPlanId);
  return PLAN_ORDER.findLast(id => ids.includes(id)) || null;
}

// Abonnement Stripe d'une entreprise : seuls ces statuts donnent la formule payée ; tout autre statut
// (paiement en retard ou échoué, résilié, inachevé) ramène aux limites Essentiel.
const PAID_SUBSCRIPTION_STATUSES = Object.freeze(["active", "trialing"]);

// Exception : un paiement en retard (past_due) garde la formule payée jusqu'à la fin du délai de grâce.
function subscriptionPlanId(plan, status, { graceUntil = null, now = Date.now() } = {}) {
  const applied = PAID_SUBSCRIPTION_STATUSES.includes(clean(status)) || inPaymentGrace(status, graceUntil, now);
  return applied ? (planId(plan) || PLAN_IDS.ESSENTIEL) : PLAN_IDS.ESSENTIEL;
}

// Délai de grâce : carte ou prélèvement 15 jours, facture payée par virement (bon de commande) 30 jours.
const PAYMENT_GRACE_DAYS = Object.freeze({ charge_automatically: 15, send_invoice: 30 });

function paymentGraceEnd(pastDueSince, collectionMethod) {
  const days = PAYMENT_GRACE_DAYS[clean(collectionMethod)] || PAYMENT_GRACE_DAYS.charge_automatically;
  return pastDueSince + days * 24 * 60 * 60 * 1000;
}

function inPaymentGrace(status, graceUntil, now = Date.now()) {
  const end = typeof graceUntil?.toMillis === "function" ? graceUntil.toMillis() : Number(graceUntil) || 0;
  return clean(status) === "past_due" && end > now;
}

// Plafond de comptes : celui de l'entreprise (posé côté serveur) pour une formule payée, sinon celui de la formule.
function accountLimit(plan, company) {
  const own = company?.accountLimit;
  if (plan !== PLAN_IDS.ESSENTIEL && Number.isInteger(own) && own > 0) return own;
  const id = planOrDefault(plan);
  if (id === PLAN_IDS.PRO && clean(company?.offersVersion) !== OFFERS_VERSION) return null;
  return PLAN_LIMITS[id].maxAccounts;
}

// Formule d'une entreprise déjà passée par Stripe (subscriptionStatus renseigné), sinon null :
// les comptes qui n'ont jamais souscrit gardent la règle d'avant (formule de leurs chantiers).
function companyPlanId(company, now = Date.now()) {
  if (!company || !clean(company.subscriptionStatus)) return null;
  return subscriptionPlanId(company.plan, company.subscriptionStatus, { graceUntil: company.graceUntil, now });
}

function allowedTerrainRoles(plan) {
  return isFullPlan(planOrDefault(plan)) ? ALL_TERRAIN_ROLES : ESSENTIEL_TERRAIN_ROLES;
}

function isFullPlan(plan) {
  return FULL_PLAN_IDS.includes(planId(plan));
}

function planOrDefault(plan) {
  return planId(plan) || DEFAULT_PLAN_ID;
}

// Stockage de l'entreprise en octets : valeur posée côté serveur (offre sur devis), sinon celle de la formule.
function storageLimit(plan, company) {
  const own = company?.storageLimitBytes;
  if (plan !== PLAN_IDS.ESSENTIEL && Number.isSafeInteger(own) && own > 0) return own;
  return PLAN_LIMITS[planOrDefault(plan)].maxStorageBytes;
}

function exceeds(plan, limitKey, used, adding = 1) {
  const limit = PLAN_LIMITS[planOrDefault(plan)][limitKey];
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
  ACCOUNTS: "limit-accounts",
  COMPANY_MISSIONS: "limit-company-missions",
  STORAGE: "limit-storage",
  PAID_FEATURE: "feature-requires-paid-plan",
});

module.exports = {
  PLAN_IDS,
  PAID_PLAN_IDS,
  FULL_PLAN_IDS,
  PAID_FEATURES,
  hasPaidFeatures,
  OFFERS_VERSION,
  isFullPlan,
  PLAN_LIMITS,
  ALL_TERRAIN_ROLES,
  ESSENTIEL_TERRAIN_ROLES,
  PILOT_TERRAIN_ROLES,
  NON_FIELD_TERRAIN_ROLES,
  DEFAULT_PLAN_ID,
  PLAN_ORDER,
  LIMIT_REASONS,
  PAID_SUBSCRIPTION_STATUSES,
  PAYMENT_GRACE_DAYS,
  paymentGraceEnd,
  inPaymentGrace,
  accountLimit,
  planId,
  subscriptionPlanId,
  companyPlanId,
  projectPlanId,
  isArchived,
  isReadOnly,
  isClosed,
  storageLimit,
  countsTowardQuota,
  accountPlanId,
  allowedTerrainRoles,
  exceeds,
};
