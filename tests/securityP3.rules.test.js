// P3 de l'audit du 25 décembre 2026 : rôle « conducteur_travaux » retiré, champs mieux contrôlés.
import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

const code = 'CHT-PTRQ33';
const people = {
  patron: { chantierRole: 'admin', terrainRole: 'compagnon' },
  chef: { terrainRole: 'chef_equipe', teamId: 'team-a' },
  ana: { terrainRole: 'compagnon', teamId: 'team-a' },
  ancien: { terrainRole: 'compagnon', chantierRole: 'conducteur_travaux' },
};
let env;
const dbOf = uid => env.authenticatedContext(uid).firestore();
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
    await setDoc(doc(db, 'chantiers', code), {
      code, name: 'Chantier', createdByUid: 'patron', status: 'active', billingPlan: 'pro', mode: 'company', companyId: 'co-1', conductorIds: ['ancien'],
    });
    await setDoc(doc(db, 'chantier_teams', 'team-a'), { projectCode: code, name: 'A', status: 'active' });
    for (const [uid, extra] of Object.entries(people)) {
      await setDoc(doc(db, 'users', uid), {
        uid, name: uid, role: 'Compagnon', status: 'approved', canViewRequests: true, canViewReclamations: true, restModeEnabled: true,
        ...(uid === 'ancien' ? { companyId: 'co-1', companyRole: 'conducteur_travaux' } : {}),
      });
      await setDoc(doc(db, 'chantier_members', `${uid}_${code}`), {
        userUid: uid, projectCode: code, status: 'approved', chantierRole: 'member', teamId: null, ...extra,
      });
    }
    await setDoc(doc(db, 'requests', 'r1'), {
      items: 'Vis', quantity: 2, projectCode: code, teamId: 'team-a', scopeType: 'team', createdByUid: 'ana', requesterUid: 'ana', status: 'En attente',
    });
    await setDoc(doc(db, 'reclamations', 'c1'), {
      projectCode: code, teamId: 'team-a', targetTeamIds: ['team-a'], scopeType: 'team', createdByUid: 'patron', status: 'À faire', passages: [],
    });
  });
});

test('P3-01 : l’ancien rôle « conducteur_travaux » n’ouvre plus rien', async () => {
  await assertFails(updateDoc(doc(dbOf('ancien'), 'requests', 'r1'), { status: 'Refusé' }));
  await assertFails(getDoc(doc(dbOf('ancien'), 'reclamations', 'c1')));
  await assertSucceeds(updateDoc(doc(dbOf('patron'), 'requests', 'r1'), { status: 'Refusé' }));
});

test('P3-03 : mode repos, un vrai oui ou non', async () => {
  const mine = doc(dbOf('ana'), 'users', 'ana');
  await assertSucceeds(updateDoc(mine, { restModeEnabled: false }));
  for (const value of ['non', 0, null, {}]) await assertFails(updateDoc(mine, { restModeEnabled: value }));
});

test('P3-03 : statut et réception d’une demande', async () => {
  const request = doc(dbOf('patron'), 'requests', 'r1');
  for (const status of ['Validé / Commandé', 'Refusé', 'En attente']) await assertSucceeds(updateDoc(request, { status }));
  for (const status of ['Peut-être', '', 3, null]) await assertFails(updateDoc(request, { status }));
  await assertSucceeds(updateDoc(request, { receivedDate: '2026-12-26' }));
  for (const receivedDate of [12, 'x'.repeat(41), {}]) await assertFails(updateDoc(request, { receivedDate }));
});

test('P3-03 : textes d’une réclamation modifiée', async () => {
  for (const uid of ['patron', 'chef']) {
    const claim = doc(dbOf(uid), 'reclamations', 'c1');
    await assertSucceeds(updateDoc(claim, { observation: `Fuite ${uid}`, hasRdv: true, rdvDate: '2026-12-28', rdvTime: '08:30' }));
    await assertSucceeds(updateDoc(claim, { hasRdv: false, rdvDate: '', rdvTime: '' }));
    await assertFails(updateDoc(claim, { observation: 'x'.repeat(10001) }));
    await assertFails(updateDoc(claim, { observation: { html: 'x' } }));
    await assertFails(updateDoc(claim, { rdvDate: 'x'.repeat(41) }));
    await assertFails(updateDoc(claim, { status: 'x'.repeat(41) }));
  }
  // Ancienne fiche sans ces champs, ou avec une valeur ancienne : le statut se change toujours.
  await seed(db => updateDoc(doc(db, 'reclamations', 'c1'), { observation: null, rdvDate: null }));
  await assertSucceeds(updateDoc(doc(dbOf('chef'), 'reclamations', 'c1'), { status: 'Fait' }));
});

test('P3-03 : e-mail privé au format d’une adresse', async () => {
  const signup = email => {
    const db = dbOf('neuf');
    const batch = writeBatch(db);
    batch.set(doc(db, 'userPrivateEmails', 'neuf'), { email });
    return batch.commit();
  };
  await seed(async db => {
    await setDoc(doc(db, 'users', 'neuf'), { uid: 'neuf', status: 'pending', projectCode: code, activeChantierCode: code });
    await setDoc(doc(db, 'chantier_members', `neuf_${code}`), { userUid: 'neuf', projectCode: code, status: 'pending', chantierRole: 'member' });
  });
  for (const email of ['pas-une-adresse', 'a@b', 'a b@c.fr', '<b>@c.fr x']) await assertFails(signup(email));
  await assertSucceeds(signup('prenom.nom+chantier@exemple.fr'));
});
