// Chantiers d'une entreprise : rattachés (companyId), payés par elle (billingCompanyId) ou créés par son propriétaire.
// Périmètre unique des quotas (chantiers, comptes, stockage) et du report de formule par le webhook Stripe.
// Un chantier rattaché ou facturé à une autre entreprise n'en fait jamais partie, même créé par le même propriétaire.

const clean = value => String(value ?? "").trim();

const projectCompanyId = project => clean(project?.companyId) || clean(project?.billingCompanyId);

// Lectures seulement (à appeler avant toute écriture de la transaction). Sans entreprise : chantiers du créateur.
async function scopeProjectDocs(tx, db, { companyId = "", company = null, creatorUid = "" } = {}) {
  const chantiers = db.collection("chantiers");
  const queries = companyId
    ? [chantiers.where("companyId", "==", companyId), chantiers.where("billingCompanyId", "==", companyId)]
    : [];
  const ownerUid = clean(companyId ? company?.ownerUid : creatorUid);
  if (ownerUid) queries.push(chantiers.where("createdByUid", "==", ownerUid));
  const snapshots = await Promise.all(queries.map(query => tx.get(query)));
  const byCode = new Map();
  for (const snapshot of snapshots) {
    for (const document of snapshot.docs) {
      const project = document.data();
      const foreign = companyId
        && [project.companyId, project.billingCompanyId].some(value => clean(value) && clean(value) !== companyId);
      if (!foreign) byCode.set(document.id, document);
    }
  }
  return [...byCode.values()];
}

// Entreprise dont dépend un chantier : la sienne, sinon celle dont son créateur est propriétaire (chantier créé avant
// l'entreprise). Renvoie { companyId, company, creatorUid } pour scopeProjectDocs.
async function projectScope(tx, db, project) {
  const creatorUid = clean(project?.createdByUid);
  const companies = db.collection("companies");
  const direct = projectCompanyId(project);
  if (direct) return { companyId: direct, company: (await tx.get(companies.doc(direct))).data() || null, creatorUid };
  const creator = creatorUid ? (await tx.get(db.collection("users").doc(creatorUid))).data() : null;
  const companyId = clean(creator?.companyId);
  const company = companyId ? (await tx.get(companies.doc(companyId))).data() || null : null;
  return company && clean(company.ownerUid) === creatorUid
    ? { companyId, company, creatorUid }
    : { companyId: "", company: null, creatorUid };
}

module.exports = { projectCompanyId, projectScope, scopeProjectDocs };
