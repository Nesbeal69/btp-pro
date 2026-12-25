// Mode de gestion de l'outillage, choisi une fois par entreprise (companies/{companyId}) :
//   « project »   chaque outil vit sur un chantier (comportement historique) ;
//   « assignee »  l'outil suit la personne qui le détient (dotation nominative).
// Champs entreprise, écrits par le serveur uniquement (companies/{id} est fermé en écriture côté client) :
//   equipmentMode, equipmentModeSource (« admin » | « existing-equipment »), equipmentOnboardingCompletedAt,
//   equipmentModeChangedAt, equipmentModeChangedBy.
// Un chantier sans entreprise reste en mode « project ». Une entreprise qui a déjà des outils passe en
// « project » sans onboarding au premier accès (rattrapage paresseux, idempotent).

const { HttpsError } = require("firebase-functions/v2/https");
const { canManageProjectTools, isCompanyAdmin, projectCompanyId, requirePaidCompany, requirePaidProject } = require("./equipmentAdmin");
const { isEquipmentManagerOf } = require("./equipmentAssignee");

const EQUIPMENT_MODES = Object.freeze(["project", "assignee"]);
const DEFAULT_MODE = "project";
const clean = value => String(value ?? "").trim();
const validMode = value => (EQUIPMENT_MODES.includes(value) ? value : null);
const IN_LIMIT = 30;

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

// Outils déjà présents : rattachés à l'entreprise, ou anciens outils (sans companyId) de ses chantiers.
async function companyHasEquipment(db, companyId) {
  const direct = await db.collection("equipment").where("companyId", "==", companyId).limit(1).get();
  if (!direct.empty) return true;
  const codes = new Set();
  for (const field of ["companyId", "billingCompanyId"]) {
    const snap = await db.collection("chantiers").where(field, "==", companyId).select().get();
    snap.docs.forEach(doc => codes.add(doc.id));
  }
  const list = [...codes];
  for (let index = 0; index < list.length; index += IN_LIMIT) {
    const snap = await db.collection("equipment").where("projectCode", "in", list.slice(index, index + IN_LIMIT)).limit(1).get();
    if (!snap.empty) return true;
  }
  return false;
}

// Entreprises en mode « assignee » dont la personne détient des outils (y compris après la fin de sa mission,
// jusqu'à la restitution confirmée) : périmètre de « Mes outils ».
async function heldCompanyIds(db, uid) {
  const snap = await db.collection("equipment").where("assignedUid", "==", uid).limit(200).get();
  const ids = [...new Set(snap.docs.map(doc => clean(doc.data().companyId)).filter(Boolean))].sort();
  const result = [];
  for (const companyId of ids) {
    if ((await db.collection("companies").doc(companyId).get()).data()?.equipmentMode === "assignee") result.push(companyId);
  }
  return result;
}

async function countActiveLoans(db, companyId) {
  const snap = await db.collection("equipment")
    .where("companyId", "==", companyId).where("loan.active", "==", true).count().get();
  return snap.data().count;
}

// Outils confiés à une personne (dotations) : assignedUid, ou ancien assignedUserId. Seuls ces deux champs
// sont lus : un champ absent échappe à where(..., "==", null), et une inégalité exigerait un index composite.
async function countAssignedTools(db, companyId) {
  const tools = await db.collection("equipment").where("companyId", "==", companyId).select("assignedUid", "assignedUserId").get();
  return tools.docs.filter(doc => clean(doc.get("assignedUid")) || clean(doc.get("assignedUserId"))).length;
}

// { projectCode } : mode applicable au chantier actif et écran à proposer. Réservé aux membres validés du
// chantier et à l'administrateur de son entreprise ; ne renvoie aucune donnée personnelle.
async function getEquipmentSetup(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const projectCode = clean(data.projectCode).toUpperCase();
  if (!/^[A-Z0-9_-]{3,40}$/.test(projectCode)) throw fail("invalid-argument", "invalid-project", "Chantier invalide.");

  const [userSnap, projectSnap, membershipSnap] = await Promise.all([
    db.collection("users").doc(uid).get(),
    db.collection("chantiers").doc(projectCode).get(),
    db.collection("chantier_members").doc(`${uid}_${projectCode}`).get(),
  ]);
  const user = userSnap.data() || null;
  const project = projectSnap.data() || null;
  const membership = membershipSnap.data() || null;
  if (!user || user.status !== "approved") throw fail("permission-denied", "not-member", "Accès refusé.");
  if (!project) throw fail("not-found", "project-not-found", "Chantier introuvable.");

  const companyId = projectCompanyId(project) || null;
  const companyAdmin = isCompanyAdmin(user, companyId);
  const member = membership?.userUid === uid && membership.status === "approved";
  if (!member && !companyAdmin) throw fail("permission-denied", "not-member", "Accès refusé.");
  requirePaidProject(project);

  const companyRef = companyId ? db.collection("companies").doc(companyId) : null;
  const company = companyRef ? (await companyRef.get()).data() || null : null;
  const companyManager = companyAdmin || (Boolean(company) && isEquipmentManagerOf(company, user, uid));
  const base = {
    projectCode,
    companyId,
    canSteer: companyManager || canManageProjectTools({ uid, user, membership, project }),
    canChooseMode: companyAdmin,
    // Mode « assignee » : vue de tout le parc de l'entreprise (administrateur, gestionnaire du parc).
    canManageCompany: companyManager,
    heldCompanyIds: await heldCompanyIds(db, uid),
  };
  const result = (mode, source) => ({
    ...base, mode, effectiveMode: mode || DEFAULT_MODE, source, needsOnboarding: !mode && companyAdmin,
  });

  if (!companyId || !company) return result(DEFAULT_MODE, "legacy");
  const stored = validMode(company.equipmentMode);
  if (stored) return result(stored, "company");

  if (!(await companyHasEquipment(db, companyId))) return result(null, "pending");
  const mode = await db.runTransaction(async tx => {
    const current = validMode((await tx.get(companyRef)).data()?.equipmentMode);
    if (current) return current;
    const at = now().toISOString();
    tx.update(companyRef, {
      equipmentMode: DEFAULT_MODE,
      equipmentModeSource: "existing-equipment",
      equipmentOnboardingCompletedAt: at,
      equipmentModeChangedAt: at,
      equipmentModeChangedBy: "system",
    });
    return DEFAULT_MODE;
  });
  return result(mode, "auto");
}

// { mode, companyId?, confirm? } : réservé à l'administrateur de l'entreprise. Premier choix (onboarding)
// direct ; changement ultérieur seulement avec confirm: true (le refus indique les prêts en cours).
async function setEquipmentMode(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const mode = validMode(data.mode);
  if (!mode) throw fail("invalid-argument", "invalid-mode", "Mode de gestion invalide.");

  const user = (await db.collection("users").doc(uid).get()).data() || null;
  const companyId = clean(user?.companyId);
  const requested = clean(data.companyId);
  if (!isCompanyAdmin(user, companyId) || (requested && requested !== companyId)) {
    throw fail("permission-denied", "not-company-admin", "Action réservée à l'administrateur de l'entreprise.");
  }
  await requirePaidCompany(db, companyId, (await db.collection("companies").doc(companyId).get()).data());
  const [activeLoans, assignedTools] = await Promise.all([countActiveLoans(db, companyId), countAssignedTools(db, companyId)]);

  return db.runTransaction(async tx => {
    const companyRef = db.collection("companies").doc(companyId);
    const company = (await tx.get(companyRef)).data();
    if (!company) throw fail("not-found", "company-not-found", "Entreprise introuvable.");
    const previousMode = validMode(company.equipmentMode);
    const at = now().toISOString();
    if (previousMode === mode) {
      if (!company.equipmentOnboardingCompletedAt) tx.update(companyRef, { equipmentOnboardingCompletedAt: at });
      return { companyId, mode, previousMode, changed: false, activeLoans, assignedTools };
    }
    if (previousMode && data.confirm !== true) {
      throw fail("failed-precondition", "confirm-required", "Confirmation requise pour changer de mode.", { activeLoans, assignedTools, previousMode });
    }
    tx.update(companyRef, {
      equipmentMode: mode,
      equipmentModeSource: "admin",
      equipmentOnboardingCompletedAt: company.equipmentOnboardingCompletedAt || at,
      equipmentModeChangedAt: at,
      equipmentModeChangedBy: uid,
    });
    return { companyId, mode, previousMode, changed: true, activeLoans, assignedTools };
  });
}

module.exports = { EQUIPMENT_MODES, DEFAULT_MODE, companyHasEquipment, getEquipmentSetup, setEquipmentMode };
