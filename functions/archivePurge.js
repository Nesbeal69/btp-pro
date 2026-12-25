// Suppression définitive des archives, chaque nuit, 30 jours après l'archivage :
//   reclamations            archivedAt (texte ISO écrit par l'application) ;
//   chantiers/*/quitusForms archived + updatedAt (un dossier archivé n'est plus modifié).
// Un dossier contenant un quitus signé est toujours conservé en entier : c'est la preuve de fin de travaux.
// Durée et date de départ : mêmes valeurs dans src/utils/archiveExpiry.js (dates affichées).
const { FieldValue } = require("firebase-admin/firestore");
const { logger } = require("firebase-functions");

const DAY = 86400000;
const RETENTION_DAYS = 30;
// Mise en service : les archives plus anciennes comptent à partir de ce jour.
const START = Date.parse("2026-12-25T00:00:00.000Z");
// Fourni d'office par l'application : supprimé, il réapparaîtrait comme actif (quitusModel.js).
const RECLAMATION_FORM_ID = "reclamations";
const clean = value => String(value ?? "").trim();
const millis = value => value?.toMillis?.() ?? NaN;

// Photos effacées après la fiche : un échec laisse un fichier orphelin, jamais une fiche sans ses photos.
async function removeFiles(bucket, prefix) {
  if (!bucket) return;
  try {
    await bucket.deleteFiles({ prefix, force: true });
  } catch (error) {
    logger.error("Archive files not deleted", { prefix, message: error?.message });
  }
}

const reclamationDue = (snap, cutoff) => {
  const data = snap.data();
  // Date écrite par l'appareil : la dernière écriture, datée par le serveur, doit aussi avoir 30 jours.
  return typeof data?.archivedAt === "string" && Date.parse(data.archivedAt) <= cutoff && millis(snap.updateTime) <= cutoff;
};

async function purgeReclamations(db, { cutoff, bucket, limit }) {
  const found = await db.collection("reclamations").where("archivedAt", ">", "").where("archivedAt", "<=", new Date(cutoff).toISOString()).limit(limit).get();
  let deleted = 0;
  for (const document of found.docs) {
    // Relue dans la transaction : une restauration entre-temps annule la suppression.
    const removed = await db.runTransaction(async tx => {
      const snap = await tx.get(document.ref);
      if (!snap.exists || !reclamationDue(snap, cutoff)) return null;
      tx.delete(document.ref);
      return snap.data();
    });
    if (!removed) continue;
    deleted += 1;
    const code = clean(removed.projectCode);
    if (code) await removeFiles(bucket, `reclamations/${code}/${document.id}/`);
  }
  return deleted;
}

const formDue = (data, cutoff) => data?.archived === true && millis(data.updatedAt) <= cutoff;

async function purgeQuitusFolders(db, { cutoff, bucket }) {
  const archived = await db.collectionGroup("quitusForms").where("archived", "==", true).get();
  const result = { folders: 0, drafts: 0 };
  for (const document of archived.docs) {
    const project = document.ref.parent.parent;
    if (!project || document.id === RECLAMATION_FORM_ID || !formDue(document.data(), cutoff)) continue;
    const filed = project.collection("quitus").where("formId", "==", document.id);
    if (!(await filed.where("status", "==", "signed").limit(1).get()).empty) continue;
    const drafts = await db.runTransaction(async tx => {
      const form = await tx.get(document.ref);
      if (!form.exists || !formDue(form.data(), cutoff)) return null;
      const { docs } = await tx.get(filed);
      // Signé, ou brouillon encore travaillé : le dossier entier est gardé.
      if (docs.some(item => item.data().status !== "draft" || !(millis(item.data().updatedAt) <= cutoff))) return null;
      const linked = docs.filter(item => clean(item.data().reclamationId)).map(item => db.collection("reclamations").doc(item.data().reclamationId));
      const reclamations = linked.length ? await tx.getAll(...linked) : [];
      const ids = new Set(docs.map(item => item.id));
      reclamations.filter(item => item.exists && ids.has(item.data().quitusId))
        .forEach(item => tx.update(item.ref, { quitusId: FieldValue.delete(), quitusStatus: FieldValue.delete() }));
      docs.forEach(item => tx.delete(item.ref));
      tx.delete(document.ref);
      return [...ids];
    });
    if (!drafts) continue;
    result.folders += 1;
    result.drafts += drafts.length;
    // Logos gardés : un autre dossier ou un quitus signé peut utiliser la même image.
    for (const id of drafts) await removeFiles(bucket, `quitus/${project.id}/${id}/`);
  }
  return result;
}

async function purgeArchives(db, { now = Date.now(), bucket = null, limit = 300 } = {}) {
  const cutoff = now - RETENTION_DAYS * DAY;
  if (cutoff < START) return { reclamations: 0, folders: 0, drafts: 0 };
  return { reclamations: await purgeReclamations(db, { cutoff, bucket, limit }), ...await purgeQuitusFolders(db, { cutoff, bucket }) };
}

module.exports = { purgeArchives, RETENTION_DAYS, START };
