// Outillage rattaché à l'entreprise : propriété (companyId), emplacement (chantier ou dépôt), transferts.
//
// Modèle (rétrocompatible) :
//   companyId     entreprise propriétaire (maintenance, quotas). Posé par le serveur : déclencheur à la
//                 création, migration pour les anciens outils, transferEquipment. Jamais par le navigateur.
//   projectCode   emplacement : code du chantier, ou « DEPOT-<companyId> » au dépôt de l'entreprise.
//   locationType  « depot » au dépôt ; absent (= chantier) pour les outils de chantier, anciens compris.
//   assignedUid   personne affectée (facultatif ; ancien champ assignedUserId encore lu), teamId : équipe.
// Un outil sans companyId reste lu selon son projectCode actuel (règles Firestore inchangées pour lui).

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { isArchived } = require("./billingPlans");
const { canAdministerProject } = require("./projectAdmin");

const clean = value => String(value ?? "").trim();
const DEPOT_PREFIX = "DEPOT-";
const depotCode = companyId => `${DEPOT_PREFIX}${companyId}`;

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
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

// { equipmentId, targetProjectCode } ou { equipmentId, toDepot: true } : déplace l'outil entre chantiers
// d'une même entreprise ou vers / depuis son dépôt. L'affectation (équipe, personne) est remise à zéro ;
// l'historique est complété, jamais réécrit.
async function transferEquipment(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const equipmentId = clean(data.equipmentId);
  const toDepot = data.toDepot === true;
  const targetCode = toDepot ? "" : clean(data.targetProjectCode).toUpperCase();
  if (!equipmentId || (!toDepot && !/^[A-Z0-9_-]{3,40}$/.test(targetCode))) {
    throw fail("invalid-argument", "invalid-transfer", "Transfert invalide.");
  }

  return db.runTransaction(async tx => {
    const equipmentRef = db.collection("equipment").doc(equipmentId);
    const equipment = (await tx.get(equipmentRef)).data();
    if (!equipment) throw fail("not-found", "equipment-not-found", "Outil introuvable.");
    if (equipment.archivedAt) throw fail("failed-precondition", "equipment-archived", "Outil retiré du parc.");
    const user = (await tx.get(db.collection("users").doc(uid))).data() || null;
    const denied = () => fail("permission-denied", "not-tool-manager", "Action réservée au gestionnaire du parc.");

    const fromDepot = equipment.locationType === "depot";
    const sourceCode = clean(equipment.projectCode);
    const source = fromDepot ? null : await loadLocation(tx, db, uid, user, sourceCode);
    const companyId = clean(equipment.companyId) || projectCompanyId(source?.project);
    if (!companyId) throw fail("failed-precondition", "no-company", "Outil sans entreprise : transfert impossible.");
    const sourceAllowed = fromDepot
      ? isCompanyAdmin(user, companyId)
      : Boolean(source.project) && canManageProjectTools({ uid, user, ...source });
    if (!sourceAllowed) throw denied();

    let target = null;
    if (toDepot) {
      if (fromDepot) throw fail("failed-precondition", "same-location", "Déjà à cet emplacement.");
      if (!isCompanyAdmin(user, companyId)) throw denied();
    } else {
      if (!fromDepot && targetCode === sourceCode) throw fail("failed-precondition", "same-location", "Déjà à cet emplacement.");
      target = await loadLocation(tx, db, uid, user, targetCode);
      if (!target.project) throw fail("not-found", "project-not-found", "Chantier introuvable.");
      if (isArchived(target.project)) throw fail("failed-precondition", "project-archived", "Ce chantier est archivé.");
      if (projectCompanyId(target.project) !== companyId) {
        throw fail("failed-precondition", "other-company", "Ce chantier appartient à une autre entreprise.");
      }
      if (!canManageProjectTools({ uid, user, ...target })) throw denied();
    }

    const at = now().toISOString();
    const from = fromDepot ? "depot" : sourceCode;
    const to = toDepot ? "depot" : targetCode;
    const author = clean(`${clean(user?.firstName)} ${clean(user?.name)}`) || uid;
    tx.update(equipmentRef, {
      companyId,
      projectCode: toDepot ? depotCode(companyId) : targetCode,
      locationType: toDepot ? "depot" : FieldValue.delete(),
      teamId: null,
      assignedUid: null,
      assignedTeamId: FieldValue.delete(),
      assignedUserId: FieldValue.delete(),
      assignedTo: "Dépôt Central",
      status: "Disponible",
      updatedAt: at,
      transferredAt: at,
      transferredBy: uid,
      notes: FieldValue.arrayUnion({
        id: `transfer-${equipmentId}-${Date.parse(at)}`, type: "transfer", at, date: at.slice(0, 10),
        author, byUid: uid, text: `${from} → ${to}`, from, to,
      }),
    });
    return { equipmentId, from, to, companyId };
  });
}

// Déclencheur à la création d'un outil : companyId de l'entreprise du chantier (idempotent).
async function syncEquipmentCompany(db, equipmentId) {
  return db.runTransaction(async tx => {
    const ref = db.collection("equipment").doc(equipmentId);
    const equipment = (await tx.get(ref)).data();
    if (!equipment || clean(equipment.companyId) || equipment.locationType === "depot") return { action: "none" };
    const code = clean(equipment.projectCode);
    if (!code) return { action: "none" };
    const project = (await tx.get(db.collection("chantiers").doc(code))).data();
    const update = equipmentCompanyUpdate(equipment, project);
    if (!update) return { action: "none" };
    tx.update(ref, update);
    return { action: "company-set", ...update };
  });
}

module.exports = {
  DEPOT_PREFIX, depotCode, projectCompanyId, equipmentCompanyUpdate, isCompanyAdmin, canManageProjectTools, transferEquipment,
  syncEquipmentCompany,
};
