// Copie les droits par module du compte vers chaque adhésion approuvée (point 2 du Lot 1).
// Simulation par défaut ; --apply écrit. Ne modifie jamais un champ déjà présent : relançable sans risque.
// Sortie : des nombres, et les identifiants d'adhésion à revoir (jamais de nom ni d'e-mail).
//   node migrateMemberAccess.js --project <id> [--apply] [--review]
const { initializeApp } = require("firebase-admin/app");
const { FieldPath, getFirestore } = require("firebase-admin/firestore");
const { ACCESS_FIELDS, missingAccess } = require("./memberAccess");

const PAGE = 400;
const clean = value => String(value ?? "").trim();

// Organisation d'un chantier : entreprise, sinon créateur (chantiers individuels).
const organizationOf = project => clean(project?.companyId) || clean(project?.billingCompanyId) || clean(project?.createdByUid);

// Personnes présentes (hors administrateur) dans plusieurs organisations : leurs droits hérités du compte
// viennent peut-être d'une autre entreprise. À revoir par l'administrateur de chaque chantier.
function crossOrganizationMembers(memberships, projectsByCode) {
  const byUid = new Map();
  memberships.filter(({ data }) => data.status === "approved").forEach(({ id, data }) => {
    const organization = organizationOf(projectsByCode.get(clean(data.projectCode)));
    if (!organization) return;
    const entry = byUid.get(data.userUid) || { organizations: new Set(), ids: [] };
    entry.organizations.add(organization);
    if (data.chantierRole !== "admin") entry.ids.push(id);
    byUid.set(data.userUid, entry);
  });
  return [...byUid.values()].filter(entry => entry.organizations.size > 1).flatMap(entry => entry.ids).sort();
}

async function readAll(db, name) {
  const documents = [];
  let cursor = null;
  do {
    let query = db.collection(name).orderBy(FieldPath.documentId()).limit(PAGE);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    documents.push(...page.docs);
    cursor = page.docs.length === PAGE ? page.docs.at(-1) : null;
  } while (cursor);
  return documents;
}

async function migrateMemberAccess(db, { apply = false } = {}) {
  const [members, users, projects] = await Promise.all(["chantier_members", "users", "chantiers"].map(name => readAll(db, name)));
  const usersByUid = new Map(users.map(document => [document.id, document.data()]));
  const projectsByCode = new Map(projects.map(document => [document.id, document.data()]));
  const report = { memberships: members.length, approved: 0, eligible: 0, updated: 0, skippedWithoutAccount: 0, granted: {} };
  const plan = [];
  members.forEach(document => {
    const member = document.data();
    if (member.status !== "approved") return;
    report.approved += 1;
    const user = usersByUid.get(clean(member.userUid));
    if (!user) { report.skippedWithoutAccount += 1; return; }
    const updates = missingAccess(member, user);
    if (!updates) return;
    report.eligible += 1;
    ACCESS_FIELDS.forEach(field => { if (updates[field]) report.granted[field] = (report.granted[field] || 0) + 1; });
    plan.push(document);
  });
  if (apply) {
    // Relu dans une transaction : un droit changé par un administrateur pendant la migration n'est pas écrasé.
    for (const document of plan) {
      const updated = await db.runTransaction(async tx => {
        const member = (await tx.get(document.ref)).data();
        const user = (await tx.get(db.collection("users").doc(clean(member?.userUid) || "-"))).data();
        const updates = user ? missingAccess(member, user) : null;
        if (!updates) return false;
        tx.update(document.ref, updates);
        return true;
      });
      if (updated) report.updated += 1;
    }
  }
  const review = crossOrganizationMembers(members.map(document => ({ id: document.id, data: document.data() })), projectsByCode);
  return { ...report, crossOrganization: review.length, review };
}

if (require.main === module) {
  const index = process.argv.indexOf("--project");
  const projectId = index >= 0 ? process.argv[index + 1] : "";
  const apply = process.argv.includes("--apply");
  if (!projectId || projectId.startsWith("--")) {
    console.error("Préciser --project <id du projet Firebase>.");
    process.exitCode = 1;
  } else {
    initializeApp({ projectId });
    migrateMemberAccess(getFirestore(), { apply }).then(({ review, ...report }) => {
      console.info(JSON.stringify({
        projectId, mode: apply ? "applied" : "dry-run", ...report,
        ...(process.argv.includes("--review") ? { review } : {}),
      }, null, 1));
    }).catch(error => {
      console.error("Migration des droits interrompue :", error);
      process.exitCode = 1;
    });
  }
}

module.exports = { crossOrganizationMembers, migrateMemberAccess };
