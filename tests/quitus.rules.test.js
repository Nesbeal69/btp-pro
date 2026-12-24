// Onglet Quitus : règles Firestore (quitusForms, quitus) et Storage (quitus/...).
// Lancement : npm run test:quitus-rules (émulateurs Firestore + Storage).
import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';

const CODE = 'SITE-Q';
const base = `chantiers/${CODE}/quitus`;
const forms = `chantiers/${CODE}/quitusForms`;
const sections = [{ id: 's', title: 'S', fields: [{ id: 'a', type: 'text', label: 'L', required: false }] }];
const png = 'data:image/png;base64,iVBORw0KGgo=';
let env;
const as = uid => env.authenticatedContext(uid).firestore();
const files = uid => env.authenticatedContext(uid).storage();
const draft = (uid, extra = {}) => ({
  title: 'T', place: { client: 'C', building: '', floor: '', apartment: '' }, answers: {}, sections, formId: 'f', formName: 'F',
  status: 'draft', revision: 1, createdBy: uid, createdByName: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: uid, ...extra,
});
const edit = (uid, extra = {}) => ({ answers: { a: 'x' }, revision: 2, updatedAt: serverTimestamp(), updatedBy: uid, ...extra });
const sign = (uid, extra = {}) => edit(uid, { status: 'signed', signerName: 'Client', signature: png, signedAt: serverTimestamp(), signedBy: uid, ...extra });
const formData = uid => ({ name: 'F', sections, updatedAt: serverTimestamp(), updatedBy: uid });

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
    const members = { adm: { chantierRole: 'admin' }, w1: {}, w2: {}, del: { canManageQuitus: true }, gone: { status: 'revoked', canManageQuitus: true } };
    for (const [uid, extra] of Object.entries(members)) {
      await setDoc(doc(db, 'users', uid), { status: 'approved', companyId: 'co-1', companyRole: 'member' });
      await setDoc(doc(db, 'chantier_members', `${uid}_${CODE}`), { userUid: uid, projectCode: CODE, status: 'approved', chantierRole: 'member', terrainRole: 'compagnon', ...extra });
    }
    await setDoc(doc(db, 'users', 'other'), { status: 'approved' });
    const stored = { ...draft('w1'), createdAt: new Date(), updatedAt: new Date() };
    await setDoc(doc(db, base, 'd1'), stored);
    await setDoc(doc(db, base, 's1'), { ...stored, status: 'signed', signerName: 'Client', signature: png, signedAt: new Date(), signedBy: 'w1' });
    await setDoc(doc(db, forms, 'f'), { name: 'F', sections, updatedAt: new Date(), updatedBy: 'adm' });
  });
});

test('formulaires : lus par les membres, écrits par les administrateurs', async () => {
  await assertSucceeds(getDocs(query(collection(as('w1'), forms), limit(100))));
  await assertFails(getDoc(doc(as('other'), forms, 'f')));
  await assertFails(setDoc(doc(as('w1'), forms, 'n'), formData('w1')));
  await assertFails(deleteDoc(doc(as('w1'), forms, 'f')));
  await assertSucceeds(setDoc(doc(as('adm'), forms, 'n'), formData('adm')));
  await assertFails(setDoc(doc(as('adm'), forms, 'n'), { ...formData('adm'), extra: 1 }));
  await assertFails(deleteDoc(doc(as('adm'), forms, 'f')));
  await assertFails(updateDoc(doc(as('w1'), forms, 'f'), { archived: true, updatedAt: serverTimestamp(), updatedBy: 'w1' }));
  await assertFails(updateDoc(doc(as('adm'), forms, 'f'), { archived: 'oui', updatedAt: serverTimestamp(), updatedBy: 'adm' }));
  await assertSucceeds(updateDoc(doc(as('adm'), forms, 'f'), { archived: true, updatedAt: serverTimestamp(), updatedBy: 'adm' }));
});

test('droit délégué : donné par un administrateur, dossiers et brouillons gérés, jamais un quitus signé', async () => {
  const member = (uid, of = uid) => doc(as(uid), 'chantier_members', `${of}_${CODE}`);
  await assertSucceeds(setDoc(doc(as('del'), forms, 'n'), formData('del')));
  await assertSucceeds(updateDoc(doc(as('del'), forms, 'f'), { archived: true, updatedAt: serverTimestamp(), updatedBy: 'del' }));
  await assertSucceeds(deleteDoc(doc(as('del'), base, 'd1')));
  await assertFails(deleteDoc(doc(as('del'), base, 's1')));
  await assertFails(setDoc(doc(as('gone'), forms, 'x'), formData('gone')));
  await assertFails(updateDoc(member('w1'), { canManageQuitus: true }));
  await assertFails(updateDoc(member('del', 'w1'), { canManageQuitus: true }));
  await assertFails(updateDoc(member('adm', 'w1'), { canManageQuitus: 'oui' }));
  await assertSucceeds(updateDoc(member('adm', 'w1'), { canManageQuitus: true }));
  await assertSucceeds(setDoc(doc(as('w1'), forms, 'w'), formData('w1')));
  await assertSucceeds(updateDoc(member('adm', 'del'), { canManageQuitus: false }));
  await assertFails(setDoc(doc(as('del'), forms, 'z'), formData('del')));
});

test('dossier obligatoire : existant et non archivé ; un brouillon déjà créé reste modifiable', async () => {
  for (const formId of ['absent', 'template-reception', '']) await assertFails(setDoc(doc(as('w1'), base, 'n'), draft('w1', { formId })));
  await assertFails(updateDoc(doc(as('w1'), base, 'd1'), edit('w1', { formId: 'autre' })));
  await assertSucceeds(updateDoc(doc(as('adm'), forms, 'f'), { archived: true, updatedAt: serverTimestamp(), updatedBy: 'adm' }));
  await assertFails(setDoc(doc(as('w1'), base, 'n'), draft('w1')));
  await assertSucceeds(updateDoc(doc(as('w1'), base, 'd1'), edit('w1')));
  await assertSucceeds(updateDoc(doc(as('adm'), forms, 'f'), { archived: false, updatedAt: serverTimestamp(), updatedBy: 'adm' }));
  await assertSucceeds(setDoc(doc(as('w1'), base, 'n'), draft('w1')));
});

test('lecture : membres approuvés seulement, 50 quitus par requête au plus', async () => {
  const list = (uid, size) => getDocs(query(collection(as(uid), base), orderBy('createdAt', 'desc'), limit(size)));
  await assertSucceeds(list('w2', 50));
  await assertFails(list('w2', 51));
  await assertFails(list('gone', 50));
  await assertFails(list('other', 50));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), base, 'd1')));
});

test('création : brouillon à son nom uniquement', async () => {
  await assertSucceeds(setDoc(doc(as('w2'), base, 'n1'), draft('w2')));
  await assertFails(setDoc(doc(as('w2'), base, 'n2'), draft('w1')));
  await assertFails(setDoc(doc(as('w2'), base, 'n3'), draft('w2', { status: 'signed' })));
  await assertFails(setDoc(doc(as('w2'), base, 'n4'), draft('w2', { createdAt: new Date(0) })));
  await assertFails(setDoc(doc(as('gone'), base, 'n5'), draft('gone')));
});

test('brouillon : tout membre le complète, sans changer sa structure ni partir d’une version dépassée', async () => {
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), edit('w2', { sections: [] })));
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), edit('w2', { createdBy: 'w2' })));
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), edit('w2', { createdAt: serverTimestamp() })));
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), edit('w2', { signature: png })));
  await assertSucceeds(updateDoc(doc(as('w2'), base, 'd1'), edit('w2')));
  await assertFails(updateDoc(doc(as('w1'), base, 'd1'), edit('w1')));
});

test('signature : complète et datée par le serveur, puis plus rien ne change', async () => {
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), sign('w2', { signerName: '' })));
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), sign('w2', { signature: 'x' })));
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), sign('w2', { signedAt: new Date(0) })));
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), sign('w2', { signedBy: 'w1' })));
  await assertSucceeds(updateDoc(doc(as('w2'), base, 'd1'), sign('w2')));
  for (const uid of ['w1', 'adm']) {
    await assertFails(updateDoc(doc(as(uid), base, 'd1'), edit(uid, { revision: 3 })));
    await assertFails(deleteDoc(doc(as(uid), base, 's1')));
  }
});

test('suppression : brouillon, par son auteur ou un administrateur ; rien sur un chantier archivé', async () => {
  await assertFails(deleteDoc(doc(as('w2'), base, 'd1')));
  await assertSucceeds(deleteDoc(doc(as('w1'), base, 'd1')));
  await assertSucceeds(setDoc(doc(as('w1'), base, 'd2'), draft('w1')));
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'chantiers', CODE), { status: 'archived' }));
  await assertFails(deleteDoc(doc(as('adm'), base, 'd2')));
  await assertFails(updateDoc(doc(as('w1'), base, 'd2'), edit('w1')));
  await assertFails(setDoc(doc(as('adm'), forms, 'n'), formData('adm')));
});

test('en-tête : réglé par un responsable, valeurs et logo contrôlés, copié à la signature puis figé', async () => {
  const logo = `quitusLogos/${CODE}/f/a.jpg`;
  const header = { logo, company: 'Martel', address: 'A', phone: '1', email: 'e', siret: 's', extra: 'x', title: 't', intro: 'i', footer: 'f', hideFooter: true };
  await assertSucceeds(setDoc(doc(as('adm'), forms, 'f'), { ...formData('adm'), header }));
  await assertFails(setDoc(doc(as('w1'), forms, 'f'), { ...formData('w1'), header }));
  const wrong = [{ autre: 'x' }, { company: 'x'.repeat(121) }, { company: 1 }, { hideFooter: 'oui' }, { logo: 'quitusLogos/AUTRE/f/a.jpg' }, { logo: 'https://exemple.test/a.jpg' }, 'x'];
  for (const value of wrong) {
    await assertFails(setDoc(doc(as('adm'), forms, 'f'), { ...formData('adm'), header: value }));
    await assertFails(updateDoc(doc(as('w2'), base, 'd1'), sign('w2', { header: value })));
  }
  await assertFails(updateDoc(doc(as('w2'), base, 'd1'), edit('w2', { header })));
  await assertSucceeds(updateDoc(doc(as('w2'), base, 'd1'), sign('w2', { header })));
  await assertFails(updateDoc(doc(as('adm'), base, 'd1'), { header: { company: 'Autre' } }));
});

test('logo : envoyé une fois par la personne qui l’a enregistré dans le dossier, jamais remplacé ni supprimé', async () => {
  const jpeg = { contentType: 'image/jpeg' };
  const bytes = new Uint8Array([1, 2, 3]);
  const at = (uid, name = 'a.jpg', folder = 'f') => ref(files(uid), `quitusLogos/${CODE}/${folder}/${name}`);
  await assertFails(uploadBytes(at('adm'), bytes, jpeg));
  await assertSucceeds(setDoc(doc(as('del'), forms, 'f'), { ...formData('del'), header: { logo: `quitusLogos/${CODE}/f/a.jpg` } }));
  await assertFails(uploadBytes(at('w1'), bytes, jpeg));
  await assertFails(uploadBytes(at('del', 'b.jpg'), bytes, jpeg));
  await assertFails(uploadBytes(at('del'), bytes, { contentType: 'image/svg+xml' }));
  await assertFails(uploadBytes(at('del'), new Uint8Array(1024 * 1024), jpeg));
  await assertSucceeds(uploadBytes(at('del'), bytes, jpeg));
  await assertFails(uploadBytes(at('del'), bytes, jpeg));
  await assertFails(deleteObject(at('adm')));
  await assertSucceeds(getBytes(at('w1')));
  for (const uid of ['gone', 'other']) await assertFails(getBytes(at(uid)));
});

test('photos : modifiables en brouillon, figées une fois le quitus signé', async () => {
  const jpeg = { contentType: 'image/jpeg' };
  const bytes = new Uint8Array([1, 2, 3]);
  const at = (uid, path) => ref(files(uid), `quitus/${CODE}/${path}`);
  await assertSucceeds(uploadBytes(at('w2', 'd1/a.jpg'), bytes, jpeg));
  await assertFails(uploadBytes(at('w2', 'd1/a.jpg'), bytes, jpeg));
  await assertFails(uploadBytes(at('w2', 'd1/b.jpg'), bytes, { contentType: 'text/html' }));
  await assertFails(uploadBytes(at('w2', 's1/a.jpg'), bytes, jpeg));
  await assertFails(uploadBytes(at('w2', 'absent/a.jpg'), bytes, jpeg));
  await assertFails(uploadBytes(at('gone', 'd1/c.jpg'), bytes, jpeg));
  await assertSucceeds(getBytes(at('w1', 'd1/a.jpg')));
  await assertFails(getBytes(at('other', 'd1/a.jpg')));
  await assertSucceeds(updateDoc(doc(as('w2'), base, 'd1'), sign('w2')));
  await assertFails(deleteObject(at('adm', 'd1/a.jpg')));
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), base, 'd1'), { status: 'draft' }));
  await assertSucceeds(deleteObject(at('w2', 'd1/a.jpg')));
});
