// Point 18, LECTURE SEULE : chantiers sans billingPlan et effet de la règle « sans formule = Essentiel ».
// Aucune écriture dans ce fichier. À lancer avant tout déploiement du Lot 2.
//   node auditBillingPlans.js --project <id> [--details]
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { PLAN_IDS, PLAN_LIMITS, accountPlanId, companyPlanId, countsTowardQuota, isArchived, planId } = require("./billingPlans");
const { projectCompanyId } = require("./companyScope");
const { countsAsMission, countsAsSeat } = require("./projectAssignments");

const clean = value => String(value ?? "").trim();

// Entreprise d'un chantier (même définition que companyScope.projectScope), sur des données déjà lues.
function organizationOf(project, users, companies) {
  const direct = projectCompanyId(project);
  if (direct) return { id: direct, company: companies.get(direct) || null };
  const creatorUid = clean(project.createdByUid);
  const companyId = clean(users.get(creatorUid)?.companyId);
  const company = companies.get(companyId);
  if (company && clean(company.ownerUid) === creatorUid) return { id: companyId, company };
  return { id: creatorUid ? `uid_${creatorUid}` : "", company: null };
}

// Formule à donner à un chantier sans billingPlan : celle de l'abonnement, sinon null (décision à prendre).
const subscribedPlan = organization => companyPlanId(organization.company);

function auditBillingPlans({ projects, users, companies, members, teams, equipment, quitus }) {
  const countBy = (rows, keep = () => true) => rows.reduce((counts, row) => {
    const code = clean(row.projectCode);
    if (code && keep(row)) counts.set(code, (counts.get(code) || 0) + 1);
    return counts;
  }, new Map());
  const seats = countBy(members, countsAsSeat);
  const missions = countBy(members, countsAsMission);
  const activeTeams = countBy(teams, team => team.status === "active");
  const tools = countBy(equipment);
  const signed = countBy(quitus);
  const limits = PLAN_LIMITS[PLAN_IDS.ESSENTIEL];

  const withoutPlan = projects.filter(project => !planId(project.billingPlan)).map(project => {
    const organization = organizationOf(project, users, companies);
    const plan = subscribedPlan(organization);
    const usage = {
      members: seats.get(project.code) || 0, missions: missions.get(project.code) || 0, teams: activeTeams.get(project.code) || 0,
      tools: tools.get(project.code) || 0, quitus: signed.get(project.code) || 0,
    };
    // Effets en Essentiel : onglets fermés (rien n'est effacé) ou ajouts refusés au-delà des limites.
    const effects = (plan && plan !== PLAN_IDS.ESSENTIEL) || isArchived(project) ? [] : [
      ...(usage.tools ? ["tools-closed"] : []),
      ...(usage.quitus ? ["quitus-closed"] : []),
      ...(usage.members > limits.maxMembersPerProject ? ["members-over-limit"] : []),
      ...(usage.missions > limits.maxMissionsPerProject ? ["missions-over-limit"] : []),
      ...(usage.teams > limits.maxActiveTeamsPerProject ? ["teams-over-limit"] : []),
    ];
    return { code: project.code, status: clean(project.status) || "active", organization: organization.id || null, subscribedPlan: plan, usage, effects };
  });

  // Organisations au-delà de leur nombre de chantiers une fois comptés par entreprise.
  const groups = new Map();
  for (const project of projects) {
    const organization = organizationOf(project, users, companies);
    if (!organization.id) continue;
    const group = groups.get(organization.id) || { ...organization, projects: [] };
    group.projects.push(project);
    groups.set(organization.id, group);
  }
  const overLimit = [...groups.values()].map(group => {
    const plan = companyPlanId(group.company) || accountPlanId(group.projects) || PLAN_IDS.ESSENTIEL;
    return { organization: group.id, plan, limit: PLAN_LIMITS[plan].maxActiveProjects, active: group.projects.filter(countsTowardQuota).length };
  }).filter(group => group.limit != null && group.active > group.limit);

  const active = withoutPlan.filter(project => project.status !== "archived");
  return {
    projects: projects.length,
    withoutPlan: withoutPlan.length,
    withoutPlanActive: active.length,
    coveredBySubscription: withoutPlan.filter(project => project.subscribedPlan).length,
    toDecide: withoutPlan.filter(project => !project.subscribedPlan).length,
    affected: withoutPlan.filter(project => project.effects.length).length,
    withoutOrganization: withoutPlan.filter(project => !project.organization).length,
    organizationsOverLimit: overLimit.length,
    details: withoutPlan,
    overLimit,
  };
}

async function readAuditData(db) {
  const rows = async query => (await query.get()).docs.map(document => ({ ...document.data(), code: document.id, ref: document.ref }));
  const [projects, users, companies, members, teams, equipment, quitus] = await Promise.all([
    rows(db.collection("chantiers")),
    rows(db.collection("users").select("companyId")),
    rows(db.collection("companies")),
    rows(db.collection("chantier_members").select("projectCode", "status", "chantierRole", "assignmentType", "assignmentStatus")),
    rows(db.collection("chantier_teams").select("projectCode", "status")),
    rows(db.collection("equipment").select("projectCode")),
    rows(db.collectionGroup("quitus").select("status")),
  ]);
  const byId = list => new Map(list.map(row => [row.code, row]));
  return {
    projects, users: byId(users), companies: byId(companies), members, teams, equipment,
    quitus: quitus.map(row => ({ projectCode: row.ref.parent.parent?.id })),
  };
}

const argument = name => {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : "";
  return value && !value.startsWith("--") ? value : "";
};

if (require.main === module) {
  const projectId = argument("--project");
  if (!projectId) {
    console.error("Préciser --project <id du projet Firebase>.");
    process.exitCode = 1;
  } else {
    initializeApp({ projectId });
    readAuditData(getFirestore()).then(auditBillingPlans).then(({ details, overLimit, ...summary }) => {
      console.info(JSON.stringify({
        projectId, mode: "read-only", ...summary, ...(process.argv.includes("--details") ? { details, overLimit } : {}),
      }, null, 1));
    }).catch(error => {
      console.error("Audit interrompu :", error.message);
      process.exitCode = 1;
    });
  }
}

module.exports = { auditBillingPlans, readAuditData };
