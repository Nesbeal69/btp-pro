// Lot 1 Sécurité & Auth : une faille reproduite pendant l'audit, un test permanent (numéros de l'audit).
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';

const code = 'SITE-1';
const today = new Date().toISOString().slice(0, 10);
const allRights = value => ({
  canViewPlanning: value, canViewRequests: value, canViewReclamations: value, canViewWorkers: value,
  canViewTools: value, canViewPointage: value, canAddReclamation: value,
});
let env;
const dbOf = (uid, token) => env.authenticatedContext(uid, token).firestore();
const seed = write => env.withSecurityRulesDisabled(context => write(context.firestore()));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-btp-pro-team-rules-test',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async db => {
    await setDoc(doc(db, 'chantiers', code), { code, name: 'Chantier', createdByUid: 'admin', status: 'active', billingPlan: 'pro' });
    await setDoc(doc(db, 'chantier_teams', 'team-a'), { projectCode: code, name: 'A', status: 'active' });
    for (const [uid, userIdNum, chantierRole] of [['admin', 100, 'admin'], ['worker', 301, 'member'], ['thief', 302, 'member']]) {
      await setDoc(doc(db, 'users', uid), {
        uid, status: 'approved', role: 'Compagnon', userIdNum, firstName: uid, name: uid, projectCode: code, activeChantierCode: code, ...allRights(true),
      });
      await setDoc(doc(db, 'chantier_members', `${uid}_${code}`), {
        userUid: uid, userIdNum, projectCode: code, status: 'approved', chantierRole, terrainRole: 'compagnon', teamId: 'team-a',
      });
    }
    await setDoc(doc(db, 'reclamations', 'rec'), {
      projectCode: code, teamId: 'team-a', targetTeamIds: ['team-a'], scopeType: 'team', status: 'À faire', building: 'A',
      createdByUid: 'admin', passages: [{ date: '2026-12-01', status: 'En cours', details: 'Premier passage', author: 'worker' }],
    });
  });
});

const setMember = (uid, fields) => seed(db => updateDoc(doc(db, 'chantier_members', `${uid}_${code}`), fields));
const setUser = (uid, fields) => seed(db => updateDoc(doc(db, 'users', uid), fields));

const pointage = (overrides = {}) => ({
  userId: 301, userName: 'worker', projectCode: code, date: today, status: 'Présent', hours: 8, absenceReason: '',
  startTime: '08:00', endTime: '17:00', state: 'submitted', isValidated: false, submittedAt: `${today}T08:00:00.000Z`,
  updatedAt: `${today}T08:00:00.000Z`, reviewedByUid: null, reviewedAt: null, rejectReason: null, changeRequest: null,
  userUid: 'worker', teamId: 'team-a', scopeType: 'team', createdByUid: 'worker', ...overrides,
});

test('1 : le numéro d’un collègue n’ouvre pas son pointage, ni en lecture ni en modification', async () => {
  const path = ['pointages', `${code}_301_${today}`];
  await seed(db => setDoc(doc(db, ...path), pointage()));
  await setUser('thief', { userIdNum: 301 });
  await assertFails(getDoc(doc(dbOf('thief'), ...path)));
  await assertFails(updateDoc(doc(dbOf('thief'), ...path), { hours: 1, updatedAt: `${today}T09:00:00.000Z` }));
  await assertSucceeds(getDoc(doc(dbOf('worker'), ...path)));
  await assertSucceeds(updateDoc(doc(dbOf('worker'), ...path), { hours: 7, updatedAt: `${today}T09:00:00.000Z` }));
});

test('2 : le droit de l’adhésion l’emporte sur celui du compte, dans les deux sens', async () => {
  const read = uid => getDoc(doc(dbOf(uid), 'reclamations', 'rec'));
  await assertSucceeds(read('worker')); // adhésion non migrée : repli sur le compte
  await setMember('worker', { canViewReclamations: false });
  await assertFails(read('worker'));
  await setUser('worker', { canViewReclamations: false });
  await setMember('worker', { canViewReclamations: true });
  await assertSucceeds(read('worker'));

  // Personne ne s'accorde un droit : ni sur son compte, ni sur son adhésion.
  await assertFails(updateDoc(doc(dbOf('worker'), 'chantier_members', `worker_${code}`), { canViewWorkers: true }));
  await assertFails(updateDoc(doc(dbOf('worker'), 'users', 'worker'), { canViewReclamations: true }));
});

test('9 : l’historique des passages s’allonge mais ne s’efface pas et ne se réécrit pas', async () => {
  const ref = doc(dbOf('worker'), 'reclamations', 'rec');
  const first = { date: '2026-12-01', status: 'En cours', details: 'Premier passage', author: 'worker' };
  const next = { date: today, status: 'Fait', details: 'Terminé', author: 'worker', authorUid: 'worker' };
  await assertFails(updateDoc(ref, { passages: [] }));
  await assertFails(updateDoc(ref, { passages: deleteField() }));
  await assertFails(updateDoc(ref, { passages: [{ ...first, details: 'Réécrit' }] }));
  await assertFails(updateDoc(ref, { status: 'Fait', passages: [next] }));
  await assertFails(updateDoc(ref, { status: 'Fait', passages: [{ ...next, authorUid: 'admin' }, first] }));
  await assertSucceeds(updateDoc(ref, { status: 'Fait', passages: [next, first] }));
  await assertFails(updateDoc(doc(dbOf('admin'), 'reclamations', 'rec'), { passages: [] }));

  await seed(db => updateDoc(doc(db, 'reclamations', 'rec'), { passages: deleteField() }));
  await assertSucceeds(updateDoc(ref, { status: 'Fait', passages: [next] }));
});

const request = (overrides = {}) => ({
  items: 'Ciment', quantity: 2, urgency: 'Normal', description: '', attachmentName: '', attachmentData: '',
  projectCode: code, teamId: 'team-a', scopeType: 'team', createdByUid: 'worker', requesterUid: 'worker', requester: 'worker',
  requesterId: 301, status: 'En attente', createdAt: `${today}T08:00:00.000Z`, receivedDate: null, ...overrides,
});

test('10 : demande de matériel refusée si quantité, taille ou champ inattendu', async () => {
  const create = (id, overrides) => setDoc(doc(dbOf('worker'), 'requests', id), request(overrides));
  await assertSucceeds(create('ok'));
  await assertFails(create('negative', { quantity: -5 }));
  await assertFails(create('zero', { quantity: 0 }));
  await assertFails(create('text', { quantity: '2' }));
  await assertFails(create('empty', { items: '' }));
  await assertFails(create('huge', { attachmentData: 'x'.repeat(900001) }));
  await assertFails(create('extra', { approvedBy: 'worker' }));
});

test('10 : planning, réclamation, pointage, outil et profil refusent les champs inattendus', async () => {
  const admin = dbOf('admin');
  const plan = {
    projectCode: code, teamId: null, scopeType: 'user', isGlobalAdminBroadcast: false, createdByUid: 'admin', date: today,
    tasksList: [], targetUserId: 301, targetUserIds: [301], targetName: 'worker',
  };
  await assertSucceeds(setDoc(doc(admin, 'plans', 'p1'), plan));
  await assertFails(setDoc(doc(admin, 'plans', 'p2'), { ...plan, tasksList: 'texte' }));
  await assertFails(setDoc(doc(admin, 'plans', 'p3'), { ...plan, injected: true }));

  const claim = {
    projectCode: code, teamId: 'team-a', targetTeamIds: ['team-a'], scopeType: 'team', createdByUid: 'admin', createdBy: 'admin',
    building: 'A', status: 'À faire', passages: [],
  };
  await assertSucceeds(setDoc(doc(admin, 'reclamations', 'r1'), claim));
  await assertFails(setDoc(doc(admin, 'reclamations', 'r2'), { ...claim, building: 'x'.repeat(201) }));
  await assertFails(setDoc(doc(admin, 'reclamations', 'r3'), { ...claim, injected: true }));
  await assertFails(setDoc(doc(admin, 'reclamations', 'r4'), { ...claim, passages: [{ details: 'inventé' }] }));

  const mine = `${code}_301_${today}`;
  await assertFails(setDoc(doc(dbOf('worker'), 'pointages', mine), pointage({ injected: true })));
  await assertSucceeds(setDoc(doc(dbOf('worker'), 'pointages', mine), pointage()));

  const tool = { id: 'T1', name: 'Perceuse', projectCode: code, createdByUid: 'admin', teamId: null, assignedUid: null };
  await assertSucceeds(setDoc(doc(admin, 'equipment', 't1'), tool));
  await assertFails(setDoc(doc(admin, 'equipment', 't2'), { ...tool, id: 'T2', injected: true }));
  await assertFails(setDoc(doc(admin, 'equipment', 't3'), { ...tool, id: 'T3', name: 'x'.repeat(201) }));

  const self = doc(dbOf('worker'), 'users', 'worker');
  await assertSucceeds(updateDoc(self, { firstName: 'Léa' }));
  await assertFails(updateDoc(self, { firstName: 'x'.repeat(101) }));
  await assertFails(updateDoc(self, { name: { nested: true } }));
  await assertFails(updateDoc(self, { photoURL: 'x'.repeat(1000001) }));
});

test('11 : canAddRequest retiré sur ce chantier bloque vraiment la demande', async () => {
  const create = id => setDoc(doc(dbOf('worker'), 'requests', id), request());
  await assertSucceeds(create('before'));
  await setMember('worker', { canAddRequest: false });
  await assertFails(create('refused'));
  await assertSucceeds(getDoc(doc(dbOf('worker'), 'requests', 'before')));
  await setMember('worker', { canAddRequest: true });
  await assertSucceeds(create('again'));
});

test('26 : une demande en attente ne lit pas la fiche du chantier', async () => {
  await assertSucceeds(getDoc(doc(dbOf('worker'), 'chantiers', code)));
  await setMember('worker', { status: 'pending' });
  await assertFails(getDoc(doc(dbOf('worker'), 'chantiers', code)));
  // Elle voit toujours sa propre demande.
  await assertSucceeds(getDoc(doc(dbOf('worker'), 'chantier_members', `worker_${code}`)));
});

test('27 : Réhab s’ouvre par le droit du jeton, jamais par un identifiant', async () => {
  const path = ['chantiers', code, 'rehabQuitusModels', 'm1'];
  await assertFails(getDoc(doc(dbOf('admin'), ...path)));
  await assertFails(getDoc(doc(dbOf('admin', { rehab: 'true' }), ...path)));
  await assertSucceeds(getDoc(doc(dbOf('admin', { rehab: true }), ...path)));
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.doesNotMatch(rules, /request\.auth\.uid == '/);
});

test('13 et 28 : un administrateur de chantier ne réécrit ni n’efface le compte d’un membre depuis le navigateur', async () => {
  const admin = dbOf('admin');
  await assertFails(updateDoc(doc(admin, 'users', 'worker'), { name: 'Usurpé' }));
  await assertFails(updateDoc(doc(admin, 'users', 'worker'), { photoURL: 'https://example.com/x.png' }));
  await assertFails(setDoc(doc(admin, 'userPrivateContacts', 'worker'), { phone: '0600000000', updatedAt: serverTimestamp() }));
  await setUser('worker', { status: 'pending' });
  await assertFails(deleteDoc(doc(admin, 'users', 'worker')));
});

test('2 : la liste de l’onglet suit le droit de l’adhésion', async () => {
  await seed(db => setDoc(doc(db, 'requests', 'mine'), request()));
  const list = () => getDocs(query(collection(dbOf('worker'), 'requests'),
    where('projectCode', '==', code), where('requesterUid', '==', 'worker')));
  assert.equal((await assertSucceeds(list())).size, 1);
  await setMember('worker', { canViewRequests: false });
  await assertFails(list());
});
