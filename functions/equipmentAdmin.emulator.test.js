// Outillage de l'entreprise contre l'émulateur Firestore (Admin SDK, transactions réelles) :
// transferts chantier ↔ chantier ↔ dépôt, périmètres, entreprise à la création, migration (simulation puis application).
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { syncEquipmentCompany, transferEquipment } = require("./equipmentAdmin");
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
    await db.doc(`chantiers/${project}`).set({ code: project, status: "active", mode: "company", companyId, createdByUid: `adm-${companyId}` });
    await db.doc(`chantier_members/adm-${companyId}_${project}`).set({ userUid: `adm-${companyId}`, projectCode: project, chantierRole: "admin", status: "approved" });
  }
  await db.doc(`chantiers/${other}`).set({ code: other, status: "active", mode: "company", companyId: "co-autre" });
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
  assert.deepEqual(result, { equipmentId: w.tool, from: w.a, to: w.b, companyId: w.companyId });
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
  await db.doc(`chantiers/${w.a}-SOLO`).set({ code: `${w.a}-SOLO`, status: "active", createdByUid: "x" });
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
