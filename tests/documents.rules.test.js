// Onglet Documents : règles Firestore (chantiers/{code}/documents) et Storage (chantierDocs/...).
// Lancement : npm run test:documents-rules (émulateurs Firestore + Storage).
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, deleteDoc, where,
} from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';

const CODE = 'SITE-D';
const base = `chantiers/${CODE}/documents`;
let env;

const member = (uid, extra = {}) => ({ userUid: uid, projectCode: CODE, status: 'approved', chantierRole: 'member', terrainRole: 'compagnon', ...extra });
const item = (id, extra = {}) => ({
  kind: 'folder', name: id, parentId: '', ancestorIds: [], ownerUid: 'own', ownerName: 'Own', archived: false,
  shareAll: true, allCanEdit: false, readers: ['own'], editors: ['own'], shareSource: id,
  createdAt: new Date(), updatedAt: new Date(), ...extra,
});
const stamps = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const fileFields = (id, extra = {}) => ({ size: 5, contentType: 'application/pdf', storagePath: `chantierDocs/${CODE}/${id}/plan.pdf`, uploadState: 'pending', ...extra });
const as = uid => env.authenticatedContext(uid).firestore();
const storageAs = uid => env.authenticatedContext(uid).storage();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-btp-pro-team-rules-test',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
    storage: { rules: await readFile(new URL('../storage.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'chantiers', CODE), { code: CODE, status: 'active', mode: 'company', companyId: 'co-1' });
    const users = {
      own: member('own'), adm: member('adm', { chantierRole: 'admin' }), dir: member('dir', { terrainRole: 'direction_chantier' }),
      w1: member('w1'), w2: member('w2'), gone: member('gone', { status: 'revoked' }),
    };
    for (const [uid, membership] of Object.entries(users)) {
      await setDoc(doc(db, 'users', uid), { status: 'approved', companyId: 'co-1', companyRole: 'member' });
      await setDoc(doc(db, 'chantier_members', `${uid}_${CODE}`), membership);
    }
    // Administrateur d'entreprise sans adhésion au chantier.
    await setDoc(doc(db, 'users', 'boss'), { status: 'approved', companyId: 'co-1', companyRole: 'company_admin' });
    await setDoc(doc(db, base, 'open'), item('open'));
    await setDoc(doc(db, base, 'team'), item('team', { shareAll: false, readers: ['own', 'w1'], editors: ['own', 'w1'] }));
    await setDoc(doc(db, base, 'teamfile'), item('teamfile', {
      kind: 'file', parentId: 'team', ancestorIds: ['team'], shareAll: false, readers: ['own', 'w1'], editors: ['own', 'w1'], shareSource: 'team',
      ...fileFields('teamfile', { uploadState: 'ready' }),
    }));
  });
});

test('lecture : partagé à tous, ciblé, gestionnaires ; requêtes alignées sur les règles', async () => {
  await assertSucceeds(getDoc(doc(as('w2'), base, 'open')));
  await assertSucceeds(getDoc(doc(as('w1'), base, 'team')));
  await assertFails(getDoc(doc(as('w2'), base, 'team')));
  await assertSucceeds(getDoc(doc(as('adm'), base, 'team')));
  await assertSucceeds(getDoc(doc(as('dir'), base, 'team')));
  await assertSucceeds(getDocs(query(collection(as('w2'), base), where('shareAll', '==', true))));
  await assertSucceeds(getDocs(query(collection(as('w2'), base), where('readers', 'array-contains', 'w2'))));
  await assertFails(getDocs(collection(as('w2'), base)));
  const all = await assertSucceeds(getDocs(collection(as('adm'), base)));
  assert.equal(all.size, 3);
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), base, 'open')));
});

test('révocation du chantier : plus aucune lecture ni listing, l\'entreprise reste intacte', async () => {
  await assertSucceeds(getDoc(doc(as('w1'), base, 'team')));
  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `w1_${CODE}`), { status: 'revoked' });
  });
  await assertFails(getDoc(doc(as('w1'), base, 'team')));
  await assertFails(getDoc(doc(as('w1'), base, 'open')));
  await assertFails(getDocs(query(collection(as('w1'), base), where('shareAll', '==', true))));
  await assertFails(getDocs(query(collection(as('w1'), base), where('readers', 'array-contains', 'w1'))));
  await assertFails(getDoc(doc(as('gone'), base, 'open')));
  await assertFails(getDoc(doc(as('boss'), base, 'open')), 'administrateur d\'entreprise sans adhésion');
  const profile = await assertSucceeds(getDoc(doc(as('w1'), 'users', 'w1')));
  assert.equal(profile.data().companyId, 'co-1');
});

test('création : racine par tout membre, héritage strict du dossier, fichier contrôlé', async () => {
  const w2 = as('w2');
  const root = item('r1', { ownerUid: 'w2', readers: ['w2'], editors: ['w2'], ...stamps() });
  await assertSucceeds(setDoc(doc(w2, base, 'r1'), root));
  await assertFails(setDoc(doc(w2, base, 'r2'), { ...item('r2', { ownerUid: 'w2', readers: ['w2', 'w1'], editors: ['w2'] }), ...stamps() }), 'partage inventé');
  await assertFails(setDoc(doc(w2, base, 'r3'), { ...item('r3', { ownerUid: 'own', readers: ['own'], editors: ['own'] }), ...stamps() }), 'propriétaire usurpé');
  await assertFails(setDoc(doc(as('gone'), base, 'r4'), { ...item('r4', { ownerUid: 'gone', readers: ['gone'], editors: ['gone'] }), ...stamps() }));

  const inTeam = (id, uid, extra = {}) => ({
    ...item(id, { ownerUid: uid, parentId: 'team', ancestorIds: ['team'], shareAll: false, readers: ['own', 'w1'], editors: ['own', 'w1'], shareSource: 'team' }),
    ...stamps(), ...extra,
  });
  await assertSucceeds(setDoc(doc(as('w1'), base, 's1'), inTeam('s1', 'w1')));
  await assertFails(setDoc(doc(as('w2'), base, 's2'), inTeam('s2', 'w2')), 'pas éditeur du dossier');
  await assertFails(setDoc(doc(as('w1'), base, 's3'), inTeam('s3', 'w1', { shareAll: true })), 'partage différent du parent');
  await assertFails(setDoc(doc(as('w2'), base, 's4'), { ...item('s4', { ownerUid: 'w2', parentId: 'open', ancestorIds: ['open'], shareSource: 'open' }), ...stamps() }), 'dossier en lecture seule');

  await assertSucceeds(setDoc(doc(as('w1'), base, 'f1'), inTeam('f1', 'w1', { kind: 'file', ...fileFields('f1') })));
  await assertFails(setDoc(doc(as('w1'), base, 'f2'), inTeam('f2', 'w1', { kind: 'file', ...fileFields('f2', { size: 26 * 1024 * 1024 }) })), '25 Mo');
  await assertFails(setDoc(doc(as('w1'), base, 'f3'), inTeam('f3', 'w1', { kind: 'file', ...fileFields('f3', { contentType: 'image/svg+xml' }) })), 'SVG');
  await assertFails(setDoc(doc(as('w1'), base, 'f4'), inTeam('f4', 'w1', { kind: 'file', ...fileFields('f4', { storagePath: `chantierDocs/${CODE}/autre/plan.pdf` }) })), 'chemin');
  await assertFails(setDoc(doc(as('w1'), base, 'f5'), inTeam('f5', 'w1', { kind: 'file', ...fileFields('f5', { uploadState: 'ready' }) })));
  await assertFails(setDoc(doc(as('w1'), base, 'f6'), inTeam('f6', 'w1', { size: 5 })), 'dossier avec taille');
});

test('modification : éditeurs renomment et archivent, partage inchangeable, aucune suppression', async () => {
  const update = (uid, data) => updateDoc(doc(as(uid), base, 'team'), { ...data, updatedAt: serverTimestamp(), updatedBy: uid });
  await assertSucceeds(update('w1', { name: 'Équipe' }));
  await assertSucceeds(update('w1', { archived: true }));
  await assertFails(update('w2', { name: 'X' }));
  await assertFails(update('w1', { readers: ['own', 'w1', 'w2'] }));
  await assertFails(update('own', { shareAll: true }));
  await assertSucceeds(update('adm', { archived: false }));
  await assertFails(deleteDoc(doc(as('own'), base, 'team')));
  // Confirmation d'envoi : propriétaire seulement.
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), base, 'pend'), item('pend', { kind: 'file', ownerUid: 'w1', ...fileFields('pend') }));
  });
  const ready = uid => updateDoc(doc(as(uid), base, 'pend'), { uploadState: 'ready', updatedAt: serverTimestamp(), updatedBy: uid });
  await assertFails(ready('w2'));
  await assertSucceeds(ready('w1'));
});

test('Storage : envoi par le propriétaire de la fiche, lecture selon le partage, révocation, pas de suppression', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), base, 'up'), item('up', {
      kind: 'file', ownerUid: 'w1', parentId: 'team', ancestorIds: ['team'], shareAll: false, readers: ['own', 'w1'], editors: ['own', 'w1'], shareSource: 'team',
      ...fileFields('up'),
    }));
  });
  const path = `chantierDocs/${CODE}/up/plan.pdf`;
  const bytes = new Uint8Array([1, 2, 3, 4, 5]);
  await assertFails(uploadBytes(ref(storageAs('w2'), path), bytes, { contentType: 'application/pdf' }), 'pas propriétaire');
  await assertFails(uploadBytes(ref(storageAs('w1'), path), new Uint8Array([1, 2]), { contentType: 'application/pdf' }), 'taille déclarée');
  await assertFails(uploadBytes(ref(storageAs('w1'), path), bytes, { contentType: 'text/html' }), 'type déclaré');
  await assertFails(uploadBytes(ref(storageAs('w1'), `chantierDocs/${CODE}/up/autre.pdf`), bytes, { contentType: 'application/pdf' }), 'autre nom');
  await assertSucceeds(uploadBytes(ref(storageAs('w1'), path), bytes, { contentType: 'application/pdf' }));
  await assertFails(uploadBytes(ref(storageAs('w1'), path), bytes, { contentType: 'application/pdf' }), 'pas de remplacement');

  await assertSucceeds(getBytes(ref(storageAs('w1'), path)));
  await assertSucceeds(getBytes(ref(storageAs('own'), path)));
  await assertSucceeds(getBytes(ref(storageAs('adm'), path)));
  await assertFails(getBytes(ref(storageAs('w2'), path)), 'non ciblé');
  await assertFails(getBytes(ref(storageAs('boss'), path)), 'entreprise sans adhésion');
  await assertFails(deleteObject(ref(storageAs('own'), path)));

  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `w1_${CODE}`), { status: 'revoked' });
  });
  await assertFails(getBytes(ref(storageAs('w1'), path)), 'révoqué');
});
