// Séparation Entreprise / Projet : règles Firestore.
// Lancement : npm run test:company-rules (émulateur Firestore).
import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

let env;
const as = uid => env.authenticatedContext(uid).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-btp-pro-company-rules-test',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'companies', 'co-1'), { name: 'Un', ownerUid: 'owner', plan: 'pro' });
    await setDoc(doc(db, 'companies', 'co-2'), { name: 'Deux', ownerUid: 'rival', plan: 'pro' });
    for (const code of ['SITE-A', 'SITE-B']) {
      await setDoc(doc(db, 'chantiers', code), { code, status: 'active', mode: 'company', companyId: 'co-1' });
      await setDoc(doc(db, 'chantier_private', code), { client: 'Bailleur', reference: 'REF' });
    }
    await setDoc(doc(db, 'equipment', 'depot-1'), { name: 'Grue', companyId: 'co-1', locationType: 'depot', projectCode: null });
    const users = {
      owner: { companyId: 'co-1', companyRole: 'company_admin', accountTier: 'creator' },
      rival: { companyId: 'co-2', companyRole: 'company_admin', accountTier: 'creator' },
      site: { companyId: 'co-1', companyRole: 'member' }, worker: { companyId: 'co-1', companyRole: 'member' }, stranger: {},
    };
    for (const [uid, extra] of Object.entries(users)) await setDoc(doc(db, 'users', uid), { status: 'approved', ...extra });
    for (const [uid, chantierRole] of [['site', 'admin'], ['worker', 'member']]) {
      await setDoc(doc(db, 'chantier_members', `${uid}_SITE-A`), { userUid: uid, projectCode: 'SITE-A', status: 'approved', chantierRole, terrainRole: 'compagnon' });
    }
  });
});
after(async () => { await env?.cleanup(); });

test('Entreprise : lue par son administrateur seulement, jamais par un membre ou un administrateur de chantier', async () => {
  await assertSucceeds(getDoc(doc(as('owner'), 'companies', 'co-1')));
  for (const uid of ['site', 'worker', 'stranger', 'rival']) await assertFails(getDoc(doc(as(uid), 'companies', 'co-1')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'companies', 'co-1')));
});

test('Entreprise : aucune écriture directe, ni sur la formule ni sur son propre rôle', async () => {
  for (const uid of ['owner', 'site', 'worker']) await assertFails(updateDoc(doc(as(uid), 'companies', 'co-1'), { plan: 'entreprise' }));
  await assertFails(updateDoc(doc(as('worker'), 'users', 'worker'), { companyRole: 'company_admin' }));
  await assertFails(updateDoc(doc(as('worker'), 'users', 'worker'), { companyId: 'co-2' }));
});

test('Dépôt : administrateur de cette entreprise seulement', async () => {
  const depot = uid => getDocs(query(collection(as(uid), 'equipment'), where('companyId', '==', 'co-1'), where('locationType', '==', 'depot')));
  await assertSucceeds(depot('owner'));
  for (const uid of ['site', 'worker', 'rival']) await assertFails(depot(uid));
});

test('Projet : membres du chantier, pas les autres chantiers ; client et référence réservés à ses administrateurs', async () => {
  for (const uid of ['site', 'worker']) {
    await assertSucceeds(getDoc(doc(as(uid), 'chantiers', 'SITE-A')));
    await assertFails(getDoc(doc(as(uid), 'chantiers', 'SITE-B')));
  }
  await assertFails(getDoc(doc(as('stranger'), 'chantiers', 'SITE-A')));
  await assertSucceeds(getDoc(doc(as('site'), 'chantier_private', 'SITE-A')));
  await assertFails(getDoc(doc(as('worker'), 'chantier_private', 'SITE-A')));
});
