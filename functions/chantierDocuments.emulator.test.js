// Documents du chantier contre l'émulateur Firestore (Admin SDK) : partage chantier / sélection / privé avec
// héritage, partage propre conservé, retour à l'héritage, archivage réservé au propriétaire ou à
// l'administrateur (cascade et restauration), membres révoqués refusés, suppression définitive.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { deleteDocumentItem, setDocumentArchived, setDocumentShare } = require("./chantierDocuments");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;
let counter = 0;
const as = uid => ({ uid, token: {} });

async function rejectsWith(promise, reason) {
  await assert.rejects(promise, error => {
    assert.equal(error.details?.reason, reason, `expected ${reason}, got ${error.details?.reason} (${error.message})`);
    return true;
  });
}

const node = (id, extra = {}) => ({
  kind: "folder", name: id, parentId: "", ancestorIds: [], ownerId: "own", ownerName: "", archived: false,
  shareMode: "chantier", sharedWithUids: [], shareEdit: false, shareSource: id, ...extra,
});

// Chantier : propriétaire « own », administrateur « adm », compagnons w1 / w2 (w2 éditeur), ancien membre « gone ».
// Arbre : top/ { sub/ { deep.pdf (w1) }, topfile.pdf, ownshare.pdf (partage propre), private.pdf (w2, privé) }.
async function seed() {
  const n = (counter += 1);
  const code = `CHT-D${run}${n}`;
  const ids = { own: `own-${n}`, adm: `adm-${n}`, w1: `w1-${n}`, w2: `w2-${n}`, gone: `gone-${n}` };
  await db.doc(`chantiers/${code}`).set({ code, status: "active" });
  for (const [key, uid] of Object.entries(ids)) {
    await db.doc(`users/${uid}`).set({ status: "approved" });
    await db.doc(`chantier_members/${uid}_${code}`).set({
      userUid: uid, projectCode: code, chantierRole: key === "adm" ? "admin" : "member", terrainRole: "compagnon",
      status: key === "gone" ? "revoked" : "approved",
    });
  }
  const docs = db.collection(`chantiers/${code}/documents`);
  const own = { ownerId: ids.own };
  await docs.doc("top").set(node("top", { ...own, shareEdit: true }));
  await docs.doc("sub").set(node("sub", { ...own, parentId: "top", ancestorIds: ["top"], shareSource: "top", shareEdit: true }));
  await docs.doc("deep").set(node("deep", { ownerId: ids.w1, kind: "file", parentId: "sub", ancestorIds: ["top", "sub"], shareSource: "top", shareEdit: true, storagePath: `chantierDocs/${code}/deep/deep.pdf` }));
  await docs.doc("topfile").set(node("topfile", { ...own, kind: "file", parentId: "top", ancestorIds: ["top"], shareSource: "top", shareEdit: true, storagePath: `chantierDocs/${code}/topfile/a.pdf` }));
  await docs.doc("ownshare").set(node("ownshare", { ...own, kind: "file", parentId: "top", ancestorIds: ["top"], shareMode: "selected", sharedWithUids: [ids.w1] }));
  await docs.doc("private").set(node("private", { ownerId: ids.w2, kind: "file", parentId: "top", ancestorIds: ["top"], shareMode: "private" }));
  return { code, ids, docs };
}

const read = async (docs, id) => (await docs.doc(id).get()).data();

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `docs-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("partage « selected » d'un dossier : hérité par le contenu, partages propres (sélection, privé) conservés", { skip }, async () => {
  const { code, ids, docs } = await seed();
  const result = await setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "selected", permission: "edit", uids: [ids.w2] });
  assert.equal(result.inherited, 3, "sub, deep, topfile");
  const top = await read(docs, "top");
  assert.equal(top.shareMode, "selected");
  assert.deepEqual(top.sharedWithUids, [ids.w2]);
  assert.equal(top.shareEdit, true);
  const deep = await read(docs, "deep");
  assert.deepEqual(deep.sharedWithUids, [ids.w2]);
  assert.equal(deep.ownerId, ids.w1, "propriétaire inchangé");
  assert.deepEqual((await read(docs, "ownshare")).sharedWithUids, [ids.w1]);
  assert.equal((await read(docs, "private")).shareMode, "private", "fichier privé d'un collègue jamais élargi");
});

test("partage « private » puis retour à l'héritage ; lecture seule forcée en privé", { skip }, async () => {
  const { code, ids, docs } = await seed();
  await setDocumentShare(db, as(ids.adm), { projectCode: code, itemId: "topfile", scope: "private", permission: "edit" });
  let file = await read(docs, "topfile");
  assert.equal(file.shareMode, "private");
  assert.equal(file.shareEdit, false);
  assert.deepEqual(file.sharedWithUids, []);
  assert.equal(file.shareSource, "topfile");
  await setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "chantier", permission: "read" });
  assert.equal((await read(docs, "topfile")).shareMode, "private", "partage propre conservé");
  await setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "topfile", scope: "inherit" });
  file = await read(docs, "topfile");
  assert.equal(file.shareMode, "chantier");
  assert.equal(file.shareEdit, false);
  assert.equal(file.shareSource, "top");
});

test("partage refusé : éditeur non propriétaire, révoqué, membre inactif, sélection vide, racine sans parent", { skip }, async () => {
  const { code, ids } = await seed();
  await rejectsWith(setDocumentShare(db, as(ids.w2), { projectCode: code, itemId: "top", scope: "chantier" }), "not-allowed");
  await rejectsWith(setDocumentShare(db, as(ids.gone), { projectCode: code, itemId: "top", scope: "chantier" }), "not-a-member");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "selected", uids: [ids.gone] }), "not-members");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "selected", uids: [] }), "no-members");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "inherit" }), "no-parent");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "all" }), "invalid-share");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "missing", scope: "chantier" }), "item-not-found");
  await rejectsWith(setDocumentShare(db, null, { projectCode: code, itemId: "top", scope: "chantier" }), "unauthenticated");
});

test("archivage : propriétaire ou administrateur seulement, éditeur refusé, champs posés", { skip }, async () => {
  const { code, ids, docs } = await seed();
  await rejectsWith(setDocumentArchived(db, as(ids.w2), { projectCode: code, itemId: "topfile", archived: true }), "not-allowed");
  await rejectsWith(setDocumentArchived(db, as(ids.gone), { projectCode: code, itemId: "topfile", archived: true }), "not-a-member");
  await rejectsWith(setDocumentArchived(db, as(ids.own), { projectCode: code, itemId: "topfile" }), "invalid-archive");
  await setDocumentArchived(db, as(ids.own), { projectCode: code, itemId: "topfile", archived: true });
  let file = await read(docs, "topfile");
  assert.equal(file.archived, true);
  assert.equal(file.archivedBy, ids.own);
  assert.ok(file.archivedAt);
  assert.equal(file.archivedWith, "");
  await setDocumentArchived(db, as(ids.adm), { projectCode: code, itemId: "topfile", archived: false });
  file = await read(docs, "topfile");
  assert.equal(file.archived, false);
  assert.equal(file.archivedBy, undefined);
  // Propriétaire d'un fichier dans le dossier d'un autre : peut archiver le sien.
  await setDocumentArchived(db, as(ids.w1), { projectCode: code, itemId: "deep", archived: true });
  assert.equal((await read(docs, "deep")).archivedBy, ids.w1);
});

test("archivage d'un dossier : contenu entraîné (privé compris), restauration de ce qu'il a entraîné seulement", { skip }, async () => {
  const { code, ids, docs } = await seed();
  await setDocumentArchived(db, as(ids.own), { projectCode: code, itemId: "ownshare", archived: true });
  const result = await setDocumentArchived(db, as(ids.own), { projectCode: code, itemId: "top", archived: true });
  assert.equal(result.cascaded, 4, "sub, deep, topfile, private");
  const priv = await read(docs, "private");
  assert.equal(priv.archived, true);
  assert.equal(priv.archivedWith, "top");
  assert.equal(priv.shareMode, "private", "partage inchangé : jamais élargi");
  await rejectsWith(setDocumentArchived(db, as(ids.w2), { projectCode: code, itemId: "private", archived: false }), "parent-archived");
  await setDocumentArchived(db, as(ids.adm), { projectCode: code, itemId: "top", archived: false });
  assert.equal((await read(docs, "private")).archived, false);
  assert.equal((await read(docs, "deep")).archived, false);
  assert.equal((await read(docs, "ownshare")).archived, true, "archivé pour lui-même : reste archivé");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "ownshare", scope: "chantier" }), "item-archived");
});

test("suppression définitive : archivé d'abord, propriétaire ou administrateur, fichiers Storage du chantier", { skip }, async () => {
  const { code, ids, docs } = await seed();
  const deleted = [];
  const bucket = { file: path => ({ delete: async () => { deleted.push(path); } }) };
  await rejectsWith(deleteDocumentItem(db, as(ids.own), { projectCode: code, itemId: "top" }, { bucket }), "not-archived");
  await setDocumentArchived(db, as(ids.own), { projectCode: code, itemId: "top", archived: true });
  await rejectsWith(deleteDocumentItem(db, as(ids.w1), { projectCode: code, itemId: "top" }, { bucket }), "not-allowed");
  const result = await deleteDocumentItem(db, as(ids.adm), { projectCode: code, itemId: "top" }, { bucket });
  assert.equal(result.deleted, 6);
  assert.deepEqual(deleted.sort(), [`chantierDocs/${code}/deep/deep.pdf`, `chantierDocs/${code}/topfile/a.pdf`]);
  assert.equal((await docs.get()).size, 0);
});

test("chantier archivé : plus de partage ni d'archivage", { skip }, async () => {
  const { code, ids } = await seed();
  await db.doc(`chantiers/${code}`).update({ status: "archived" });
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "chantier" }), "project-archived");
  await rejectsWith(setDocumentArchived(db, as(ids.own), { projectCode: code, itemId: "top", archived: true }), "project-archived");
});
