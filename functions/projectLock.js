// Chantiers en trop après la fin d'un abonnement (résiliation, impayé, formule plus petite).
// Rien n'est supprimé : au terme du délai, les chantiers au-delà de la limite passent en lecture seule
// (chantiers/{code}.status « readonly » : lecture conservée, écritures refusées par les règles et les fonctions).
//
// - companies/{id}.projectsLockAt      date du passage en lecture seule, null s'il n'y a rien à faire ;
// - companies/{id}.keptProjectCodes    chantiers à garder actifs, choisis par l'entreprise (chooseActiveChantiers).
// Sans choix : ceux encore ouverts, du plus récent au plus ancien. Une formule suffisante rouvre tout.
// Retard de paiement : le délai de grâce (15 ou 30 jours) tient lieu de délai. Autre fin d'abonnement : 15 jours.

const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { PAID_PLAN_IDS, PLAN_LIMITS, companyPlanId, isArchived, isClosed, isReadOnly } = require("./billingPlans");
const { scopeProjectDocs } = require("./companyScope");

const PROJECT_CHOICE_DAYS = 15;
const DAY = 24 * 60 * 60 * 1000;
const clean = value => String(value ?? "").trim();
const millis = value => value?.toMillis?.() ?? (Date.parse(clean(value)) || 0);

// projects : [{ code, status, createdAt }]. Renvoie les changements de statut et la nouvelle échéance (ms ou null).
function planProjectLock(projects, { limit, kept = [], lockAt = null, now = Date.now(), immediate = false, schedule = true } = {}) {
  const current = projects.filter(project => !isArchived(project));
  const open = current.filter(project => !isReadOnly(project));
  const closed = current.filter(isReadOnly);
  if (limit == null || current.length <= limit) return { lock: [], unlock: closed.map(({ code }) => code), lockAt: null };
  const rank = project => {
    const chosen = kept.indexOf(project.code);
    return chosen >= 0 ? chosen : kept.length + (isReadOnly(project) ? 1 : 0);
  };
  const keep = new Set([...current]
    .sort((left, right) => rank(left) - rank(right) || millis(right.createdAt) - millis(left.createdAt) || left.code.localeCompare(right.code))
    .slice(0, limit).map(({ code }) => code));
  const unlock = closed.filter(({ code }) => keep.has(code)).map(({ code }) => code);
  if (open.length <= limit && open.every(({ code }) => keep.has(code))) return { lock: [], unlock, lockAt: null };
  // Compte qui n'a jamais eu de formule payante : aucun passage en lecture seule n'est programmé.
  if (!lockAt && !immediate && !schedule) return { lock: [], unlock: [], lockAt: null };
  const due = immediate ? now : lockAt || now + PROJECT_CHOICE_DAYS * DAY;
  if (due > now) return { lock: [], unlock: [], lockAt: due };
  return { lock: open.filter(({ code }) => !keep.has(code)).map(({ code }) => code), unlock, lockAt: null };
}

// Reporte la formule et les passages en lecture seule sur les chantiers. Écritures seulement ; renvoie les champs à
// poser sur l'entreprise. `documents` : résultat de scopeProjectDocs, lu dans la même transaction.
function applyCompanyPlan(tx, documents, company, plan, { now = Date.now(), immediate = false, updatedBy = "stripe" } = {}) {
  const projects = documents.map(document => ({ ...document.data(), code: document.id }));
  const result = planProjectLock(projects, {
    limit: PLAN_LIMITS[plan].maxActiveProjects,
    kept: Array.isArray(company?.keptProjectCodes) ? company.keptProjectCodes : [],
    lockAt: company?.projectsLockAt?.toMillis?.() || null,
    schedule: PAID_PLAN_IDS.includes(clean(company?.effectivePlan)),
    now, immediate,
  });
  const locked = new Set(result.lock);
  const unlocked = new Set(result.unlock);
  for (const document of documents) {
    const changes = {
      ...(document.data().billingPlan === plan ? {} : {
        billingPlan: plan, billingPlanUpdatedAt: FieldValue.serverTimestamp(), billingPlanUpdatedBy: updatedBy,
      }),
      ...(locked.has(document.id) ? { status: "readonly", readOnlyAt: FieldValue.serverTimestamp() } : {}),
      ...(unlocked.has(document.id) ? { status: "active", readOnlyAt: FieldValue.delete() } : {}),
    };
    if (Object.keys(changes).length) tx.update(document.ref, changes);
  }
  return {
    fields: { effectivePlan: plan, projectsLockAt: result.lockAt ? Timestamp.fromMillis(result.lockAt) : null },
    locked: result.lock, unlocked: result.unlock,
  };
}

// Tâche planifiée : délais arrivés à échéance. L'état est relu dans la transaction (réabonnement entre-temps).
async function lockExcessProjects(db, { now = Date.now(), limit = 100 } = {}) {
  const due = await db.collection("companies").where("projectsLockAt", "<=", Timestamp.fromMillis(now)).limit(limit).get();
  let locked = 0;
  for (const document of due.docs) {
    locked += await db.runTransaction(async tx => {
      const company = (await tx.get(document.ref)).data();
      const end = company?.projectsLockAt?.toMillis?.();
      const plan = companyPlanId(company, now);
      if (!end || end > now || !plan) return 0;
      const documents = await scopeProjectDocs(tx, db, { companyId: document.id, company });
      const result = applyCompanyPlan(tx, documents, company, plan, { now, updatedBy: "project-lock" });
      tx.update(document.ref, result.fields);
      return result.locked.length;
    });
  }
  return { locked };
}

// Chantier archivé, en lecture seule ou rouvert : état recopié sur ses adhésions (`chantierClosed`). storage.rules lit déjà
// l'adhésion et n'a pas droit à une troisième lecture : c'est ainsi qu'il refuse toute photo sur un chantier fermé.
// Relit l'état courant : rejouable, et sans écriture si rien ne change.
async function syncClosedChantier(db, projectCode) {
  const closed = isClosed((await db.collection("chantiers").doc(projectCode).get()).data());
  const { docs } = await db.collection("chantier_members").where("projectCode", "==", projectCode).get();
  const stale = docs.filter(document => (document.data().chantierClosed === true) !== closed);
  for (let index = 0; index < stale.length; index += 450) {
    const batch = db.batch();
    stale.slice(index, index + 450).forEach(document => batch.update(document.ref, { chantierClosed: closed ? true : FieldValue.delete() }));
    await batch.commit();
  }
  return { closed, updated: stale.length };
}

module.exports = { PROJECT_CHOICE_DAYS, applyCompanyPlan, lockExcessProjects, planProjectLock, syncClosedChantier };
