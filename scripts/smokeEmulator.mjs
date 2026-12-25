// Parcours complet du sas d'entrée par code contre les émulateurs, avec le SDK navigateur (même chemin que
// l'application : règles Firestore, Cloud Functions locales, déclencheur). Aucun appel à la production.
// Prérequis : npm run emulators, puis npm run emulators:seed. Lancement : node scripts/smokeEmulator.mjs
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, query, setDoc, terminate, updateDoc, where,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

const PROJECT_ID = 'demo-btp-pro-local';
const A = 'CHT-DEMOA1';
const B = 'CHT-DEMOB2';
const D = 'CHT-DEMOD4';
const PASSWORD = 'Demo-1234!';
const app = initializeApp({ apiKey: 'demo-api-key', projectId: PROJECT_ID, appId: '1:0:web:0' }, `smoke-${Date.now()}`);
const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app, 'europe-west9');
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 8080);
connectFunctionsEmulator(functions, '127.0.0.1', 5001);

const call = (name, data) => httpsCallable(functions, name)(data).then(result => result.data);
const as = async email => { await signOut(auth); await signInWithEmailAndPassword(auth, email, PASSWORD); };
const denied = async promise => assert.rejects(promise, error => /permission/i.test(error.code || error.message));
const reason = expected => error => error.details?.reason === expected;
const steps = [];
const step = async (label, fn) => { await fn(); steps.push(label); console.log(`✔ ${label}`); };

async function waitFor(check, label) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Délai dépassé : ${label}`);
}

const ext = 'demo-ext1';
const membershipA = `${ext}_${A}`;
const membershipB = `${ext}_${B}`;
// Requête « diffusions du chantier » envoyée par l'application pour un compagnon.
const broadcastPlans = code => query(collection(db, 'plans'), where('projectCode', '==', code), where('scopeType', '==', 'project'),
  where('isGlobalAdminBroadcast', '==', true), where('teamId', '==', null), where('targetUserId', 'in', ['all']));
const staffEntry = async () => (await getDoc(doc(db, 'companies', 'co-demo'))).data()?.staff?.[ext];

try {
  await step('code chantier : un compte validé demande l\'accès → demande en attente (règles)', async () => {
    await as('externe1@demo.test');
    await setDoc(doc(db, 'chantier_members', membershipA), {
      userUid: ext, userIdNum: '', userName: 'Externe Un', firstName: 'Externe', name: 'Un', projectCode: A,
      chantierRole: 'member', specialty: 'intervenant', status: 'pending', requestedAt: new Date().toISOString(), requestedBy: ext,
    }, { merge: true });
    assert.equal((await getDoc(doc(db, 'chantier_members', membershipA))).data().status, 'pending');
  });

  await step('en attente : aucune donnée du chantier lisible (planning, réclamations, matériel, membres)', async () => {
    for (const name of ['plans', 'reclamations', 'requests', 'equipment', 'pointages']) {
      await denied(getDocs(query(collection(db, name), where('projectCode', '==', A))));
    }
    await denied(getDoc(doc(db, 'companies', 'co-demo')));
  });

  await step('en attente : impossible de s\'auto-valider ou de se déclarer intérimaire approuvé', async () => {
    await denied(updateDoc(doc(db, 'chantier_members', membershipA), { status: 'approved' }));
    await assert.rejects(call('approveMember', { membershipId: membershipA }), reason('not-project-admin'));
    await assert.rejects(call('setChantierEntryPolicy', { projectCode: A, autoInterim: true }), reason('not-project-admin'));
  });

  await step('déclencheur : demande d\'accès « pending » dans le vivier de l\'entreprise', async () => {
    await as('admin@demo.test');
    await waitFor(async () => (await staffEntry())?.status === 'pending', 'vivier pending');
    assert.equal((await staffEntry()).originProjectCode, A);
  });

  await step('Essentiel : mission sans date de fin refusée ; avec date → validée sans place', async () => {
    await assert.rejects(call('approveMember', { membershipId: membershipA, type: 'interim' }), reason('invalid-assignment'));
    const endAt = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
    const result = await call('approveMember', { membershipId: membershipA, type: 'external', endAt });
    assert.equal(result.type, 'external');
    assert.equal(result.members, 4, '4 salariés : la mission ne prend pas de place');
    await waitFor(async () => (await staffEntry()) === undefined, 'vivier nettoyé');
  });

  await step('mission : accès à son chantier seulement (A oui, B non)', async () => {
    await as('externe1@demo.test');
    await getDocs(broadcastPlans(A)).catch(error => { throw new Error(`lecture du planning A refusée : ${error.code}`); });
    await denied(getDocs(broadcastPlans(B)));
    await as('admin@demo.test');
  });

  await step('Essentiel : plafond de 3 missions en cours atteint (2 intérimaires + 1 externe)', async () => {
    const snapshot = await getDocs(query(collection(db, 'chantier_members'), where('projectCode', '==', A)));
    const active = snapshot.docs.map(item => item.data())
      .filter(item => item.status === 'approved' && item.assignmentType && item.assignmentType !== 'permanent');
    assert.equal(active.length, 3);
  });

  await step('transfert A → B : A clos (historique gardé), B actif ; accès suivant l\'affectation', async () => {
    await call('assignInterim', { membershipId: membershipA, targetProjectCode: B, mode: 'transfer' });
    const source = (await getDoc(doc(db, 'chantier_members', membershipA))).data();
    assert.equal(source.status, 'revoked');
    assert.equal(source.endReason, 'transfer');
    assert.equal((await getDoc(doc(db, 'chantier_members', membershipB))).data().assignmentType, 'external');
    await as('externe1@demo.test');
    await denied(getDocs(broadcastPlans(A)));
    await getDocs(broadcastPlans(B));
    await as('admin@demo.test');
  });

  await step('clôture de la mission sur B : accès retiré, adhésion conservée', async () => {
    await call('endMission', { membershipId: membershipB });
    const closed = (await getDoc(doc(db, 'chantier_members', membershipB))).data();
    assert.equal(closed.status, 'revoked');
    assert.equal(closed.assignmentStatus, 'ended');
    await as('externe1@demo.test');
    await denied(getDocs(broadcastPlans(B)));
    await as('admin@demo.test');
  });

  await step("nouvelle demande après la fin de mission, puis refus par l'administrateur (règles)", async () => {
    await as('externe1@demo.test');
    await updateDoc(doc(db, 'chantier_members', membershipA), { status: 'pending', requestedAt: new Date().toISOString(), requestedBy: ext });
    await as('admin@demo.test');
    await updateDoc(doc(db, 'chantier_members', membershipA), { status: 'rejected', rejectedAt: new Date().toISOString(), rejectedBy: 'demo-admin' });
    assert.equal((await getDoc(doc(db, 'chantier_members', membershipA))).data().status, 'rejected');
    await assert.rejects(call('approveMember', { membershipId: membershipA }), reason('request-not-pending'));
  });

  await step('refus : un salarié ne passe pas par les actions de mission', async () => {
    await assert.rejects(call('endMission', { membershipId: `demo-sal1_${A}` }), reason('not-a-mission'));
  });

  const tool = id => getDoc(doc(db, 'equipment', id));
  const toolsOf = code => getDocs(query(collection(db, 'equipment'), where('projectCode', '==', code)));

  await step('outillage : compte en attente bloqué (outillage, matériel, réclamations, planning)', async () => {
    await as('attente@demo.test');
    for (const name of ['equipment', 'requests', 'reclamations', 'plans']) {
      await denied(getDocs(query(collection(db, name), where('projectCode', '==', B))));
    }
    await denied(tool('demo-tool-free'));
  });

  await step('outillage : compagnon limité aux outils qui lui sont affectés', async () => {
    await as('compagnon@demo.test');
    assert.equal((await tool('demo-tool-comp')).exists(), true);
    await denied(tool('demo-tool-team1'));
    await denied(tool('demo-tool-team2'));
    await denied(toolsOf(B));
    const mine = await getDocs(query(collection(db, 'equipment'), where('projectCode', '==', B), where('assignedUid', '==', 'demo-comp')));
    assert.deepEqual(mine.docs.map(item => item.id), ['demo-tool-comp']);
  });

  await step("outillage : chef d'équipe → son équipe et les outils libres, jamais l'autre équipe", async () => {
    await as('chef@demo.test');
    for (const id of ['demo-tool-comp', 'demo-tool-team1', 'demo-tool-free']) assert.equal((await tool(id)).exists(), true);
    await denied(tool('demo-tool-team2'));
    await denied(tool('demo-tool-depot'));
  });

  await step('outillage : conducteur multi-chantiers → B et D en entier, pas le dépôt', async () => {
    await as('conducteur@demo.test');
    assert.equal((await toolsOf(B)).size, 4);
    assert.equal((await toolsOf(D)).size, 1);
    await denied(toolsOf(A));
    await denied(tool('demo-tool-depot'));
  });

  await step("outillage : gestionnaire transfère B → D (historique gardé) ; le dépôt reste à l'entreprise", async () => {
    await as('outillage@demo.test');
    await call('transferEquipment', { equipmentId: 'demo-tool-free', targetProjectCode: D });
    const moved = (await tool('demo-tool-free')).data();
    assert.equal(moved.projectCode, D);
    assert.equal(moved.notes.at(-1).type, 'transfer');
    await assert.rejects(call('transferEquipment', { equipmentId: 'demo-tool-free', toDepot: true }), reason('not-tool-manager'));
    await call('transferEquipment', { equipmentId: 'demo-tool-free', targetProjectCode: B });
  });

  await step("outillage : administrateur d'entreprise → dépôt, transfert vers le dépôt, chantier Essentiel fermé", async () => {
    await as('admin@demo.test');
    const depot = await getDocs(query(collection(db, 'equipment'), where('companyId', '==', 'co-demo'), where('locationType', '==', 'depot')));
    assert.deepEqual(depot.docs.map(item => item.id), ['demo-tool-depot']);
    await call('transferEquipment', { equipmentId: 'demo-tool-d', toDepot: true });
    assert.equal((await tool('demo-tool-d')).data().locationType, 'depot');
    await call('transferEquipment', { equipmentId: 'demo-tool-d', targetProjectCode: D });
    // Chantier A en Essentiel : outillage fermé, même à l'administrateur.
    await denied(tool('demo-tool-legacy'));
    await assert.rejects(call('transferEquipment', { equipmentId: 'demo-tool-a', toDepot: true }), reason('feature-requires-paid-plan'));
  });

  await step('outillage : prêt B → D (propriété inchangée, verrou, lecture emprunteur et chantier D), puis retour', async () => {
    await as('outillage@demo.test');
    await call('lendEquipment', { equipmentId: 'demo-tool-free', targetProjectCode: D, toUid: 'demo-cond' });
    const lent = (await tool('demo-tool-free')).data();
    assert.equal(lent.projectCode, B);
    assert.equal(lent.loan.active, true);
    await assert.rejects(call('transferEquipment', { equipmentId: 'demo-tool-free', targetProjectCode: D }), reason('loan-active'));
    await denied(updateDoc(doc(db, 'equipment', 'demo-tool-free'), { assignedTo: 'Quelqu\'un' }));
    const loanedTo = constraints => getDocs(query(collection(db, 'equipment'), ...constraints, where('loan.active', '==', true)));
    await as('conducteur@demo.test');
    assert.deepEqual((await loanedTo([where('loan.toProjectCode', '==', D)])).docs.map(item => item.id), ['demo-tool-free']);
    assert.deepEqual((await loanedTo([where('loan.toUid', '==', 'demo-cond')])).docs.map(item => item.id), ['demo-tool-free']);
    await as('compagnon@demo.test');
    await denied(loanedTo([where('loan.toProjectCode', '==', D)]));
    await assert.rejects(call('returnEquipment', { equipmentId: 'demo-tool-free' }), reason('not-tool-manager'));
    await as('conducteur@demo.test');
    await call('returnEquipment', { equipmentId: 'demo-tool-free' });
    assert.equal((await tool('demo-tool-free')).data().loan.active, false);
    await as('outillage@demo.test');
    assert.deepEqual((await tool('demo-tool-free')).data().notes.slice(-2).map(note => note.type), ['loan', 'loanReturn']);
  });

  await step("mode outillage : entreprise équipée → « project » sans onboarding ; entreprise neuve → choix de l'administrateur", async () => {
    await as('compagnon@demo.test');
    const worker = await call('getEquipmentSetup', { projectCode: B });
    assert.equal(worker.effectiveMode, 'project');
    assert.equal(worker.canSteer, false);
    assert.equal(worker.needsOnboarding, false);
    await assert.rejects(call('getEquipmentSetup', { projectCode: 'CHT-NEUVE5' }), reason('not-member'));
    await as('outillage@demo.test');
    await assert.rejects(call('setEquipmentMode', { mode: 'assignee' }), reason('not-company-admin'));
    await as('admin@demo.test');
    await assert.rejects(call('getEquipmentSetup', { projectCode: A }), reason('feature-requires-paid-plan'));
    const equipped = await call('getEquipmentSetup', { projectCode: B });
    assert.equal(equipped.mode, 'project');
    assert.equal(equipped.needsOnboarding, false);
    await as('neuve@demo.test');
    const fresh = await call('getEquipmentSetup', { projectCode: 'CHT-NEUVE5' });
    assert.equal(fresh.needsOnboarding, true, 'rejouer npm run emulators:seed avant le smoke');
    assert.equal((await call('setEquipmentMode', { mode: 'assignee' })).mode, 'assignee');
    assert.equal((await call('getEquipmentSetup', { projectCode: 'CHT-NEUVE5' })).needsOnboarding, false);
    await assert.rejects(call('setEquipmentMode', { mode: 'project' }), reason('confirm-required'));
  });

  await step("outillage par personne : gestionnaire du parc, chef d'équipe, porteur ; fin de mission puis restitution ; isolation", async () => {
    const F = 'CHT-PERSO6';
    const company = where('companyId', '==', 'co-perso');
    const tools = (...constraints) => getDocs(query(collection(db, 'equipment'), ...constraints));
    const ids = snapshot => snapshot.docs.map(item => item.id).sort();

    await as('porteur@demo.test');
    const setup = await call('getEquipmentSetup', { projectCode: F });
    assert.equal(setup.effectiveMode, 'assignee');
    assert.equal(setup.canManageCompany, false);
    assert.deepEqual(ids(await tools(company, where('assignedUid', '==', 'demo-porteur'))), ['perso-tool-held']);
    await denied(tools(company));

    await as('chefperso@demo.test');
    assert.deepEqual(ids(await tools(company, where('teamProjectCode', '==', F), where('teamId', '==', 'perso-team-1'))), ['perso-tool-held']);
    await denied(tools(company));

    await as('parc@demo.test');
    assert.equal((await call('getEquipmentSetup', { projectCode: F })).canManageCompany, true);
    assert.deepEqual(ids(await tools(company)), ['perso-tool-depot', 'perso-tool-held']);
    const people = (await call('listEquipmentHolders', { companyId: 'co-perso' })).people.map(person => person.uid);
    assert.ok(people.includes('demo-intp') && people.includes('demo-porteur'));
    await call('assignToHolder', { equipmentId: 'perso-tool-depot', toUid: 'demo-intp' });

    // Fin de mission : l'intérimaire garde l'outil visible (à récupérer) jusqu'à la restitution confirmée.
    await as('perso@demo.test');
    await call('endMission', { membershipId: `demo-intp_${F}` });
    await as('interimperso@demo.test');
    await waitFor(async () => (await tools(company, where('assignedUid', '==', 'demo-intp'))).size === 1, 'outil visible après la fin de mission');
    await as('parc@demo.test');
    assert.ok(!(await call('listEquipmentHolders', { companyId: 'co-perso' })).people.some(person => person.uid === 'demo-intp'));
    await call('assignToHolder', { equipmentId: 'perso-tool-depot', toDepot: true });
    await as('interimperso@demo.test');
    await denied(getDoc(doc(db, 'equipment', 'perso-tool-depot')));

    // Isolation : l'administrateur d'une autre entreprise ne lit rien, n'attribue rien.
    await as('admin@demo.test');
    await denied(tools(company));
    await assert.rejects(call('assignToHolder', { equipmentId: 'perso-tool-held', toDepot: true }), reason('not-equipment-manager'));
    await assert.rejects(call('listEquipmentHolders', { companyId: 'co-perso' }), reason('not-equipment-manager'));
  });

  await step("paramètres outillage : affectation verrouillée côté navigateur en mode par personne, gestionnaires du parc, dernier chantier", async () => {
    const F = 'CHT-PERSO6';
    await as('perso@demo.test');
    const setup = await call('getEquipmentSetup', { projectCode: F });
    assert.equal(setup.canChooseMode, true);
    // L'affectation ne passe que par les fonctions serveur ; le reste de la fiche reste modifiable.
    const held = doc(db, 'equipment', 'perso-tool-held');
    await denied(updateDoc(held, { assignedUid: 'demo-intp', assignedTo: 'Intérim' }));
    await denied(updateDoc(held, { teamId: null }));
    await updateDoc(held, { name: 'Perforateur SDS' });
    // Changement de mode : confirmation exigée, outils confiés signalés ; rien n'est changé sans confirmation.
    await assert.rejects(call('setEquipmentMode', { mode: 'project', companyId: 'co-perso' }), error => (
      error.details?.reason === 'confirm-required' && error.details.assignedTools >= 1
    ));
    assert.equal((await call('getEquipmentSetup', { projectCode: F })).mode, 'assignee');
    // Gestionnaires du parc : l'administrateur ajoute puis retire une personne active de l'entreprise.
    assert.deepEqual((await call('setEquipmentManagers', { companyId: 'co-perso', uids: ['demo-parc', 'demo-chefp'] })).uids.sort(), ['demo-chefp', 'demo-parc']);
    assert.deepEqual((await call('setEquipmentManagers', { companyId: 'co-perso', uids: ['demo-parc'] })).uids, ['demo-parc']);
    await as('chefperso@demo.test');
    await assert.rejects(call('setEquipmentManagers', { companyId: 'co-perso', uids: ['demo-chefp'] }));
    // Dernier chantier connu : conservé quand l'outil revient au dépôt.
    await as('parc@demo.test');
    await call('assignToHolder', { equipmentId: 'perso-tool-depot', toUid: 'demo-porteur' });
    await call('assignToHolder', { equipmentId: 'perso-tool-depot', toDepot: true });
    const back = (await getDoc(doc(db, 'equipment', 'perso-tool-depot'))).data();
    assert.equal(back.locationType, 'depot');
    assert.equal(back.lastSeenProjectCode, F);
  });

  console.log(`\n${steps.length} étapes réussies sur l'émulateur (${PROJECT_ID}).`);
} catch (error) {
  console.error('✖', error);
  process.exitCode = 1;
} finally {
  await signOut(auth).catch(() => {});
  await terminate(db).catch(() => {});
  await deleteApp(app).catch(() => {});
}
