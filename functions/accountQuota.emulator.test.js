// Comptes par entreprise (administrateurs compris) contre l'émulateur Firestore.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { approveMember, assignInterim, createProjectTeam, promoteToEmployee, setChantierArchived } = require("./projectAdmin");
const { setChantierAdmins } = require("./companyAdmin");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = `Q${Date.now().toString(36).toUpperCase()}`;
const reason = expected => error => {
  assert.equal(error.details?.reason, expected, error.message);
  return true;
};
let app;
let db;
let counter = 0;

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `account-quota-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

const person = name => `${name}-${run}`;

async function seedMember(uid, code, extra = {}) {
  await db.doc(`users/${uid}`).set({ status: "approved", firstName: "Test", name: uid }, { merge: true });
  await db.doc(`chantier_members/${uid}_${code}`).set({
    userUid: uid, projectCode: code, chantierRole: "member", terrainRole: "compagnon", status: "approved", ...extra,
  });
  return `${uid}_${code}`;
}

// Entreprise dont le propriétaire administre `projects` chantiers.
async function seedCompany({ company = {}, plan = "pro", projects = 2 } = {}) {
  const id = `co-${run}-${(counter += 1)}`;
  const owner = person(`owner${counter}`);
  await db.doc(`companies/${id}`).set({ name: id, scope: "account", ownerUid: owner, adminUids: [], ...company });
  await db.doc(`users/${owner}`).set({
    status: "approved", accountTier: "creator", firstName: "Test", name: owner, companyId: id, companyRole: "company_admin",
  });
  const codes = [];
  for (let index = 0; index < projects; index += 1) {
    const code = `${run}-${counter}-${index}`;
    await db.doc(`chantiers/${code}`).set({
      code, createdByUid: owner, status: "active", billingCompanyId: id, ...(plan ? { billingPlan: plan } : {}),
    });
    await seedMember(owner, code, { chantierRole: "admin" });
    codes.push(code);
  }
  return { id, auth: { uid: owner, token: {} }, owner, codes };
}

const mission = { assignmentType: "interim", assignmentStatus: "active", endAt: "2099-01-01" };
const inDays = days => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test("a person counts once across chantiers; admins count; the next new person is refused", { skip }, async () => {
  const { auth, codes: [a, b] } = await seedCompany({ company: { accountLimit: 3 } });
  await seedMember(person("p1"), a);
  await seedMember(person("p1"), b);
  const second = await approveMember(db, auth, { membershipId: await seedMember(person("p2"), b, { status: "pending" }) });
  assert.deepEqual(second.accounts, { limit: 3, used: 3 }, "owner + p1 + p2");
  // Déjà compté : p2 peut rejoindre l'autre chantier même quand l'entreprise est au complet.
  await approveMember(db, auth, { membershipId: await seedMember(person("p2"), a, { status: "pending" }) });
  const refused = await seedMember(person("p3"), a, { status: "pending" });
  await assert.rejects(approveMember(db, auth, { membershipId: refused }), reason("limit-accounts"));
  assert.equal((await db.doc(`chantier_members/${refused}`).get()).data().status, "pending", "nothing written");
});

test("naming a temp as administrator or employee cannot bypass the limit", { skip }, async () => {
  const { auth, codes: [a] } = await seedCompany({ company: { accountLimit: 2 } });
  await seedMember(person("adm1"), a, { chantierRole: "admin" });
  const temp = await seedMember(person("temp1"), a, mission);
  await assert.rejects(setChantierAdmins(db, auth, { userUids: [person("temp1")], target: { projectCodes: [a] }, action: "grant" }), reason("limit-accounts"));
  await assert.rejects(promoteToEmployee(db, auth, { membershipId: temp }), reason("limit-accounts"));
  // Un administrateur déjà compté peut être nommé ailleurs.
  const { codes } = await seedCompany({ company: { accountLimit: 2 } });
  assert.equal(codes.length, 2);
});

test("temps and externals are free but capped company-wide on a capped plan", { skip }, async () => {
  const { auth, codes: [a, b] } = await seedCompany({ company: { accountLimit: 2 } });
  await seedMember(person("m1"), a, mission);
  await seedMember(person("m2"), b, mission);
  const request = await seedMember(person("m3"), a, { status: "pending" });
  await assert.rejects(approveMember(db, auth, { membershipId: request, type: "interim", endAt: inDays(5) }), reason("limit-company-missions"));
  await assignInterim(db, auth, { membershipId: `${person("m1")}_${a}`, targetProjectCode: b });
});

test("archiving frees accounts and reactivating checks them again", { skip }, async () => {
  const { auth, codes: [a, b] } = await seedCompany({ company: { accountLimit: 2 } });
  await seedMember(person("r1"), a);
  await setChantierArchived(db, auth, { projectCode: a, archived: true });
  await approveMember(db, auth, { membershipId: await seedMember(person("r2"), b, { status: "pending" }) });
  await assert.rejects(setChantierArchived(db, auth, { projectCode: a, archived: false }), reason("limit-accounts"));
});

test("Pro without a company cap and historic chantiers stay unlimited", { skip }, async () => {
  const pro = await seedCompany();
  for (let index = 0; index < 8; index += 1) await seedMember(person(`u${index}`), pro.codes[0]);
  const result = await approveMember(db, pro.auth, { membershipId: await seedMember(person("u8"), pro.codes[0], { status: "pending" }) });
  assert.deepEqual(result.accounts, { limit: null, used: null });
  const legacy = await seedCompany({ company: { accountLimit: 1 }, plan: null });
  await approveMember(db, legacy.auth, { membershipId: await seedMember(person("h1"), legacy.codes[0], { status: "pending" }) });
});

test("Essentiel: 6 accounts over all active chantiers, whatever the company cap; nobody is removed", { skip }, async () => {
  const { auth, codes: [a, b] } = await seedCompany({ plan: "essentiel", company: { accountLimit: 75 } });
  for (let index = 0; index < 4; index += 1) await seedMember(person(`e${index}`), index % 2 ? a : b);
  const sixth = await approveMember(db, auth, { membershipId: await seedMember(person("e4"), a, { status: "pending" }) });
  assert.deepEqual(sixth.accounts, { limit: 6, used: 6 });
  await assert.rejects(approveMember(db, auth, { membershipId: await seedMember(person("e5"), b, { status: "pending" }) }), reason("limit-accounts"));
});

test("Équipe: 12 accounts and one team; new Pro: 30; no administrator delegation in Équipe", { skip }, async () => {
  const team = await seedCompany({ plan: "equipe", company: { plan: "equipe", subscriptionStatus: "active", offersVersion: "2" } });
  const [a, b] = team.codes;
  for (let index = 0; index < 10; index += 1) await seedMember(person(`q${index}`), index % 2 ? a : b);
  const twelfth = await approveMember(db, team.auth, { membershipId: await seedMember(person("q10"), a, { status: "pending" }) });
  assert.deepEqual(twelfth.accounts, { limit: 12, used: 12 });
  await assert.rejects(approveMember(db, team.auth, { membershipId: await seedMember(person("q11"), b, { status: "pending" }) }), reason("limit-accounts"));
  await createProjectTeam(db, team.auth, { projectCode: a, name: "Équipe 1" });
  await assert.rejects(createProjectTeam(db, team.auth, { projectCode: a, name: "Équipe 2" }), reason("limit-teams"));
  await assert.rejects(setChantierAdmins(db, team.auth, { userUids: [person("q1")], target: { projectCodes: [a] }, action: "grant" }),
    error => /pro|delegat/i.test(error.details?.reason || ""));

  const pro = await seedCompany({ company: { plan: "pro", subscriptionStatus: "active", offersVersion: "2" } });
  const result = await approveMember(db, pro.auth, { membershipId: await seedMember(person("n1"), pro.codes[0], { status: "pending" }) });
  assert.deepEqual(result.accounts, { limit: 30, used: 2 });
});
