// Lot 3 Cohérence : les lectures réelles de l'application (recordQueries.js) et les droits corrigés (numéros de l'audit).
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { historyReads } from '../src/utils/recordHistory.js';
import { openPointageSpecs, planSpecs, pointageSpecs } from '../src/utils/recordQueries.js';

const code = 'SITE-1';
let env;
const dbOf = uid => env.authenticatedContext(uid).firestore();
const seed = write => env.withSecurityRulesDisabled(context => write(context.firestore()));
const people = {
  admin: { userIdNum: 100, chantierRole: 'admin', terrainRole: 'conducteur_travaux', teamId: null },
  lead: { userIdNum: 200, chantierRole: 'member', terrainRole: 'chef_equipe', teamId: 'team-a' },
  worker: { userIdNum: 301, chantierRole: 'member', terrainRole: 'compagnon', teamId: 'team-a' },
  other: { userIdNum: 302, chantierRole: 'member', terrainRole: 'compagnon', teamId: 'team-b' },
};
const access = uid => ({
  projectCode: code, isAdmin: uid === 'admin', canViewAll: false, isTeamLead: uid === 'lead',
  teamId: people[uid].teamId, userId: people[uid].userIdNum, userUid: uid,
});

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
    for (const id of ['team-a', 'team-b']) await setDoc(doc(db, 'chantier_teams', id), { projectCode: code, name: id, status: 'active' });
    for (const [uid, member] of Object.entries(people)) {
      await setDoc(doc(db, 'users', uid), {
        uid, status: 'approved', role: 'Compagnon', userIdNum: member.userIdNum, firstName: uid, name: uid, projectCode: code,
        activeChantierCode: code, sharePhone: false, canViewPlanning: true, canViewReclamations: true, canViewWorkers: true, canViewPointage: true,
      });
      await setDoc(doc(db, 'chantier_members', `${uid}_${code}`), { userUid: uid, projectCode: code, status: 'approved', ...member });
    }
  });
});

const read = async (uid, name, spec) => (await getDocs(query(
  collection(dbOf(uid), name), ...spec.map(([field, op, value]) => where(field, op, value)),
))).docs.map(document => document.id);
const readAll = async (uid, name, specs, options) => {
  const ids = await Promise.all(historyReads(specs, options).map(spec => read(uid, name, JSON.parse(spec))));
  return [...new Set(ids.flat())].sort();
};

test('5 : chaque rôle lit la période récente, puis un ancien mois, sans dépasser ses droits', async () => {
  await seed(async db => {
    const plan = (id, fields) => setDoc(doc(db, 'plans', id), { projectCode: code, tasksList: [], isGlobalAdminBroadcast: false, ...fields });
    const day = (id, uid, fields) => setDoc(doc(db, 'pointages', id), {
      projectCode: code, userId: people[uid].userIdNum, userUid: uid, teamId: people[uid].teamId, scopeType: 'team', createdByUid: uid,
      state: 'validated', isValidated: true, changeRequest: null, ...fields,
    });
    await plan('recent', { date: '2026-12-10', scopeType: 'team', teamId: 'team-a', targetUserId: 301 });
    await plan('site', { date: '2026-12-11', scopeType: 'project', teamId: null, targetUserId: 'all', isGlobalAdminBroadcast: true });
    await plan('old', { date: '2026-06-10', scopeType: 'team', teamId: 'team-a', targetUserId: 301 });
    await plan('older', { date: '2026-05-10', scopeType: 'team', teamId: 'team-a', targetUserId: 301 });
    await day('p-recent', 'worker', { date: '2026-12-10' });
    await day('p-old', 'worker', { date: '2026-06-10' });
    await day('p-open', 'worker', { date: '2026-03-10', state: 'submitted', isValidated: false });
    await day('p-change', 'worker', { date: '2026-03-11', changeRequest: { reason: 'Erreur' } });
    await day('p-other', 'other', { date: '2026-12-10' });
  });
  const since = '2026-11-01';
  const months = ['2026-06'];
  for (const uid of ['admin', 'lead', 'worker']) {
    const plans = planSpecs(access(uid));
    assert.deepEqual(await readAll(uid, 'plans', plans, { since }), ['recent', 'site'], `${uid} plannings récents`);
    assert.deepEqual(await readAll(uid, 'plans', plans, { since, months }), ['old', 'recent', 'site'], `${uid} plannings de juin`);
  }
  assert.deepEqual(await readAll('other', 'plans', planSpecs(access('other')), { since, months }), ['site']);

  const days = (uid, options) => readAll(uid, 'pointages', pointageSpecs(access(uid)), { since, openSpecs: openPointageSpecs(access(uid)), ...options });
  assert.deepEqual(await days('admin'), ['p-change', 'p-open', 'p-other', 'p-recent']);
  assert.deepEqual(await days('lead', { months }), ['p-change', 'p-old', 'p-open', 'p-recent']);
  assert.deepEqual(await days('worker', { months }), ['p-old', 'p-open', 'p-recent']);
});

test('19 : une réclamation de chantier sans équipe est lisible par tous, modifiable par personne de plus', async () => {
  const claim = { projectCode: code, teamId: null, targetTeamIds: [], scopeType: 'project', status: 'À faire', observation: 'x', createdByUid: 'admin', passages: [] };
  await seed(async db => {
    await setDoc(doc(db, 'reclamations', 'site'), claim);
    await setDoc(doc(db, 'reclamations', 'team-b'), { ...claim, teamId: 'team-b', targetTeamIds: ['team-b'], scopeType: 'team' });
  });
  const spec = [['projectCode', '==', code], ['teamId', '==', null], ['targetTeamIds', '==', []], ['scopeType', '==', 'project']];
  for (const uid of ['worker', 'lead']) {
    await assertSucceeds(getDoc(doc(dbOf(uid), 'reclamations', 'site')));
    assert.deepEqual(await read(uid, 'reclamations', spec), ['site']);
    await assertFails(getDoc(doc(dbOf(uid), 'reclamations', 'team-b')));
    await assertFails(updateDoc(doc(dbOf(uid), 'reclamations', 'site'), { observation: 'modifié' }));
  }
  await seed(db => updateDoc(doc(db, 'chantier_members', `worker_${code}`), { canViewReclamations: false }));
  await assertFails(getDoc(doc(dbOf('worker'), 'reclamations', 'site')));
});

test('20 : demande de numéro, refus, puis nouvelle demande', async () => {
  const id = `${code}_worker_other`;
  const ref = uid => doc(dbOf(uid), 'phoneRequests', id);
  await assertSucceeds(setDoc(ref('worker'), {
    projectCode: code, requesterId: 301, requesterUid: 'worker', requesterName: 'worker', targetUserId: 302, targetUid: 'other',
    targetUserName: 'other', status: 'pending', createdAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(ref('worker'), { status: 'accepted' }));
  await assertSucceeds(updateDoc(ref('other'), { status: 'refused' }));
  await assertFails(updateDoc(ref('worker'), { status: 'accepted' }));
  await assertFails(updateDoc(ref('other'), { status: 'pending' }));
  await assertFails(updateDoc(ref('worker'), { status: 'pending', targetUid: 'lead' }));
  await assertSucceeds(updateDoc(ref('worker'), { status: 'pending' }));
  await assertSucceeds(updateDoc(ref('other'), { status: 'accepted' }));
  await assertFails(updateDoc(ref('worker'), { status: 'pending' }));
});

test('6 : la file des rappels est fermée au navigateur', async () => {
  await assertFails(getDoc(doc(dbOf('admin'), 'reminderQueue', 'plans_x')));
  await assertFails(setDoc(doc(dbOf('admin'), 'reminderQueueState', 'current'), { leadMinutes: 0 }));
});
