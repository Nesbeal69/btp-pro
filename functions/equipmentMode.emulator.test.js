// Mode de gestion de l'outillage contre l'émulateur Firestore (Admin SDK, transactions réelles) :
// onboarding réservé à l'administrateur d'entreprise, rattrapage « project » des entreprises déjà équipées,
// anciens chantiers sans entreprise, isolation entre entreprises, changement de mode confirmé.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getEquipmentSetup, setEquipmentMode } = require("./equipmentMode");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;
let counter = 0;
const code = () => `CHT-M${run}${(counter += 1)}`;
const as = uid => ({ uid, token: {} });

async function rejectsWith(promise, reason) {
  await assert.rejects(promise, error => {
    assert.equal(error.details?.reason, reason, `expected ${reason}, got ${error.details?.reason} (${error.message})`);
    return true;
  });
}

const member = (uid, projectCode, extra = {}) => db.doc(`chantier_members/${uid}_${projectCode}`)
  .set({ userUid: uid, projectCode, chantierRole: "member", terrainRole: "compagnon", status: "approved", ...extra });

// Entreprise X (chantier A) et entreprise Y (chantier B), sans outil au départ.
async function seedWorld() {
  const n = (counter += 1);
  const x = `co-m-${run}-${n}x`;
  const y = `co-m-${run}-${n}y`;
  const [a, b] = [code(), code()];
  const ids = { admX: `admx-${n}-${run}`, admY: `admy-${n}-${run}`, mgr: `mgr-${n}-${run}`, cond: `cond-${n}-${run}`, comp: `comp-${n}-${run}`, lead: `lead-${n}-${run}` };
  const users = {
    [ids.admX]: { companyId: x, companyRole: "company_admin" },
    [ids.admY]: { companyId: y, companyRole: "company_admin" },
    [ids.mgr]: {},
    [ids.cond]: { companyId: x, companyRole: "conducteur_travaux" },
    [ids.comp]: {},
    [ids.lead]: {},
  };
  for (const [uid, extra] of Object.entries(users)) {
    await db.doc(`users/${uid}`).set({ status: "approved", firstName: "Test", name: uid, ...extra });
  }
  await db.doc(`companies/${x}`).set({ ownerUid: ids.admX, scope: "company" });
  await db.doc(`companies/${y}`).set({ ownerUid: ids.admY, scope: "company" });
  await db.doc(`chantiers/${a}`).set({ code: a, status: "active", billingPlan: "pro", mode: "company", companyId: x, createdByUid: ids.admX, conductorIds: [ids.cond] });
  await db.doc(`chantiers/${b}`).set({ code: b, status: "active", billingPlan: "pro", mode: "company", companyId: y, createdByUid: ids.admY });
  await member(ids.admX, a, { chantierRole: "admin" });
  await member(ids.admY, b, { chantierRole: "admin" });
  await member(ids.mgr, a, { canManageEquipment: true });
  await member(ids.cond, a, { chantierRole: "conducteur_travaux" });
  await member(ids.comp, a);
  await member(ids.lead, a, { terrainRole: "chef_equipe", teamId: "t1" });
  return { x, y, a, b, ids, as: Object.fromEntries(Object.entries(ids).map(([key, uid]) => [key, as(uid)])) };
}

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `equipment-mode-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("onboarding : proposé au seul administrateur d'entreprise, jamais au compagnon ni au chef d'équipe", { skip }, async () => {
  const w = await seedWorld();
  const admin = await getEquipmentSetup(db, w.as.admX, { projectCode: w.a });
  assert.deepEqual(admin, {
    projectCode: w.a, companyId: w.x, canSteer: true, canChooseMode: true, canManageCompany: true, heldCompanyIds: [],
    mode: null, effectiveMode: "project", source: "pending", needsOnboarding: true,
  });
  // Pilotage du chantier sans décision d'entreprise : mode par chantier en attendant, pas d'onboarding.
  for (const role of ["mgr", "cond"]) {
    const setup = await getEquipmentSetup(db, w.as[role], { projectCode: w.a });
    assert.equal(setup.needsOnboarding, false, role);
    assert.equal(setup.canSteer, true, role);
    assert.equal(setup.canChooseMode, false, role);
    assert.equal(setup.effectiveMode, "project", role);
  }
  for (const role of ["comp", "lead"]) {
    const setup = await getEquipmentSetup(db, w.as[role], { projectCode: w.a });
    assert.equal(setup.needsOnboarding, false, role);
    assert.equal(setup.canSteer, false, role);
  }
  // Rien n'est écrit tant que personne n'a choisi.
  assert.equal((await db.doc(`companies/${w.x}`).get()).data().equipmentMode, undefined);
});

test("isolation : un administrateur ou un compte hors chantier ne lit pas le mode d'une autre entreprise", { skip }, async () => {
  const w = await seedWorld();
  await rejectsWith(getEquipmentSetup(db, w.as.admY, { projectCode: w.a }), "not-member");
  await rejectsWith(getEquipmentSetup(db, w.as.comp, { projectCode: w.b }), "not-member");
  await rejectsWith(getEquipmentSetup(db, as(`ghost-${run}`), { projectCode: w.a }), "not-member");
  await rejectsWith(getEquipmentSetup(db, w.as.admX, { projectCode: "x" }), "invalid-project");
  await rejectsWith(getEquipmentSetup(db, null, { projectCode: w.a }), "unauthenticated");
  // Le compte en attente de validation n'a pas accès.
  await db.doc(`users/${w.ids.comp}`).update({ status: "pending" });
  await rejectsWith(getEquipmentSetup(db, w.as.comp, { projectCode: w.a }), "not-member");
});

test("ancien chantier sans entreprise : mode « project », sans onboarding ni écriture", { skip }, async () => {
  const w = await seedWorld();
  const solo = code();
  await db.doc(`chantiers/${solo}`).set({ code: solo, status: "active", billingPlan: "pro", createdByUid: w.ids.mgr });
  await member(w.ids.mgr, solo, { chantierRole: "admin" });
  await member(w.ids.comp, solo);
  const owner = await getEquipmentSetup(db, w.as.mgr, { projectCode: solo });
  assert.deepEqual(owner, {
    projectCode: solo, companyId: null, canSteer: true, canChooseMode: false, canManageCompany: false, heldCompanyIds: [],
    mode: "project", effectiveMode: "project", source: "legacy", needsOnboarding: false,
  });
  assert.equal((await getEquipmentSetup(db, w.as.comp, { projectCode: solo })).canSteer, false);
});

test("entreprise déjà équipée : passage automatique en « project » (ancien outil sans companyId), idempotent", { skip }, async () => {
  const w = await seedWorld();
  await db.doc(`equipment/old-${w.x}`).set({ projectCode: w.a, id: "OLD-1", name: "Perforateur" });
  const first = await getEquipmentSetup(db, w.as.comp, { projectCode: w.a });
  assert.equal(first.mode, "project");
  assert.equal(first.source, "auto");
  assert.equal(first.needsOnboarding, false);
  const company = (await db.doc(`companies/${w.x}`).get()).data();
  assert.equal(company.equipmentMode, "project");
  assert.equal(company.equipmentModeSource, "existing-equipment");
  assert.ok(company.equipmentOnboardingCompletedAt);
  const again = await getEquipmentSetup(db, w.as.admX, { projectCode: w.a });
  assert.equal(again.source, "company");
  assert.equal(again.needsOnboarding, false);
  // L'autre entreprise n'est pas concernée.
  assert.equal((await getEquipmentSetup(db, w.as.admY, { projectCode: w.b })).needsOnboarding, true);
  assert.equal((await db.doc(`companies/${w.y}`).get()).data().equipmentMode, undefined);
});

test("outil déjà rattaché (companyId) au dépôt : l'entreprise saute aussi l'onboarding", { skip }, async () => {
  const w = await seedWorld();
  await db.doc(`equipment/depot-${w.x}`).set({ projectCode: `DEPOT-${w.x}`, locationType: "depot", companyId: w.x, id: "D-1" });
  const setup = await getEquipmentSetup(db, w.as.admX, { projectCode: w.a });
  assert.equal(setup.source, "auto");
  assert.equal(setup.mode, "project");
});

test("choix du mode : administrateur d'entreprise seulement, premier choix direct, changement confirmé", { skip }, async () => {
  const w = await seedWorld();
  await rejectsWith(setEquipmentMode(db, w.as.mgr, { mode: "assignee" }), "not-company-admin");
  await rejectsWith(setEquipmentMode(db, w.as.cond, { mode: "assignee" }), "not-company-admin");
  await rejectsWith(setEquipmentMode(db, w.as.comp, { mode: "assignee" }), "not-company-admin");
  await rejectsWith(setEquipmentMode(db, w.as.admY, { mode: "assignee", companyId: w.x }), "not-company-admin");
  await rejectsWith(setEquipmentMode(db, w.as.admX, { mode: "partout" }), "invalid-mode");

  const chosen = await setEquipmentMode(db, w.as.admX, { mode: "assignee" });
  assert.deepEqual(chosen, { companyId: w.x, mode: "assignee", previousMode: null, changed: true, activeLoans: 0, assignedTools: 0 });
  let company = (await db.doc(`companies/${w.x}`).get()).data();
  assert.equal(company.equipmentMode, "assignee");
  assert.equal(company.equipmentModeSource, "admin");
  assert.equal(company.equipmentModeChangedBy, w.ids.admX);
  const completedAt = company.equipmentOnboardingCompletedAt;
  assert.ok(completedAt);
  // Le choix n'est jamais écrasé par le rattrapage automatique, même si des outils apparaissent ensuite.
  await db.doc(`equipment/new-${w.x}`).set({ projectCode: w.a, companyId: w.x, id: "N-1" });
  const setup = await getEquipmentSetup(db, w.as.comp, { projectCode: w.a });
  assert.equal(setup.mode, "assignee");
  assert.equal(setup.source, "company");
  // L'autre entreprise garde sa propre décision (aucune).
  assert.equal((await db.doc(`companies/${w.y}`).get()).data().equipmentMode, undefined);

  // Changement ultérieur : confirmation obligatoire, prêts en cours signalés.
  await db.doc(`equipment/loan-${w.x}`).set({ projectCode: w.a, companyId: w.x, id: "P-1", loan: { active: true, toUid: w.ids.comp } });
  await db.doc(`equipment/loan-${w.y}`).set({ projectCode: w.b, companyId: w.y, id: "P-2", loan: { active: true } });
  // Outils confiés : assignedUid ou ancien assignedUserId ; champ absent ou nul = non confié.
  await db.doc(`equipment/held-${w.x}`).set({ projectCode: w.a, companyId: w.x, id: "H-1", assignedUid: w.ids.comp });
  await db.doc(`equipment/legacy-${w.x}`).set({ projectCode: w.a, companyId: w.x, id: "H-2", assignedUserId: w.ids.lead });
  await db.doc(`equipment/free-${w.x}`).set({ projectCode: w.a, companyId: w.x, id: "H-3", assignedUid: null });
  await db.doc(`equipment/held-${w.y}`).set({ projectCode: w.b, companyId: w.y, id: "H-4", assignedUid: w.ids.admY });
  await assert.rejects(setEquipmentMode(db, w.as.admX, { mode: "project" }), error => {
    assert.equal(error.details?.reason, "confirm-required");
    assert.equal(error.details?.activeLoans, 1, "seuls les prêts de l'entreprise sont comptés");
    assert.equal(error.details?.assignedTools, 2, "seuls les outils confiés de l'entreprise sont comptés");
    assert.equal(error.details?.previousMode, "assignee");
    return true;
  });
  assert.equal((await db.doc(`companies/${w.x}`).get()).data().equipmentMode, "assignee");
  const changed = await setEquipmentMode(db, w.as.admX, { mode: "project", confirm: true, companyId: w.x });
  assert.equal(changed.changed, true);
  assert.equal(changed.previousMode, "assignee");
  company = (await db.doc(`companies/${w.x}`).get()).data();
  assert.equal(company.equipmentMode, "project");
  assert.equal(company.equipmentOnboardingCompletedAt, completedAt, "date d'onboarding d'origine conservée");
  // Même mode : rien ne change.
  assert.equal((await setEquipmentMode(db, w.as.admX, { mode: "project" })).changed, false);
});

test("formule : réglage et choix du mode refusés en Essentiel, ouverts dès Équipe", { skip }, async () => {
  const w = await seedWorld();
  const setPlan = billingPlan => db.doc(`chantiers/${w.a}`).update({ billingPlan });
  await setPlan("essentiel");
  await rejectsWith(getEquipmentSetup(db, w.as.admX, { projectCode: w.a }), "feature-requires-paid-plan");
  await rejectsWith(setEquipmentMode(db, w.as.admX, { mode: "assignee" }), "feature-requires-paid-plan");
  await setPlan("equipe");
  assert.equal((await getEquipmentSetup(db, w.as.admX, { projectCode: w.a })).needsOnboarding, true);
  assert.equal((await setEquipmentMode(db, w.as.admX, { mode: "assignee" })).mode, "assignee");
  await db.doc(`companies/${w.x}`).update({ plan: "equipe", subscriptionStatus: "canceled" });
  await rejectsWith(setEquipmentMode(db, w.as.admX, { mode: "project", confirm: true }), "feature-requires-paid-plan");
});
