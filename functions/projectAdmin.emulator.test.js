// Scénarios des limites Essentiel / Pro contre l'émulateur Firestore (Admin SDK, transactions réelles).
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { DEFAULT_WORK_SCHEDULE } = require("./workSchedule");
const {
  createChantier, updateChantierDetails, setChantierArchived, createProjectTeam, archiveProjectTeam, updateMemberAssignment,
  approveMember, revokeMember, updateMemberPermissions, assignInterim, closeExpiredMissions, endMission, promoteToEmployee, setChantierEntryPolicy, syncMembershipRequest,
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

test("chantier without billingPlan is Essentiel and counts in the quota (point 18)", { skip }, async () => {
  const owner = await seedUser(`legacy-owner-${run}`);
  const legacy = nextCode();
  await seedProject(legacy, owner.uid);
  await rejectsWith(createChantier(db, owner, { name: "Un de trop" }, { generateCode: nextCode }), "limit-projects");
  const a = await seedMember(`legacy-a-${run}`, legacy);
  const b = await seedMember(`legacy-b-${run}`, legacy);
  const { teamId } = await createProjectTeam(db, owner, { projectCode: legacy, name: "A", leadMembershipId: a });
  await rejectsWith(createProjectTeam(db, owner, { projectCode: legacy, name: "B", leadMembershipId: b }), "limit-teams");
  await rejectsWith(updateMemberAssignment(db, owner, { membershipId: b, teamId, terrainRole: "direction_chantier" }), "role-requires-pro");
  // Déjà deux chantiers : rien n'est retiré, mais un chantier archivé ne se réactive plus au-delà de la limite.
  const second = nextCode();
  await seedProject(second, owner.uid, { status: "archived" });
  await rejectsWith(setChantierArchived(db, owner, { projectCode: second, archived: false }), "limit-projects");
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

test("creation stores public details on the chantier, client and reference apart, and the first team in the same transaction", { skip }, async () => {
  const owner = await seedUser(`details-owner-${run}`);
  const schedule = JSON.parse(JSON.stringify(DEFAULT_WORK_SCHEDULE));
  const { code, teamId } = await createChantier(db, owner, {
    name: "  Résidence Démo ", city: "Lyon", address: "1 rue de l'Exemple", projectType: "renovation",
    plannedStartDate: "2027-01-04", plannedEndDate: "2027-06-30", clientName: "Client Démo", reference: "AFF-001",
    workSchedule: schedule, firstTeam: { name: "Équipe 1", specialty: "Plomberie" },
  }, { generateCode: nextCode });

  const project = (await db.doc(`chantiers/${code}`).get()).data();
  assert.equal(project.name, "Résidence Démo");
  assert.equal(project.city, "Lyon");
  assert.equal(project.projectType, "renovation");
  assert.equal(project.plannedEndDate, "2027-06-30");
  assert.deepEqual(project.workSchedule, schedule);
  assert.equal(project.clientName, undefined, "client is not on the member-readable chantier");
  assert.equal(project.reference, undefined);
  const privateDetails = (await db.doc(`chantier_private/${code}`).get()).data();
  assert.equal(privateDetails.clientName, "Client Démo");
  assert.equal(privateDetails.reference, "AFF-001");
  const team = (await db.doc(`chantier_teams/${teamId}`).get()).data();
  assert.equal(team.projectCode, code);
  assert.equal(team.status, "active");

  // Essentiel : la première équipe occupe la place.
  await rejectsWith(createProjectTeam(db, owner, { projectCode: code, name: "Équipe 2" }), "limit-teams");
});

test("invalid details are refused before anything is written", { skip }, async () => {
  const owner = await seedUser(`invalid-owner-${run}`);
  const create = data => createChantier(db, owner, data, { generateCode: nextCode });
  await rejectsWith(create({ name: "A", plannedStartDate: "2027-05-01", plannedEndDate: "2027-04-01" }), "invalid-details");
  await rejectsWith(create({ name: "A", workSchedule: { days: {} } }), "invalid-details");
  await rejectsWith(create({ name: "A", firstTeam: { name: "" } }), "invalid-details");
  const owned = await db.collection("chantiers").where("createdByUid", "==", owner.uid).get();
  assert.equal(owned.size, 0);
});

test("updateChantierDetails: admin only, empty fields are cleared, archived chantier refused", { skip }, async () => {
  const owner = await seedUser(`update-owner-${run}`);
  const { code } = await createChantier(db, owner, { name: "Avant", city: "Lyon", clientName: "Client" }, { generateCode: nextCode });
  const memberUid = `update-member-${run}`;
  await seedUser(memberUid, { accountTier: "member" });
  await seedMember(memberUid, code);

  await rejectsWith(updateChantierDetails(db, { uid: memberUid }, { projectCode: code, name: "Intrus" }), "not-project-admin");
  await rejectsWith(updateChantierDetails(db, owner, { projectCode: code, name: "" }), "invalid-details");
  await updateChantierDetails(db, owner, { projectCode: code, name: "Après", address: "2 avenue Démo", reference: "REF-9" });
  const project = (await db.doc(`chantiers/${code}`).get()).data();
  assert.equal(project.name, "Après");
  assert.equal(project.city, undefined, "emptied field is removed");
  assert.equal(project.address, "2 avenue Démo");
  const privateDetails = (await db.doc(`chantier_private/${code}`).get()).data();
  assert.equal(privateDetails.clientName, undefined);
  assert.equal(privateDetails.reference, "REF-9");

  await setChantierArchived(db, owner, { projectCode: code, archived: true });
  await rejectsWith(updateChantierDetails(db, owner, { projectCode: code, name: "Archivé" }), "project-archived");
});

test("team leads are refused every chantier administration callable; site direction is accepted", { skip }, async () => {
  const owner = await seedUser(`role-owner-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "pro" });
  const { teamId } = await createProjectTeam(db, owner, { projectCode: code, name: "Équipe A" });
  const leadUid = `role-lead-${run}`;
  await seedUser(leadUid, { accountTier: "member" });
  await seedMember(leadUid, code, { terrainRole: "chef_equipe", teamId });
  const worker = await seedMember(`role-worker-${run}`, code, { teamId });
  const directionUid = `role-direction-${run}`;
  await seedUser(directionUid, { accountTier: "member" });
  await seedMember(directionUid, code, { terrainRole: "direction_chantier" });
  const lead = { uid: leadUid };
  const direction = { uid: directionUid };

  await rejectsWith(createProjectTeam(db, lead, { projectCode: code, name: "Équipe du chef" }), "not-project-admin");
  await rejectsWith(archiveProjectTeam(db, lead, { teamId }), "not-project-admin");
  await rejectsWith(setChantierArchived(db, lead, { projectCode: code, archived: true }), "not-project-admin");
  await rejectsWith(updateMemberAssignment(db, lead, { membershipId: worker, teamId: null, terrainRole: "compagnon" }), "not-project-admin");
  await rejectsWith(updateChantierDetails(db, lead, { projectCode: code, name: "Renommé" }), "not-project-admin");
  assert.equal((await db.doc(`chantiers/${code}`).get()).data().status, "active");

  const created = await createProjectTeam(db, direction, { projectCode: code, name: "Équipe B" });
  await archiveProjectTeam(db, direction, { teamId: created.teamId });
  // Archiver et désarchiver : compte propriétaire seulement, pas la direction ni un administrateur nommé.
  const named = await seedUser(`role-named-${run}`, { accountTier: "member" });
  await seedMember(named.uid, code, { chantierRole: "admin" });
  for (const refused of [direction, named]) {
    await rejectsWith(setChantierArchived(db, refused, { projectCode: code, archived: true }), "owner-required");
  }
  await setChantierArchived(db, owner, { projectCode: code, archived: true });
  await rejectsWith(setChantierArchived(db, named, { projectCode: code, archived: false }), "owner-required");
  await setChantierArchived(db, owner, { projectCode: code, archived: false });
  assert.equal((await db.doc(`chantiers/${code}`).get()).data().status, "active");
});

test("company chantier: only the company owner archives, not the delegate who created it", { skip }, async () => {
  const companyId = `co-archive-${run}`;
  const profile = { companyId, companyRole: "company_admin" };
  const owner = await seedUser(`arch-owner-${run}`, profile);
  const delegate = await seedUser(`arch-delegate-${run}`, profile);
  await db.doc(`companies/${companyId}`).set({ name: "Démo", ownerUid: owner.uid, adminUids: [delegate.uid] });
  const code = nextCode();
  await seedProject(code, delegate.uid, { mode: "company", companyId, billingPlan: "pro" });
  await seedMember(owner.uid, code, { chantierRole: "admin" });
  await rejectsWith(setChantierArchived(db, delegate, { projectCode: code, archived: true }), "owner-required");
  await setChantierArchived(db, owner, { projectCode: code, archived: true });
  assert.equal((await db.doc(`chantiers/${code}`).get()).data().status, "archived");
});

test("Essentiel (free): 1 admin + 5 members; the 6th approval is refused, Pro is unlimited", { skip }, async () => {
  const owner = await seedUser(`owner-members-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "essentiel" });
  // 4 membres déjà approuvés, dont le chef d'équipe (compté dans les 5 places) ; une demande d'un autre chantier.
  await seedMember(`lead-${run}`, code, { terrainRole: "chef_equipe" });
  for (const index of [1, 2, 3]) await seedMember(`worker${index}-${run}`, code);
  await seedMember(`elsewhere-${run}`, nextCode());

  // 5e membre : compte déjà validé qui rejoint le chantier.
  const fifth = `fifth-${run}`;
  await seedUser(fifth, { accountTier: "member" });
  const fifthId = await seedMember(fifth, code, { status: "pending", terrainRole: null });
  const accepted = await approveMember(db, owner, { membershipId: fifthId });
  assert.equal(accepted.members, 5);
  const fifthDoc = (await db.doc(`chantier_members/${fifthId}`).get()).data();
  assert.equal(fifthDoc.status, "approved");
  assert.equal(fifthDoc.terrainRole, "compagnon");
  assert.equal(fifthDoc.approvedBy, owner.uid);

  // 6e membre : nouveau compte en attente, refusé avec le motif de limite ; rien n'est écrit.
  const sixth = `sixth-${run}`;
  await seedUser(sixth, { status: "pending", accountTier: "member", projectCode: code, activeChantierCode: code, canAddRequest: false });
  const sixthId = await seedMember(sixth, code, { status: "pending", terrainRole: null });
  const profile = {
    role: "Compagnon", canViewPlanning: true, canViewRequests: true, canViewReclamations: true, canViewWorkers: false,
    canViewTools: true, canViewPointage: true, canAddReclamation: false, canAddRequest: false, notifTabs: { planning: true },
  };
  await assert.rejects(approveMember(db, owner, { membershipId: sixthId, profile }), error => {
    assert.equal(error.details?.reason, "limit-members");
    assert.equal(error.details?.limit, 5);
    assert.equal(error.details?.plan, "essentiel");
    return true;
  });
  assert.equal((await db.doc(`chantier_members/${sixthId}`).get()).data().status, "pending");
  assert.equal((await db.doc(`users/${sixth}`).get()).data().status, "pending");

  // Une place libérée (membre retiré) : le nouveau compte est validé avec son profil.
  await db.doc(`chantier_members/worker1-${run}_${code}`).update({ status: "revoked" });
  await approveMember(db, owner, { membershipId: sixthId, profile });
  const sixthUser = (await db.doc(`users/${sixth}`).get()).data();
  assert.equal(sixthUser.status, "approved");
  assert.equal(sixthUser.role, "Compagnon");
  assert.equal(sixthUser.activeChantierCode, code);
  assert.deepEqual(sixthUser.notifTabs, { planning: true });

  // Pro : pas de limite de membres.
  await db.doc(`chantiers/${code}`).update({ billingPlan: "pro" });
  const seventh = `seventh-${run}`;
  await seedUser(seventh, { accountTier: "member" });
  const seventhId = await seedMember(seventh, code, { status: "pending", terrainRole: null });
  assert.equal((await approveMember(db, owner, { membershipId: seventhId })).limit, null);
});

test("approveMember: admin only, pending requests only, profile checked like the security rules", { skip }, async () => {
  const owner = await seedUser(`owner-approve-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "essentiel" });
  const memberUid = `plain-${run}`;
  await seedUser(memberUid, { accountTier: "member" });
  await seedMember(memberUid, code);
  const pendingUid = `pending-${run}`;
  await seedUser(pendingUid, { status: "pending", accountTier: "member", projectCode: code, activeChantierCode: code, canAddRequest: false });
  const pendingId = await seedMember(pendingUid, code, { status: "pending", terrainRole: null });
  const profile = {
    role: "Compagnon", canViewPlanning: true, canViewRequests: true, canViewReclamations: true, canViewWorkers: false,
    canViewTools: true, canViewPointage: true, canAddReclamation: false, canAddRequest: false,
  };

  await rejectsWith(approveMember(db, { uid: memberUid, token: {} }, { membershipId: pendingId, profile }), "not-project-admin");
  await rejectsWith(approveMember(db, owner, { membershipId: pendingId }), "account-not-approved");
  await rejectsWith(approveMember(db, owner, { membershipId: pendingId, profile: { ...profile, role: " Admin " } }), "invalid-profile");
  await rejectsWith(approveMember(db, owner, { membershipId: pendingId, profile: { ...profile, canViewTools: "yes" } }), "invalid-profile");
  await rejectsWith(approveMember(db, owner, { membershipId: pendingId, profile: { ...profile, canAddRequest: "yes" } }), "invalid-profile");
  await rejectsWith(approveMember(db, owner, { membershipId: pendingId, profile: { ...profile, notifTabs: { evil: true } } }), "invalid-profile");
  await rejectsWith(approveMember(db, owner, { membershipId: `${memberUid}_${code}` }), "request-not-pending");
  await approveMember(db, owner, { membershipId: pendingId, profile });
  await rejectsWith(approveMember(db, owner, { membershipId: pendingId, profile }), "request-not-pending");
});

// ---------- Phase 0 RBAC : non-régression F1 à F3, rôle appliqué à la validation ----------

const memberData = async (uid, code) => (await db.doc(`chantier_members/${uid}_${code}`).get()).data();

// Chantier Pro : créateur admin, second admin, direction, compagnon.
async function seedRoles(tag, project = {}) {
  const owner = await seedUser(`${tag}-owner-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "pro", ...project });
  const person = async (name, extra, user = {}) => {
    const account = await seedUser(`${tag}-${name}-${run}`, { accountTier: "member", role: "Compagnon", ...user });
    await seedMember(account.uid, code, extra);
    return account;
  };
  return {
    owner, code, person,
    admin: await person("admin", { chantierRole: "admin", grantedVia: "delegation" }),
    direction: await person("direction", { terrainRole: "direction_chantier" }),
    worker: await person("worker", {}),
  };
}

test("F1 revokeMember: owner, creator and last admin protected; admins and pilots only by an admin", { skip }, async () => {
  const { owner, code, admin, direction, worker, person } = await seedRoles("f1");
  const revoke = (by, target) => revokeMember(db, by, { projectCode: code, userUid: target.uid });

  await rejectsWith(revoke(direction, owner), "cannot-revoke-owner");
  await rejectsWith(revoke(admin, owner), "cannot-revoke-owner");
  await rejectsWith(revoke(direction, admin), "admin-protected");
  await rejectsWith(revoke(admin, admin), "cannot-edit-self");
  await rejectsWith(revoke(worker, direction), "not-project-admin");
  const peer = await person("peer", { terrainRole: "direction_chantier" });
  await rejectsWith(revoke(direction, peer), "pilot-role-reserved");

  await revoke(direction, worker);
  const removed = await memberData(worker.uid, code);
  assert.equal(removed.status, "revoked");
  assert.equal(removed.removedBy, direction.uid);
  assert.equal(removed.removedHistory.length, 1);
  await revoke(admin, peer);
  await revoke(owner, admin);
  const formerAdmin = await memberData(admin.uid, code);
  assert.equal(formerAdmin.status, "revoked");
  assert.equal(formerAdmin.chantierRole, "member");
  assert.equal(formerAdmin.grantedVia, undefined);
  await rejectsWith(revoke(owner, admin), "member-not-found");
});

test("F1 revokeMember: company owner protected, company admin only by a company admin", { skip }, async () => {
  const companyId = `co-f1-${run}`;
  const { owner, code, admin, person } = await seedRoles("f1c", { mode: "company", companyId });
  const boss = await person("boss", {}, { companyId, companyRole: "company_admin" });
  const deputy = await person("deputy", { chantierRole: "admin" }, { companyId, companyRole: "company_admin" });
  await db.doc(`companies/${companyId}`).set({ scope: "company", ownerUid: boss.uid, adminUids: [deputy.uid] });
  const revoke = (by, target) => revokeMember(db, by, { projectCode: code, userUid: target.uid });
  await rejectsWith(revoke(admin, boss), "cannot-revoke-owner");
  await rejectsWith(revoke(admin, deputy), "admin-protected");
  await rejectsWith(revoke(deputy, owner), "cannot-revoke-owner");
  await revoke(boss, deputy);
  assert.equal((await memberData(deputy.uid, code)).status, "revoked");
});

test("F1 revokeMember: two simultaneous removals never leave a chantier without an admin", { skip }, async () => {
  // Ancien chantier sans créateur connu : seul le contrôle du dernier administrateur protège.
  const code = nextCode();
  await db.doc(`chantiers/${code}`).set({ code, name: code, status: "active", billingPlan: "pro" });
  const [first, second] = await Promise.all(["one", "two"].map(name => seedUser(`f1last-${name}-${run}`)));
  for (const { uid } of [first, second]) await seedMember(uid, code, { chantierRole: "admin" });
  const revoke = (by, target) => revokeMember(db, by, { projectCode: code, userUid: target.uid });
  const results = await Promise.allSettled([revoke(first, second), revoke(second, first)]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  const admins = await db.collection("chantier_members").where("projectCode", "==", code).where("chantierRole", "==", "admin").get();
  assert.equal(admins.docs.filter(document => document.data().status === "approved").length, 1);

  // Dernier administrateur retiré par un administrateur de l'entreprise sans adhésion « admin ».
  const companyId = `co-last-${run}`;
  const lone = nextCode();
  await db.doc(`companies/${companyId}`).set({ scope: "company", ownerUid: `nobody-${run}` });
  await db.doc(`chantiers/${lone}`).set({ code: lone, name: lone, status: "active", billingPlan: "pro", mode: "company", companyId });
  const manager = await seedUser(`f1last-manager-${run}`, { companyId, companyRole: "company_admin" });
  await seedMember(manager.uid, lone);
  await seedMember(first.uid, lone, { chantierRole: "admin" });
  await rejectsWith(revokeMember(db, manager, { projectCode: lone, userUid: first.uid }), "last-admin");
});

test("F2: pilot roles are given, changed and closed by an admin only, on every server path", { skip }, async () => {
  const { owner, code, admin, direction, worker, person } = await seedRoles("f2");
  const assign = (by, target, terrainRole) => updateMemberAssignment(db, by, { membershipId: `${target.uid}_${code}`, teamId: null, terrainRole });
  await rejectsWith(assign(direction, worker, "direction_chantier"), "pilot-role-reserved");
  await assign(direction, worker, "intervenant");
  await assign(admin, worker, "direction_chantier");
  await rejectsWith(assign(direction, worker, "compagnon"), "pilot-role-reserved");
  await rejectsWith(createProjectTeam(db, direction, {
    projectCode: code, name: "Équipe", leadMembershipId: `${worker.uid}_${code}`,
  }), "pilot-role-reserved");
  const interim = await person("interim", { terrainRole: "direction_chantier", assignmentType: "interim", assignmentStatus: "active", endAt: inDays(5) });
  await rejectsWith(endMission(db, direction, { membershipId: `${interim.uid}_${code}` }), "pilot-role-reserved");
  await assign(owner, worker, "compagnon");

  const pending = await person("pending", { status: "pending", terrainRole: null });
  const approve = by => approveMember(db, by, { membershipId: `${pending.uid}_${code}`, terrainRole: "direction_chantier" });
  await rejectsWith(approve(direction), "pilot-role-reserved");
  await approve(admin);
  assert.equal((await memberData(pending.uid, code)).terrainRole, "direction_chantier");
});

test("F3 updateMemberPermissions: rights stay on this chantier's membership, admins are protected", { skip }, async () => {
  const { owner, code, admin, direction, worker, person } = await seedRoles("f3");
  const rights = {
    role: "Intervenant", canViewPlanning: true, canViewRequests: false, canViewReclamations: true, canViewWorkers: false,
    canViewTools: false, canViewPointage: false, canAddReclamation: false,
  };
  const change = (by, target, extra = {}) => updateMemberPermissions(db, by, { projectCode: code, userUid: target.uid, ...rights, ...extra });
  await rejectsWith(change(direction, owner), "admin-protected");
  await rejectsWith(change(owner, admin), "admin-protected");
  await rejectsWith(change(worker, direction), "not-project-admin");
  await rejectsWith(change(owner, worker, { role: " Admin " }), "invalid-profile");
  await rejectsWith(change(owner, worker, { canViewTools: "yes" }), "invalid-profile");

  await change(direction, worker, { companyRole: "company_admin", canAddRequest: true });
  const updated = (await db.doc(`users/${worker.uid}`).get()).data();
  assert.equal(updated.role, "Intervenant");
  assert.equal(updated.companyRole, undefined);
  assert.equal(updated.canViewPointage, undefined, "the account no longer carries module rights");
  const own = await memberData(worker.uid, code);
  assert.equal(own.canViewPointage, false);
  assert.equal(own.canViewPlanning, true);
  assert.equal(own.canAddRequest, true);
  assert.equal(own.companyRole, undefined);

  // Même créateur : autorisé, sans toucher à l'autre chantier. Personne travaillant ailleurs : ses droits ici se
  // restreignent aussi, mais son rôle affiché reste celui de son compte.
  const sibling = nextCode();
  await seedProject(sibling, owner.uid, { billingPlan: "pro" });
  await seedMember(worker.uid, sibling, { canViewPlanning: true });
  await change(direction, worker, { canViewPlanning: false });
  assert.equal((await memberData(worker.uid, code)).canViewPlanning, false);
  assert.equal((await memberData(worker.uid, sibling)).canViewPlanning, true);
  const stranger = await seedUser(`f3-stranger-${run}`);
  const foreign = nextCode();
  await seedProject(foreign, stranger.uid, { billingPlan: "pro" });
  await seedMember(worker.uid, foreign);
  assert.equal((await change(direction, worker, { role: "Compagnon", canViewReclamations: false })).roleKept, true);
  assert.equal((await memberData(worker.uid, code)).canViewReclamations, false);
  assert.equal((await db.doc(`users/${worker.uid}`).get()).data().role, "Intervenant");
  const boss = await person("boss", {}, { companyId: `co-elsewhere-${run}`, companyRole: "company_admin" });
  await change(owner, boss);
  assert.equal((await memberData(boss.uid, code)).canViewRequests, false);
});

test("approveMember applies the chosen role and team, with plan, lead quota and mandatory team", { skip }, async () => {
  const owner = await seedUser(`role-apply-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "essentiel" });
  const { teamId } = await createProjectTeam(db, owner, { projectCode: code, name: "Gros œuvre" });
  const join = async (name, project = code) => {
    const { uid } = await seedUser(`role-${name}-${run}`, { accountTier: "member" });
    await seedMember(uid, project, { status: "pending", terrainRole: null });
    return uid;
  };
  const approve = (uid, data) => approveMember(db, owner, { membershipId: `${uid}_${code}`, ...data });

  const lead = await join("lead1");
  await rejectsWith(approve(lead, { terrainRole: "chef_equipe" }), "lead-requires-team");
  await rejectsWith(approve(lead, { terrainRole: "chef_equipe", teamId: "inconnue" }), "invalid-team");
  await rejectsWith(approve(lead, { terrainRole: "bureau_coordination" }), "role-requires-pro");
  await rejectsWith(approve(lead, { terrainRole: "patron" }), "invalid-assignment");
  assert.equal((await memberData(lead, code)).status, "pending");
  await approve(lead, { terrainRole: "chef_equipe", teamId });
  assert.equal((await memberData(lead, code)).terrainRole, "chef_equipe");
  assert.equal((await memberData(lead, code)).teamId, teamId);

  const second = await join("lead2");
  await rejectsWith(approve(second, { terrainRole: "chef_equipe", teamId }), "limit-team-leads");
  await approve(second, { terrainRole: "compagnon", teamId });
  assert.equal((await memberData(second, code)).teamId, teamId);

  // Pro : bureau sans équipe ; chef sur un autre chantier = compagnon à nommer ; autre rôle conservé.
  await db.doc(`chantiers/${code}`).update({ billingPlan: "pro" });
  const other = nextCode();
  await seedProject(other, owner.uid, { billingPlan: "pro" });
  const office = await join("office");
  await approve(office, { terrainRole: "bureau_coordination", teamId, extraProjectCodes: [other] });
  assert.equal((await memberData(office, code)).teamId, null);
  assert.equal((await memberData(office, other)).terrainRole, "bureau_coordination");
  const third = await join("lead3");
  await approve(third, { terrainRole: "chef_equipe", teamId, extraProjectCodes: [other] });
  assert.equal((await memberData(third, other)).terrainRole, "compagnon");
});

// ---------- Sas d'entrée par code : missions, plafond Essentiel, transfert, vivier ----------

const inDays = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

async function seedCompanyProject(code, owner, companyId, plan = "essentiel", extra = {}) {
  await seedProject(code, owner.uid, { billingPlan: plan, mode: "company", companyId, ...extra });
}

test("code chantier : en attente, vivier « pending », mission sans place, plafond de 3 missions en Essentiel", { skip }, async () => {
  const companyId = `co-sas-${run}`;
  const owner = await seedUser(`sas-owner-${run}`, { companyId, companyRole: "company_admin" });
  await db.doc(`companies/${companyId}`).set({ scope: "company", ownerUid: owner.uid });
  const code = nextCode();
  await seedCompanyProject(code, owner, companyId);
  for (const index of [1, 2, 3, 4, 5]) await seedMember(`sas-sal${index}-${run}`, code);

  const join = async name => {
    await seedUser(name, { accountTier: "member" });
    return seedMember(name, code, { status: "pending", terrainRole: null, userName: name });
  };
  const first = await join(`sas-int1-${run}`);
  assert.equal((await syncMembershipRequest(db, first)).action, "pool-request");
  assert.equal((await db.doc(`companies/${companyId}`).get()).data().staff[`sas-int1-${run}`].status, "pending");

  // Essentiel plein (5 salariés) : salarié refusé, mission bornée acceptée sans place.
  await rejectsWith(approveMember(db, owner, { membershipId: first }), "limit-members");
  await rejectsWith(approveMember(db, owner, { membershipId: first, type: "interim" }), "invalid-assignment");
  const accepted = await approveMember(db, owner, { membershipId: first, type: "interim", endAt: inDays(30) });
  assert.equal(accepted.members, 5);
  assert.equal((await syncMembershipRequest(db, first)).action, "pool-request-cleared");

  for (const index of [2, 3]) {
    const id = await join(`sas-int${index}-${run}`);
    await approveMember(db, owner, { membershipId: id, type: "external", endAt: inDays(30) });
  }
  const fourth = await join(`sas-int4-${run}`);
  await rejectsWith(approveMember(db, owner, { membershipId: fourth, type: "interim", endAt: inDays(30) }), "limit-missions");
  assert.equal((await db.doc(`chantier_members/${fourth}`).get()).data().status, "pending");

  // Clôturer une mission libère une place de mission ; l'adhésion close est conservée.
  await endMission(db, owner, { membershipId: first });
  assert.equal((await db.doc(`chantier_members/${first}`).get()).data().endReason, "mission-ended");
  await approveMember(db, owner, { membershipId: fourth, type: "interim", endAt: inDays(30) });
});

test("intérim : transfert entre deux chantiers administrés, passage salarié, intérim d'office désactivé par défaut", { skip }, async () => {
  const companyId = `co-move-${run}`;
  const owner = await seedUser(`move-owner-${run}`, { companyId, companyRole: "company_admin" });
  await db.doc(`companies/${companyId}`).set({ scope: "company", ownerUid: owner.uid });
  const from = nextCode();
  const to = nextCode();
  await seedCompanyProject(from, owner, companyId, "pro");
  await seedCompanyProject(to, owner, companyId, "pro");
  const worker = `move-int-${run}`;
  await seedUser(worker, { accountTier: "member" });
  const id = await seedMember(worker, from, { status: "pending", terrainRole: null });

  // Désactivé par défaut : la demande reste en attente ; activé : intérim d'office pour une personne déjà connue.
  assert.equal((await syncMembershipRequest(db, id)).action, "pool-request");
  assert.equal((await db.doc(`chantier_members/${id}`).get()).data().status, "pending");
  await setChantierEntryPolicy(db, owner, { projectCode: from, autoInterim: true });
  assert.equal((await syncMembershipRequest(db, id)).action, "pending", "inconnu de l'entreprise");
  await db.doc(`companies/${companyId}`).update({ [`staff.${worker}.status`]: "active" });
  assert.equal((await syncMembershipRequest(db, id)).action, "auto-interim");
  // Ancienne mission sans date de fin (l'intérim d'office en a une désormais) : la date reste exigée.
  await db.doc(`chantier_members/${id}`).update({ endAt: "" });
  await rejectsWith(assignInterim(db, owner, { membershipId: id, targetProjectCode: to, mode: "transfer" }), "invalid-assignment");

  await assignInterim(db, owner, { membershipId: id, targetProjectCode: to, mode: "transfer", endAt: inDays(15) });
  const source = (await db.doc(`chantier_members/${id}`).get()).data();
  assert.equal(source.status, "revoked");
  assert.equal(source.transferredTo, to);
  const targetId = `${worker}_${to}`;
  const target = (await db.doc(`chantier_members/${targetId}`).get()).data();
  assert.equal(target.status, "approved");
  assert.equal(target.assignmentType, "interim");
  assert.equal(target.endAt, inDays(15));

  // Un tiers non administrateur ne peut rien faire ; l'administrateur fait passer salarié.
  const stranger = await seedUser(`move-stranger-${run}`);
  await rejectsWith(assignInterim(db, stranger, { membershipId: targetId, targetProjectCode: from }), "not-project-admin");
  await promoteToEmployee(db, owner, { membershipId: targetId });
  assert.equal((await db.doc(`chantier_members/${targetId}`).get()).data().assignmentType, "permanent");
  assert.equal((await db.doc(`companies/${companyId}`).get()).data().staff[worker].status, "active");
});

test("missions échues : closes par la tâche quotidienne, salariés et missions en cours intacts", { skip }, async () => {
  const owner = await seedUser(`exp-owner-${run}`);
  const code = nextCode();
  await seedProject(code, owner.uid, { billingPlan: "pro" });
  const expired = await seedMember(`exp-old-${run}`, code, { assignmentType: "interim", assignmentStatus: "active", endAt: "2001-01-31" });
  const running = await seedMember(`exp-run-${run}`, code, { assignmentType: "external", assignmentStatus: "active", endAt: inDays(10) });
  const employee = await seedMember(`exp-sal-${run}`, code);
  const result = await closeExpiredMissions(db);
  assert.ok(result.closed >= 1);
  const closed = (await db.doc(`chantier_members/${expired}`).get()).data();
  assert.equal(closed.status, "revoked");
  assert.equal(closed.endReason, "mission-expired");
  assert.equal((await db.doc(`chantier_members/${running}`).get()).data().status, "approved");
  assert.equal((await db.doc(`chantier_members/${employee}`).get()).data().status, "approved");
});
