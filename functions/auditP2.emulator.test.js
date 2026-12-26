// P2 de l'audit du 25 décembre 2026 : entrée d'office, réglages personnels, droit Quitus, chantier fermé, rappels.
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { approveMember, syncMembershipRequest, updateMemberPermissions, updateMemberProfile } = require("./projectAdmin");
const { syncClosedChantier } = require("./projectLock");
const { deferPush } = require("./pushDigest");
const { listCompanyChantiers } = require("./companyAdmin");
const { scopeProjectDocs } = require("./companyScope");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
const A = `CHT-A${run}`;
const B = `CHT-B${run}`;
const owner = { uid: "p2-owner", token: {} };
let app;
let db;

const member = (uid, code = A) => db.doc(`chantier_members/${uid}_${code}`);
const join = (uid, code = A, extra = {}) => member(uid, code).set({
  userUid: uid, projectCode: code, chantierRole: "member", terrainRole: "compagnon", status: "pending", teamId: null, ...extra,
});
const account = (uid, extra = {}) => db.doc(`users/${uid}`).set({ status: "approved", firstName: "Test", name: uid, role: "Compagnon", ...extra });
const reason = expected => error => error.details?.reason === expected;

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-audit-p2-test" }, `p2-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });
test.beforeEach(async () => {
  if (skip) return;
  for (const name of ["users", "chantiers", "chantier_members", "companies", "pushDigests"]) await db.recursiveDelete(db.collection(name));
  await account(owner.uid, { companyId: "co", companyRole: "company_admin" });
  await db.doc("companies/co").set({ ownerUid: owner.uid, staff: { salarie: { role: "employee", status: "active" }, demande: { role: "employee", status: "pending" } } });
  for (const code of [A, B]) {
    await db.doc(`chantiers/${code}`).set({ code, name: code, mode: "company", companyId: "co", createdByUid: owner.uid, status: "active", billingPlan: "pro", autoInterim: true });
    await member(owner.uid, code).set({ userUid: owner.uid, projectCode: code, chantierRole: "admin", status: "approved" });
  }
});

test("P2-17 : l'entrée d'office n'accepte que les personnes déjà connues de l'entreprise", { skip }, async () => {
  for (const uid of ["inconnu", "demande", "salarie", "ancien", "renvoye"]) { await account(uid); await join(uid); }
  await join("ancien", B, { status: "revoked", assignmentStatus: "ended", endedAt: "2026-01-31", approvedAt: "2026-01-01" });
  await join("renvoye", B, { status: "revoked", removedAt: "2026-01-31", approvedAt: "2026-01-01" });
  const actions = {};
  for (const uid of ["inconnu", "demande", "salarie", "ancien", "renvoye"]) actions[uid] = (await syncMembershipRequest(db, member(uid).id)).action;
  assert.deepEqual(actions, { inconnu: "pool-request", demande: "pending", salarie: "auto-interim", ancien: "auto-interim", renvoye: "pool-request" });
});

test("P2-03 : le mode repos et le partage du numéro restent à la personne", { skip }, async () => {
  await account("ana", { restModeEnabled: true, sharePhone: false });
  await join("ana", A, { status: "approved" });
  for (const change of [{ restModeEnabled: false }, { sharePhone: true }]) {
    await assert.rejects(updateMemberProfile(db, owner, { projectCode: A, userUid: "ana", name: "Autre", ...change }), reason("personal-setting"));
  }
  await updateMemberProfile(db, owner, { projectCode: A, userUid: "ana", name: "Corrigé" });
  const profile = (await db.doc("users/ana").get()).data();
  assert.deepEqual([profile.name, profile.restModeEnabled, profile.sharePhone], ["Corrigé", true, false]);
});

const rights = { canViewPlanning: true, canViewRequests: true, canViewReclamations: true, canViewWorkers: false, canViewTools: true, canViewPointage: true, canAddReclamation: false, canAddRequest: true };

test("P2-15 : droit Quitus donné à la validation, et application non rechargée acceptée", { skip }, async () => {
  const fresh = { status: "pending", projectCode: A, activeChantierCode: A };
  for (const uid of ["n1", "n2", "n3"]) { await account(uid, fresh); await join(uid); }
  const approve = (uid, terrainRole, extra = {}) => approveMember(db, owner, {
    membershipId: member(uid).id, terrainRole, accessScope: "membership", profile: { role: "Compagnon", ...rights, ...extra },
  });
  await approve("n1", "compagnon", { canViewQuitus: false });
  await approve("n2", "compagnon");
  await approve("n3", "intervenant");
  const values = [];
  for (const uid of ["n1", "n2", "n3"]) values.push((await member(uid).get()).data().canViewQuitus);
  assert.deepEqual(values, [false, true, false]);
  assert.equal((await db.doc("users/n1").get()).data().canViewQuitus, undefined, "droit de chantier, jamais de compte");

  // Fiche enregistrée par une ancienne version : le droit Quitus déjà choisi est gardé.
  await updateMemberPermissions(db, owner, { projectCode: A, userUid: "n1", role: "Compagnon", ...rights });
  assert.equal((await member("n1").get()).data().canViewQuitus, false);
  await updateMemberPermissions(db, owner, { projectCode: A, userUid: "n1", role: "Compagnon", ...rights, canViewQuitus: true });
  assert.equal((await member("n1").get()).data().canViewQuitus, true);
});

test("P2-05 : l'état fermé du chantier est recopié sur ses adhésions, puis retiré", { skip }, async () => {
  await join("ana", A, { status: "approved" });
  await join("ana", B, { status: "approved" });
  await db.doc(`chantiers/${A}`).update({ status: "archived" });
  assert.deepEqual(await syncClosedChantier(db, A), { closed: true, updated: 2 });
  assert.equal((await syncClosedChantier(db, A)).updated, 0, "rejouable sans écriture");
  assert.equal((await member("ana").get()).data().chantierClosed, true);
  assert.equal((await member("ana", B).get()).data().chantierClosed, undefined);
  await db.doc(`chantiers/${A}`).update({ status: "active" });
  assert.deepEqual(await syncClosedChantier(db, A), { closed: false, updated: 2 });
  assert.equal("chantierClosed" in (await member("ana").get()).data(), false);
});

test("P2-11 : rappel avant l'ouverture gardé pour la reprise, sauf s'il arriverait après la tâche", { skip }, async () => {
  const early = new Date("2026-12-23T06:30:00Z"); // 7 h 30 à Paris, reprise à 8 h
  const base = { projectCode: A, project: {}, uids: ["ana"], instant: early };
  assert.equal(await deferPush(db, { ...base, notificationId: "huit-heures", until: new Date("2026-12-23T07:00:00Z") }), 1);
  assert.equal(await deferPush(db, { ...base, notificationId: "sept-heures", until: new Date("2026-12-23T06:45:00Z") }), 0);
  assert.deepEqual((await db.doc(`pushDigests/ana_${A}`).get()).data().notificationIds, ["huit-heures"]);
});

test("P2-18 : la vue Entreprise montre exactement les chantiers couverts par la formule", { skip }, async () => {
  // Rattaché, payé ou créé par le propriétaire : dans les deux. Ancien champ seul ou simple administrateur : dans aucun.
  await db.doc("chantiers/CHT-PAYE").set({ code: "CHT-PAYE", billingCompanyId: "co", status: "active" });
  await db.doc("chantiers/CHT-CREE").set({ code: "CHT-CREE", createdByUid: owner.uid, status: "active" });
  await db.doc("chantiers/CHT-ANCIEN").set({ code: "CHT-ANCIEN", createdBy: owner.uid, status: "active" });
  await db.doc("chantiers/CHT-SANS").set({ code: "CHT-SANS", status: "active" });
  await member(owner.uid, "CHT-SANS").set({ userUid: owner.uid, projectCode: "CHT-SANS", chantierRole: "admin", status: "approved" });
  await db.doc("chantiers/CHT-AUTRE").set({ code: "CHT-AUTRE", createdByUid: owner.uid, companyId: "autre", status: "active" });
  await db.doc(`users/${owner.uid}`).update({ canCreateChantiers: true });
  const company = (await db.doc("companies/co").get()).data();
  const billed = await db.runTransaction(tx => scopeProjectDocs(tx, db, { companyId: "co", company }));
  const listed = (await listCompanyChantiers(db, owner)).chantiers.map(chantier => chantier.code);
  assert.deepEqual(listed.sort(), billed.map(document => document.id).sort());
  assert.deepEqual(listed, [A, B, "CHT-CREE", "CHT-PAYE"].sort());
});
