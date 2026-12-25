// Mode « assignee » (outillage par personne) contre l'émulateur Firestore (Admin SDK, transactions réelles) :
// attribution à une personne active de l'entreprise, restitution au dépôt, transfert avec keepAssignee,
// gestionnaires du parc, liste des personnes, équipe recopiée sur les outils détenus, isolation entre entreprises.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { transferEquipment, lendEquipment, returnEquipment, syncEquipmentCompany } = require("./equipmentAdmin");
const { assignToHolder, listEquipmentHolders, setEquipmentManagers, syncHolderEquipment } = require("./equipmentAssignee");
const { getEquipmentSetup } = require("./equipmentMode");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = Date.now().toString(36).toUpperCase();
let app;
let db;
let counter = 0;
const as = uid => ({ uid, token: {} });

async function rejectsWith(promise, reason) {
  await assert.rejects(promise, error => {
    assert.equal(error.details?.reason, reason, `expected ${reason}, got ${error.details?.reason} (${error.message})`);
    return true;
  });
}

// Entreprise X (mode « assignee ») : chantiers A et B ; entreprise Y (mode « assignee ») : chantier C.
async function seedWorld({ mode = "assignee" } = {}) {
  const n = (counter += 1);
  const x = `co-h-${run}-${n}x`;
  const y = `co-h-${run}-${n}y`;
  const [a, b, c] = [`CHT-H${run}${n}A`, `CHT-H${run}${n}B`, `CHT-H${run}${n}C`];
  const id = name => `${name}-${n}-${run}`;
  const ids = { admX: id("admx"), admY: id("admy"), mgr: id("mgr"), lead: id("lead"), w1: id("w1"), w2: id("w2"), tmp: id("tmp") };
  const users = {
    [ids.admX]: { companyId: x, companyRole: "company_admin" },
    [ids.admY]: { companyId: y, companyRole: "company_admin" },
    [ids.mgr]: {}, [ids.lead]: {}, [ids.w1]: { activeChantierCode: a }, [ids.w2]: {}, [ids.tmp]: {},
  };
  for (const [uid, extra] of Object.entries(users)) {
    await db.doc(`users/${uid}`).set({ status: "approved", firstName: "Prénom", name: uid, ...extra });
  }
  await db.doc(`companies/${x}`).set({ ownerUid: ids.admX, scope: "company", equipmentMode: mode });
  await db.doc(`companies/${y}`).set({ ownerUid: ids.admY, scope: "company", equipmentMode: "assignee" });
  for (const [code, companyId] of [[a, x], [b, x], [c, y]]) {
    await db.doc(`chantiers/${code}`).set({ code, name: `Chantier ${code}`, status: "active", billingPlan: "pro", mode: "company", companyId });
  }
  const member = (uid, code, extra = {}) => db.doc(`chantier_members/${uid}_${code}`).set({
    userUid: uid, projectCode: code, firstName: "Prénom", name: uid, chantierRole: "member", terrainRole: "compagnon", status: "approved", ...extra,
  });
  await member(ids.admX, a, { chantierRole: "admin" });
  await member(ids.admX, b, { chantierRole: "admin" });
  await member(ids.admY, c, { chantierRole: "admin" });
  await member(ids.mgr, a);
  await member(ids.lead, a, { terrainRole: "chef_equipe", teamId: "t1" });
  await member(ids.w1, a, { teamId: "t1" });
  await member(ids.w2, b, { teamId: "t2" });
  await member(ids.tmp, a, { assignmentType: "interim", assignmentStatus: "active" });
  const depotTool = `depot-${n}-${run}`;
  const siteTool = `site-${n}-${run}`;
  await db.doc(`equipment/${depotTool}`).set({ projectCode: `DEPOT-${x}`, locationType: "depot", companyId: x, id: "D-1", name: "Perforateur", assignedUid: null, teamId: null, notes: [] });
  await db.doc(`equipment/${siteTool}`).set({ projectCode: a, companyId: x, id: "S-1", name: "Laser", assignedUid: null, teamId: null, notes: [] });
  return { x, y, a, b, c, ids, depotTool, siteTool, as: Object.fromEntries(Object.entries(ids).map(([key, uid]) => [key, as(uid)])) };
}

const tool = async id => (await db.doc(`equipment/${id}`).get()).data();

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `equipment-assignee-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("attribution : l'outil suit la personne (chantier, équipe), restitution au dépôt", { skip }, async () => {
  const w = await seedWorld();
  const result = await assignToHolder(db, w.as.admX, { equipmentId: w.depotTool, toUid: w.ids.w1 });
  assert.deepEqual(result, { equipmentId: w.depotTool, companyId: w.x, holderUid: w.ids.w1, projectCode: w.a });
  let held = await tool(w.depotTool);
  assert.equal(held.assignedUid, w.ids.w1);
  assert.equal(held.teamId, "t1");
  assert.equal(held.teamProjectCode, w.a);
  assert.equal(held.projectCode, w.a);
  assert.equal(held.locationType, undefined);
  assert.equal(held.assignedTo, `Prénom ${w.ids.w1}`);
  assert.equal(held.status, "Attribué");
  assert.equal(held.notes.at(-1).type, "assigned");
  await rejectsWith(assignToHolder(db, w.as.admX, { equipmentId: w.depotTool, toUid: w.ids.w1 }), "same-holder");

  // Personne sur plusieurs chantiers : chantier choisi explicitement.
  await db.doc(`chantier_members/${w.ids.w1}_${w.b}`).set({ userUid: w.ids.w1, projectCode: w.b, status: "approved", teamId: "t2" });
  await assignToHolder(db, w.as.admX, { equipmentId: w.depotTool, toUid: w.ids.w1, projectCode: w.b });
  held = await tool(w.depotTool);
  assert.equal(held.projectCode, w.b);
  assert.equal(held.teamId, "t2");
  assert.equal(held.teamProjectCode, w.b);

  // Restitution confirmée : retour au dépôt, la personne et l'équipe sont retirées.
  await assignToHolder(db, w.as.admX, { equipmentId: w.depotTool, toDepot: true });
  held = await tool(w.depotTool);
  assert.equal(held.projectCode, `DEPOT-${w.x}`);
  assert.equal(held.locationType, "depot");
  assert.equal(held.assignedUid, null);
  assert.equal(held.teamProjectCode, undefined);
  assert.equal(held.notes.at(-1).type, "returned");
  await rejectsWith(assignToHolder(db, w.as.admX, { equipmentId: w.depotTool, toDepot: true }), "same-holder");
});

test("attribution : droits, personnes actives de l'entreprise seulement, mode et prêt", { skip }, async () => {
  const w = await seedWorld();
  const assign = (who, data) => assignToHolder(db, who, { equipmentId: w.siteTool, toUid: w.ids.w2, ...data });
  for (const role of ["lead", "w1", "mgr", "admY"]) await rejectsWith(assign(w.as[role]), "not-equipment-manager");
  // Personne d'une autre entreprise, adhésion en attente, compte non validé : refusés.
  await rejectsWith(assign(w.as.admX, { toUid: w.ids.admY }), "holder-not-member");
  await db.doc(`chantier_members/${w.ids.w2}_${w.b}`).update({ status: "pending" });
  await rejectsWith(assign(w.as.admX), "holder-not-member");
  await db.doc(`chantier_members/${w.ids.w2}_${w.b}`).update({ status: "approved" });
  await db.doc(`users/${w.ids.w2}`).update({ status: "pending" });
  await rejectsWith(assign(w.as.admX), "holder-not-member");
  await db.doc(`users/${w.ids.w2}`).update({ status: "approved" });
  // Chantier archivé : la personne n'y est plus active.
  await db.doc(`chantiers/${w.b}`).update({ status: "archived" });
  await rejectsWith(assign(w.as.admX), "holder-not-member");
  await db.doc(`chantiers/${w.b}`).update({ status: "active" });

  // Gestionnaire du parc désigné : accepté ; outil en prêt : refusé.
  await setEquipmentManagers(db, w.as.admX, { uids: [w.ids.mgr] });
  await assign(w.as.mgr);
  assert.equal((await tool(w.siteTool)).assignedUid, w.ids.w2);
  await db.doc(`equipment/${w.siteTool}`).update({ "loan.active": true });
  await rejectsWith(assign(w.as.mgr, { toUid: w.ids.w1 }), "loan-active");

  // Entreprise restée en mode par chantier : pas d'attribution nominative.
  const p = await seedWorld({ mode: "project" });
  await rejectsWith(assignToHolder(db, p.as.admX, { equipmentId: p.siteTool, toUid: p.ids.w1 }), "not-assignee-mode");
});

test("transfert keepAssignee : la personne garde l'outil si elle est membre validé du chantier cible", { skip }, async () => {
  const w = await seedWorld();
  await assignToHolder(db, w.as.admX, { equipmentId: w.siteTool, toUid: w.ids.w1 });
  await db.doc(`chantier_members/${w.ids.w1}_${w.b}`).set({ userUid: w.ids.w1, projectCode: w.b, status: "approved", teamId: "t2" });
  const kept = await transferEquipment(db, w.as.admX, { equipmentId: w.siteTool, targetProjectCode: w.b, keepAssignee: true });
  assert.equal(kept.keptAssignee, true);
  let moved = await tool(w.siteTool);
  assert.equal(moved.projectCode, w.b);
  assert.equal(moved.assignedUid, w.ids.w1);
  assert.equal(moved.teamId, "t2");
  assert.equal(moved.teamProjectCode, w.b);
  assert.equal(moved.status, "Attribué");

  // Retour vers A : la personne n'y est plus membre validé → remise à zéro (repli sûr).
  await db.doc(`chantier_members/${w.ids.w1}_${w.a}`).update({ status: "revoked" });
  const reset = await transferEquipment(db, w.as.admX, { equipmentId: w.siteTool, targetProjectCode: w.a, keepAssignee: true });
  assert.equal(reset.keptAssignee, false);
  moved = await tool(w.siteTool);
  assert.equal(moved.assignedUid, null);
  assert.equal(moved.teamId, null);
  assert.equal(moved.teamProjectCode, undefined);
  assert.equal(moved.assignedTo, "Dépôt Central");

  // Sans keepAssignee : comportement historique (remise à zéro), même si la personne est membre de la cible.
  await db.doc(`chantier_members/${w.ids.w1}_${w.a}`).update({ status: "approved" });
  await assignToHolder(db, w.as.admX, { equipmentId: w.siteTool, toUid: w.ids.w1, projectCode: w.a });
  assert.equal((await transferEquipment(db, w.as.admX, { equipmentId: w.siteTool, targetProjectCode: w.b })).keptAssignee, false);
  assert.equal((await tool(w.siteTool)).assignedUid, null);
});

test("gestionnaires du parc et liste des personnes : administrateur seulement, sans e-mail, isolation", { skip }, async () => {
  const w = await seedWorld();
  await rejectsWith(setEquipmentManagers(db, w.as.mgr, { uids: [w.ids.mgr] }), "not-company-admin");
  await rejectsWith(setEquipmentManagers(db, w.as.admX, { uids: [w.ids.admY] }), "manager-not-member");
  await rejectsWith(setEquipmentManagers(db, w.as.admX, { uids: Array.from({ length: 21 }, (_, i) => `u${i}`) }), "too-many-managers");
  assert.deepEqual(await setEquipmentManagers(db, w.as.admX, { uids: [w.ids.mgr, w.ids.mgr] }), { companyId: w.x, uids: [w.ids.mgr] });
  assert.equal((await db.doc(`companies/${w.y}`).get()).data().equipmentManagerUids, undefined, "l'autre entreprise n'est pas touchée");

  const list = await listEquipmentHolders(db, w.as.mgr, { companyId: w.x });
  assert.deepEqual(list.managerUids, [w.ids.mgr]);
  const uids = list.people.map(person => person.uid);
  for (const uid of [w.ids.admX, w.ids.w1, w.ids.w2, w.ids.lead]) assert.ok(uids.includes(uid), uid);
  assert.ok(!uids.includes(w.ids.admY), "personne d'une autre entreprise exclue");
  assert.deepEqual(list.people.find(person => person.uid === w.ids.w1).chantiers, [{ code: w.a, name: `Chantier ${w.a}`, teamId: "t1" }]);
  assert.ok(!JSON.stringify(list).includes("@"), "aucun e-mail");
  for (const who of [w.as.lead, w.as.w1, w.as.admY]) await rejectsWith(listEquipmentHolders(db, who, { companyId: w.x }), "not-equipment-manager");

  // Le gestionnaire désigné voit le parc de l'entreprise (vue entreprise) sans choisir le mode.
  const setup = await getEquipmentSetup(db, w.as.mgr, { projectCode: w.a });
  assert.equal(setup.canManageCompany, true);
  assert.equal(setup.canChooseMode, false);
});

test("équipe recopiée sur les outils détenus ; fin de mission : l'outil reste visible pour la personne, plus pour le chef", { skip }, async () => {
  const w = await seedWorld();
  await assignToHolder(db, w.as.admX, { equipmentId: w.siteTool, toUid: w.ids.tmp });
  assert.equal((await tool(w.siteTool)).teamId, null);
  assert.deepEqual((await getEquipmentSetup(db, w.as.tmp, { projectCode: w.a })).heldCompanyIds, [w.x]);

  await db.doc(`chantier_members/${w.ids.tmp}_${w.a}`).update({ teamId: "t1" });
  assert.deepEqual(await syncHolderEquipment(db, `${w.ids.tmp}_${w.a}`), { action: "synced", updated: 1 });
  assert.equal((await tool(w.siteTool)).teamId, "t1");
  assert.equal((await syncHolderEquipment(db, `${w.ids.tmp}_${w.a}`)).action, "none", "idempotent");

  // Fin de mission : équipe retirée, la personne garde l'outil (à récupérer) jusqu'à la restitution.
  await db.doc(`chantier_members/${w.ids.tmp}_${w.a}`).update({ status: "revoked", assignmentStatus: "ended" });
  await syncHolderEquipment(db, `${w.ids.tmp}_${w.a}`);
  let held = await tool(w.siteTool);
  assert.equal(held.assignedUid, w.ids.tmp);
  assert.equal(held.teamId, null);
  assert.equal(held.teamProjectCode, undefined);
  const holders = await listEquipmentHolders(db, w.as.admX, { companyId: w.x });
  assert.ok(!holders.people.some(person => person.uid === w.ids.tmp), "plus active : l'outil est « à récupérer »");
  await assignToHolder(db, w.as.admX, { equipmentId: w.siteTool, toDepot: true });
  held = await tool(w.siteTool);
  assert.equal(held.assignedUid, null);

  // Entreprise en mode par chantier : rien n'est recopié.
  const p = await seedWorld({ mode: "project" });
  await db.doc(`equipment/${p.siteTool}`).update({ assignedUid: p.ids.w1, teamProjectCode: p.a, teamId: "t1" });
  await db.doc(`chantier_members/${p.ids.w1}_${p.a}`).update({ teamId: "t9" });
  assert.equal((await syncHolderEquipment(db, `${p.ids.w1}_${p.a}`)).action, "none");
});

test("prêt : l'équipe de l'emprunteur est enregistrée (lecture par son chef d'équipe)", { skip }, async () => {
  const w = await seedWorld();
  await lendEquipment(db, w.as.admX, { equipmentId: w.siteTool, targetProjectCode: w.b, toUid: w.ids.w2 });
  const lent = await tool(w.siteTool);
  assert.equal(lent.loan.toTeamId, "t2");
  await returnEquipment(db, w.as.admX, { equipmentId: w.siteTool });
});

test("lastSeenProjectCode : dernier chantier connu, conservé au dépôt (informatif)", { skip }, async () => {
  const w = await seedWorld();
  await transferEquipment(db, w.as.admX, { equipmentId: w.siteTool, targetProjectCode: w.b });
  assert.equal((await tool(w.siteTool)).lastSeenProjectCode, w.b);
  await transferEquipment(db, w.as.admX, { equipmentId: w.siteTool, toDepot: true });
  let moved = await tool(w.siteTool);
  assert.equal(moved.locationType, "depot");
  assert.equal(moved.lastSeenProjectCode, w.b);
  // Attribution depuis le dépôt : le chantier de la personne devient le dernier chantier connu.
  await assignToHolder(db, w.as.admX, { equipmentId: w.siteTool, toUid: w.ids.w1 });
  moved = await tool(w.siteTool);
  assert.equal(moved.projectCode, w.a);
  assert.equal(moved.lastSeenProjectCode, w.a);
  // Restitution au dépôt : le dernier chantier reste affiché ; un outil jamais sorti n'en a pas.
  await assignToHolder(db, w.as.admX, { equipmentId: w.siteTool, toDepot: true });
  moved = await tool(w.siteTool);
  assert.equal(moved.locationType, "depot");
  assert.equal(moved.lastSeenProjectCode, w.a);
  assert.equal((await tool(w.depotTool)).lastSeenProjectCode, undefined);
});

test("syncEquipmentCompany : en mode assignee, un outil détenu reçoit teamProjectCode ; pas en mode project", { skip }, async () => {
  const w = await seedWorld();
  const held = `held-${run}-${counter}`;
  await db.doc(`equipment/${held}`).set({ projectCode: w.a, id: "H-1", name: "Meuleuse", assignedUid: w.ids.w1, teamId: "t1", notes: [] });
  await syncEquipmentCompany(db, held);
  let synced = await tool(held);
  assert.equal(synced.companyId, w.x);
  assert.equal(synced.teamProjectCode, w.a);

  const p = await seedWorld({ mode: "project" });
  const projectTool = `held-p-${run}-${counter}`;
  await db.doc(`equipment/${projectTool}`).set({ projectCode: p.a, id: "H-2", name: "Scie", assignedUid: p.ids.w1, teamId: "t1", notes: [] });
  await syncEquipmentCompany(db, projectTool);
  synced = await tool(projectTool);
  assert.equal(synced.companyId, p.x);
  assert.equal(synced.teamProjectCode, undefined);
});

test("formule : parc de l'entreprise fermé quand aucun chantier n'a de formule payante", { skip }, async () => {
  const w = await seedWorld();
  const admin = as(w.ids.admX);
  await db.doc(`chantiers/${w.a}`).update({ billingPlan: "essentiel" });
  await listEquipmentHolders(db, admin, { companyId: w.x });
  await db.doc(`chantiers/${w.b}`).update({ billingPlan: "essentiel" });
  await rejectsWith(listEquipmentHolders(db, admin, { companyId: w.x }), "feature-requires-paid-plan");
  await rejectsWith(setEquipmentManagers(db, admin, { uids: [] }), "feature-requires-paid-plan");
  await rejectsWith(assignToHolder(db, admin, { equipmentId: w.depotTool, toUid: w.ids.w1 }), "feature-requires-paid-plan");
});
