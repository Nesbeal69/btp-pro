// P1-01 de l'audit du 25 décembre 2026 : un pointage ne peut être ni validé par son auteur, ni falsifié.
import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const code = 'CHT-PAYE22';
const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const today = day(0);
const people = {
  patron: { userIdNum: 100, chantierRole: 'admin', terrainRole: 'compagnon', teamId: null },
  chef: { userIdNum: 200, chantierRole: 'member', terrainRole: 'chef_equipe', teamId: 'team-a' },
  second: { userIdNum: 201, chantierRole: 'member', terrainRole: 'chef_equipe', teamId: 'team-a' },
  ouvrier: { userIdNum: 300, chantierRole: 'member', terrainRole: 'compagnon', teamId: 'team-a' },
};
let env;
const dbOf = uid => env.authenticatedContext(uid).firestore();
const seed = write => env.withSecurityRulesDisabled(context => write(context.firestore()));
const ref = (uid, owner, date = today) => doc(dbOf(uid), 'pointages', `${code}_${people[owner].userIdNum}_${date}`);

const sent = (owner, extra = {}) => ({
  userId: people[owner].userIdNum, userUid: owner, userName: owner, projectCode: code, teamId: people[owner].teamId,
  scopeType: people[owner].teamId ? 'team' : 'user', createdByUid: owner, date: today, status: 'Présent', hours: 8,
  absenceReason: '', startTime: '08:00', endTime: '17:00', state: 'submitted', isValidated: false, submittedAt: today,
  updatedAt: today, reviewedByUid: null, reviewedAt: null, rejectReason: null, changeRequest: null, ...extra,
});
const stamp = uid => ({ state: 'validated', isValidated: true, rejectReason: null, reviewedByUid: uid, reviewedAt: today, updatedAt: today });
const filled = (reviewer, owner, extra = {}) => sent(owner, { createdByUid: reviewer, submittedAt: null, ...stamp(reviewer), ...extra });
const leave = { status: 'Congés', hours: 0, startTime: '', endTime: '' };
const store = (owner, data = sent(owner), date = today) => seed(db =>
  setDoc(doc(db, 'pointages', `${code}_${people[owner].userIdNum}_${date}`), { ...data, date }));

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
    await setDoc(doc(db, 'chantiers', code), { code, name: 'Chantier', createdByUid: 'patron', status: 'active', billingPlan: 'pro' });
    await setDoc(doc(db, 'chantier_teams', 'team-a'), { projectCode: code, name: 'A', status: 'active' });
    for (const [uid, { userIdNum, ...membership }] of Object.entries(people)) {
      await setDoc(doc(db, 'users', uid), {
        uid, status: 'approved', role: 'Compagnon', userIdNum, firstName: uid, name: uid, projectCode: code,
        activeChantierCode: code, canViewPointage: true,
      });
      await setDoc(doc(db, 'chantier_members', `${uid}_${code}`), { userUid: uid, userIdNum, projectCode: code, status: 'approved', ...membership });
    }
  });
});

test('P1-01 : un chef d’équipe ne valide pas ses propres heures, ni à la création ni ensuite', async () => {
  await assertFails(setDoc(ref('chef', 'chef'), filled('chef', 'chef')));
  await store('chef');
  await assertFails(updateDoc(ref('chef', 'chef'), stamp('chef')));
  await assertFails(updateDoc(ref('chef', 'chef'), { hours: 12, ...stamp('chef') }));
  // Fiche ancienne, sans UID : même refus.
  const { userUid: _uid, ...legacy } = sent('chef');
  await store('chef', legacy);
  await assertFails(updateDoc(ref('chef', 'chef'), { ...stamp('chef'), userUid: 'chef', teamId: 'team-a', scopeType: 'team' }));
});

test('P1-01 : le chef envoie ses heures, un administrateur (ou un autre chef de l’équipe) les valide', async () => {
  await assertSucceeds(setDoc(ref('chef', 'chef'), sent('chef')));
  await assertSucceeds(updateDoc(ref('chef', 'chef'), { hours: 7.5 }));
  await assertSucceeds(updateDoc(ref('second', 'chef'), { ...stamp('second'), userUid: 'chef', teamId: 'team-a', scopeType: 'team' }));
  const changeRequest = { status: 'Présent', hours: 9, startTime: '', endTime: '', absenceReason: '', reason: 'Oubli', requestedAt: today };
  await assertSucceeds(updateDoc(ref('chef', 'chef'), { changeRequest, updatedAt: today }));
  await assertSucceeds(updateDoc(ref('patron', 'chef'), { hours: 9, changeRequest: null, ...stamp('patron') }));
});

test('P1-01 : le chantier à un seul administrateur reste utilisable', async () => {
  await assertSucceeds(setDoc(ref('patron', 'patron'), filled('patron', 'patron', { scopeType: 'project' })));
  await assertSucceeds(setDoc(ref('patron', 'chef', day(-20)), filled('patron', 'chef', { date: day(-20) })));
});

test('P1-01 : l’administrateur et le conducteur de l’entreprise valident aussi, sans adhésion d’administrateur', async () => {
  await seed(async db => {
    await updateDoc(doc(db, 'chantiers', code), { mode: 'company', companyId: 'co-1', conductorIds: ['second'] });
    await updateDoc(doc(db, 'users', 'ouvrier'), { companyId: 'co-1', companyRole: 'company_admin' });
    await updateDoc(doc(db, 'users', 'second'), { companyId: 'co-1', companyRole: 'conducteur_travaux' });
    await updateDoc(doc(db, 'chantier_members', `second_${code}`), { terrainRole: 'bureau_coordination', teamId: null });
    await updateDoc(doc(db, 'chantier_members', `ouvrier_${code}`), { terrainRole: 'bureau_coordination', teamId: null });
  });
  for (const [index, uid] of ['ouvrier', 'second'].entries()) {
    const date = day(-1 - index);
    await assertSucceeds(setDoc(ref(uid, 'chef', date), filled(uid, 'chef', { date })));
    await assertSucceeds(updateDoc(ref(uid, 'chef', date), { hours: 6, status: 'Présent', ...stamp(uid) }));
  }
});

test('P1-01 : le validateur enregistré est toujours le compte connecté', async () => {
  await assertFails(setDoc(ref('chef', 'ouvrier'), filled('chef', 'ouvrier', { reviewedByUid: 'patron' })));
  await assertFails(setDoc(ref('patron', 'ouvrier'), filled('patron', 'ouvrier', { reviewedByUid: 'chef' })));
  await store('ouvrier');
  for (const uid of ['chef', 'patron']) {
    await assertFails(updateDoc(ref(uid, 'ouvrier'), stamp('quelqu-un')));
    await assertFails(updateDoc(ref(uid, 'ouvrier'), { hours: 7 })); // heures changées sans signature
    await assertFails(updateDoc(ref(uid, 'ouvrier'), { ...stamp(uid), reviewedByUid: null }));
  }
  await assertSucceeds(updateDoc(ref('chef', 'ouvrier'), stamp('chef')));
  await assertSucceeds(updateDoc(ref('patron', 'ouvrier'), { ...stamp('patron'), state: 'rejected', isValidated: false, rejectReason: 'À revoir' }));
});

test('P1-01 : heures impossibles refusées, à la création comme à la correction', async () => {
  await store('ouvrier');
  for (const uid of ['chef', 'patron']) {
    for (const hours of [99, 24.5, -1, 0, '8']) {
      await assertFails(setDoc(ref(uid, 'ouvrier', day(-1)), filled(uid, 'ouvrier', { date: day(-1), hours })));
      await assertFails(updateDoc(ref(uid, 'ouvrier'), { hours, ...stamp(uid) }));
    }
    await assertFails(updateDoc(ref(uid, 'ouvrier'), { status: 'Fête', ...stamp(uid) }));
    await assertSucceeds(updateDoc(ref(uid, 'ouvrier'), { hours: 7.25, ...stamp(uid) }));
  }
});

test('P1-01 : pas d’heures travaillées à une date future ; un congé peut être posé jusqu’à un an d’avance', async () => {
  for (const uid of ['chef', 'patron']) {
    for (const date of ['2099-01-01', day(3), '2026-13-45', 'demain', '']) {
      await assertFails(setDoc(doc(dbOf(uid), 'pointages', `${code}_300_${date || 'vide'}`), filled(uid, 'ouvrier', { date })));
    }
    await assertFails(setDoc(ref(uid, 'ouvrier', '2099-01-01'), filled(uid, 'ouvrier', { date: '2099-01-01', ...leave })));
  }
  await assertSucceeds(setDoc(ref('chef', 'ouvrier', day(30)), filled('chef', 'ouvrier', { date: day(30), ...leave })));
  await assertSucceeds(setDoc(ref('patron', 'ouvrier', day(200)), filled('patron', 'ouvrier', { date: day(200), ...leave })));
  await assertFails(updateDoc(ref('chef', 'ouvrier', day(30)), { status: 'Présent', hours: 8, ...stamp('chef') }));
});

test('P1-01 : une seule fiche par personne et par jour', async () => {
  for (const uid of ['ouvrier', 'chef', 'patron']) {
    const data = uid === 'ouvrier' ? sent('ouvrier') : filled(uid, 'ouvrier');
    for (const id of ['doublon', `${code}_300_${day(-1)}`, `${code}_200_${today}`, `AUTRE_300_${today}`]) {
      await assertFails(setDoc(doc(dbOf(uid), 'pointages', id), data));
    }
  }
  await assertSucceeds(setDoc(ref('ouvrier', 'ouvrier'), sent('ouvrier')));
});

test('P1-01 : les anciennes fiches (identifiant libre, sans état) restent traitables', async () => {
  const { state: _state, changeRequest: _change, ...old } = sent('ouvrier');
  await seed(db => setDoc(doc(db, 'pointages', 'ancien'), { ...old, date: day(-40), status: 'Maladie', hours: 0 }));
  await assertSucceeds(updateDoc(doc(dbOf('patron'), 'pointages', 'ancien'), { status: 'Absence', ...stamp('patron') }));
  await seed(db => setDoc(doc(db, 'pointages', 'ancien'), { ...old, date: day(-40), status: 'Maladie', hours: 0 }));
  await assertSucceeds(updateDoc(doc(dbOf('chef'), 'pointages', 'ancien'), {
    state: 'rejected', isValidated: false, rejectReason: 'x', changeRequest: null, reviewedByUid: 'chef', reviewedAt: today, updatedAt: today,
    userUid: 'ouvrier', teamId: 'team-a', scopeType: 'team',
  }));
});

test('P1-03 : la file des résumés de push est fermée au navigateur', async () => {
  await seed(db => setDoc(doc(db, 'pushDigests', `patron_${code}`), { userUid: 'patron' }));
  await assertFails(getDoc(doc(dbOf('patron'), 'pushDigests', `patron_${code}`)));
  await assertFails(setDoc(doc(dbOf('patron'), 'pushDigests', 'x'), { userUid: 'patron' }));
});
