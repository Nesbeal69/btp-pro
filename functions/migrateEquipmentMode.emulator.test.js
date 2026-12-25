// Script migrateEquipmentMode contre l'émulateur Firestore : simulation par défaut (aucune écriture),
// application idempotente, entreprises sans outil laissées à l'onboarding, choix existants jamais écrasés,
// cohérence teamId / teamProjectCode des outils détenus en mode « assignee ».
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { migrateEquipmentMode } = require("./migrateEquipmentMode");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;

const company = async id => (await db.doc(`companies/${id}`).get()).data();
const tool = async id => (await db.doc(`equipment/${id}`).get()).data();
const fixedNow = () => new Date("2026-01-15T08:00:00.000Z");

// Entreprises : « equipped » (outils, sans mode), « empty » (ni mode ni outil), « chosen » (mode project déjà choisi),
// « perso » (mode assignee, un outil à l'équipe périmée, un outil cohérent, un détenteur dont l'adhésion est close).
async function seedWorld() {
  const id = name => `co-mig-${run}-${name}`;
  const ids = { equipped: id("equipped"), empty: id("empty"), chosen: id("chosen"), perso: id("perso") };
  const code = `CHT-MIG${run}`;
  for (const companyId of Object.values(ids)) await db.doc(`companies/${companyId}`).set({ scope: "company" });
  await db.doc(`companies/${ids.chosen}`).update({ equipmentMode: "project", equipmentModeSource: "admin" });
  await db.doc(`companies/${ids.perso}`).update({ equipmentMode: "assignee" });
  await db.doc(`chantiers/${code}`).set({ code, status: "active", billingPlan: "pro", mode: "company", companyId: ids.perso });
  await db.doc(`equipment/mig-equipped-${run}`).set({ projectCode: `DEPOT-${ids.equipped}`, locationType: "depot", companyId: ids.equipped, id: "E-1" });
  await db.doc(`chantier_members/w1-${run}_${code}`).set({ userUid: `w1-${run}`, projectCode: code, status: "approved", teamId: "t2" });
  await db.doc(`chantier_members/w2-${run}_${code}`).set({ userUid: `w2-${run}`, projectCode: code, status: "approved", teamId: "t1" });
  await db.doc(`chantier_members/gone-${run}_${code}`).set({ userUid: `gone-${run}`, projectCode: code, status: "revoked", teamId: "t1" });
  const tools = { stale: `mig-stale-${run}`, ok: `mig-ok-${run}`, gone: `mig-gone-${run}`, depot: `mig-depot-${run}` };
  await db.doc(`equipment/${tools.stale}`).set({ projectCode: code, companyId: ids.perso, id: "P-1", assignedUid: `w1-${run}`, teamId: "t1" });
  await db.doc(`equipment/${tools.ok}`).set({ projectCode: code, companyId: ids.perso, id: "P-2", assignedUid: `w2-${run}`, teamId: "t1", teamProjectCode: code });
  await db.doc(`equipment/${tools.gone}`).set({ projectCode: code, companyId: ids.perso, id: "P-3", assignedUid: `gone-${run}`, teamId: "t1", teamProjectCode: code });
  await db.doc(`equipment/${tools.depot}`).set({ projectCode: `DEPOT-${ids.perso}`, locationType: "depot", companyId: ids.perso, id: "P-4", assignedUid: null });
  return { ids, code, tools };
}

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `migrate-equipment-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("migration du mode d'outillage : simulation sans écriture, puis application idempotente", { skip }, async () => {
  const w = await seedWorld();
  const scoped = async (companyId, options) => migrateEquipmentMode(db, { company: companyId, now: fixedNow, ...options });

  // Simulation (par défaut) : rapport complet, aucune écriture.
  const dryEquipped = await scoped(w.ids.equipped);
  assert.deepEqual(dryEquipped, {
    mode: "dry-run", companies: 1, alreadySet: 0, setProject: [w.ids.equipped], pendingOnboarding: [],
    assigneeToolsChecked: 0, assigneeToolsFixed: 0,
  });
  assert.equal((await company(w.ids.equipped)).equipmentMode, undefined);
  const dryPerso = await scoped(w.ids.perso);
  assert.equal(dryPerso.alreadySet, 1);
  assert.equal(dryPerso.assigneeToolsChecked, 3, "outil au dépôt ignoré");
  assert.equal(dryPerso.assigneeToolsFixed, 2);
  assert.equal((await tool(w.tools.stale)).teamId, "t1");
  assert.equal((await tool(w.tools.stale)).teamProjectCode, undefined);

  // Entreprise inconnue : rien à faire.
  assert.equal((await scoped(`co-mig-${run}-absent`)).companies, 0);

  // Application.
  assert.deepEqual((await scoped(w.ids.empty, { apply: true })).pendingOnboarding, [w.ids.empty]);
  assert.equal((await company(w.ids.empty)).equipmentMode, undefined, "entreprise sans outil : onboarding conservé");
  assert.equal((await scoped(w.ids.chosen, { apply: true })).alreadySet, 1);
  assert.equal((await company(w.ids.chosen)).equipmentModeSource, "admin", "choix existant jamais écrasé");
  const applied = await scoped(w.ids.equipped, { apply: true });
  assert.equal(applied.mode, "applied");
  assert.deepEqual(applied.setProject, [w.ids.equipped]);
  const equipped = await company(w.ids.equipped);
  assert.equal(equipped.equipmentMode, "project");
  assert.equal(equipped.equipmentModeSource, "existing-equipment");
  assert.equal(equipped.equipmentModeChangedBy, "migration");
  assert.equal(equipped.equipmentOnboardingCompletedAt, "2026-01-15T08:00:00.000Z");

  assert.equal((await scoped(w.ids.perso, { apply: true })).assigneeToolsFixed, 2);
  const stale = await tool(w.tools.stale);
  assert.equal(stale.teamId, "t2");
  assert.equal(stale.teamProjectCode, w.code);
  assert.equal(stale.assignedUid, `w1-${run}`);
  const gone = await tool(w.tools.gone);
  assert.equal(gone.assignedUid, `gone-${run}`, "adhésion close : détenteur conservé jusqu'à restitution");
  assert.equal(gone.teamId, null);
  assert.equal(gone.teamProjectCode, undefined);
  assert.deepEqual(await tool(w.tools.ok), {
    projectCode: w.code, companyId: w.ids.perso, id: "P-2", assignedUid: `w2-${run}`, teamId: "t1", teamProjectCode: w.code,
  });

  // Idempotence : une seconde application ne change plus rien.
  for (const companyId of Object.values(w.ids)) {
    const again = await scoped(companyId, { apply: true });
    assert.deepEqual(again.setProject, []);
    assert.equal(again.assigneeToolsFixed, 0);
  }
  assert.equal((await company(w.ids.equipped)).equipmentOnboardingCompletedAt, "2026-01-15T08:00:00.000Z");
});
