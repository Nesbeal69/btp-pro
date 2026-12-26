// Lot 1 Sécurité & Auth : une faille reproduite pendant l'audit, un test permanent (numéros de l'audit).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const {
  approveMember, closeExpiredMissions, syncMembershipRequest, updateMemberPermissions, updateMemberProfile,
} = require("./projectAdmin");
const { deleteMyAccount, rejectAccount } = require("./accountAdmin");
const { parisToday } = require("./parisDate");
const { migrateMemberAccess } = require("./migrateMemberAccess");
const { ACCESS_FIELDS } = require("./memberAccess");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;
let counter = 0;
const nextCode = () => `CHT-S${run}${(counter += 1)}`;
const data = async path => (await db.doc(path).get()).data();
const inDays = days => parisToday(new Date(Date.now() + days * 86400000));
const allRights = value => Object.fromEntries(ACCESS_FIELDS.map(field => [field, value]));

async function rejectsWith(promise, reason) {
  await assert.rejects(promise, error => {
    assert.equal(error.details?.reason, reason, `expected ${reason}, got ${error.details?.reason} (${error.message})`);
    return true;
  });
}

async function seedUser(uid, extra = {}) {
  await db.doc(`users/${uid}`).set({ status: "approved", accountTier: "member", firstName: "Test", name: uid, ...extra });
  return { uid, token: {} };
}

async function seedProject(tag, project = {}) {
  const owner = await seedUser(`${tag}-owner-${run}`, { accountTier: "creator" });
  const code = nextCode();
  await db.doc(`chantiers/${code}`).set({ code, name: code, createdByUid: owner.uid, status: "active", billingPlan: "pro", ...project });
  await db.doc(`chantier_members/${owner.uid}_${code}`).set({
    userUid: owner.uid, projectCode: code, chantierRole: "admin", terrainRole: "chef_equipe", status: "approved",
  });
  return { owner, code };
}

async function seedMember(uid, code, extra = {}) {
  await db.doc(`chantier_members/${uid}_${code}`).set({
    userUid: uid, projectCode: code, chantierRole: "member", terrainRole: "compagnon", status: "approved", teamId: null, ...extra,
  });
  return `${uid}_${code}`;
}

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `security-lot1-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("1 : un numéro de compte déjà porté par un collègue bloque la validation", { skip }, async () => {
  const { owner, code } = await seedProject("dup");
  const number = `9${Date.now()}`;
  await seedUser(`dup-victim-${run}`, { userIdNum: Number(number) });
  const thief = `dup-thief-${run}`;
  // Même numéro écrit en texte : reconnu aussi.
  await seedUser(thief, { userIdNum: number });
  const id = await seedMember(thief, code, { status: "pending" });
  await rejectsWith(approveMember(db, owner, { membershipId: id }), "duplicate-account-number");
  assert.equal((await data(`chantier_members/${id}`)).status, "pending");

  await db.doc(`chantiers/${code}`).update({ autoInterim: true });
  assert.notEqual((await syncMembershipRequest(db, id)).action, "auto-interim");
  assert.equal((await data(`chantier_members/${id}`)).status, "pending");
});

test("2 : un compte venu d'ailleurs reçoit les droits de son rôle ici, que l'administrateur peut restreindre", { skip }, async () => {
  const { owner, code } = await seedProject("rights");
  const guest = `rights-guest-${run}`;
  await seedUser(guest, { companyId: `co-other-${run}`, companyRole: "company_admin", ...allRights(true) });
  const id = await seedMember(guest, code, { status: "pending" });
  await approveMember(db, owner, { membershipId: id, type: "interim", endAt: inDays(20) });
  const member = await data(`chantier_members/${id}`);
  ACCESS_FIELDS.forEach(field => assert.equal(typeof member[field], "boolean", field));
  assert.equal(member.canViewWorkers, false, "the rights of the other company do not follow the account");

  await updateMemberPermissions(db, owner, { projectCode: code, userUid: guest, role: "Compagnon", ...allRights(false) });
  const restricted = await data(`chantier_members/${id}`);
  ACCESS_FIELDS.forEach(field => assert.equal(restricted[field], false, field));
  const account = await data(`users/${guest}`);
  ACCESS_FIELDS.forEach(field => assert.equal(account[field], true, `${field} of the other company is untouched`));
});

test("2 : la migration simule d'abord, n'écrase rien et se relance sans effet", { skip }, async () => {
  const { code } = await seedProject("migr");
  const old = `migr-old-${run}`;
  await seedUser(old, { ...allRights(false), canViewPlanning: true });
  const oldId = await seedMember(old, code);
  const set = `migr-set-${run}`;
  await seedUser(set, allRights(true));
  const setId = await seedMember(set, code, allRights(false));

  await migrateMemberAccess(db, { apply: false });
  assert.equal((await data(`chantier_members/${oldId}`)).canViewPlanning, undefined, "simulation writes nothing");
  await migrateMemberAccess(db, { apply: true });
  const migrated = await data(`chantier_members/${oldId}`);
  assert.equal(migrated.canViewPlanning, true);
  assert.equal(migrated.canViewWorkers, false);
  assert.equal((await data(`chantier_members/${setId}`)).canViewPlanning, false, "existing choices are kept");
  const before = (await db.doc(`chantier_members/${oldId}`).get()).updateTime.toMillis();
  await migrateMemberAccess(db, { apply: true });
  assert.equal((await db.doc(`chantier_members/${oldId}`).get()).updateTime.toMillis(), before);
});

test("4 : plus de 400 anciennes missions closes n'empêchent pas de fermer les missions échues", { skip }, async () => {
  const code = nextCode();
  const batch = db.batch();
  for (let index = 0; index < 405; index += 1) {
    batch.set(db.doc(`chantier_members/old${index}-${run}_${code}`), {
      userUid: `old${index}-${run}`, projectCode: code, chantierRole: "member", status: "revoked",
      assignmentType: "interim", assignmentStatus: "ended", endAt: "2001-01-10",
    });
  }
  await batch.commit();
  const late = [];
  for (const [index, endAt] of ["2002-01-01", "2002-01-02", "2002-01-03"].entries()) {
    late.push(await seedMember(`late${index}-${run}`, code, { assignmentType: "interim", assignmentStatus: "active", endAt }));
  }
  // Pages de 2 : la suite est bien lue.
  await closeExpiredMissions(db, { limit: 2 });
  for (const id of late) assert.equal((await data(`chantier_members/${id}`)).status, "revoked", id);
});

test("8 : un membre retiré ou refusé ne revient pas d'office ; l'intérim d'office a une date de fin", { skip }, async () => {
  const companyId = `auto-co-${run}`;
  const { code } = await seedProject("auto", { autoInterim: true, companyId });
  const fresh = `auto-new-${run}`;
  await seedUser(fresh);
  // Déjà dans le vivier de l'entreprise : condition de l'entrée d'office.
  await db.doc(`companies/${companyId}`).set({ staff: { [fresh]: { role: "employee", status: "active" } } });
  const freshId = await seedMember(fresh, code, { status: "pending", terrainRole: null });
  assert.equal((await syncMembershipRequest(db, freshId)).action, "auto-interim");
  const member = await data(`chantier_members/${freshId}`);
  assert.equal(member.status, "approved");
  assert.equal(member.endAt, inDays(30));

  for (const [tag, trace] of [
    ["removed", { removedAt: "2026-12-01T10:00:00.000Z" }],
    ["rejected", { rejectedAt: "2026-12-01T10:00:00.000Z" }],
    ["ended", { endedAt: "2026-12-01T10:00:00.000Z" }],
  ]) {
    const uid = `auto-${tag}-${run}`;
    await seedUser(uid);
    const id = await seedMember(uid, code, { status: "pending", terrainRole: null, ...trace });
    await syncMembershipRequest(db, id);
    assert.equal((await data(`chantier_members/${id}`)).status, "pending", tag);
  }
});

test("12 : au-delà de 5 demandes en attente, les suivantes sont refusées", { skip }, async () => {
  const uid = `flood-${run}`;
  await seedUser(uid);
  const ids = [];
  for (let index = 0; index < 6; index += 1) {
    const { code } = await seedProject(`flood${index}`);
    ids.push(await seedMember(uid, code, { status: "pending", terrainRole: null }));
  }
  assert.equal((await syncMembershipRequest(db, ids[5])).action, "too-many-pending");
  assert.equal((await data(`chantier_members/${ids[5]}`)).status, "rejected");
  assert.notEqual((await syncMembershipRequest(db, ids[0])).action, "too-many-pending");
});

test("13 : refuser une inscription efface la fiche, les coordonnées et le compte de connexion", { skip }, async () => {
  const { owner, code } = await seedProject("reject");
  const uid = `reject-new-${run}`;
  await seedUser(uid, { status: "pending", projectCode: code });
  const id = await seedMember(uid, code, { status: "pending" });
  await db.doc(`userPrivateContacts/${uid}`).set({ phone: "0600000000" });
  await db.doc(`userPrivateEmails/${uid}`).set({ email: "x@example.com" });
  const deleted = [];
  const authAdmin = { deleteUser: async target => { deleted.push(target); } };
  const outsider = await seedUser(`reject-out-${run}`);
  await rejectsWith(rejectAccount(db, outsider, { projectCode: code, userUid: uid }, { authAdmin }), "not-project-admin");
  assert.deepEqual(deleted, []);
  await rejectAccount(db, owner, { projectCode: code, userUid: uid }, { authAdmin });
  for (const path of [`users/${uid}`, `userPrivateContacts/${uid}`, `userPrivateEmails/${uid}`, `chantier_members/${id}`]) {
    assert.equal((await db.doc(path).get()).exists, false, path);
  }
  assert.deepEqual(deleted, [uid]);

  // Un compte validé n'est jamais effacé par un administrateur de chantier.
  const active = `reject-active-${run}`;
  await seedUser(active, { projectCode: code });
  await seedMember(active, code);
  await rejectsWith(rejectAccount(db, owner, { projectCode: code, userUid: active }, { authAdmin }), "request-not-pending");
});

test("13 : supprimer son compte demande un mot de passe récent et protège les chantiers", { skip }, async () => {
  const { owner, code } = await seedProject("del");
  const uid = `del-me-${run}`;
  await seedUser(uid, { projectCode: code });
  const id = await seedMember(uid, code, { userName: "Nom Prénom" });
  await db.doc(`userPrivateContacts/${uid}`).set({ phone: "0600000000" });
  await db.doc(`fcmTokens/token-${run}`).set({ userId: uid });
  const deleted = [];
  const authAdmin = { deleteUser: async target => { deleted.push(target); } };
  const seconds = Math.floor(Date.now() / 1000);
  const auth = (who, age) => ({ uid: who, token: { auth_time: seconds - age } });
  await rejectsWith(deleteMyAccount(db, auth(uid, 10), {}, { authAdmin }), "confirmation-required");
  await rejectsWith(deleteMyAccount(db, auth(uid, 3600), { confirm: true }, { authAdmin }), "recent-login-required");
  await rejectsWith(deleteMyAccount(db, auth(owner.uid, 10), { confirm: true }, { authAdmin }), "account-owner");
  assert.deepEqual(deleted, []);

  await deleteMyAccount(db, auth(uid, 10), { confirm: true }, { authAdmin });
  assert.deepEqual(deleted, [uid]);
  assert.equal(await data(`users/${uid}`), undefined);
  assert.equal(await data(`userPrivateContacts/${uid}`), undefined);
  assert.equal(await data(`fcmTokens/token-${run}`), undefined);
  const member = await data(`chantier_members/${id}`);
  assert.equal(member.status, "revoked");
  assert.equal(member.userName, "Compte supprimé");
});

test("28 : l'identité d'une personne qui travaille aussi ailleurs ne se modifie pas d'ici", { skip }, async () => {
  const { owner, code } = await seedProject("ident");
  const uid = `ident-m-${run}`;
  await seedUser(uid);
  await seedMember(uid, code);
  await updateMemberProfile(db, owner, { projectCode: code, userUid: uid, name: "Corrigé", phone: "0611111111" });
  assert.equal((await data(`users/${uid}`)).name, "Corrigé");
  assert.equal((await data(`userPrivateContacts/${uid}`)).phone, "06 11 11 11 11");
  await rejectsWith(updateMemberProfile(db, owner, { projectCode: code, userUid: uid, phone: "01 23 45 67 89" }), "invalid-profile");
  await rejectsWith(updateMemberProfile(db, owner, { projectCode: code, userUid: uid, photoURL: "javascript:alert(1)" }), "invalid-profile");
  const other = await seedProject("ident-other");
  await seedMember(uid, other.code);
  await rejectsWith(updateMemberProfile(db, owner, { projectCode: code, userUid: uid, name: "Usurpé" }), "other-company-member");
  assert.equal((await data(`users/${uid}`)).name, "Corrigé");
});
