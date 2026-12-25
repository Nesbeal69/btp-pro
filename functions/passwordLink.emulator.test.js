// Lien de mot de passe remis par l'administrateur, et validation d'un membre sans e-mail confirmé.
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { approveMember, setChantierEntryPolicy } = require("./projectAdmin");
const { createPasswordLink } = require("./accountAdmin");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;
const rejectsWith = (promise, reason) => assert.rejects(promise, error => {
  assert.equal(error.details?.reason, reason, error.message);
  return true;
});
const id = name => `pl-${name}-${run}`;
const user = (name, extra = {}) => db.doc(`users/${id(name)}`).set({ status: "approved", accountTier: "member", name, ...extra });
const member = (name, code, extra = {}) => db.doc(`chantier_members/${id(name)}_${code}`).set({
  userUid: id(name), projectCode: code, chantierRole: "member", terrainRole: "compagnon", status: "approved", ...extra,
});
const project = (code, owner) => db.doc(`chantiers/${code}`).set({ code, name: code, createdByUid: id(owner), status: "active", billingPlan: "pro" });

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `password-link-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("lien réservé à l'administrateur, jamais pour un compte qui a des droits ailleurs", { skip }, async () => {
  const code = `CHT-P${run}`;
  const second = `CHT-Q${run}`;
  const other = `CHT-R${run}`;
  await Promise.all([
    project(code, "owner"), project(second, "owner"), project(other, "stranger"),
    user("owner", { accountTier: "creator" }), member("owner", code, { chantierRole: "admin" }),
    user("worker", { language: "pt" }), member("worker", code),
    user("chief"), member("chief", code, { terrainRole: "direction_chantier" }),
    user("creator", { accountTier: "creator" }), member("creator", code),
    user("adminelse"), member("adminelse", code), member("adminelse", second, { chantierRole: "admin" }),
    user("pilotelse"), member("pilotelse", code), member("pilotelse", second, { terrainRole: "direction_chantier" }),
    user("shared"), member("shared", code), member("shared", other),
    user("pending", { status: "pending" }), member("pending", code, { status: "pending" }),
  ]);
  const asked = [];
  const authAdmin = {
    getUser: async uid => ({ uid, email: `${uid}@example.test` }),
    generatePasswordResetLink: async email => { asked.push(email); return "https://example.test/action?mode=resetPassword&oobCode=x&lang=en"; },
  };
  const call = (caller, target) => createPasswordLink(db, { uid: id(caller), token: {} }, { projectCode: code, userUid: id(target) }, { authAdmin });

  const { link } = await call("owner", "worker");
  assert.equal(new URL(link).searchParams.get("lang"), "pt");
  assert.equal(new URL(link).searchParams.get("oobCode"), "x");
  assert.deepEqual(asked, [`${id("worker")}@example.test`]);

  await rejectsWith(call("chief", "worker"), "password-link-reserved");
  await rejectsWith(call("worker", "chief"), "not-project-admin");
  await rejectsWith(call("owner", "owner"), "invalid-membership");
  await rejectsWith(call("owner", "chief"), "password-link-protected");
  await rejectsWith(call("owner", "creator"), "password-link-protected");
  await rejectsWith(call("owner", "adminelse"), "password-link-protected");
  await rejectsWith(call("owner", "pilotelse"), "password-link-protected");
  await rejectsWith(call("owner", "shared"), "password-link-other-company");
  await rejectsWith(call("owner", "pending"), "member-not-found");
  assert.equal(asked.length, 1);
});

test("créateur à l'adresse non confirmée : ni validation de membre, ni entrée d'office", { skip }, async () => {
  const code = `CHT-V${run}`;
  await Promise.all([
    project(code, "boss"), user("boss", { accountTier: "creator" }), member("boss", code, { chantierRole: "admin" }),
    user("joiner"), member("joiner", code, { status: "pending" }),
  ]);
  const boss = { uid: id("boss"), token: {} };
  const membershipId = `${id("joiner")}_${code}`;
  await rejectsWith(approveMember(db, boss, { membershipId }, { emailUnconfirmed: true }), "email-not-verified");
  await rejectsWith(setChantierEntryPolicy(db, boss, { projectCode: code, autoInterim: true }, { emailUnconfirmed: true }), "email-not-verified");
  await setChantierEntryPolicy(db, boss, { projectCode: code, autoInterim: false }, { emailUnconfirmed: true });
  await approveMember(db, boss, { membershipId }, { emailUnconfirmed: false });
  assert.equal((await db.doc(`chantier_members/${membershipId}`).get()).data().status, "approved");
});
