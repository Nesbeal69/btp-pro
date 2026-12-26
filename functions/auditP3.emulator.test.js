// P3-16 : nom à jour sur les adhésions, messages sans nom après une suppression, lien de mot de passe signalé.
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { createPasswordLink, deleteMyAccount, syncMemberName } = require("./accountAdmin");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
const code = `CHT-T${run}`;
const id = name => `p3-${name}-${run}`;
let app;
let db;
const data = async path => (await db.doc(path).get()).data();
const member = (name, extra = {}) => db.doc(`chantier_members/${id(name)}_${code}`).set({
  userUid: id(name), projectCode: code, chantierRole: "member", terrainRole: "compagnon", status: "approved",
  userName: "Ana Silva", firstName: "Ana", name: "Silva", ...extra,
});
const user = (name, extra = {}) => db.doc(`users/${id(name)}`).set({ status: "approved", accountTier: "member", firstName: "Ana", name: "Silva", ...extra });

test.before(async () => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `audit-p3-${run}`);
  db = getFirestore(app);
  await db.doc(`chantiers/${code}`).set({ code, name: code, createdByUid: id("patron"), status: "active", billingPlan: "pro", billingCompanyId: id("co") });
  await user("patron", { accountTier: "creator" });
  await member("patron", { chantierRole: "admin" });
});
test.after(async () => { if (app) await deleteApp(app); });

test("changement de nom recopié sur les adhésions et le vivier, sans écriture inutile", { skip }, async () => {
  const uid = id("ana");
  await user("ana", { name: "Costa" });
  await member("ana");
  await db.doc(`companies/${id("co")}`).set({ ownerUid: id("patron"), staff: { [uid]: { role: "employee", status: "active", name: "Ana Silva" } } });
  assert.deepEqual(await syncMemberName(db, uid, { firstName: "Ana", name: "Silva" }, { firstName: "Ana", name: "Costa" }), { updated: 2 });
  const membership = await data(`chantier_members/${uid}_${code}`);
  assert.deepEqual([membership.userName, membership.firstName, membership.name, membership.status], ["Ana Costa", "Ana", "Costa", "approved"]);
  assert.deepEqual((await data(`companies/${id("co")}`)).staff[uid], { role: "employee", status: "active", name: "Ana Costa" });
  assert.deepEqual(await syncMemberName(db, uid, { firstName: "Ana", name: "Silva" }, { firstName: "Ana", name: "Costa" }), { updated: 0 });
  assert.deepEqual(await syncMemberName(db, uid, { name: "Costa", photoURL: "a" }, { name: "Costa", photoURL: "b" }), { updated: 0 });
});

test("compte supprimé : ses messages restent sans son nom, ceux des autres ne changent pas", { skip }, async () => {
  const uid = id("parti");
  await user("parti");
  await member("parti");
  const channel = `chantiers/${code}/chatChannels/general`;
  await db.doc(channel).set({ projectCode: code, channelId: "general", channelType: "general", teamId: null });
  await db.doc(`${channel}/messages/m1`).set({ text: "Bonjour", authorUid: uid, authorName: "Ana Silva" });
  await db.doc(`${channel}/messages/m2`).set({ text: "Salut", authorUid: id("patron"), authorName: "Le Patron" });
  await deleteMyAccount(db, { uid, token: { auth_time: Math.floor(Date.now() / 1000) } }, { confirm: true }, { authAdmin: { deleteUser: async () => {} } });
  assert.deepEqual(await data(`${channel}/messages/m1`), { text: "Bonjour", authorUid: uid, authorName: "" });
  assert.equal((await data(`${channel}/messages/m2`)).authorName, "Le Patron");
  // Un renommage tardif ne remet jamais un nom sur une adhésion anonymisée.
  assert.deepEqual(await syncMemberName(db, uid, { name: "Silva" }, { name: "Costa" }), { updated: 0 });
});

test("lien de mot de passe : la personne est prévenue, dans sa langue, sans le lien", { skip }, async () => {
  const uid = id("membre");
  await user("membre", { language: "pt" });
  await member("membre");
  const authAdmin = {
    getUser: async target => ({ uid: target, email: `${target}@example.test` }),
    generatePasswordResetLink: async () => "https://example.test/action?mode=resetPassword&oobCode=secret&lang=en",
  };
  await createPasswordLink(db, { uid: id("patron"), token: {} }, { projectCode: code, userUid: uid }, { authAdmin });
  const { docs } = await db.collection("notifications").where("targetUserUid", "==", uid).get();
  assert.equal(docs.length, 1);
  const notification = docs[0].data();
  assert.deepEqual([notification.tabName, notification.textKey, notification.language, notification.projectCode], ["dashboard", "accounts.passwordLink", "pt", code]);
  assert.ok(notification.message.includes("Ana Silva"));
  assert.ok(!JSON.stringify(notification).includes("secret"));
});
