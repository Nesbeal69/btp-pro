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
  kind: 'folder', name: id, parentId: '', ancestorIds: [], ownerId: 'own', ownerName: 'Own', archived: false,
  shareMode: 'chantier', sharedWithUids: [], shareEdit: false, shareSource: id,
  createdAt: new Date(), updatedAt: new Date(), ...extra,
});
const stamps = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const fileFields = (id, extra = {}) => ({ size: 5, contentType: 'application/pdf', storagePath: `chantierDocs/${CODE}/${id}/plan.pdf`, uploadState: 'pending', ...extra });
const as = uid => env.authenticatedContext(uid).firestore();
const storageAs = uid => env.authenticatedContext(uid).storage();
const ownerQuery = uid => query(collection(as(uid), base), where('ownerId', '==', uid));
const chantierQuery = uid => query(collection(as(uid), base), where('shareMode', '==', 'chantier'), where('archived', '==', false));
const selectedQuery = uid => query(collection(as(uid), base), where('shareMode', '==', 'selected'), where('sharedWithUids', 'array-contains', uid), where('archived', '==', false));
const seedDoc = (id, data) => env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), base, id), data));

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
    await setDoc(doc(db, 'chantiers', CODE), { code: CODE, status: 'active', mode: 'company', companyId: 'co-1', billingPlan: 'pro' });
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
    await setDoc(doc(db, base, 'team'), item('team', { shareMode: 'selected', sharedWithUids: ['w1'], shareEdit: true }));
    await setDoc(doc(db, base, 'teamfile'), item('teamfile', {
      kind: 'file', parentId: 'team', ancestorIds: ['team'], shareMode: 'selected', sharedWithUids: ['w1'], shareEdit: true, shareSource: 'team',
      ...fileFields('teamfile', { uploadState: 'ready' }),
    }));
    await setDoc(doc(db, base, 'mine'), item('mine', { ownerId: 'w2', shareMode: 'private' }));
  });
});

test('lecture : chantier, sélection, privé, administrateurs ; requêtes alignées sur les règles', async () => {
  await assertSucceeds(getDoc(doc(as('w2'), base, 'open')));
  await assertSucceeds(getDoc(doc(as('w1'), base, 'team')));
  await assertFails(getDoc(doc(as('w2'), base, 'team')), 'non sélectionné');
  await assertSucceeds(getDoc(doc(as('w2'), base, 'mine')), 'propriétaire');
  await assertFails(getDoc(doc(as('w1'), base, 'mine')), 'privé d\'un collègue');
  await assertFails(getDoc(doc(as('own'), base, 'mine')));
  await assertSucceeds(getDoc(doc(as('adm'), base, 'mine')));
  await assertSucceeds(getDoc(doc(as('dir'), base, 'team')));
  await assertSucceeds(getDocs(ownerQuery('w2')));
  await assertSucceeds(getDocs(chantierQuery('w2')));
  await assertSucceeds(getDocs(selectedQuery('w2')));
  await assertFails(getDocs(collection(as('w2'), base)));
  await assertFails(getDocs(query(collection(as('w2'), base), where('shareMode', '==', 'chantier'))), 'archives non filtrées');
  const all = await assertSucceeds(getDocs(collection(as('adm'), base)));
  assert.equal(all.size, 4);
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), base, 'open')));
});

test('archives : non-admin ne voit que les siennes, administrateur voit tout, rien d\'élargi', async () => {
  await seedDoc('arch-own', item('arch-own', { ownerId: 'w1', archived: true, archivedBy: 'w1' }));
  await seedDoc('arch-other', item('arch-other', { ownerId: 'w2', archived: true, archivedBy: 'w2' }));
  await seedDoc('arch-sel', item('arch-sel', { shareMode: 'selected', sharedWithUids: ['w1'], archived: true }));
  await seedDoc('arch-priv', item('arch-priv', { ownerId: 'w2', shareMode: 'private', archived: true, archivedWith: 'arch-other', parentId: 'arch-other', ancestorIds: ['arch-other'] }));
  await assertSucceeds(getDoc(doc(as('w1'), base, 'arch-own')));
  await assertFails(getDoc(doc(as('w1'), base, 'arch-other')), 'archive partagée à tout le chantier d\'un collègue');
  await assertFails(getDoc(doc(as('w1'), base, 'arch-sel')), 'archive où je suis sélectionné');
  await assertFails(getDoc(doc(as('w1'), base, 'arch-priv')));
  const mine = await assertSucceeds(getDocs(ownerQuery('w1')));
  assert.deepEqual(mine.docs.map(entry => entry.id), ['arch-own']);
  const shared = await assertSucceeds(getDocs(chantierQuery('w1')));
  assert.ok(shared.docs.every(entry => entry.data().archived === false));
  await assertSucceeds(getDoc(doc(as('adm'), base, 'arch-priv')));
  await assertSucceeds(getDoc(doc(as('dir'), base, 'arch-other')));
});

test('révocation du chantier : plus aucune lecture ni listing, l\'entreprise reste intacte', async () => {
  await assertSucceeds(getDoc(doc(as('w1'), base, 'team')));
  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `w1_${CODE}`), { status: 'revoked' });
    await updateDoc(doc(context.firestore(), 'chantier_members', `adm_${CODE}`), { status: 'revoked' });
  });
  await assertFails(getDoc(doc(as('w1'), base, 'team')));
  await assertFails(getDoc(doc(as('w1'), base, 'open')));
  await assertFails(getDocs(chantierQuery('w1')));
  await assertFails(getDocs(selectedQuery('w1')));
  await assertFails(getDocs(ownerQuery('w1')));
  await assertFails(getDocs(collection(as('adm'), base)), 'administrateur révoqué');
  await assertFails(getDoc(doc(as('gone'), base, 'open')));
  await assertFails(getDoc(doc(as('boss'), base, 'open')), 'administrateur d\'entreprise sans adhésion');
  const profile = await assertSucceeds(getDoc(doc(as('w1'), 'users', 'w1')));
  assert.equal(profile.data().companyId, 'co-1');
});

test('création : partage choisi (chantier, privé) ou hérité ; sélection uniquement par le serveur', async () => {
  const w2 = as('w2');
  const root = (id, extra) => ({ ...item(id, { ownerId: 'w2', ...extra }), ...stamps() });
  await assertSucceeds(setDoc(doc(w2, base, 'r1'), root('r1', { shareEdit: true })));
  await assertSucceeds(setDoc(doc(w2, base, 'r2'), root('r2', { shareMode: 'private' })));
  await assertFails(setDoc(doc(w2, base, 'r3'), root('r3', { shareMode: 'private', shareEdit: true })));
  await assertFails(setDoc(doc(w2, base, 'r4'), root('r4', { shareMode: 'selected', sharedWithUids: ['w1'] })), 'sélection côté client');
  await assertFails(setDoc(doc(w2, base, 'r5'), root('r5', { shareMode: 'chantier', sharedWithUids: ['w1'] })));
  await assertFails(setDoc(doc(w2, base, 'r6'), root('r6', { shareSource: 'autre' })));
  await assertFails(setDoc(doc(w2, base, 'r7'), { ...item('r7', { ownerId: 'own' }), ...stamps() }), 'propriétaire usurpé');
  await assertFails(setDoc(doc(as('gone'), base, 'r8'), { ...item('r8', { ownerId: 'gone' }), ...stamps() }));
  await assertFails(setDoc(doc(w2, base, 'r9'), root('r9', { archived: true })));

  const inTeam = (id, uid, extra = {}) => ({
    ...item(id, { ownerId: uid, parentId: 'team', ancestorIds: ['team'], shareMode: 'selected', sharedWithUids: ['w1'], shareEdit: true, shareSource: 'team' }),
    ...stamps(), ...extra,
  });
  await assertSucceeds(setDoc(doc(as('w1'), base, 's1'), inTeam('s1', 'w1')));
  await assertSucceeds(setDoc(doc(as('w1'), base, 's2'), inTeam('s2', 'w1', { shareMode: 'private', sharedWithUids: [], shareEdit: false, shareSource: 's2' })), 'privé dans un dossier partagé');
  await assertFails(setDoc(doc(as('w2'), base, 's3'), inTeam('s3', 'w2')), 'pas éditeur du dossier');
  await assertFails(setDoc(doc(as('w1'), base, 's4'), inTeam('s4', 'w1', { sharedWithUids: ['w1', 'w2'] })), 'héritage modifié');
  await assertFails(setDoc(doc(as('w2'), base, 's5'), { ...item('s5', { ownerId: 'w2', parentId: 'open', ancestorIds: ['open'], shareSource: 'open' }), ...stamps() }), 'dossier en lecture seule');

  await assertSucceeds(setDoc(doc(as('w1'), base, 'f1'), inTeam('f1', 'w1', { kind: 'file', ...fileFields('f1') })));
  await assertFails(setDoc(doc(as('w1'), base, 'forged'), inTeam('forged', 'w1', { kind: 'file', ...fileFields('forged'), quotaReserved: true })), 'marque à la création');
  await assertFails(setDoc(doc(as('w1'), base, 'f2'), inTeam('f2', 'w1', { kind: 'file', ...fileFields('f2', { size: 26 * 1024 * 1024 }) })), '25 Mo');
  await assertFails(setDoc(doc(as('w1'), base, 'f3'), inTeam('f3', 'w1', { kind: 'file', ...fileFields('f3', { contentType: 'image/svg+xml' }) })), 'SVG');
  await assertFails(setDoc(doc(as('w1'), base, 'f3b'), inTeam('f3b', 'w1', { kind: 'file', ...fileFields('f3b', { contentType: 'text/html' }) })), 'HTML');
  await assertFails(setDoc(doc(as('w1'), base, 'f4'), inTeam('f4', 'w1', { kind: 'file', ...fileFields('f4', { storagePath: `chantierDocs/${CODE}/autre/plan.pdf` }) })), 'chemin');
  await assertFails(setDoc(doc(as('w1'), base, 'f5'), inTeam('f5', 'w1', { kind: 'file', ...fileFields('f5', { uploadState: 'ready' }) })));
  await assertFails(setDoc(doc(as('w1'), base, 'f6'), inTeam('f6', 'w1', { size: 5 })), 'dossier avec taille');
  await seedDoc('closed', item('closed', { ownerId: 'w1', archived: true }));
  await assertFails(setDoc(doc(as('w1'), base, 'f7'), { ...item('f7', { ownerId: 'w1', parentId: 'closed', ancestorIds: ['closed'], shareSource: 'closed' }), ...stamps() }), 'dossier archivé');
});

test('modification client : renommer seulement ; archivage et partage interdits côté navigateur', async () => {
  const update = (uid, data, id = 'team') => updateDoc(doc(as(uid), base, id), { ...data, updatedAt: serverTimestamp(), updatedBy: uid });
  await assertSucceeds(update('w1', { name: 'Équipe' }));
  await assertFails(update('w2', { name: 'X' }));
  await assertFails(update('w1', { archived: true }), 'archivage par la Cloud Function');
  await assertFails(update('own', { archived: true, archivedAt: serverTimestamp(), archivedBy: 'own' }), 'même le propriétaire');
  await assertFails(update('adm', { archived: true }));
  await assertFails(update('w1', { sharedWithUids: ['w1', 'w2'] }));
  await assertFails(update('own', { shareMode: 'chantier' }));
  await assertFails(update('own', { ownerId: 'w1' }));
  await assertFails(deleteDoc(doc(as('own'), base, 'team')));
  await seedDoc('arch', item('arch', { ownerId: 'w1', archived: true, shareEdit: true }));
  await assertFails(update('w1', { name: 'Y' }, 'arch'), 'archivé : plus de renommage');
  // Confirmation d'envoi : propriétaire seulement.
  await seedDoc('pend', item('pend', { kind: 'file', ownerId: 'w1', ...fileFields('pend') }));
  const ready = uid => updateDoc(doc(as(uid), base, 'pend'), { uploadState: 'ready', updatedAt: serverTimestamp(), updatedBy: uid });
  await assertFails(ready('w2'));
  await assertSucceeds(ready('w1'));
});

test('Storage : envoi par le propriétaire de la fiche, lecture selon partage et archives, révocation, pas de suppression', async () => {
  await seedDoc('up', item('up', {
    kind: 'file', ownerId: 'w1', parentId: 'team', ancestorIds: ['team'], shareMode: 'selected', sharedWithUids: ['w2'], shareSource: 'up',
    ...fileFields('up'),
  }));
  const path = `chantierDocs/${CODE}/up/plan.pdf`;
  const bytes = new Uint8Array([1, 2, 3, 4, 5]);
  await assertFails(uploadBytes(ref(storageAs('w2'), path), bytes, { contentType: 'application/pdf' }), 'pas propriétaire');
  await assertFails(uploadBytes(ref(storageAs('w1'), path), new Uint8Array([1, 2]), { contentType: 'application/pdf' }), 'taille déclarée');
  await assertFails(uploadBytes(ref(storageAs('w1'), path), bytes, { contentType: 'text/html' }), 'type déclaré');
  await assertFails(uploadBytes(ref(storageAs('w1'), `chantierDocs/${CODE}/up/autre.pdf`), bytes, { contentType: 'application/pdf' }), 'autre nom');
  // Point 17 : place réservée par le serveur (reserveDocumentUpload), impossible à poser soi-même.
  await assertFails(uploadBytes(ref(storageAs('w1'), path), bytes, { contentType: 'application/pdf' }), 'place non réservée');
  await assertFails(updateDoc(doc(as('w1'), base, 'up'), { quotaReserved: true, updatedAt: serverTimestamp(), updatedBy: 'w1' }), 'marque réservée au serveur');
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), base, 'up'), { quotaReserved: true }));
  await assertSucceeds(uploadBytes(ref(storageAs('w1'), path), bytes, { contentType: 'application/pdf' }));
  await assertFails(uploadBytes(ref(storageAs('w1'), path), bytes, { contentType: 'application/pdf' }), 'pas de remplacement');

  await assertSucceeds(getBytes(ref(storageAs('w1'), path)), 'propriétaire');
  await assertSucceeds(getBytes(ref(storageAs('w2'), path)), 'sélectionné');
  await assertSucceeds(getBytes(ref(storageAs('adm'), path)));
  await assertFails(getBytes(ref(storageAs('own'), path)), 'non sélectionné');
  await assertFails(getBytes(ref(storageAs('boss'), path)), 'entreprise sans adhésion');
  await assertFails(deleteObject(ref(storageAs('w1'), path)));

  // Archivé : seulement le propriétaire et les administrateurs.
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), base, 'up'), { archived: true }));
  await assertFails(getBytes(ref(storageAs('w2'), path)), 'archivé, même sélectionné');
  await assertSucceeds(getBytes(ref(storageAs('w1'), path)));
  await assertSucceeds(getBytes(ref(storageAs('dir'), path)));

  // Privé : propriétaire et administrateurs.
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), base, 'up'), { archived: false, shareMode: 'private', sharedWithUids: [] }));
  await assertFails(getBytes(ref(storageAs('w2'), path)), 'privé');
  await assertSucceeds(getBytes(ref(storageAs('adm'), path)));

  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `w1_${CODE}`), { status: 'revoked' });
  });
  await assertFails(getBytes(ref(storageAs('w1'), path)), 'propriétaire révoqué');
});

test('intérimaire et externe : fiches et fichiers partagés fermés après la date de fin', async () => {
  await env.withSecurityRulesDisabled(context => uploadBytes(
    ref(context.storage(), `chantierDocs/${CODE}/pub/plan.pdf`), new Uint8Array(5), { contentType: 'application/pdf' }));
  await seedDoc('pub', item('pub', { kind: 'file', ...fileFields('pub', { uploadState: 'ready' }) }));
  const seedEnd = (assignmentType, endAt) => env.withSecurityRulesDisabled(context => setDoc(
    doc(context.firestore(), 'chantier_members', `w1_${CODE}`), member('w1', { assignmentType, endAt })));
  const file = () => getBytes(ref(storageAs('w1'), `chantierDocs/${CODE}/pub/plan.pdf`));
  const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  for (const type of ['interim', 'external']) {
    await seedEnd(type, day(2));
    await assertSucceeds(getDoc(doc(as('w1'), base, 'pub')));
    await assertSucceeds(file());
    await seedEnd(type, day(-2));
    await assertFails(getDoc(doc(as('w1'), base, 'pub')));
    await assertFails(getDocs(chantierQuery('w1')));
    await assertFails(file());
  }
});
