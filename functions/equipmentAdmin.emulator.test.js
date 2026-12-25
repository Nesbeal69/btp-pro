// Outillage de l'entreprise contre l'émulateur Firestore (Admin SDK, transactions réelles) :
// transferts chantier ↔ chantier ↔ dépôt, prêt temporaire et retour, périmètres, entreprise à la création, migration.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { lendEquipment, returnEquipment, syncEquipmentCompany, transferEquipment } = require("./equipmentAdmin");
const { migrateEquipmentCompany } = require("./migrateEquipmentCompany");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;
let counter = 0;
const code = () => `CHT-Q${run}${(counter += 1)}`;
const as = uid => ({ uid, token: {} });

async function rejectsWith(promise, reason) {
  await assert.rejects(promise, error => {
    assert.equal(error.details?.reason, reason, `expected ${reason}, got ${error.details?.reason} (${error.message})`);
    return true;
  });
}

async function seedWorld() {
  const companyId = `co-q-${run}-${(counter += 1)}`;
  const [a, b, other] = [code(), code(), code()];
  const users = {
    [`adm-${companyId}`]: { companyId, companyRole: "company_admin" },
    [`mgr-${companyId}`]: {},
    [`lead-${companyId}`]: {},
    [`out-${companyId}`]: { companyId: "co-autre", companyRole: "company_admin" },
  };
  for (const [uid, extra] of Object.entries(users)) {
    await db.doc(`users/${uid}`).set({ status: "approved", firstName: "Test", name: uid, ...extra });
  }
  await db.doc(`companies/${companyId}`).set({ ownerUid: `adm-${companyId}`, scope: "company" });
  for (const project of [a, b]) {
    await db.doc(`chantiers/${project}`).set({ code: project, status: "active", billingPlan: "pro", mode: "company", companyId, createdByUid: `adm-${companyId}` });
    await db.doc(`chantier_members/adm-${companyId}_${project}`).set({ userUid: `adm-${companyId}`, projectCode: project, chantierRole: "admin", status: "approved" });
  }
  await db.doc(`chantiers/${other}`).set({ code: other, status: "active", billingPlan: "pro", mode: "company", companyId: "co-autre" });
  await db.doc(`chantier_members/out-${companyId}_${other}`).set({ userUid: `out-${companyId}`, projectCode: other, chantierRole: "admin", status: "approved" });
  // Gestionnaire outillage sur A seulement ; chef d'équipe sur A.
  await db.doc(`chantier_members/mgr-${companyId}_${a}`).set({ userUid: `mgr-${companyId}`, projectCode: a, chantierRole: "member", terrainRole: "compagnon", canManageEquipment: true, status: "approved" });
  await db.doc(`chantier_members/lead-${companyId}_${a}`).set({ userUid: `lead-${companyId}`, projectCode: a, chantierRole: "member", terrainRole: "chef_equipe", teamId: "t1", status: "approved" });
  const tool = `tool-${companyId}`;
  await db.doc(`equipment/${tool}`).set({
    projectCode: a, id: "T-1", name: "Perforateur", teamId: "t1", assignedUid: `lead-${companyId}`, assignedTo: "Chef", status: "Attribué",
    notes: [{ id: "n1", type: "assigned", text: "historique d'origine" }],
  });
  return { companyId, a, b, other, tool, admin: as(`adm-${companyId}`), manager: as(`mgr-${companyId}`), lead: as(`lead-${companyId}`), outsider: as(`out-${companyId}`) };
}

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `equipment-admin-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("transfert : chantier → chantier → dépôt → chantier, affectation remise à zéro, historique complété", { skip }, async () => {
  const w = await seedWorld();
  const result = await transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b });
  assert.deepEqual(result, { equipmentId: w.tool, from: w.a, to: w.b, companyId: w.companyId, keptAssignee: false });
  let tool = (await db.doc(`equipment/${w.tool}`).get()).data();
  assert.equal(tool.projectCode, w.b);
  assert.equal(tool.companyId, w.companyId);
  assert.equal(tool.teamId, null);
  assert.equal(tool.assignedUid, null);
  assert.equal(tool.status, "Disponible");
  assert.equal(tool.locationType, undefined);
  assert.deepEqual(tool.notes.map(note => note.type), ["assigned", "transfer"], "l'historique d'origine est conservé");

  await transferEquipment(db, w.admin, { equipmentId: w.tool, toDepot: true });
  tool = (await db.doc(`equipment/${w.tool}`).get()).data();
  assert.equal(tool.projectCode, `DEPOT-${w.companyId}`);
  assert.equal(tool.locationType, "depot");
  await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, toDepot: true }), "same-location");

  await transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.a });
  tool = (await db.doc(`equipment/${w.tool}`).get()).data();
  assert.equal(tool.projectCode, w.a);
  assert.equal(tool.locationType, undefined);
  assert.equal(tool.notes.length, 4);
});

test("transfert : périmètres (gestionnaire d'un seul chantier, chef d'équipe, autre entreprise, dépôt)", { skip }, async () => {
  const w = await seedWorld();
  // Gestionnaire de A seulement : pas vers B (hors de son périmètre), pas vers le dépôt (administrateur d'entreprise).
  await rejectsWith(transferEquipment(db, w.manager, { equipmentId: w.tool, targetProjectCode: w.b }), "not-tool-manager");
  await rejectsWith(transferEquipment(db, w.manager, { equipmentId: w.tool, toDepot: true }), "not-tool-manager");
  // Chef d'équipe : jamais de transfert.
  await rejectsWith(transferEquipment(db, w.lead, { equipmentId: w.tool, targetProjectCode: w.b }), "not-tool-manager");
  // Autre entreprise : ni comme source ni comme cible.
  await rejectsWith(transferEquipment(db, w.outsider, { equipmentId: w.tool, targetProjectCode: w.other }), "not-tool-manager");
  await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.other }), "other-company");
  // Gestionnaire désigné sur les deux chantiers : transfert accepté.
  await db.doc(`chantier_members/mgr-${w.companyId}_${w.b}`).set({ userUid: `mgr-${w.companyId}`, projectCode: w.b, chantierRole: "member", terrainRole: "compagnon", canManageEquipment: true, status: "approved" });
  await transferEquipment(db, w.manager, { equipmentId: w.tool, targetProjectCode: w.b });
  assert.equal((await db.doc(`equipment/${w.tool}`).get()).data().projectCode, w.b);
  // Chantier archivé : refusé.
  await db.doc(`chantiers/${w.a}`).update({ status: "archived" });
  await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.a }), "project-archived");
});

test("entreprise à la création (déclencheur) et migration : simulation sans écriture, application idempotente", { skip }, async () => {
  const w = await seedWorld();
  const fresh = `fresh-${w.companyId}`;
  await db.doc(`equipment/${fresh}`).set({ projectCode: w.a, id: "F-1", name: "Neuf" });
  assert.deepEqual(await syncEquipmentCompany(db, fresh), { action: "company-set", companyId: w.companyId });
  assert.equal((await syncEquipmentCompany(db, fresh)).action, "none");

  // Ancien outil sans entreprise, outil d'un chantier sans entreprise (reste lisible tel quel).
  await db.doc(`chantiers/${w.a}-SOLO`).set({ code: `${w.a}-SOLO`, status: "active", billingPlan: "pro", createdByUid: "x" });
  await db.doc(`equipment/legacy-${w.companyId}`).set({ projectCode: w.b, id: "L-1", assignedTo: "Dépôt Central", notes: [{ id: "old" }] });
  await db.doc(`equipment/solo-${w.companyId}`).set({ projectCode: `${w.a}-SOLO`, id: "S-1" });

  const dry = await migrateEquipmentCompany(db, { chantier: w.b });
  assert.equal(dry.mode, "dry-run");
  assert.equal(dry.eligible, 1);
  assert.equal(dry.updated, 0);
  assert.equal((await db.doc(`equipment/legacy-${w.companyId}`).get()).data().companyId, undefined, "simulation : rien n'est écrit");

  const applied = await migrateEquipmentCompany(db, { chantier: w.b, apply: true });
  assert.equal(applied.updated, 1);
  const legacy = (await db.doc(`equipment/legacy-${w.companyId}`).get()).data();
  assert.equal(legacy.companyId, w.companyId);
  assert.equal(legacy.projectCode, w.b);
  assert.deepEqual(legacy.notes, [{ id: "old" }]);
  assert.equal((await migrateEquipmentCompany(db, { chantier: w.b, apply: true })).updated, 0, "relancer ne change rien");

  const solo = await migrateEquipmentCompany(db, { chantier: `${w.a}-SOLO`, apply: true });
  assert.deepEqual(solo.withoutCompany, [{ id: `solo-${w.companyId}`, projectCode: `${w.a}-SOLO` }]);
});

// Emprunteur validé sur B, compagnon de B sans rôle de pilotage.
async function withBorrower(w) {
  const borrower = `bor-${w.companyId}`;
  await db.doc(`users/${borrower}`).set({ status: "approved", firstName: "Test", name: borrower });
  await db.doc(`chantier_members/${borrower}_${w.b}`).set({ userUid: borrower, projectCode: w.b, chantierRole: "member", terrainRole: "compagnon", status: "approved" });
  return borrower;
}

const NOW = () => new Date("2026-12-20T09:00:00.000Z");

test("prêt : propriété et affectation inchangées, transfert refusé pendant le prêt, retour confirmé", { skip }, async () => {
  const w = await seedWorld();
  const borrower = await withBorrower(w);
  const lent = await lendEquipment(db, w.manager, { equipmentId: w.tool, targetProjectCode: w.b.toLowerCase(), toUid: borrower, dueAt: "2026-12-31" }, { now: NOW });
  assert.deepEqual(lent, { equipmentId: w.tool, from: w.a, to: w.b, toUid: borrower, dueAt: "2026-12-31", companyId: w.companyId });
  let tool = (await db.doc(`equipment/${w.tool}`).get()).data();
  assert.equal(tool.projectCode, w.a, "l'outil reste à son chantier d'origine");
  assert.equal(tool.teamId, "t1");
  assert.equal(tool.assignedUid, `lead-${w.companyId}`);
  assert.equal(tool.companyId, w.companyId);
  assert.deepEqual(tool.loan, {
    active: true, fromProjectCode: w.a, fromUid: `lead-${w.companyId}`, toUid: borrower, toTeamId: null, toProjectCode: w.b, dueAt: "2026-12-31",
    loanedBy: `mgr-${w.companyId}`, loanedAt: "2026-12-20T09:00:00.000Z", returnedAt: null, returnedBy: null,
  });
  assert.deepEqual(tool.notes.map(note => note.type), ["assigned", "loan"]);

  await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b }), "loan-active");
  await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, toDepot: true }), "loan-active");
  await rejectsWith(lendEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b }), "loan-active");

  // Retour : ni le chef d'équipe, ni l'emprunteur seul, ni une autre entreprise.
  await rejectsWith(returnEquipment(db, w.lead, { equipmentId: w.tool }), "not-tool-manager");
  await rejectsWith(returnEquipment(db, { uid: borrower, token: {} }, { equipmentId: w.tool }), "not-tool-manager");
  await rejectsWith(returnEquipment(db, w.outsider, { equipmentId: w.tool }), "not-tool-manager");
  // Gestionnaire du chantier emprunteur (B) : retour accepté.
  await db.doc(`chantier_members/bmgr-${w.companyId}_${w.b}`).set({ userUid: `bmgr-${w.companyId}`, projectCode: w.b, chantierRole: "member", terrainRole: "compagnon", canManageEquipment: true, status: "approved" });
  await db.doc(`users/bmgr-${w.companyId}`).set({ status: "approved", firstName: "Test", name: "bmgr" });
  assert.deepEqual(await returnEquipment(db, { uid: `bmgr-${w.companyId}`, token: {} }, { equipmentId: w.tool }, { now: NOW }), { equipmentId: w.tool, from: w.b, to: w.a });
  tool = (await db.doc(`equipment/${w.tool}`).get()).data();
  assert.equal(tool.loan.active, false);
  assert.equal(tool.loan.returnedBy, `bmgr-${w.companyId}`);
  assert.equal(tool.loan.toUid, borrower, "le dernier prêt reste lisible sur la fiche");
  assert.equal(tool.assignedUid, `lead-${w.companyId}`);
  assert.deepEqual(tool.notes.map(note => note.type), ["assigned", "loan", "loanReturn"]);
  await rejectsWith(returnEquipment(db, w.admin, { equipmentId: w.tool }), "no-active-loan");

  // Après le retour : transfert de nouveau possible ; prêt sans emprunteur nommé ni échéance.
  await lendEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b }, { now: NOW });
  tool = (await db.doc(`equipment/${w.tool}`).get()).data();
  assert.equal(tool.loan.toUid, null);
  assert.equal(tool.loan.dueAt, null);
  await returnEquipment(db, w.manager, { equipmentId: w.tool });
  await transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b });
  assert.equal((await db.doc(`equipment/${w.tool}`).get()).data().projectCode, w.b);
});

test("prêt : droits, isolation entre entreprises et contrôles", { skip }, async () => {
  const w = await seedWorld();
  const borrower = await withBorrower(w);
  const lend = (who, data) => lendEquipment(db, who, { equipmentId: w.tool, targetProjectCode: w.b, ...data }, { now: NOW });
  await rejectsWith(lend(w.lead), "not-tool-manager");
  await rejectsWith(lend(w.outsider), "not-tool-manager");
  await rejectsWith(lend(w.admin, { targetProjectCode: w.other }), "other-company");
  await rejectsWith(lend(w.admin, { targetProjectCode: w.a }), "same-location");
  await rejectsWith(lend(w.admin, { targetProjectCode: "CHT-INCONNU" }), "project-not-found");
  await rejectsWith(lend(w.admin, { dueAt: "2026-12-19" }), "invalid-loan");
  await rejectsWith(lend(w.admin, { dueAt: "2028-01-01" }), "invalid-loan");
  await rejectsWith(lend(w.admin, { dueAt: "31/12/2026" }), "invalid-loan");
  // L'emprunteur doit être validé sur le chantier emprunteur.
  await rejectsWith(lend(w.admin, { toUid: `lead-${w.companyId}` }), "borrower-not-member");
  await db.doc(`chantier_members/${borrower}_${w.b}`).update({ status: "pending" });
  await rejectsWith(lend(w.admin, { toUid: borrower }), "borrower-not-member");
  await db.doc(`chantiers/${w.b}`).update({ status: "archived" });
  await rejectsWith(lend(w.admin), "project-archived");
  assert.equal((await db.doc(`equipment/${w.tool}`).get()).data().loan, undefined, "aucun refus n'écrit de prêt");

  // Dépôt de l'entreprise : on transfère, on ne prête pas.
  await db.doc(`chantiers/${w.b}`).update({ status: "active" });
  await transferEquipment(db, w.admin, { equipmentId: w.tool, toDepot: true });
  await rejectsWith(lend(w.admin), "at-depot");

  // Chantier sans entreprise : pas de prêt possible.
  const solo = `${w.a}-SOLO`;
  await db.doc(`chantiers/${solo}`).set({ code: solo, status: "active", billingPlan: "pro", createdByUid: `adm-${w.companyId}` });
  await db.doc(`chantier_members/adm-${w.companyId}_${solo}`).set({ userUid: `adm-${w.companyId}`, projectCode: solo, chantierRole: "admin", status: "approved" });
  await db.doc(`equipment/solo-${w.companyId}`).set({ projectCode: solo, id: "S-1" });
  await rejectsWith(lendEquipment(db, w.admin, { equipmentId: `solo-${w.companyId}`, targetProjectCode: w.b }), "no-company");
});

test("formule : transfert et prêt refusés depuis ou vers un chantier Essentiel ; un outil prêté peut toujours rentrer", { skip }, async () => {
  const w = await seedWorld();
  const setPlan = (project, billingPlan) => db.doc(`chantiers/${project}`).update({ billingPlan });
  for (const closed of [w.a, w.b]) {
    await setPlan(closed, "essentiel");
    await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b }), "feature-requires-paid-plan");
    await rejectsWith(lendEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b }), "feature-requires-paid-plan");
    await setPlan(closed, "equipe");
  }
  await lendEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: w.b });
  await setPlan(w.a, "essentiel");
  await setPlan(w.b, "essentiel");
  await returnEquipment(db, w.admin, { equipmentId: w.tool });
  await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, toDepot: true }), "feature-requires-paid-plan");
});

test("P0-01 : un chantier au code réservé « DEPOT-… » ne donne aucun droit sur le dépôt d'une entreprise", { skip }, async () => {
  const w = await seedWorld();
  const reserved = `DEPOT-${w.companyId}`.toUpperCase();
  const pirate = as(`pirate-${w.companyId}`);
  await db.doc(`users/${pirate.uid}`).set({ status: "approved", firstName: "P", name: "P" });
  await db.doc(`chantiers/${reserved}`).set({ code: reserved, status: "active", billingPlan: "equipe", companyId: w.companyId, createdByUid: pirate.uid });
  await db.doc(`chantier_members/${pirate.uid}_${reserved}`).set({ userUid: pirate.uid, projectCode: reserved, chantierRole: "admin", status: "approved" });
  // Outil au dépôt, avec ou sans locationType (ancienne fiche) : jamais géré comme un outil de chantier.
  for (const locationType of ["depot", null]) {
    const id = `depot-${locationType}-${w.companyId}`;
    await db.doc(`equipment/${id}`).set({ projectCode: reserved, companyId: w.companyId, id: "D-9", name: "Meuleuse", ...(locationType ? { locationType } : {}) });
    await rejectsWith(transferEquipment(db, pirate, { equipmentId: id, targetProjectCode: w.a }), "not-tool-manager");
    await rejectsWith(lendEquipment(db, pirate, { equipmentId: id, targetProjectCode: w.a }), "at-depot");
  }
  // Et il n'est jamais une destination : le dépôt passe par toDepot.
  await rejectsWith(transferEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: reserved }), "invalid-transfer");
  await rejectsWith(lendEquipment(db, w.admin, { equipmentId: w.tool, targetProjectCode: reserved }), "invalid-loan");
  // L'administrateur de l'entreprise sort toujours l'outil de son dépôt.
  await transferEquipment(db, w.admin, { equipmentId: `depot-null-${w.companyId}`, targetProjectCode: w.a });
  assert.equal((await db.doc(`equipment/depot-null-${w.companyId}`).get()).data().projectCode, w.a);
});
