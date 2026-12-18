// Scénarios des limites Essentiel / Pro contre l'émulateur Firestore (Admin SDK, transactions réelles).
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const {
  createChantier, setChantierArchived, createProjectTeam, archiveProjectTeam, updateMemberAssignment,
} = require("./projectAdmin");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;
let codeCounter = 0;
const nextCode = () => `CHT-T${run}${(codeCounter += 1)}`;

async function rejectsWith(promise, reason) {
  await assert.rejects(promise, error => {
    assert.equal(error.details?.reason, reason, `expected ${reason}, got ${error.details?.reason} (${error.message})`);
    return true;
  });
}

async function seedUser(uid, extra = {}) {
  await db.collection("users").doc(uid).set({ status: "approved", accountTier: "creator", firstName: "Test", name: uid, ...extra });
  return { uid, token: {} };
}

async function seedProject(code, ownerUid, project = {}) {
  await db.collection("chantiers").doc(code).set({ code, name: code, createdByUid: ownerUid, status: "active", ...project });
  await db.collection("chantier_members").doc(`${ownerUid}_${code}`).set({
    userUid: ownerUid, projectCode: code, chantierRole: "admin", terrainRole: "chef_equipe", status: "approved",
  });
}

async function seedMember(uid, code, extra = {}) {
  const id = `${uid}_${code}`;
  await db.collection("chantier_members").doc(id).set({
    userUid: uid, projectCode: code, chantierRole: "member", terrainRole: "compagnon", status: "approved", teamId: null, ...extra,
  });
  return id;
}

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `project-admin-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("Essentiel: second active chantier refused, archive then new chantier accepted, unarchive refused", { skip }, async () => {
  const owner = await seedUser(`ess-owner-${run}`);
  const first = nextCode();
  await seedProject(first, owner.uid, { billingPlan: "essentiel" });

  await rejectsWith(createChantier(db, owner, { name: "Deuxième" }, { generateCode: nextCode }), "limit-projects");

  await setChantierArchived(db, owner, { projectCode: first, archived: true });
  assert.equal((await db.doc(`chantiers/${first}`).get()).data().status, "archived");

  const { code, billingPlan } = await createChantier(db, owner, { name: "Nouveau", terrainRole: "direction_chantier" }, { generateCode: nextCode });
  assert.equal(billingPlan, "essentiel");
  const membership = (await db.doc(`chantier_members/${owner.uid}_${code}`).get()).data();
  assert.equal(membership.chantierRole, "admin");
  assert.equal(membership.terrainRole, "chef_equipe", "direction_chantier is not granted in Essentiel");

  await rejectsWith(setChantierArchived(db, owner, { projectCode: first, archived: false }), "limit-projects");
});

test("Legacy chantier without billingPlan stays Pro: no project, team or role limit", { skip }, async () => {
  const owner = await seedUser(`legacy-owner-${run}`);
  const legacy = nextCode();
  await seedProject(legacy, owner.uid);

  const { billingPlan } = await createChantier(db, owner, { name: "Encore un" }, { generateCode: nextCode });
  assert.equal(billingPlan, "pro");

  const a = await seedMember(`legacy-a-${run}`, legacy);
  const b = await seedMember(`legacy-b-${run}`, legacy);
  const c = await seedMember(`legacy-c-${run}`, legacy);
  await createProjectTeam(db, owner, { projectCode: legacy, name: "A", leadMembershipId: a });
  const { teamId } = await createProjectTeam(db, owner, { projectCode: legacy, name: "B", leadMembershipId: b });
  await updateMemberAssignment(db, owner, { membershipId: c, teamId, terrainRole: "direction_chantier" });
  assert.equal((await db.doc(`chantier_members/${c}`).get()).data().terrainRole, "direction_chantier");
});

test("Essentiel teams: one active team, one team lead, Pro-only roles refused", { skip }, async () => {
  const owner = await seedUser(`team-owner-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "essentiel" });
  const lead = await seedMember(`team-lead-${run}`, code);
  const second = await seedMember(`team-second-${run}`, code);
  const worker = await seedMember(`team-worker-${run}`, code);

  const { teamId } = await createProjectTeam(db, owner, { projectCode: code, name: "Équipe 1", leadMembershipId: lead, memberIds: [worker] });
  assert.equal((await db.doc(`chantier_members/${lead}`).get()).data().terrainRole, "chef_equipe");

  await rejectsWith(createProjectTeam(db, owner, { projectCode: code, name: "Équipe 2" }), "limit-teams");
  await rejectsWith(updateMemberAssignment(db, owner, { membershipId: second, teamId, terrainRole: "chef_equipe" }), "limit-team-leads");
  await rejectsWith(updateMemberAssignment(db, owner, { membershipId: second, teamId, terrainRole: "direction_chantier" }), "role-requires-pro");
  await rejectsWith(updateMemberAssignment(db, owner, { membershipId: second, teamId, terrainRole: "bureau_coordination" }), "role-requires-pro");
  await updateMemberAssignment(db, owner, { membershipId: second, teamId, terrainRole: "compagnon_interimaire" });

  // Archiver l'équipe libère la place et détache ses membres.
  const result = await archiveProjectTeam(db, owner, { teamId });
  assert.equal(result.status, "archived");
  const detached = (await db.doc(`chantier_members/${lead}`).get()).data();
  assert.equal(detached.teamId, null);
  assert.equal(detached.terrainRole, "compagnon");
  await createProjectTeam(db, owner, { projectCode: code, name: "Équipe 2", leadMembershipId: second });
});

test("only the project admin can archive or manage teams; archived chantier is frozen", { skip }, async () => {
  const owner = await seedUser(`frozen-owner-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "pro" });
  const outsiderUid = `frozen-member-${run}`;
  await seedUser(outsiderUid, { accountTier: "member" });
  const member = await seedMember(outsiderUid, code);

  await rejectsWith(setChantierArchived(db, { uid: outsiderUid }, { projectCode: code, archived: true }), "not-project-admin");
  await setChantierArchived(db, owner, { projectCode: code, archived: true });
  await rejectsWith(createProjectTeam(db, owner, { projectCode: code, name: "Après" }), "project-archived");
  await rejectsWith(updateMemberAssignment(db, owner, { membershipId: member, teamId: null, terrainRole: "intervenant" }), "project-archived");
});

test("member accounts cannot create a chantier", { skip }, async () => {
  const member = await seedUser(`plain-member-${run}`, { accountTier: "member" });
  await rejectsWith(createChantier(db, member, { name: "Interdit" }, { generateCode: nextCode }), "creator-required");
});
