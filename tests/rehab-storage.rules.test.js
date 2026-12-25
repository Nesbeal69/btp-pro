import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadString } from 'firebase/storage';
import { createServer } from 'vite';

let env;
let server;
let createStore;
let importMigration;
const ownerId = 'rehab-owner';
const rehabToken = { rehab: true };
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-btp-pro-team-rules-test',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
    storage: { rules: await readFile(new URL('../storage.rules', import.meta.url), 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const uid of [ownerId, 'admin', 'worker', 'pending']) {
      await setDoc(doc(db, 'users', uid), { status: 'approved' });
      await setDoc(doc(db, 'chantier_members', `${uid}_SITE-1`), { userUid: uid, projectCode: 'SITE-1', status: uid === 'pending' ? 'pending' : 'approved', chantierRole: uid === ownerId || uid === 'admin' ? 'admin' : 'member' });
    }
    await setDoc(doc(db, 'chantiers', 'SITE-1'), { code: 'SITE-1', mode: 'individual', ownerId: 'admin' });
  });
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ createFirestoreMigrationStore: createStore } = await server.ssrLoadModule('/src/modules/rehab/firestoreMigration.ts'));
  ({ importMigration } = await server.ssrLoadModule('/src/modules/rehab/persistence.ts'));
});
after(async () => { await server?.close(); await env?.cleanup(); });

test('les preuves sont privées et immuables', async () => {
  const owner = env.authenticatedContext(ownerId, rehabToken).storage();
  const member = env.authenticatedContext('worker').storage();
  const admin = env.authenticatedContext('admin').storage();
  const pending = env.authenticatedContext('pending').storage();
  const path = `rehab/SITE-1/${ownerId}/test-image`;
  const data = 'data:image/png;base64,aGVsbG8=';
  await assertSucceeds(uploadString(ref(owner, path), data, 'data_url'));
  await assertSucceeds(getBytes(ref(owner, path)));
  await assertFails(getBytes(ref(admin, path)));
  await assertFails(getBytes(ref(member, path)));
  await assertFails(getBytes(ref(pending, path)));
  await assertFails(uploadString(ref(owner, path), data, 'data_url'));
  await assertFails(deleteObject(ref(owner, path)));
  await assertFails(uploadString(ref(owner, `rehab/SITE-2/${ownerId}/x`), data, 'data_url'));
  await assertFails(uploadString(ref(owner, 'rehab/SITE-1/admin/x'), data, 'data_url'));
  await assertFails(uploadString(ref(member, 'rehab/SITE-1/worker/x'), data, 'data_url'));
});

test('la migration réelle conserve signature et photo et refuse les remplacements', async () => {
  const context = env.authenticatedContext(ownerId, rehabToken);
  const store = createStore(context.firestore(), context.storage(), () => ownerId);
  const photo = 'data:image/jpeg;base64,aGVsbG8=';
  const signature = 'data:image/png;base64,d29ybGQ=';
  const task = { id: 't1', titre: 'Test', type: 'standard', sousEtapes: [], faite: false, photos: [{ id: 'p', dataUrl: photo }], quitus: { signePar: 'Locataire', date: '2026-01-01', signatureDataUrl: signature } };
  const local = { logements: [{ id: 'h1', batiment: 'A', cage: '', etage: '1', numero: '1', typologie: '', locataire: '', telephone: '', consignes: '', taches: [task] }], presets: [], quitusModels: [{ id: 'm1', nom: 'Test', sections: [] }] };
  assert.deepEqual(await importMigration('site-1', local, store), { imported: 3, conflicts: 0 });
  const remote = await store.read('SITE-1');
  assert.deepEqual(remote.tasks[0].tache, task);
  assert.deepEqual(await importMigration('SITE-1', local, store), { imported: 0, conflicts: 0 });
  const changed = structuredClone(local);
  changed.logements[0].taches[0].quitus.signePar = 'Autre';
  assert.deepEqual(await importMigration('SITE-1', changed, store), { imported: 0, conflicts: 1 });
  assert.deepEqual((await store.read('SITE-1')).tasks[0].tache.quitus, task.quitus);
  const saved = await getDoc(doc(context.firestore(), 'chantiers', 'SITE-1', 'rehabHousing', 'h1', 'tasks', 't1'));
  assert.equal(typeof saved.data().payload.quitus.signatureDataUrl.__rehabMedia, 'string');
  for (const uid of ['admin', 'worker']) {
    const outsider = env.authenticatedContext(uid).firestore();
    await assertFails(getDoc(doc(outsider, 'chantiers', 'SITE-1', 'rehabHousing', 'h1')));
    await assertFails(getDoc(doc(outsider, 'chantiers', 'SITE-1', 'rehabHousing', 'h1', 'tasks', 't1')));
    await assertFails(getDoc(doc(outsider, 'chantiers', 'SITE-1', 'rehabQuitusModels', 'm1')));
    await assertFails(setDoc(doc(outsider, 'chantiers', 'SITE-1', 'rehabQuitusModels', 'other'), { payload: { id: 'other' } }));
  }
});

test('deux logements concurrents de même adresse ne sont pas créés en double', async () => {
  const context = env.authenticatedContext(ownerId, rehabToken);
  const store = createStore(context.firestore(), context.storage(), () => ownerId);
  const base = { batiment: 'B', cage: '', etage: '1', numero: '2', typologie: '', locataire: '', telephone: '', consignes: '' };
  const results = await Promise.all([
    store.createHousing('SITE-1', { ...base, id: 'h2' }),
    store.createHousing('SITE-1', { ...base, id: 'h3' }),
  ]);
  assert.deepEqual(results.sort(), [false, true]);
});
