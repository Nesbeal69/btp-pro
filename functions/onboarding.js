// Parcours d'accueil d'un compte créateur (page /onboarding), exécuté côté serveur.
//
// L'inscription crée toujours le compte, son 1er chantier (Essentiel) et son adhésion d'administrateur,
// avec onboarding = { status: "pending" }. Ce parcours complète ensuite le compte :
// - « solo » (Essentiel par défaut) : entreprise de facturation companies/{id} avec scope « account » ;
//   le chantier reste individuel (billingCompanyId seul) ;
// - « company » (Pro par défaut) : entreprise scope « company » ; le 1er chantier y est rattaché
//   (mode « company » + companyId), ce qui ouvre la vue Entreprise et la délégation d'administrateurs.
// Le paiement est facultatif : sans abonnement, les limites Essentiel s'appliquent.
// Le navigateur ne peut pas écrire `onboarding` ni `companyId` (règles Firestore).

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { PRIVATE_FIELDS, PUBLIC_FIELDS, parseChantierDetails } = require("./chantierDetails");

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const PATHS = Object.freeze(["solo", "company"]);
const SCOPES = Object.freeze({ solo: "account", company: "company" });
const OPEN_STATUSES = Object.freeze(["pending", "awaiting_payment"]);
const LIMITS = Object.freeze({ legalName: 120 });

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

function requireUid(auth) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  return uid;
}

const isCreator = (user, auth) => ["creator", "enterprise"].includes(user?.accountTier)
  || user?.canCreateChantiers === true || auth?.token?.canCreateChantiers === true;

// SIRET facultatif : 14 chiffres (espaces tolérés).
function parseCompany(input = {}, path) {
  const source = input && typeof input === "object" ? input : {};
  const legalName = clean(source.legalName);
  const siret = String(source.siret ?? "").replace(/\s+/g, "");
  const errors = [];
  if (path === "company" && !legalName) errors.push("legalName:required");
  if (legalName.length > LIMITS.legalName) errors.push("legalName:tooLong");
  if (siret && !/^\d{14}$/.test(siret)) errors.push("siret:invalid");
  return { values: { legalName, siret }, errors };
}

const displayName = user => clean(`${clean(user?.firstName)} ${clean(user?.name)}`) || "Entreprise";

// Idempotent : un nouvel appel (double clic, retour arrière, changement de parcours après un abandon
// sur Stripe) réutilise l'entreprise et le chantier déjà créés.
async function startOnboarding(db, auth, data = {}) {
  const uid = requireUid(auth);
  const path = clean(data.path);
  if (!PATHS.includes(path)) throw fail("invalid-argument", "invalid-path", "Parcours inconnu.");
  const company = parseCompany(data.company, path);
  const chantier = parseChantierDetails(data.chantier);
  const errors = [...company.errors, ...chantier.errors];
  if (errors.length) throw fail("invalid-argument", "invalid-details", "Informations invalides.", { errors });
  const payNow = data.payNow === true;

  return db.runTransaction(async tx => {
    const userRef = db.collection("users").doc(uid);
    const user = (await tx.get(userRef)).data();
    if (!user || user.status !== "approved") throw fail("permission-denied", "account-not-approved", "Compte non validé.");
    if (!isCreator(user, auth)) throw fail("permission-denied", "creator-required", "Ce compte ne peut pas créer de chantier.");
    if (!OPEN_STATUSES.includes(clean(user.onboarding?.status))) {
      throw fail("failed-precondition", "onboarding-closed", "L'accueil de ce compte est déjà terminé.");
    }

    const projectCode = clean(user.createdProjectCode || user.projectCode).toUpperCase();
    const projectRef = projectCode ? db.collection("chantiers").doc(projectCode) : null;
    const [projectSnap, membershipSnap] = projectRef
      ? await Promise.all([tx.get(projectRef), tx.get(db.collection("chantier_members").doc(`${uid}_${projectCode}`))])
      : [null, null];
    const project = projectSnap?.data();
    const membership = membershipSnap?.data();
    if (!project || project.createdByUid !== uid || membership?.status !== "approved" || membership?.chantierRole !== "admin") {
      throw fail("failed-precondition", "project-not-found", "Chantier d'inscription introuvable.");
    }

    const existingId = clean(user.companyId);
    const companyRef = existingId ? db.collection("companies").doc(existingId) : db.collection("companies").doc();
    const existing = existingId ? (await tx.get(companyRef)).data() : null;
    if (existingId && existing && clean(existing.ownerUid) !== uid) {
      throw fail("permission-denied", "company-not-owned", "Cette entreprise appartient à un autre compte.");
    }
    if (existingId && user.companyRole !== "company_admin") {
      throw fail("permission-denied", "not-company-admin", "Réservé à l'administrateur de l'entreprise.");
    }

    const companyId = companyRef.id;
    const scope = SCOPES[path];
    const { legalName, siret } = company.values;
    tx.set(companyRef, {
      name: legalName || clean(existing?.name) || displayName(user),
      scope,
      ownerUid: uid,
      legalName: legalName || FieldValue.delete(),
      siret: siret || FieldValue.delete(),
      ...(existing ? {} : {
        adminUids: [],
        createdAt: FieldValue.serverTimestamp(),
        createdBy: uid,
        createdVia: "onboarding",
      }),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    const status = payNow ? "awaiting_payment" : "completed";
    tx.update(userRef, {
      companyId,
      companyRole: "company_admin",
      onboarding: { status, path, updatedAt: FieldValue.serverTimestamp() },
    });

    const { values } = chantier;
    const filled = keys => Object.fromEntries(keys.map(key => [key, values[key] || FieldValue.delete()]));
    // Parcours Entreprise : chantier rattaché (périmètre d'administration de l'entreprise). Retour au
    // parcours solo : on retire seulement le rattachement posé par ce parcours.
    const attachment = path === "company"
      ? { mode: "company", companyId }
      : (clean(project.companyId) === companyId ? { mode: FieldValue.delete(), companyId: FieldValue.delete() } : {});
    tx.update(projectRef, {
      name: values.name,
      ...filled(PUBLIC_FIELDS),
      billingCompanyId: companyId,
      ...attachment,
      detailsUpdatedAt: FieldValue.serverTimestamp(),
      detailsUpdatedBy: uid,
    });
    const privateValues = Object.fromEntries(PRIVATE_FIELDS.filter(key => values[key]).map(key => [key, values[key]]));
    if (Object.keys(privateValues).length) {
      tx.set(db.collection("chantier_private").doc(projectCode), {
        projectCode, ...privateValues, updatedAt: new Date().toISOString(), updatedBy: uid,
      }, { merge: true });
    }
    return { companyId, projectCode, scope, status };
  });
}

// Fin du parcours : après le paiement (abonnement synchronisé) ou sans abonnement. Idempotent.
async function finishOnboarding(db, auth) {
  const uid = requireUid(auth);
  return db.runTransaction(async tx => {
    const userRef = db.collection("users").doc(uid);
    const user = (await tx.get(userRef)).data();
    if (!user || user.status !== "approved") throw fail("permission-denied", "account-not-approved", "Compte non validé.");
    const status = clean(user.onboarding?.status);
    if (!status || status === "completed") return { status: "completed" };
    if (status !== "awaiting_payment") {
      throw fail("failed-precondition", "onboarding-incomplete", "Choisissez d'abord un parcours.");
    }
    tx.update(userRef, {
      onboarding: { ...user.onboarding, status: "completed", updatedAt: FieldValue.serverTimestamp() },
    });
    return { status: "completed" };
  });
}

module.exports = { PATHS, SCOPES, parseCompany, startOnboarding, finishOnboarding };
