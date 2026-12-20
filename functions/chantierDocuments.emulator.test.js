// Documents du chantier contre l'émulateur Firestore (Admin SDK) : partage avec héritage, partage propre
// d'un document conservé, retour à l'héritage, membres révoqués refusés, suppression définitive.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { deleteDocumentItem, setDocumentShare } = require("./chantierDocuments");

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
  kind: "folder", name: id, parentId: "", ancestorIds: [], ownerUid: "own", ownerName: "", archived: false,
  shareAll: true, allCanEdit: false, readers: ["own"], editors: ["own"], shareSource: id, ...extra,
});

// Chantier : propriétaire « own », administrateur « adm », compagnons w1 / w2, ancien membre « gone ».
// Arbre : top/ { sub/ { deep.pdf }, top.pdf, own.pdf (partage propre) }.
async function seed() {
  const n = (counter += 1);
  const code = `CHT-D${run}${n}`;
  const ids = { own: `own-${n}`, adm: `adm-${n}`, w1: `w1-${n}`, w2: `w2-${n}`, gone: `gone-${n}` };
  await db.doc(`chantiers/${code}`).set({ code, status: "active" });
  const roles = { own: "member", adm: "admin", w1: "member", w2: "member", gone: "member" };
  for (const [key, uid] of Object.entries(ids)) {
    await db.doc(`users/${uid}`).set({ status: "approved" });
    await db.doc(`chantier_members/${uid}_${code}`).set({
      userUid: uid, projectCode: code, chantierRole: roles[key], terrainRole: "compagnon",
      status: key === "gone" ? "revoked" : "approved",
    });
  }
  const docs = db.collection(`chantiers/${code}/documents`);
  const owner = { ownerUid: ids.own, readers: [ids.own], editors: [ids.own] };
  await docs.doc("top").set(node("top", { ...owner, shareSource: "top" }));
  await docs.doc("sub").set(node("sub", { ...owner, parentId: "top", ancestorIds: ["top"], shareSource: "top" }));
  await docs.doc("deep").set(node("deep", { ...owner, kind: "file", parentId: "sub", ancestorIds: ["top", "sub"], shareSource: "top", storagePath: `chantierDocs/${code}/deep/deep.pdf`, ownerUid: ids.w1, readers: [ids.own], editors: [ids.own] }));
  await docs.doc("topfile").set(node("topfile", { ...owner, kind: "file", parentId: "top", ancestorIds: ["top"], shareSource: "top", storagePath: `chantierDocs/${code}/topfile/a.pdf` }));
  await docs.doc("ownshare").set(node("ownshare", { ...owner, kind: "file", parentId: "top", ancestorIds: ["top"], shareSource: "ownshare", shareAll: false }));
  return { code, ids, docs };
}

const read = async (docs, id) => (await docs.doc(id).get()).data();

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `docs-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("partage d'un dossier : hérité par les descendants, partage propre conservé, propriétaire toujours lecteur", { skip }, async () => {
  const { code, ids, docs } = await seed();
  const result = await setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "members", permission: "edit", uids: [ids.w2] });
  assert.equal(result.inherited, 3, "sub, deep, topfile");
  const top = await read(docs, "top");
  assert.equal(top.shareAll, false);
  assert.deepEqual(top.readers, [ids.own, ids.w2]);
  assert.deepEqual(top.editors, [ids.own, ids.w2]);
  const deep = await read(docs, "deep");
  assert.deepEqual(deep.readers, [ids.w1, ids.w2], "propriétaire du fichier (w1) gardé");
  assert.equal(deep.shareSource, "top");
  const own = await read(docs, "ownshare");
  assert.equal(own.shareAll, false);
  assert.deepEqual(own.readers, [ids.own], "partage propre du document intact");
});

test("partage d'un document précis puis retour à l'héritage du dossier", { skip }, async () => {
  const { code, ids, docs } = await seed();
  await setDocumentShare(db, as(ids.adm), { projectCode: code, itemId: "topfile", scope: "members", permission: "read", uids: [ids.w1] });
  let file = await read(docs, "topfile");
  assert.equal(file.shareSource, "topfile");
  assert.deepEqual(file.readers, [ids.own, ids.w1]);
  assert.deepEqual(file.editors, [ids.own]);
  // Le dossier repasse à « tous » : le document garde son partage propre.
  await setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "all", permission: "read" });
  assert.equal((await read(docs, "topfile")).shareAll, false);
  await setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "topfile", scope: "inherit" });
  file = await read(docs, "topfile");
  assert.equal(file.shareAll, true);
  assert.equal(file.shareSource, "top");
});

test("refus : compagnon non propriétaire, membre révoqué, personne hors chantier, racine sans parent", { skip }, async () => {
  const { code, ids } = await seed();
  await rejectsWith(setDocumentShare(db, as(ids.w2), { projectCode: code, itemId: "top", scope: "all" }), "not-allowed");
  await rejectsWith(setDocumentShare(db, as(ids.gone), { projectCode: code, itemId: "top", scope: "all" }), "not-a-member");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "members", uids: [ids.gone] }), "not-members");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "inherit" }), "no-parent");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "nobody" }), "invalid-share");
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "missing", scope: "all" }), "item-not-found");
  await rejectsWith(setDocumentShare(db, null, { projectCode: code, itemId: "top", scope: "all" }), "unauthenticated");
});

test("suppression définitive : archivé d'abord, descendants et fichiers Storage du chantier", { skip }, async () => {
  const { code, ids, docs } = await seed();
  const deleted = [];
  const bucket = { file: path => ({ delete: async () => { deleted.push(path); } }) };
  await rejectsWith(deleteDocumentItem(db, as(ids.own), { projectCode: code, itemId: "top" }, { bucket }), "not-archived");
  await docs.doc("top").update({ archived: true });
  await rejectsWith(deleteDocumentItem(db, as(ids.w1), { projectCode: code, itemId: "top" }, { bucket }), "not-allowed");
  const result = await deleteDocumentItem(db, as(ids.own), { projectCode: code, itemId: "top" }, { bucket });
  assert.equal(result.deleted, 5);
  assert.deepEqual(deleted.sort(), [`chantierDocs/${code}/deep/deep.pdf`, `chantierDocs/${code}/topfile/a.pdf`]);
  assert.equal((await docs.get()).size, 0);
});

test("chantier archivé : plus de partage", { skip }, async () => {
  const { code, ids } = await seed();
  await db.doc(`chantiers/${code}`).update({ status: "archived" });
  await rejectsWith(setDocumentShare(db, as(ids.own), { projectCode: code, itemId: "top", scope: "all" }), "project-archived");
});
