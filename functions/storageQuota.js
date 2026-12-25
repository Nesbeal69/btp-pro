// Stockage par entreprise, tous chantiers confondus (chantiers archivés et en lecture seule compris).
//
// - reserveDocumentUpload : appelée par le navigateur entre la création de la fiche et l'envoi du fichier. Elle compte
//   la taille déclarée dans une transaction et pose quotaReserved ; storage.rules refuse tout envoi sans cette marque,
//   et exige que la taille envoyée soit celle de la fiche. Quota dépassé : la fiche est retirée, rien n'est envoyé.
// - releaseStorage : suppression définitive d'un document.
// - recountStorage : chaque nuit, total réel du bucket (photos de quitus et de réclamations comprises). Il corrige
//   aussi les envois abandonnés. Les photos comptent dans le total mais ne sont jamais refusées sur le terrain.
// storageUsage/{entreprise} n'est lisible et modifiable que par le serveur.

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { LIMIT_REASONS, accountPlanId, companyPlanId, isArchived, isReadOnly, projectPlanId, storageLimit } = require("./billingPlans");
const { projectScope, scopeProjectDocs } = require("./companyScope");

const clean = value => String(value ?? "").trim();
// Le dossier « rehab/ » n'est ni lu ni compté.
const COUNTED_PREFIXES = Object.freeze(["chantierDocs/", "quitus/", "quitusLogos/", "reclamations/"]);

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

const usageId = ({ companyId, creatorUid }, projectCode) => companyId || (creatorUid ? `uid_${creatorUid}` : `project_${projectCode}`);
const usageRef = (db, id) => db.collection("storageUsage").doc(id);
const usedBytes = snapshot => Math.max(0, Number(snapshot.data()?.bytes) || 0);

// Formule du stockage : l'abonnement de l'entreprise, sinon la plus grande formule de ses chantiers.
async function storagePlan(tx, db, scope, project) {
  const plan = companyPlanId(scope.company);
  if (plan) return plan;
  const projects = (await scopeProjectDocs(tx, db, scope)).map(document => document.data());
  return accountPlanId(projects) || projectPlanId(project);
}

// data : { projectCode, itemId } ; la taille vient de la fiche, vérifiée par firestore.rules (25 Mo au plus).
async function reserveDocumentUpload(db, auth, data = {}) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const projectCode = clean(data.projectCode).toUpperCase();
  const itemId = clean(data.itemId);
  if (!projectCode || !itemId || itemId.includes("/") || projectCode.includes("/")) {
    throw fail("invalid-argument", "invalid-item", "Élément invalide.");
  }
  const projectRef = db.collection("chantiers").doc(projectCode);
  const itemRef = projectRef.collection("documents").doc(itemId);
  const result = await db.runTransaction(async tx => {
    const [user, membership, projectSnap, itemSnap] = await Promise.all([
      tx.get(db.collection("users").doc(uid)),
      tx.get(db.collection("chantier_members").doc(`${uid}_${projectCode}`)),
      tx.get(projectRef),
      tx.get(itemRef),
    ]);
    if (user.data()?.status !== "approved" || membership.data()?.status !== "approved") {
      throw fail("permission-denied", "not-a-member", "Accès au chantier requis.");
    }
    if (!projectSnap.exists) throw fail("not-found", "project-not-found", "Chantier introuvable.");
    const project = projectSnap.data();
    if (isArchived(project)) throw fail("failed-precondition", "project-archived", "Chantier archivé.");
    if (isReadOnly(project)) throw fail("failed-precondition", "project-read-only", "Chantier en lecture seule.");
    const item = itemSnap.data();
    if (!item || item.ownerId !== uid || item.kind !== "file" || item.uploadState !== "pending") {
      throw fail("failed-precondition", "invalid-item", "Envoi impossible pour cet élément.");
    }
    const size = Number(item.size);
    if (!Number.isInteger(size) || size <= 0) throw fail("failed-precondition", "invalid-item", "Taille invalide.");
    const scope = await projectScope(tx, db, project);
    const ref = usageRef(db, usageId(scope, projectCode));
    const used = usedBytes(await tx.get(ref));
    const plan = await storagePlan(tx, db, scope, project);
    const limit = storageLimit(plan, scope.company);
    if (item.quotaReserved === true) return { reserved: true, plan, used, limit };
    if (used + size > limit) {
      tx.delete(itemRef);
      return { reserved: false, plan, used, limit };
    }
    tx.set(ref, { bytes: used + size, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    tx.update(itemRef, { quotaReserved: true });
    return { reserved: true, plan, used: used + size, limit };
  });
  // Après la transaction : la fiche refusée est bien retirée avant de signaler l'erreur.
  if (!result.reserved) {
    throw fail("failed-precondition", LIMIT_REASONS.STORAGE, "Espace de stockage de la formule atteint.", {
      plan: result.plan, limit: result.limit, used: result.used,
    });
  }
  return { used: result.used, limit: result.limit };
}

async function releaseStorage(db, projectCode, items) {
  const bytes = items.reduce((total, item) => total + Math.max(0, Number(item.size) || 0), 0);
  if (!bytes) return;
  await db.runTransaction(async tx => {
    const project = (await tx.get(db.collection("chantiers").doc(projectCode))).data();
    const ref = usageRef(db, usageId(await projectScope(tx, db, project), projectCode));
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return;
    tx.update(ref, { bytes: Math.max(0, usedBytes(snapshot) - bytes), updatedAt: FieldValue.serverTimestamp() });
  });
}

// Stockage affiché dans l'onglet Entreprise.
async function companyStorage(db, companyId, company, plan) {
  return { used: usedBytes(await usageRef(db, companyId).get()), limit: storageLimit(plan, company) };
}

async function bucketTotals(bucket) {
  const totals = new Map();
  for (const prefix of COUNTED_PREFIXES) {
    let query = { prefix, autoPaginate: false, maxResults: 1000 };
    while (query) {
      const [files, next] = await bucket.getFiles(query);
      for (const file of files) {
        const code = clean(file.name.split("/")[1]);
        if (code) totals.set(code, (totals.get(code) || 0) + (Number(file.metadata?.size) || 0));
      }
      query = next || null;
    }
  }
  return totals;
}

async function recountStorage(db, { bucket, now = Date.now() } = {}) {
  const totals = await bucketTotals(bucket);
  const reader = { get: target => target.get() };
  const usage = new Map();
  for (const [code, bytes] of totals) {
    const project = (await db.collection("chantiers").doc(code).get()).data();
    const id = usageId(await projectScope(reader, db, project), code);
    usage.set(id, (usage.get(id) || 0) + bytes);
  }
  const known = await db.collection("storageUsage").get();
  known.docs.forEach(document => { if (!usage.has(document.id)) usage.set(document.id, 0); });
  let updated = 0;
  for (const [id, bytes] of usage) {
    updated += await db.runTransaction(async tx => {
      const ref = usageRef(db, id);
      const snapshot = await tx.get(ref);
      // Envoi ou suppression pendant le comptage : le total en cours est gardé, corrigé la nuit suivante.
      if ((snapshot.data()?.updatedAt?.toMillis?.() || 0) >= now) return 0;
      if (snapshot.exists && usedBytes(snapshot) === bytes) return 0;
      tx.set(ref, { bytes, updatedAt: FieldValue.serverTimestamp(), recountedAt: FieldValue.serverTimestamp() }, { merge: true });
      return 1;
    });
  }
  return { scopes: usage.size, updated };
}

module.exports = { COUNTED_PREFIXES, companyStorage, recountStorage, releaseStorage, reserveDocumentUpload };
