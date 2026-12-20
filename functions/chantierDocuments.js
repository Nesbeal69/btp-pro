// Documents du chantier (chantiers/{code}/documents/{id}) : écritures sensibles côté serveur.
//   setDocumentShare   partage d'un dossier (hérité par ses sous-dossiers et fichiers) ou d'un document précis ;
//   deleteDocumentItem suppression définitive d'un élément archivé, de ses descendants et de leurs fichiers Storage.
// Accès : compte approuvé + adhésion approuvée au chantier (une adhésion révoquée ne peut plus rien faire).
// Gestionnaire des documents : administrateur du chantier ou direction de chantier (même définition que les règles).

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");

const SCOPES = Object.freeze(["all", "members", "inherit"]);
const PERMISSIONS = Object.freeze(["read", "edit"]);
const MAX_SHARE_MEMBERS = 100;
const BATCH_LIMIT = 400;
const clean = value => String(value ?? "").trim();
const uniq = list => [...new Set(list.filter(Boolean))];

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

const isDocManager = membership => membership?.chantierRole === "admin" || membership?.terrainRole === "direction_chantier";

async function loadContext(db, auth, data) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  const projectCode = clean(data.projectCode).toUpperCase();
  const itemId = clean(data.itemId);
  if (!projectCode || !itemId || itemId.includes("/") || projectCode.includes("/")) {
    throw fail("invalid-argument", "invalid-item", "Élément invalide.");
  }
  const [user, membership, project] = await Promise.all([
    db.collection("users").doc(uid).get(),
    db.collection("chantier_members").doc(`${uid}_${projectCode}`).get(),
    db.collection("chantiers").doc(projectCode).get(),
  ]);
  const member = membership.data();
  if (user.data()?.status !== "approved" || member?.status !== "approved" || member.userUid !== uid || member.projectCode !== projectCode) {
    throw fail("permission-denied", "not-a-member", "Accès au chantier requis.");
  }
  if (!project.exists) throw fail("not-found", "project-not-found", "Chantier introuvable.");
  if (project.data()?.status === "archived") throw fail("failed-precondition", "project-archived", "Chantier archivé.");
  const items = project.ref.collection("documents");
  const itemSnap = await items.doc(itemId).get();
  if (!itemSnap.exists) throw fail("not-found", "item-not-found", "Élément introuvable.");
  const item = { id: itemSnap.id, ...itemSnap.data() };
  const manager = isDocManager(member);
  if (!manager && item.ownerUid !== uid) {
    throw fail("permission-denied", "not-allowed", "Réservé au propriétaire ou au gestionnaire des documents.");
  }
  return { uid, projectCode, items, item, manager };
}

// Partage appliqué à un élément : le propriétaire de chaque élément reste lecteur et éditeur.
function shareFields(acl, ownerUid) {
  return {
    shareAll: acl.shareAll,
    allCanEdit: acl.allCanEdit,
    readers: uniq([ownerUid, ...acl.readers]),
    editors: uniq([ownerUid, ...acl.editors]),
  };
}

async function requireApprovedMembers(db, projectCode, uids) {
  if (!uids.length) return;
  const refs = uids.map(uid => db.collection("chantier_members").doc(`${uid}_${projectCode}`));
  const snaps = await db.getAll(...refs);
  const missing = snaps.filter(snap => snap.data()?.status !== "approved").map(snap => snap.id.split("_")[0]);
  if (missing.length) throw fail("failed-precondition", "not-members", "Certaines personnes ne sont pas membres du chantier.", { uids: missing });
}

async function commitInChunks(db, writes) {
  for (let index = 0; index < writes.length; index += BATCH_LIMIT) {
    const batch = db.batch();
    writes.slice(index, index + BATCH_LIMIT).forEach(write => write(batch));
    await batch.commit();
  }
}

// data : { projectCode, itemId, scope: "all" | "members" | "inherit", permission: "read" | "edit", uids: [uid] }
// « inherit » : l'élément reprend le partage de son dossier parent (annule un partage propre).
async function setDocumentShare(db, auth, data = {}) {
  const { uid, projectCode, items, item } = await loadContext(db, auth, data);
  const scope = clean(data.scope);
  const permission = clean(data.permission) || "read";
  if (!SCOPES.includes(scope) || !PERMISSIONS.includes(permission)) throw fail("invalid-argument", "invalid-share", "Partage invalide.");
  if (item.archived) throw fail("failed-precondition", "item-archived", "Élément archivé.");

  let acl;
  let source = item.id;
  if (scope === "inherit") {
    if (!item.parentId) throw fail("failed-precondition", "no-parent", "Élément à la racine : rien à hériter.");
    const parent = (await items.doc(item.parentId).get()).data();
    if (!parent) throw fail("not-found", "parent-not-found", "Dossier parent introuvable.");
    acl = { shareAll: parent.shareAll === true, allCanEdit: parent.allCanEdit === true, readers: parent.readers || [], editors: parent.editors || [] };
    source = clean(parent.shareSource) || item.parentId;
  } else {
    const uids = scope === "members" ? uniq((Array.isArray(data.uids) ? data.uids : []).map(clean)) : [];
    if (uids.length > MAX_SHARE_MEMBERS) throw fail("invalid-argument", "too-many-members", "Trop de personnes sélectionnées.");
    await requireApprovedMembers(db, projectCode, uids);
    acl = scope === "all"
      ? { shareAll: true, allCanEdit: permission === "edit", readers: [], editors: [] }
      : { shareAll: false, allCanEdit: false, readers: uids, editors: permission === "edit" ? uids : [] };
  }

  const stamp = { shareSource: source, sharedAt: FieldValue.serverTimestamp(), sharedBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid };
  const writes = [batch => batch.update(items.doc(item.id), { ...shareFields(acl, item.ownerUid), ...stamp })];

  // Héritage : descendants qui suivaient ce dossier ou un partage du dessus ; un partage propre plus bas est conservé.
  let inherited = 0;
  if (item.kind === "folder") {
    const descendants = (await items.where("ancestorIds", "array-contains", item.id).get()).docs.map(doc => ({ id: doc.id, ...doc.data() }));
    const explicit = new Set(descendants.filter(child => child.shareSource === child.id).map(child => child.id));
    descendants
      .filter(child => child.shareSource !== child.id && !explicit.has(child.shareSource))
      .forEach(child => {
        inherited += 1;
        writes.push(batch => batch.update(items.doc(child.id), { ...shareFields(acl, child.ownerUid), ...stamp }));
      });
  }
  await commitInChunks(db, writes);
  return { projectCode, itemId: item.id, scope, permission, inherited };
}

// data : { projectCode, itemId } — élément archivé au préalable (deux étapes, pas de suppression accidentelle).
async function deleteDocumentItem(db, auth, data = {}, { bucket = null } = {}) {
  const { projectCode, items, item } = await loadContext(db, auth, data);
  if (!item.archived) throw fail("failed-precondition", "not-archived", "Archiver l'élément avant de le supprimer.");
  const descendants = item.kind === "folder"
    ? (await items.where("ancestorIds", "array-contains", item.id).get()).docs.map(doc => ({ id: doc.id, ...doc.data() }))
    : [];
  const all = [item, ...descendants];
  const prefix = `chantierDocs/${projectCode}/`;
  const paths = all.map(entry => clean(entry.storagePath)).filter(path => path.startsWith(prefix));
  if (bucket) {
    await Promise.all(paths.map(path => bucket.file(path).delete({ ignoreNotFound: true })));
  }
  await commitInChunks(db, all.map(entry => batch => batch.delete(items.doc(entry.id))));
  return { projectCode, itemId: item.id, deleted: all.length, files: paths.length };
}

module.exports = { setDocumentShare, deleteDocumentItem, isDocManager, MAX_SHARE_MEMBERS };
