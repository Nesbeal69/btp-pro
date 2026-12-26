// Onglet Quitus : règles Firestore (quitusForms, quitus) et Storage (quitus/...).
// Lancement : npm run test:quitus-rules (émulateurs Firestore + Storage).
import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, deleteField, query, serverTimestamp, setDoc, updateDoc, writeBatch,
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
    await setDoc(doc(db, 'chantiers', CODE), { code: CODE, status: 'active', mode: 'company', companyId: 'co-1', billingPlan: 'pro' });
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

test('dossier « reclamations » : utilisable sans être enregistré, fermé une fois archivé', async () => {
  await seedClaim();
  const link = linkOf('draft', { quitusFolderId: 'reclamations' });
  await assertFails(createLinked('gone', { quitus: { formId: 'reclamations' }, link }));
  await assertSucceeds(createLinked('w1', { quitus: { formId: 'reclamations' }, link }));
  await assertFails(setDoc(doc(as('w1'), forms, 'reclamations'), formData('w1')));
  await assertSucceeds(setDoc(doc(as('adm'), forms, 'reclamations'), { ...formData('adm'), header: { title: 'T' } }));
  await assertSucceeds(setDoc(doc(as('w1'), base, 'n1'), draft('w1', { formId: 'reclamations' })));
  await assertSucceeds(updateDoc(doc(as('adm'), forms, 'reclamations'), { archived: true, updatedAt: serverTimestamp(), updatedBy: 'adm' }));
  await assertFails(setDoc(doc(as('w1'), base, 'n2'), draft('w1', { formId: 'reclamations' })));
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

// --- Réclamation liée -------------------------------------------------------------------------------------------
const claimAt = db => doc(db, 'reclamations', 'r1');
const linkOf = (status, extra = {}) => ({ quitusId: 'q1', quitusFolderId: 'f', quitusStatus: status, ...extra });
const seedClaim = (extra = {}) => env.withSecurityRulesDisabled(async context => {
  const db = context.firestore();
  // w1 : auteur de la réclamation ; w2 : membre du chantier qui ne la voit pas.
  await setDoc(claimAt(db), { projectCode: CODE, status: 'À faire', observation: 'Fuite', passages: [], teamId: 'team-x', targetTeamIds: ['team-x'], scopeType: 'team', createdBy: 'W1', createdByUid: 'w1', ...extra });
  for (const uid of ['w1', 'w2']) await updateDoc(doc(db, 'users', uid), { canViewReclamations: uid === 'w1' });
});
const createLinked = (uid, { quitus = {}, link = linkOf('draft') } = {}) => {
  const db = as(uid);
  const batch = writeBatch(db);
  batch.set(doc(db, base, 'q1'), draft(uid, { reclamationId: 'r1', ...quitus }));
  if (link) batch.update(claimAt(db), link);
  return batch.commit();
};
const signLinked = (uid, link = linkOf('signed')) => {
  const db = as(uid);
  const batch = writeBatch(db);
  batch.update(doc(db, base, 'q1'), sign(uid));
  batch.update(claimAt(db), link);
  return batch.commit();
};

test('réclamation : liée des deux côtés à la fois, par qui peut la mettre à jour', async () => {
  await seedClaim();
  await assertFails(createLinked('w1', { link: null }));
  await assertFails(createLinked('w2'));
  await assertFails(createLinked('w1', { quitus: { reclamationId: 'autre' } }));
  await assertFails(createLinked('w1', { link: linkOf('signed') }));
  await assertFails(createLinked('w1', { link: linkOf('draft', { quitusFolderId: 'autre' }) }));
  await assertFails(createLinked('w1', { link: linkOf('draft', { status: 'Fait' }) }));
  await assertFails(updateDoc(claimAt(as('w1')), linkOf('draft', { quitusId: 'd1' })));
  await assertSucceeds(createLinked('w1'));
  // Déjà liée : ni second quitus, ni statut inventé, ni lien effacé tant que le quitus existe.
  const db = as('w1');
  const second = writeBatch(db);
  second.set(doc(db, base, 'q2'), draft('w1', { reclamationId: 'r1' }));
  second.update(claimAt(db), linkOf('draft', { quitusId: 'q2' }));
  await assertFails(second.commit());
  await assertFails(updateDoc(claimAt(as('adm')), { quitusStatus: 'signed' }));
  await assertFails(updateDoc(claimAt(as('adm')), { quitusId: deleteField(), quitusStatus: deleteField() }));
  await assertFails(updateDoc(doc(as('w1'), base, 'q1'), edit('w1', { reclamationId: 'autre' })));
});

test('réclamation : la signature met le statut à jour, même par un membre qui ne la voit pas, puis tout est figé', async () => {
  await seedClaim();
  await assertSucceeds(createLinked('w1'));
  await assertFails(getDoc(claimAt(as('w2'))));
  await assertFails(signLinked('gone'));
  await assertFails(signLinked('w2', linkOf('signed', { status: 'Fait' })));
  await assertSucceeds(signLinked('w2'));
  await assertFails(updateDoc(claimAt(as('adm')), { quitusStatus: 'draft' }));
  await assertFails(updateDoc(claimAt(as('adm')), { quitusId: deleteField(), quitusStatus: deleteField() }));
  await assertFails(deleteDoc(doc(as('adm'), base, 'q1')));
  // La mise à jour habituelle reste possible, avec ou sans quitus signé.
  await assertSucceeds(updateDoc(claimAt(as('w1')), { status: 'Fait', passages: [{ status: 'Fait', details: 'ok', photoPath: 'x' }] }));
});

test('réclamation : brouillon supprimé et lien retiré ensemble, dossier gardé', async () => {
  await seedClaim();
  await assertSucceeds(createLinked('w1'));
  await assertFails(deleteDoc(doc(as('w1'), base, 'q1')));
  const remove = (uid, changes) => {
    const db = as(uid);
    const batch = writeBatch(db);
    batch.delete(doc(db, base, 'q1'));
    batch.update(claimAt(db), changes);
    return batch.commit();
  };
  const released = { quitusId: deleteField(), quitusStatus: deleteField() };
  await assertFails(remove('w1', { ...released, quitusFolderId: deleteField() }));
  await assertFails(remove('w2', released));
  await assertSucceeds(remove('del', released));
  await assertSucceeds(createLinked('w1'));
  // Réclamation purgée : le brouillon reste supprimable et signable seul.
  await env.withSecurityRulesDisabled(context => deleteDoc(claimAt(context.firestore())));
  await assertSucceeds(deleteDoc(doc(as('w1'), base, 'q1')));
});

test('réclamation : aucun lien à la création, rien sur un chantier archivé', async () => {
  await seedClaim();
  const claim = { projectCode: CODE, status: 'À faire', observation: 'x', createdBy: 'A', createdByUid: 'adm', teamId: null, targetTeamIds: [], scopeType: 'project' };
  await assertSucceeds(setDoc(doc(as('adm'), 'reclamations', 'n1'), claim));
  await assertFails(setDoc(doc(as('adm'), 'reclamations', 'n2'), { ...claim, ...linkOf('signed') }));
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'chantiers', CODE), { status: 'archived' }));
  await assertFails(createLinked('w1'));
});

test('réclamation créée avec une photo : seulement dans son propre dossier, chemin figé ensuite', async () => {
  const claim = { projectCode: CODE, status: 'À faire', observation: 'x', createdBy: 'A', createdByUid: 'adm', teamId: null, targetTeamIds: [], scopeType: 'project', passages: [] };
  const create = (id, photoPath) => setDoc(doc(as('adm'), 'reclamations', id), { ...claim, photoPath });
  for (const path of [`reclamations/${CODE}/autre/a.jpg`, 'reclamations/AUTRE/p1/a.jpg', `quitus/${CODE}/p1/a.jpg`, `reclamations/${CODE}/p1/../a.jpg`, 'https://exemple.fr/a.jpg', '', 3, null]) {
    await assertFails(create('p1', path));
  }
  const path = `reclamations/${CODE}/p1/0a1b-2c.jpg`;
  await assertSucceeds(create('p1', path));
  await assertSucceeds(uploadBytes(ref(files('adm'), path), new Uint8Array([1]), { contentType: 'image/jpeg' }));
  await assertFails(updateDoc(doc(as('adm'), 'reclamations', 'p1'), { photoPath: `reclamations/${CODE}/p1/b.jpg` }));
  await assertSucceeds(updateDoc(doc(as('adm'), 'reclamations', 'p1'), { observation: 'y' }));
});

test('dossier des réclamations : réglé par un responsable', async () => {
  const flag = (uid, value) => updateDoc(doc(as(uid), forms, 'f'), { forReclamations: value, updatedAt: serverTimestamp(), updatedBy: uid });
  await assertFails(flag('w1', true));
  await assertFails(flag('del', 'oui'));
  await assertSucceeds(flag('del', true));
});

test('photo de réclamation : vue et envoyée par qui voit la réclamation, jamais remplacée ni supprimée', async () => {
  await seedClaim();
  const jpeg = { contentType: 'image/jpeg' };
  const bytes = new Uint8Array([1, 2, 3]);
  const at = (uid, name = 'a.jpg', id = 'r1', code = CODE) => ref(files(uid), `reclamations/${code}/${id}/${name}`);
  for (const uid of ['w2', 'gone', 'other']) await assertFails(uploadBytes(at(uid), bytes, jpeg));
  await assertFails(uploadBytes(at('w1'), bytes, { contentType: 'text/html' }));
  await assertFails(uploadBytes(at('w1'), new Uint8Array(5 * 1024 * 1024), jpeg));
  await assertFails(uploadBytes(at('w1', 'a.jpg', 'absente'), bytes, jpeg));
  await assertFails(uploadBytes(at('adm', 'a.jpg', 'r1', 'AUTRE'), bytes, jpeg));
  await assertSucceeds(uploadBytes(at('w1'), bytes, jpeg));
  await assertFails(uploadBytes(at('w1'), bytes, jpeg));
  await assertFails(deleteObject(at('adm')));
  await assertSucceeds(getBytes(at('adm')));
  for (const uid of ['w2', 'gone', 'other']) await assertFails(getBytes(at(uid)));
  const member = extra => env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'chantier_members', `w2_${CODE}`), extra));
  await member({ teamId: 'team-x' });
  await assertSucceeds(getBytes(at('w2')));
  await member({ teamId: 'team-y', canDispatchReclamations: true, allowedTeamIds: ['team-z'] });
  await assertFails(getBytes(at('w2')));
  await member({ allowedTeamIds: ['team-x'] });
  await assertSucceeds(getBytes(at('w2')));
});

test('réclamation : chef d’équipe, équipier autorisé et répartiteur lient un quitus ; un simple équipier non', async () => {
  const setup = async (member, user = {}) => {
    await seedClaim({ createdByUid: 'autre' });
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await deleteDoc(doc(db, base, 'q1'));
      for (const id of ['team-x', 'team-y']) await setDoc(doc(db, 'chantier_teams', id), { projectCode: CODE, name: id, status: 'active' });
      await setDoc(doc(db, 'chantier_members', `w2_${CODE}`), { userUid: 'w2', projectCode: CODE, status: 'approved', chantierRole: 'member', terrainRole: 'compagnon', ...member });
      await updateDoc(doc(db, 'users', 'w2'), { canViewReclamations: false, canAddReclamation: false, ...user });
    });
  };
  await setup({ teamId: 'team-x' }, { canViewReclamations: true });
  await assertFails(createLinked('w2'));
  await setup({ teamId: 'team-y', terrainRole: 'chef_equipe' });
  await assertFails(createLinked('w2'));
  await setup({ teamId: 'team-x', terrainRole: 'chef_equipe' });
  await assertSucceeds(createLinked('w2'));
  await setup({ teamId: 'team-x' }, { canViewReclamations: true, canAddReclamation: true });
  await assertSucceeds(createLinked('w2'));
  await setup({ canDispatchReclamations: true, allowedTeamIds: ['team-x'] });
  await assertSucceeds(createLinked('w2'));
  await setup({ canDispatchReclamations: true, allowedTeamIds: ['team-y'] });
  await assertFails(createLinked('w2'));
  await setup({ terrainRole: 'direction_chantier' });
  await assertSucceeds(createLinked('w2'));
  // Cas le plus lourd : coordination, cinq équipes ciblées, sans liste d'équipes permises.
  const five = ['team-x', 'team-y', 'team-1', 'team-2', 'team-3'];
  await setup({ canDispatchReclamations: true, terrainRole: 'bureau_coordination' });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const id of five) await setDoc(doc(db, 'chantier_teams', id), { projectCode: CODE, name: id, status: 'active' });
    await updateDoc(claimAt(db), { targetTeamIds: five });
  });
  await assertSucceeds(createLinked('w2'));
  // Administrateur de l'entreprise du chantier, sans adhésion administrateur.
  await setup({}, { companyId: 'c1', companyRole: 'company_admin' });
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'chantiers', CODE), { mode: 'company', companyId: 'c1' }));
  await assertSucceeds(createLinked('w2'));
});

test('formule : tout est fermé en Essentiel, même au responsable, puis rouvert dès Équipe avec les mêmes droits', async () => {
  const setPlan = billingPlan => env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'chantiers', CODE), { billingPlan }));
  const jpeg = { contentType: 'image/jpeg' };
  const photo = uid => ref(files(uid), `quitus/${CODE}/d1/plan.jpg`);
  await assertSucceeds(uploadBytes(photo('w1'), new Uint8Array([1]), jpeg));
  await setPlan('essentiel');
  for (const uid of ['adm', 'del', 'w1']) {
    await assertFails(getDoc(doc(as(uid), base, 's1')));
    await assertFails(getDocs(query(collection(as(uid), base), limit(50))));
    await assertFails(getDocs(query(collection(as(uid), forms), limit(100))));
    await assertFails(setDoc(doc(as(uid), forms, 'n'), formData(uid)));
    await assertFails(setDoc(doc(as(uid), base, 'n'), draft(uid)));
    await assertFails(updateDoc(doc(as(uid), base, 'd1'), edit(uid)));
    await assertFails(updateDoc(doc(as(uid), base, 'd1'), sign(uid)));
    await assertFails(deleteDoc(doc(as(uid), base, 'd1')));
    await assertFails(getBytes(photo(uid)));
  }
  for (const plan of ['equipe', 'pro', 'entreprise']) {
    await setPlan(plan);
    await assertSucceeds(getDoc(doc(as('w1'), base, 's1')));
    await assertSucceeds(getBytes(photo('w1')));
    await assertSucceeds(setDoc(doc(as('del'), forms, plan), formData('del')));
    await assertFails(setDoc(doc(as('w1'), forms, `${plan}-w1`), formData('w1')));
    await assertSucceeds(setDoc(doc(as('w1'), base, plan), draft('w1')));
  }
});
