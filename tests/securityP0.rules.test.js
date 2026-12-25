// Failles P0 de l'audit du 25 décembre 2026 : dépôt d'outils d'une autre entreprise (P0-01) et fichier piégé
// dans une feuille de planning (P0-02). Un test permanent par faille reproduite.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';

const code = 'CHT-SAFE22';
const depot = 'DEPOT-coVictime';
const today = new Date().toISOString().slice(0, 10);
const rights = value => ({
  canViewPlanning: value, canViewRequests: value, canViewReclamations: value, canViewWorkers: value,
  canViewTools: value, canViewPointage: value, canAddReclamation: value, canAddRequest: value,
});
let env;
const dbOf = uid => env.authenticatedContext(uid).firestore();
const seed = write => env.withSecurityRulesDisabled(context => write(context.firestore()));

const depotTool = extra => ({
  id: 'SN-1', name: 'Perforateur', projectCode: depot, companyId: 'coVictime', locationType: 'depot',
  teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', status: 'Disponible', createdByUid: 'patron', notes: [], ...extra,
});

async function seedMember(db, uid, projectCode, userIdNum, membership, user = {}) {
  await setDoc(doc(db, 'users', uid), {
    uid, status: 'approved', role: 'Compagnon', userIdNum, firstName: uid, name: uid,
    projectCode, activeChantierCode: projectCode, ...rights(true), ...user,
  });
  await setDoc(doc(db, 'chantier_members', `${uid}_${projectCode}`), {
    userUid: uid, userIdNum, projectCode, status: 'approved', chantierRole: 'member', terrainRole: 'compagnon', ...membership,
  });
}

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
    await seedMember(db, 'patron', code, 100, { chantierRole: 'admin' }, { companyId: 'coVictime', companyRole: 'company_admin' });
    await seedMember(db, 'chef', code, 200, { terrainRole: 'chef_equipe', teamId: 'team-a' });
    await seedMember(db, 'ouvrier', code, 300, { teamId: 'team-a' });
    await setDoc(doc(db, 'companies', 'coVictime'), { ownerUid: 'patron', effectivePlan: 'pro' });
    await setDoc(doc(db, 'equipment', 'au-depot'), depotTool());
    await setDoc(doc(db, 'equipment', 'sur-chantier'), depotTool({ projectCode: code, locationType: 'project', id: 'SN-2' }));
    // Chantier pirate déjà créé avec le code réservé du dépôt, en formule payante.
    await setDoc(doc(db, 'chantiers', depot), { code: depot, name: 'x', createdByUid: 'pirate', status: 'active', billingPlan: 'equipe' });
    await seedMember(db, 'pirate', depot, 900, { chantierRole: 'admin' }, { accountTier: 'creator' });
  });
});

// ---------- P0-01 ----------

// Inscription d'un compte créateur : profil, chantier et adhésion dans le même lot (comme handleRegister).
function signup(uid, projectCode) {
  const db = dbOf(uid);
  const id = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid, firestoreId: uid, id, userIdNum: id, name: 'Créateur', firstName: 'Test', sharePhone: false, language: 'fr',
    createdProjectCode: projectCode, role: 'Admin', team: 'Direction', status: 'approved', projectCode,
    activeChantierCode: projectCode, canCreateChantiers: true, accountTier: 'creator', createdChantiersCount: 1,
    joinedAt: today, restModeEnabled: true, ...rights(true), notifTabs: { planning: true },
  });
  batch.set(doc(db, 'chantiers', projectCode), {
    code: projectCode, name: 'Chantier', createdBy: uid, createdByUid: uid, createdAt: today, status: 'active', billingPlan: 'essentiel',
  });
  batch.set(doc(db, 'chantier_members', `${uid}_${projectCode}`), {
    userUid: uid, projectCode, chantierRole: 'admin', terrainRole: 'chef_equipe', status: 'approved',
  });
  return batch.commit();
}

test('P0-01 : le code réservé au dépôt d’une entreprise est refusé à l’inscription', async () => {
  await assertFails(signup('nouveau', 'DEPOT-coAutre'));
});

test('P0-01 : à l’inscription, seul le format CHT-XXXXXX est accepté', async () => {
  const refused = ['LIBRE-1', 'cht-ABCDEF', 'CHT-ABCDE', 'CHT-ABCDEFG', 'CHT-ABCDE0', 'CHT-ABCDE1', 'CHT-abcdef', 'xCHT-ABCDEF', 'CHT-ABC-EF'];
  for (const [index, projectCode] of refused.entries()) {
    await assertFails(signup(`refus-${index}`, projectCode));
  }
  await assertSucceeds(signup('accepte', 'CHT-AZ2345'));
});

test('P0-01 : un chantier au code du dépôt ne lit pas l’outil d’une autre entreprise', async () => {
  await assertFails(getDoc(doc(dbOf('pirate'), 'equipment', 'au-depot')));
});

test('P0-01 : un chantier au code du dépôt ne liste pas les outils d’une autre entreprise', async () => {
  await assertFails(getDocs(query(collection(dbOf('pirate'), 'equipment'), where('projectCode', '==', depot))));
});

test('P0-01 : un chantier au code du dépôt ne modifie pas l’outil d’une autre entreprise', async () => {
  await assertFails(updateDoc(doc(dbOf('pirate'), 'equipment', 'au-depot'), { name: 'Volé' }));
});

test('P0-01 : un chantier au code du dépôt ne supprime pas l’outil d’une autre entreprise', async () => {
  await assertFails(deleteDoc(doc(dbOf('pirate'), 'equipment', 'au-depot')));
});

test('P0-01 : un chantier au code du dépôt n’y ajoute aucun outil', async () => {
  await assertFails(setDoc(doc(dbOf('pirate'), 'equipment', 'intrus'), {
    id: 'SN-9', name: 'Intrus', projectCode: depot, createdByUid: 'pirate', teamId: null, assignedUid: null, notes: [],
  }));
});

test('P0-01 : locationType « depot » suffit à fermer l’accès chantier, même avec un code de chantier normal', async () => {
  await seed(db => setDoc(doc(db, 'equipment', 'incoherent'), depotTool({ projectCode: code, companyId: 'coAutre' })));
  const tool = doc(dbOf('patron'), 'equipment', 'incoherent');
  await assertFails(getDoc(tool));
  await assertFails(updateDoc(tool, { name: 'Volé' }));
  await assertFails(deleteDoc(tool));
});

test('P0-01 : le dépôt reste lisible par l’administrateur de son entreprise, les outils de chantier restent utilisables', async () => {
  const patron = dbOf('patron');
  await assertSucceeds(getDoc(doc(patron, 'equipment', 'au-depot')));
  const list = await assertSucceeds(getDocs(query(collection(patron, 'equipment'),
    where('companyId', '==', 'coVictime'), where('locationType', '==', 'depot'))));
  assert.deepEqual(list.docs.map(item => item.id), ['au-depot']);
  const onSite = await assertSucceeds(getDocs(query(collection(patron, 'equipment'), where('projectCode', '==', code))));
  assert.deepEqual(onSite.docs.map(item => item.id), ['sur-chantier']);
  await assertSucceeds(updateDoc(doc(patron, 'equipment', 'sur-chantier'), { name: 'Perforateur 2' }));
  await assertSucceeds(deleteDoc(doc(patron, 'equipment', 'sur-chantier')));
});

// ---------- P0-02 ----------

const base64 = text => Buffer.from(text).toString('base64');
const pdf = (size = 0) => `data:application/pdf;base64,${base64(`%PDF-1.7\n${'x'.repeat(size)}`)}`;
const script = base64('<script>alert(document.domain)</script>');
const html = `data:text/html;base64,${script}`;
const plan = (createdByUid, files, extra = {}) => ({
  projectCode: code, teamId: 'team-a', scopeType: 'team', isGlobalAdminBroadcast: false, createdByUid,
  targetUserId: 'all', targetUserIds: ['all'], assignedUserIds: [], date: today, formattedDate: today, createdAt: today,
  tasksList: [{ title: 'Pose', timeLabel: '08h00 - 17h00' }], files, ...extra,
});
const file = (data, name = 'plan.pdf') => ({ name, data });
const save = (uid, files, id = 'feuille', extra) => setDoc(doc(dbOf(uid), 'plans', id), plan(uid, files, extra));

test('P0-02 : un fichier HTML nommé « .pdf » est refusé sur une feuille de planning', async () => {
  await assertFails(save('chef', [file(html)]));
  await assertFails(save('patron', [file(html)]));
});

test('P0-02 : un contenu HTML annoncé comme application/pdf est refusé', async () => {
  await assertFails(save('chef', [file(`data:application/pdf;base64,${script}`)]));
});

test('P0-02 : aucun autre type ni aucune entrée mal formée n’est accepté', async () => {
  const refused = [
    `data:image/svg+xml;base64,${script}`, `data:text/html;x=application/pdf;base64,${base64('%PDF-1.7')}`,
    `data:text/html,${'<script>alert(1)</script>'.padEnd(60)}`, 'https://exemple.test/plan.pdf', '', null, 42,
  ];
  for (const [index, data] of refused.entries()) await assertFails(save('chef', [file(data)], `refus-${index}`));
  await assertFails(save('chef', ['plan.pdf'], 'refus-texte'));
  await assertFails(save('chef', [{ name: 'plan.pdf' }], 'refus-vide'));
});

test('P0-02 : un seul fichier piégé parmi d’autres suffit à refuser la feuille, quelle que soit sa place', async () => {
  // Toutes les tailles et toutes les places : les règles contrôlent par paliers.
  for (const size of [1, 2, 3, 4, 5, 7, 10, 11, 15, 20]) {
    await Promise.all(Array.from({ length: size }, (_, position) => assertFails(save('patron',
      Array.from({ length: size }, (_, index) => file(index === position ? html : pdf())), `place-${size}-${position}`))));
    await assertSucceeds(save('patron', Array.from({ length: size }, () => file(pdf())), `sain-${size}`));
  }
});

test('P0-02 : un fichier piégé ne peut pas être ajouté ensuite à une feuille existante', async () => {
  await assertSucceeds(save('chef', [file(pdf())]));
  await assertFails(updateDoc(doc(dbOf('chef'), 'plans', 'feuille'), { files: [file(pdf()), file(html)] }));
  await assertFails(updateDoc(doc(dbOf('patron'), 'plans', 'feuille'), { files: [file(html)] }));
  await assertSucceeds(updateDoc(doc(dbOf('chef'), 'plans', 'feuille'), { files: [file(pdf()), file(pdf(), 'b.pdf')] }));
});

test('P0-02 : les vrais PDF passent, y compris 20 fichiers, un gros fichier et une feuille nominative du chef', async () => {
  const twenty = Array.from({ length: 20 }, (_, index) => file(pdf(), `${index}.pdf`));
  const personal = { targetUserId: 300, targetUserIds: [300], assignedUserIds: [300], targetUserUid: 'ouvrier', targetName: 'Ouvrier' };
  await assertSucceeds(save('chef', [], 'sans-fichier'));
  await assertSucceeds(save('chef', twenty, 'vingt'));
  await assertSucceeds(save('patron', twenty, 'vingt-admin'));
  await assertSucceeds(save('chef', twenty, 'nominative', personal));
  await assertSucceeds(save('chef', [file(pdf(590 * 1024))], 'gros'));
  await assertFails(save('chef', [...twenty, file(pdf())], 'vingt-et-un'));
  await assertSucceeds(updateDoc(doc(dbOf('chef'), 'plans', 'sans-fichier'), { files: twenty }));
  // Une feuille par destinataire dans le même envoi, comme l'application.
  const db = dbOf('chef');
  const batch = writeBatch(db);
  for (let index = 0; index < 6; index += 1) batch.set(doc(db, 'plans', `envoi-${index}`), plan('chef', twenty, personal));
  await assertSucceeds(batch.commit());
});

test('P0-02 : une ancienne feuille reste modifiable et supprimable sans toucher à ses fichiers', async () => {
  await seed(db => setDoc(doc(db, 'plans', 'ancienne'), plan('chef', [file(html)])));
  const old = doc(dbOf('chef'), 'plans', 'ancienne');
  await assertSucceeds(updateDoc(old, { formattedDate: 'demain' }));
  await assertSucceeds(updateDoc(old, { files: [] }));
  await assertSucceeds(deleteDoc(old));
});
