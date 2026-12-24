// Comptes d'une entreprise : une personne compte une seule fois, quel que soit son nombre de chantiers,
// administrateurs compris. Intérimaires et externes sont comptés à part (missions).
//
// Limite : companies/{id}.accountLimit (entier, posé côté serveur seulement : offre plafonnée ou sur devis)
// pour une formule payée, sinon maxAccounts de la formule (null = illimité, aucune requête de comptage).
// Chantiers archivés et chantiers historiques (sans billingPlan) : hors comptage, comme pour les chantiers.
// Un dépassement déjà en place (retour en Essentiel) ne retire personne : seul un ajout est refusé.

const { accountLimit, countsTowardQuota, isArchived, isLegacyProject, projectPlanId, PLAN_IDS } = require("./billingPlans");
const { countsAsMission, countsAsSeat } = require("./projectAssignments");

const clean = value => String(value ?? "").trim();
const IN_LIMIT = 30;

const isApprovedAdmin = member => clean(member?.status).toLowerCase() === "approved"
  && clean(member?.chantierRole).toLowerCase() === "admin";
const countsAsAccount = member => isApprovedAdmin(member) || countsAsSeat(member);

// Chantiers comptés avec `project` : même entreprise, sinon même créateur.
async function scopeProjects(tx, db, project, companyId, company) {
  const chantiers = db.collection("chantiers");
  const queries = companyId
    ? [chantiers.where("companyId", "==", companyId), chantiers.where("billingCompanyId", "==", companyId)]
    : [];
  const ownerUid = clean(companyId ? company?.ownerUid : project.createdByUid);
  if (ownerUid) queries.push(chantiers.where("createdByUid", "==", ownerUid));
  const snapshots = await Promise.all(queries.map(query => tx.get(query)));
  const codes = new Set();
  for (const snapshot of snapshots) {
    for (const document of snapshot.docs) {
      const other = document.data();
      // Chantier rattaché ou facturé à une autre entreprise : jamais compté ici.
      const foreign = companyId && [other.companyId, other.billingCompanyId].some(value => clean(value) && clean(value) !== companyId);
      if (!foreign && countsTowardQuota(other)) codes.add(document.id);
    }
  }
  return codes;
}

async function membersOf(tx, db, codes) {
  const list = [...codes];
  const chunks = [];
  for (let index = 0; index < list.length; index += IN_LIMIT) chunks.push(list.slice(index, index + IN_LIMIT));
  const snapshots = await Promise.all(chunks.map(chunk => tx.get(db.collection("chantier_members").where("projectCode", "in", chunk))));
  return snapshots.flatMap(snapshot => snapshot.docs.map(document => document.data()));
}

/**
 * Vérifie l'ajout de `uids` à l'entreprise du chantier. Lectures seulement (avant toute écriture).
 * `missions` : compte les intérimaires / externes, avec le même plafond (offres payées plafonnées ;
 * Essentiel garde son plafond par chantier). Chantier archivé : ses membres comptent comme ajoutés.
 * Renvoie { limit, used, exceeded } ; used = total après l'ajout, null si rien n'est limité.
 */
async function checkAccounts(tx, db, { project, projectCode, uids = [], missions = false }) {
  const unlimited = { limit: null, used: null, exceeded: false };
  if (isLegacyProject(project)) return unlimited;
  const plan = projectPlanId(project);
  if (missions && plan === PLAN_IDS.ESSENTIEL) return unlimited;
  const companyId = clean(project.companyId) || clean(project.billingCompanyId);
  const company = companyId ? (await tx.get(db.collection("companies").doc(companyId))).data() || null : null;
  const limit = accountLimit(plan, company);
  if (limit == null) return unlimited;

  const reactivating = isArchived(project);
  const codes = await scopeProjects(tx, db, project, companyId, company);
  codes.add(projectCode);
  const counts = missions ? countsAsMission : countsAsAccount;
  const before = new Set(missions ? [] : [company?.ownerUid, ...(Array.isArray(company?.adminUids) ? company.adminUids : [])].map(clean).filter(Boolean));
  const after = new Set(uids.map(clean).filter(Boolean));
  for (const member of await membersOf(tx, db, codes)) {
    const memberUid = clean(member.userUid);
    if (!memberUid || !counts(member)) continue;
    (reactivating && clean(member.projectCode) === projectCode ? after : before).add(memberUid);
  }
  before.forEach(uid => after.add(uid));
  return { limit, used: after.size, exceeded: after.size > limit && after.size > before.size };
}

module.exports = { checkAccounts, countsAsAccount };
