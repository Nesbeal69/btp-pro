// Suppression de comptes, côté serveur : refus d'une inscription et suppression demandée par la personne.
//
// Le navigateur ne pouvait effacer que la fiche users/{uid} : le compte de connexion, le téléphone et l'e-mail
// restaient. Ici tout part ensemble, le compte de connexion en dernier : si une étape échoue, l'appel se relance.
// Conservés : pointages, réclamations, plannings et quitus signés (registres du chantier, tenus par l'entreprise).

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const { PILOT_TERRAIN_ROLES } = require("./billingPlans");
const { isCreator } = require("./emailConfirmation");
const { isFullAdmin, loadAdminContext, loadEditableMember } = require("./projectAdmin");

const clean = value => String(value ?? "").trim();
const upper = value => clean(value).toUpperCase();
// Suppression par la personne : mot de passe saisi il y a moins de 5 minutes.
const RECENT_LOGIN_SECONDS = 300;
const PAGE = 300;
const LINK_LANGUAGES = ["fr", "en", "pt", "ro"];

const fail = (code, reason, message) => new HttpsError(code, message, { reason });

async function deleteAuthUser(authAdmin, uid) {
  try {
    await authAdmin.deleteUser(uid);
  } catch (error) {
    if (error?.code !== "auth/user-not-found") throw error;
  }
}

async function deleteWhere(db, name, field, uid) {
  for (;;) {
    const page = await db.collection(name).where(field, "==", uid).limit(PAGE).get();
    if (page.empty) return;
    const batch = db.batch();
    page.docs.forEach(document => batch.delete(document.ref));
    await batch.commit();
    if (page.size < PAGE) return;
  }
}

// { projectCode, userUid } : l'administrateur refuse un nouveau compte, jamais validé nulle part.
async function rejectAccount(db, auth, data = {}, { authAdmin } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const projectCode = upper(data.projectCode);
  const memberUid = clean(data.userUid);
  if (!/^[A-Z0-9_-]{3,40}$/.test(projectCode)) throw fail("invalid-argument", "invalid-project", "Code chantier invalide.");
  if (!memberUid || memberUid.includes("/") || memberUid === uid) throw fail("invalid-argument", "invalid-membership", "Membre invalide.");

  await db.runTransaction(async tx => {
    const { project } = await loadAdminContext(tx, db, uid, projectCode);
    const userRef = db.collection("users").doc(memberUid);
    const user = (await tx.get(userRef)).data();
    const memberships = (await tx.get(db.collection("chantier_members").where("userUid", "==", memberUid))).docs;
    if (!user || user.status !== "pending" || upper(user.projectCode) !== projectCode
      || memberships.some(document => document.data().status === "approved")) {
      throw fail("failed-precondition", "request-not-pending", "Cette demande n'est plus en attente.");
    }
    const companyId = clean(project.companyId) || clean(project.billingCompanyId);
    const companyRef = companyId ? db.collection("companies").doc(companyId) : null;
    const company = companyRef ? (await tx.get(companyRef)).data() : null;
    memberships.forEach(document => tx.delete(document.ref));
    if (company?.staff?.[memberUid]?.status === "pending") {
      tx.update(companyRef, { [`staff.${memberUid}`]: FieldValue.delete() });
    }
    tx.delete(db.collection("userPrivateContacts").doc(memberUid));
    tx.delete(db.collection("userPrivateEmails").doc(memberUid));
    tx.delete(userRef);
  });
  await deleteAuthUser(authAdmin, memberUid);
  return { projectCode, userUid: memberUid };
}

// Suppression de son propre compte. Un compte qui porte une entreprise ou des chantiers (abonnement, données
// d'autres personnes) ne se supprime pas seul : la demande passe par contact@batirpluspro.com.
async function deleteMyAccount(db, auth, data = {}, { authAdmin, now = () => new Date() } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  if (data.confirm !== true) throw fail("invalid-argument", "confirmation-required", "Confirmation requise.");
  const loggedAt = Number(auth.token?.auth_time);
  if (!Number.isFinite(loggedAt) || now().getTime() / 1000 - loggedAt > RECENT_LOGIN_SECONDS) {
    throw fail("failed-precondition", "recent-login-required", "Saisissez de nouveau votre mot de passe.");
  }

  await db.runTransaction(async tx => {
    const [companies, projects, memberSnap, staffed] = await Promise.all([
      tx.get(db.collection("companies").where("ownerUid", "==", uid).limit(1)),
      tx.get(db.collection("chantiers").where("createdByUid", "==", uid).limit(1)),
      tx.get(db.collection("chantier_members").where("userUid", "==", uid)),
      tx.get(db.collection("companies").where("adminUids", "array-contains", uid)),
    ]);
    if (!companies.empty || !projects.empty) {
      throw fail("failed-precondition", "account-owner", "Ce compte porte des chantiers ou un abonnement.");
    }
    const approvedCodes = [...new Set(memberSnap.docs.map(document => document.data())
      .filter(member => member.status === "approved" && member.chantierRole === "admin").map(member => clean(member.projectCode)))];
    const [admins, projectSnaps] = await Promise.all([
      Promise.all(approvedCodes.map(code => tx.get(db.collection("chantier_members")
        .where("projectCode", "==", code).where("chantierRole", "==", "admin")))),
      Promise.all([...new Set(memberSnap.docs.map(document => clean(document.data().projectCode)).filter(Boolean))]
        .map(code => tx.get(db.collection("chantiers").doc(code)))),
    ]);
    if (admins.some(snapshot => !snapshot.docs.some(document => document.data().status === "approved" && document.data().userUid !== uid))) {
      throw fail("failed-precondition", "last-admin", "Un chantier garde toujours un administrateur.");
    }
    const companyIds = [...new Set(projectSnaps.flatMap(snapshot => [snapshot.data()?.companyId, snapshot.data()?.billingCompanyId])
      .map(clean).filter(Boolean).concat(staffed.docs.map(document => document.id)))];
    const companySnaps = await Promise.all(companyIds.map(id => tx.get(db.collection("companies").doc(id))));

    companySnaps.filter(snapshot => snapshot.exists).forEach(snapshot => tx.update(snapshot.ref, {
      [`staff.${uid}`]: FieldValue.delete(), adminUids: FieldValue.arrayRemove(uid),
    }));
    // L'adhésion reste (historique des pointages) mais ne nomme plus la personne et n'ouvre plus rien.
    memberSnap.docs.forEach(document => tx.update(document.ref, {
      status: "revoked", chantierRole: "member", userName: "Compte supprimé", firstName: "", name: "Compte supprimé",
      removedAt: now().toISOString(), removedBy: uid, removedByName: "", accountDeleted: true,
    }));
    tx.delete(db.collection("userPrivateContacts").doc(uid));
    tx.delete(db.collection("userPrivateEmails").doc(uid));
    tx.delete(db.collection("users").doc(uid));
  });
  await Promise.all([
    deleteWhere(db, "fcmTokens", "userId", uid),
    deleteWhere(db, "pushDigests", "userUid", uid),
    deleteWhere(db, "notifications", "targetUserUid", uid),
    deleteWhere(db, "phoneRequests", "requesterUid", uid),
    deleteWhere(db, "phoneRequests", "targetUid", uid),
  ]);
  await deleteAuthUser(authAdmin, uid);
  return { deleted: true };
}

// { projectCode, userUid } : lien pour choisir un nouveau mot de passe, à remettre à un membre qui n'a pas accès à
// sa boîte mail. Le lien (une heure, une seule fois) ouvre le compte : il est réservé à l'administrateur au sens
// strict, et refusé pour tout compte qui a des droits ailleurs (créateur, administrateur ou direction d'un
// chantier, rôle d'entreprise, autre entreprise). Il n'est écrit nulle part ; seule sa création est journalisée.
async function createPasswordLink(db, auth, data = {}, { authAdmin } = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const projectCode = upper(data.projectCode);
  const memberUid = clean(data.userUid);
  if (!/^[A-Z0-9_-]{3,40}$/.test(projectCode)) throw fail("invalid-argument", "invalid-project", "Code chantier invalide.");
  if (!memberUid || memberUid.includes("/") || memberUid === uid) throw fail("invalid-argument", "invalid-membership", "Membre invalide.");

  const user = await db.runTransaction(async tx => {
    const target = await loadEditableMember(tx, db, uid, projectCode, memberUid);
    if (!isFullAdmin(target.context)) {
      throw fail("permission-denied", "password-link-reserved", "Réservé à l'administrateur du chantier.");
    }
    if (target.shared) throw fail("permission-denied", "password-link-other-company", "Cette personne travaille aussi pour une autre entreprise.");
    const memberships = (await tx.get(db.collection("chantier_members").where("userUid", "==", memberUid))).docs
      .map(document => document.data()).filter(member => member.status === "approved");
    if (isCreator(target.user) || clean(target.user.companyRole) || memberships.some(member => (
      clean(member.chantierRole) !== "member" || PILOT_TERRAIN_ROLES.includes(clean(member.terrainRole).toLowerCase())))) {
      throw fail("permission-denied", "password-link-protected", "Ce compte a des droits d'administration.");
    }
    return target.user;
  });

  // Adresse du compte de connexion, jamais celle recopiée dans Firestore.
  const account = await authAdmin.getUser(memberUid);
  if (!account.email || account.disabled || account.customClaims?.canCreateChantiers === true) {
    throw fail("permission-denied", "password-link-protected", "Ce compte ne peut pas recevoir de lien.");
  }
  const link = new URL(await authAdmin.generatePasswordResetLink(account.email));
  link.searchParams.set("lang", LINK_LANGUAGES.includes(user.language) ? user.language : "fr");
  logger.info("Lien de mot de passe créé par un administrateur", { projectCode, by: uid, userUid: memberUid });
  return { link: link.toString() };
}

module.exports = { createPasswordLink, deleteMyAccount, rejectAccount };
