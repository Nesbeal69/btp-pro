// Outillage rattaché à l'entreprise : propriété (companyId), emplacement (chantier ou dépôt), transferts.
//
// Modèle (rétrocompatible) :
//   companyId     entreprise propriétaire (maintenance, quotas). Posé par le serveur : déclencheur à la
//                 création, migration pour les anciens outils, transferEquipment. Jamais par le navigateur.
//   projectCode   emplacement : code du chantier, ou « DEPOT-<companyId> » au dépôt de l'entreprise.
//   locationType  « depot » au dépôt ; absent (= chantier) pour les outils de chantier, anciens compris.
//   assignedUid   personne affectée (facultatif ; ancien champ assignedUserId encore lu), teamId : équipe.
//   lastSeenProjectCode  dernier chantier où l'outil était (informatif) : chantier cible d'un transfert ou d'une
//                 attribution, chantier quitté quand l'outil rentre au dépôt.
// Un outil sans companyId reste lu selon son projectCode actuel (règles Firestore inchangées pour lui).

const { FieldValue } = require("firebase-admin/firestore");
const { parisToday } = require("./parisDate");
const { HttpsError } = require("firebase-functions/v2/https");
const { LIMIT_REASONS, PLAN_IDS, companyPlanId, hasPaidFeatures, isClosed, projectPlanId } = require("./billingPlans");
const { canAdministerProject } = require("./projectAdmin");

const clean = value => String(value ?? "").trim();
const DEPOT_PREFIX = "DEPOT-";
const depotCode = companyId => `${DEPOT_PREFIX}${companyId}`;
const isDepotCode = code => clean(code).toUpperCase().startsWith(DEPOT_PREFIX);
// Au dépôt d'une entreprise : jamais traité comme un outil de chantier, même si un chantier porte ce code réservé.
const isAtDepot = equipment => equipment?.locationType === "depot" || isDepotCode(equipment?.projectCode);

// Dernier chantier connu (informatif) : le chantier d'arrivée, ou celui que l'outil quitte pour le dépôt.
function lastSeenProjectCode(equipment, nextCode) {
  if (nextCode && !isDepotCode(nextCode)) return nextCode;
  const current = clean(equipment?.projectCode);
  if (current && !isAtDepot(equipment)) return current;
  return clean(equipment?.lastSeenProjectCode) || null;
}

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

// Outillage : à partir de la première formule payante. Mêmes chantiers fermés que dans firestore.rules.
const paidFeatureError = () => fail("failed-precondition", LIMIT_REASONS.PAID_FEATURE, "L'outillage est inclus à partir de la formule Équipe.", { plan: PLAN_IDS.ESSENTIEL });

function requirePaidProject(project) {
  if (project && !hasPaidFeatures(projectPlanId(project))) throw paidFeatureError();
}

// Actions sur tout le parc : formule de l'abonnement ; entreprise qui n'a jamais souscrit : il suffit d'un chantier
// ouvert (historique compris). Sans chantier, rien n'est bloqué ici.
async function requirePaidCompany(db, companyId, company) {
  const plan = companyPlanId(company);
  if (plan) {
    if (!hasPaidFeatures(plan)) throw paidFeatureError();
    return;
  }
  const snapshots = await Promise.all(["companyId", "billingCompanyId"].map(field =>
    db.collection("chantiers").where(field, "==", companyId).select("billingPlan").get()));
  const projects = snapshots.flatMap(snapshot => snapshot.docs.map(doc => doc.data()));
  if (projects.length && !projects.some(project => hasPaidFeatures(projectPlanId(project)))) throw paidFeatureError();
}

// Entreprise d'un chantier : celle qui l'administre, sinon celle qui paie son abonnement.
function projectCompanyId(project) {
  return clean(project?.companyId) || clean(project?.billingCompanyId);
}

// Migration et déclencheur : companyId à compléter (null si déjà posé ou chantier sans entreprise).
function equipmentCompanyUpdate(equipment, project) {
  if (!equipment || clean(equipment.companyId)) return null;
  const companyId = projectCompanyId(project);
  return companyId ? { companyId } : null;
}

function isCompanyAdmin(user, companyId) {
  return Boolean(companyId) && user?.status === "approved"
    && clean(user.companyId) === companyId && user.companyRole === "company_admin";
}

// Gère le parc d'un chantier : administrateur du chantier (direction, conducteur de l'entreprise compris)
// ou gestionnaire outillage désigné (canManageEquipment, hors chef d'équipe).
function canManageProjectTools({ uid, user, membership, project }) {
  if (canAdministerProject({ uid, user, membership, project })) return true;
  return user?.status === "approved" && membership?.userUid === uid && membership.status === "approved"
    && membership.canManageEquipment === true && membership.terrainRole !== "chef_equipe";
}

async function loadLocation(tx, db, uid, user, code) {
  const [projectSnap, membershipSnap] = await Promise.all([
    tx.get(db.collection("chantiers").doc(code)),
    tx.get(db.collection("chantier_members").doc(`${uid}_${code}`)),
  ]);
  return { project: projectSnap.data() || null, membership: membershipSnap.data() || null };
}

// { equipmentId, targetProjectCode, keepAssignee? } ou { equipmentId, toDepot: true } : déplace l'outil entre
// chantiers d'une même entreprise ou vers / depuis son dépôt. L'affectation (équipe, personne) est remise à zéro,
// sauf avec keepAssignee: true si la personne qui le détient est membre validé du chantier cible (elle le garde,
// avec son équipe sur ce chantier). L'historique est complété, jamais réécrit.
async function transferEquipment(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const equipmentId = clean(data.equipmentId);
  const toDepot = data.toDepot === true;
  const targetCode = toDepot ? "" : clean(data.targetProjectCode).toUpperCase();
  if (!equipmentId || (!toDepot && (!/^[A-Z0-9_-]{3,40}$/.test(targetCode) || isDepotCode(targetCode)))) {
    throw fail("invalid-argument", "invalid-transfer", "Transfert invalide.");
  }

  return db.runTransaction(async tx => {
    const equipmentRef = db.collection("equipment").doc(equipmentId);
    const equipment = (await tx.get(equipmentRef)).data();
    if (!equipment) throw fail("not-found", "equipment-not-found", "Outil introuvable.");
    if (equipment.archivedAt) throw fail("failed-precondition", "equipment-archived", "Outil retiré du parc.");
    if (loanActive(equipment)) throw fail("failed-precondition", "loan-active", "Outil en prêt : retour requis avant tout transfert.");
    const user = (await tx.get(db.collection("users").doc(uid))).data() || null;
    const denied = () => fail("permission-denied", "not-tool-manager", "Action réservée au gestionnaire du parc.");

    const fromDepot = isAtDepot(equipment);
    const sourceCode = clean(equipment.projectCode);
    const source = fromDepot ? null : await loadLocation(tx, db, uid, user, sourceCode);
    const companyId = clean(equipment.companyId) || projectCompanyId(source?.project);
    if (!companyId) throw fail("failed-precondition", "no-company", "Outil sans entreprise : transfert impossible.");
    const sourceAllowed = fromDepot
      ? isCompanyAdmin(user, companyId)
      : Boolean(source.project) && canManageProjectTools({ uid, user, ...source });
    if (!sourceAllowed) throw denied();
    requirePaidProject(source?.project);

    let target = null;
    if (toDepot) {
      if (fromDepot) throw fail("failed-precondition", "same-location", "Déjà à cet emplacement.");
      if (!isCompanyAdmin(user, companyId)) throw denied();
    } else {
      if (!fromDepot && targetCode === sourceCode) throw fail("failed-precondition", "same-location", "Déjà à cet emplacement.");
      target = await loadLocation(tx, db, uid, user, targetCode);
      if (!target.project) throw fail("not-found", "project-not-found", "Chantier introuvable.");
      if (isClosed(target.project)) throw fail("failed-precondition", "project-archived", "Ce chantier est archivé ou en lecture seule.");
      if (projectCompanyId(target.project) !== companyId) {
        throw fail("failed-precondition", "other-company", "Ce chantier appartient à une autre entreprise.");
      }
      if (!canManageProjectTools({ uid, user, ...target })) throw denied();
      requirePaidProject(target.project);
    }

    // Personne qui détient l'outil : conservée seulement si elle est membre validé du chantier cible.
    const holderUid = clean(equipment.assignedUid) || clean(equipment.assignedUserId);
    let kept = null;
    if (data.keepAssignee === true && target && holderUid) {
      const membership = (await tx.get(db.collection("chantier_members").doc(`${holderUid}_${targetCode}`))).data();
      if (membership?.userUid === holderUid && membership.status === "approved") kept = { teamId: clean(membership.teamId) || null };
    }

    const at = now().toISOString();
    const from = fromDepot ? "depot" : sourceCode;
    const to = toDepot ? "depot" : targetCode;
    const author = clean(`${clean(user?.firstName)} ${clean(user?.name)}`) || uid;
    tx.update(equipmentRef, {
      companyId,
      projectCode: toDepot ? depotCode(companyId) : targetCode,
      lastSeenProjectCode: lastSeenProjectCode(equipment, toDepot ? "" : targetCode),
      locationType: toDepot ? "depot" : FieldValue.delete(),
      assignedTeamId: FieldValue.delete(),
      assignedUserId: FieldValue.delete(),
      ...(kept ? {
        assignedUid: holderUid, teamId: kept.teamId, teamProjectCode: targetCode,
        assignedTo: clean(equipment.assignedTo) || holderUid, status: "Attribué",
      } : {
        teamId: null, assignedUid: null, teamProjectCode: FieldValue.delete(), assignedTo: "Dépôt Central", status: "Disponible",
      }),
      updatedAt: at,
      transferredAt: at,
      transferredBy: uid,
      notes: FieldValue.arrayUnion({
        id: `transfer-${equipmentId}-${Date.parse(at)}`, type: "transfer", at, date: at.slice(0, 10),
        author, byUid: uid, text: `${from} → ${to}`, from, to,
      }),
    });
    return { equipmentId, from, to, companyId, keptAssignee: Boolean(kept) };
  });
}

// ---------- Prêt temporaire ----------
// loan : { active, fromProjectCode, fromUid, toUid, toTeamId, toProjectCode, dueAt, loanedBy, loanedAt, returnedAt, returnedBy }.
// L'outil reste à son chantier (projectCode, companyId et affectation inchangés) ; pendant le prêt, les règles
// Firestore refusent toute écriture du navigateur et transferEquipment refuse le transfert. Le dernier prêt
// reste sur la fiche (active: false) après le retour ; chaque étape est ajoutée à l'historique.

const loanActive = equipment => equipment?.loan?.active === true;
const DAY_MS = 86400000;
const MAX_LOAN_DAYS = 366;

function authorOf(user, uid) {
  return clean(`${clean(user?.firstName)} ${clean(user?.name)}`) || uid;
}

function validDueAt(value, today) {
  const dueAt = clean(value);
  if (!dueAt) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueAt) || Number.isNaN(Date.parse(`${dueAt}T00:00:00Z`))) return undefined;
  const start = Date.parse(`${today}T00:00:00Z`);
  const due = Date.parse(`${dueAt}T00:00:00Z`);
  return due >= start && due <= start + MAX_LOAN_DAYS * DAY_MS ? dueAt : undefined;
}

// { equipmentId, targetProjectCode, toUid?, dueAt? } : prête un outil de chantier à un autre chantier de la même
// entreprise (et, facultativement, à une personne validée sur ce chantier). Réservé au gestionnaire du parc
// du chantier d'origine.
async function lendEquipment(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const equipmentId = clean(data.equipmentId);
  const targetCode = clean(data.targetProjectCode).toUpperCase();
  const toUid = clean(data.toUid) || null;
  const at = now().toISOString();
  const dueAt = validDueAt(data.dueAt, parisToday(new Date(at)));
  if (!equipmentId || !/^[A-Z0-9_-]{3,40}$/.test(targetCode) || isDepotCode(targetCode) || dueAt === undefined) {
    throw fail("invalid-argument", "invalid-loan", "Prêt invalide.");
  }

  return db.runTransaction(async tx => {
    const equipmentRef = db.collection("equipment").doc(equipmentId);
    const equipment = (await tx.get(equipmentRef)).data();
    if (!equipment) throw fail("not-found", "equipment-not-found", "Outil introuvable.");
    if (equipment.archivedAt) throw fail("failed-precondition", "equipment-archived", "Outil retiré du parc.");
    if (isAtDepot(equipment)) throw fail("failed-precondition", "at-depot", "Outil au dépôt : transférez-le plutôt.");
    if (loanActive(equipment)) throw fail("failed-precondition", "loan-active", "Outil déjà en prêt.");
    const user = (await tx.get(db.collection("users").doc(uid))).data() || null;
    const sourceCode = clean(equipment.projectCode);
    const source = await loadLocation(tx, db, uid, user, sourceCode);
    if (!source.project || !canManageProjectTools({ uid, user, ...source })) {
      throw fail("permission-denied", "not-tool-manager", "Action réservée au gestionnaire du parc.");
    }
    requirePaidProject(source.project);
    const companyId = clean(equipment.companyId) || projectCompanyId(source.project);
    if (!companyId) throw fail("failed-precondition", "no-company", "Outil sans entreprise : prêt impossible.");
    if (targetCode === sourceCode) throw fail("failed-precondition", "same-location", "Déjà à cet emplacement.");
    const target = (await tx.get(db.collection("chantiers").doc(targetCode))).data();
    if (!target) throw fail("not-found", "project-not-found", "Chantier introuvable.");
    if (isClosed(target)) throw fail("failed-precondition", "project-archived", "Ce chantier est archivé ou en lecture seule.");
    if (projectCompanyId(target) !== companyId) {
      throw fail("failed-precondition", "other-company", "Ce chantier appartient à une autre entreprise.");
    }
    requirePaidProject(target);
    let toTeamId = null;
    if (toUid) {
      const [borrower, membership] = await Promise.all([
        tx.get(db.collection("users").doc(toUid)),
        tx.get(db.collection("chantier_members").doc(`${toUid}_${targetCode}`)),
      ]);
      const member = membership.data();
      if (borrower.data()?.status !== "approved" || member?.userUid !== toUid || member.status !== "approved") {
        throw fail("failed-precondition", "borrower-not-member", "L'emprunteur n'est pas membre validé de ce chantier.");
      }
      toTeamId = clean(member.teamId) || null;
    }

    tx.update(equipmentRef, {
      companyId,
      loan: {
        active: true,
        fromProjectCode: sourceCode,
        fromUid: clean(equipment.assignedUid) || clean(equipment.assignedUserId) || null,
        toUid,
        toTeamId,
        toProjectCode: targetCode,
        dueAt,
        loanedBy: uid,
        loanedAt: at,
        returnedAt: null,
        returnedBy: null,
      },
      updatedAt: at,
      notes: FieldValue.arrayUnion({
        id: `loan-${equipmentId}-${Date.parse(at)}`, type: "loan", at, date: at.slice(0, 10),
        author: authorOf(user, uid), byUid: uid, text: `${sourceCode} → ${targetCode}`, from: sourceCode, to: targetCode,
        ...(dueAt ? { dueAt } : {}),
      }),
    });
    return { equipmentId, from: sourceCode, to: targetCode, toUid, dueAt, companyId };
  });
}

// { equipmentId } : retour confirmé du prêt, par le gestionnaire du parc du chantier d'origine ou du chantier
// emprunteur (jamais par l'emprunteur seul). Jamais bloqué par la formule : un outil prêté doit pouvoir rentrer. L'outil retrouve son affectation d'origine, inchangée.
async function returnEquipment(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const equipmentId = clean(data.equipmentId);
  if (!equipmentId) throw fail("invalid-argument", "invalid-return", "Retour invalide.");

  return db.runTransaction(async tx => {
    const equipmentRef = db.collection("equipment").doc(equipmentId);
    const equipment = (await tx.get(equipmentRef)).data();
    if (!equipment) throw fail("not-found", "equipment-not-found", "Outil introuvable.");
    if (!loanActive(equipment)) throw fail("failed-precondition", "no-active-loan", "Aucun prêt en cours.");
    const user = (await tx.get(db.collection("users").doc(uid))).data() || null;
    const sourceCode = clean(equipment.projectCode);
    const borrowerCode = clean(equipment.loan.toProjectCode);
    const [source, borrower] = await Promise.all([
      loadLocation(tx, db, uid, user, sourceCode),
      borrowerCode ? loadLocation(tx, db, uid, user, borrowerCode) : Promise.resolve({ project: null, membership: null }),
    ]);
    const allowed = [source, borrower].some(location => location.project && canManageProjectTools({ uid, user, ...location }));
    if (!allowed) throw fail("permission-denied", "not-tool-manager", "Action réservée au gestionnaire du parc.");

    const at = now().toISOString();
    tx.update(equipmentRef, {
      loan: { ...equipment.loan, active: false, returnedAt: at, returnedBy: uid },
      updatedAt: at,
      notes: FieldValue.arrayUnion({
        id: `loan-return-${equipmentId}-${Date.parse(at)}`, type: "loanReturn", at, date: at.slice(0, 10),
        author: authorOf(user, uid), byUid: uid, text: `${borrowerCode} → ${sourceCode}`, from: borrowerCode, to: sourceCode,
      }),
    });
    return { equipmentId, from: borrowerCode, to: sourceCode };
  });
}

// Déclencheur à la création d'un outil : companyId de l'entreprise du chantier (idempotent).
async function syncEquipmentCompany(db, equipmentId) {
  return db.runTransaction(async tx => {
    const ref = db.collection("equipment").doc(equipmentId);
    const equipment = (await tx.get(ref)).data();
    if (!equipment || clean(equipment.companyId) || isAtDepot(equipment)) return { action: "none" };
    const code = clean(equipment.projectCode);
    if (!code) return { action: "none" };
    const project = (await tx.get(db.collection("chantiers").doc(code))).data();
    const update = equipmentCompanyUpdate(equipment, project);
    if (!update) return { action: "none" };
    const company = (await tx.get(db.collection("companies").doc(update.companyId))).data();
    if (company?.equipmentMode === "assignee" && clean(equipment.assignedUid)) update.teamProjectCode = code;
    tx.update(ref, update);
    return { action: "company-set", ...update };
  });
}

module.exports = {
  DEPOT_PREFIX, depotCode, isAtDepot, lastSeenProjectCode, projectCompanyId, equipmentCompanyUpdate, isCompanyAdmin, canManageProjectTools, transferEquipment,
  lendEquipment, returnEquipment, syncEquipmentCompany, requirePaidProject, requirePaidCompany,
};
