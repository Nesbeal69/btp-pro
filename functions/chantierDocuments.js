// Documents du chantier (chantiers/{code}/documents/{id}) : écritures sensibles côté serveur.
//   setDocumentShare    partage d'un dossier (hérité par son contenu) ou d'un document précis :
//                       'chantier' (tout le chantier), 'selected' (membres choisis), 'private' (propriétaire seul),
//                       'inherit' (retour au partage du dossier parent) ;
//   setDocumentArchived archivage / désarchivage (archived, archivedAt, archivedBy) ; un dossier entraîne son
//                       contenu (archivedWith) : archivé = visible du seul propriétaire et des administrateurs ;
//   deleteDocumentItem  suppression définitive d'un élément archivé, de ses descendants et de leurs fichiers.
// Accès : compte approuvé + adhésion approuvée au chantier (révoquée = refus). Toutes ces actions sont
// réservées au propriétaire de l'élément (ownerId) ou à un administrateur du chantier (chantierRole « admin »
// ou direction de chantier : même définition que les règles).

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { isArchived, isReadOnly } = require("./billingPlans");
const { releaseStorage } = require("./storageQuota");

const SCOPES = Object.freeze(["chantier", "selected", "private", "inherit"]);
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
  if (isArchived(project.data())) throw fail("failed-precondition", "project-archived", "Chantier archivé.");
  if (isReadOnly(project.data())) throw fail("failed-precondition", "project-read-only", "Chantier en lecture seule.");
  const items = project.ref.collection("documents");
  const itemSnap = await items.doc(itemId).get();
  if (!itemSnap.exists) throw fail("not-found", "item-not-found", "Élément introuvable.");
  const item = { id: itemSnap.id, ...itemSnap.data() };
  if (!isDocManager(member) && item.ownerId !== uid) {
    throw fail("permission-denied", "not-allowed", "Réservé au propriétaire ou à l'administrateur du chantier.");
  }
  return { uid, projectCode, items, item };
}

async function requireApprovedMembers(db, projectCode, uids) {
  if (!uids.length) return;
  const refs = uids.map(uid => db.collection("chantier_members").doc(`${uid}_${projectCode}`));
  const snaps = await db.getAll(...refs);
  const missing = snaps.filter(snap => snap.data()?.status !== "approved").map(snap => snap.id.slice(0, snap.id.length - projectCode.length - 1));
  if (missing.length) throw fail("failed-precondition", "not-members", "Certaines personnes ne sont pas membres actifs du chantier.", { uids: missing });
}

async function descendantsOf(items, itemId) {
  return (await items.where("ancestorIds", "array-contains", itemId).get()).docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

async function commitInChunks(db, writes) {
  for (let index = 0; index < writes.length; index += BATCH_LIMIT) {
    const batch = db.batch();
    writes.slice(index, index + BATCH_LIMIT).forEach(write => write(batch));
    await batch.commit();
  }
}

// data : { projectCode, itemId, scope, permission: "read" | "edit", uids: [uid] }
async function setDocumentShare(db, auth, data = {}) {
  const { uid, projectCode, items, item } = await loadContext(db, auth, data);
  const scope = clean(data.scope);
  const permission = clean(data.permission) || "read";
  if (!SCOPES.includes(scope) || !PERMISSIONS.includes(permission)) throw fail("invalid-argument", "invalid-share", "Partage invalide.");
  if (item.archived) throw fail("failed-precondition", "item-archived", "Élément archivé.");

  let share;
  let source = item.id;
  if (scope === "inherit") {
    if (!item.parentId) throw fail("failed-precondition", "no-parent", "Élément à la racine : rien à hériter.");
    const parent = (await items.doc(item.parentId).get()).data();
    if (!parent) throw fail("not-found", "parent-not-found", "Dossier parent introuvable.");
    share = { shareMode: parent.shareMode, sharedWithUids: parent.sharedWithUids || [], shareEdit: parent.shareEdit === true };
    source = clean(parent.shareSource) || item.parentId;
  } else {
    const uids = scope === "selected" ? uniq((Array.isArray(data.uids) ? data.uids : []).map(clean)) : [];
    if (scope === "selected" && !uids.length) throw fail("invalid-argument", "no-members", "Choisissez au moins une personne.");
    if (uids.length > MAX_SHARE_MEMBERS) throw fail("invalid-argument", "too-many-members", "Trop de personnes sélectionnées.");
    await requireApprovedMembers(db, projectCode, uids);
    share = { shareMode: scope, sharedWithUids: uids, shareEdit: scope !== "private" && permission === "edit" };
  }

  const stamp = { ...share, shareSource: source, sharedAt: FieldValue.serverTimestamp(), sharedBy: uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid };
  const writes = [batch => batch.update(items.doc(item.id), stamp)];

  // Héritage : descendants qui suivaient ce dossier ou un partage du dessus ; un partage propre plus bas est conservé.
  let inherited = 0;
  if (item.kind === "folder") {
    const descendants = await descendantsOf(items, item.id);
    const explicit = new Set(descendants.filter(child => child.shareSource === child.id).map(child => child.id));
    descendants
      .filter(child => child.shareSource !== child.id && !explicit.has(child.shareSource))
      .forEach(child => {
        inherited += 1;
        writes.push(batch => batch.update(items.doc(child.id), stamp));
      });
  }
  await commitInChunks(db, writes);
  return { projectCode, itemId: item.id, scope, permission: share.shareEdit ? "edit" : "read", inherited };
}

// data : { projectCode, itemId, archived: boolean }
// Archiver un dossier archive aussi son contenu encore actif (archivedWith = ce dossier) : rien ne reste
// visible des autres membres. Le désarchiver ne restaure que ce qu'il avait entraîné.
async function setDocumentArchived(db, auth, data = {}) {
  if (typeof data.archived !== "boolean") throw fail("invalid-argument", "invalid-archive", "Demande invalide.");
  const { uid, projectCode, items, item } = await loadContext(db, auth, data);
  const archived = data.archived;
  if (archived === Boolean(item.archived)) return { projectCode, itemId: item.id, archived, cascaded: 0 };
  if (!archived && item.archivedWith) {
    const holder = (await items.doc(item.archivedWith).get()).data();
    if (holder?.archived) throw fail("failed-precondition", "parent-archived", "Restaurez d'abord le dossier qui le contient.");
  }
  const stamp = archived
    ? { archived: true, archivedAt: FieldValue.serverTimestamp(), archivedBy: uid }
    : { archived: false, archivedAt: FieldValue.delete(), archivedBy: FieldValue.delete(), archivedWith: FieldValue.delete() };
  const meta = { updatedAt: FieldValue.serverTimestamp(), updatedBy: uid };
  const writes = [batch => batch.update(items.doc(item.id), { ...stamp, ...(archived ? { archivedWith: "" } : {}), ...meta })];
  let cascaded = 0;
  if (item.kind === "folder") {
    const descendants = await descendantsOf(items, item.id);
    descendants
      .filter(child => (archived ? !child.archived : child.archivedWith === item.id))
      .forEach(child => {
        cascaded += 1;
        writes.push(batch => batch.update(items.doc(child.id), { ...stamp, ...(archived ? { archivedWith: item.id } : {}), ...meta }));
      });
  }
  await commitInChunks(db, writes);
  return { projectCode, itemId: item.id, archived, cascaded };
}

// data : { projectCode, itemId } — élément archivé au préalable (deux étapes, pas de suppression accidentelle).
async function deleteDocumentItem(db, auth, data = {}, { bucket = null } = {}) {
  const { projectCode, items, item } = await loadContext(db, auth, data);
  if (!item.archived) throw fail("failed-precondition", "not-archived", "Archiver l'élément avant de le supprimer.");
  const descendants = item.kind === "folder" ? await descendantsOf(items, item.id) : [];
  const all = [item, ...descendants];
  const prefix = `chantierDocs/${projectCode}/`;
  const paths = all.map(entry => clean(entry.storagePath)).filter(path => path.startsWith(prefix));
  if (bucket) {
    await Promise.all(paths.map(path => bucket.file(path).delete({ ignoreNotFound: true })));
  }
  await commitInChunks(db, all.map(entry => batch => batch.delete(items.doc(entry.id))));
  await releaseStorage(db, projectCode, all.filter(entry => entry.quotaReserved === true || entry.uploadState === "ready"));
  return { projectCode, itemId: item.id, deleted: all.length, files: paths.length };
}

module.exports = { setDocumentShare, setDocumentArchived, deleteDocumentItem, isDocManager, MAX_SHARE_MEMBERS };
