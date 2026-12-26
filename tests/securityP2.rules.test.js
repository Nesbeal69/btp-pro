// P2 de l'audit du 25 décembre 2026 : demandes corrigées par leur auteur, quitus selon un droit, photos figées à l'archivage.
import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';
import assert from 'node:assert/strict';
import { SITE_LEAD_FILTERS } from '../src/utils/projectOverview.js';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';

const code = 'CHT-PDEUX2';
const jpeg = { contentType: 'image/jpeg' };
const people = {
  patron: { chantierRole: 'admin', terrainRole: 'compagnon' },
  chef: { terrainRole: 'chef_equipe', teamId: 'team-a', canViewQuitus: false },
  ana: { terrainRole: 'compagnon', teamId: 'team-a' },
  bob: { terrainRole: 'compagnon', teamId: 'team-a' },
  sousTraitant: { terrainRole: 'intervenant' },
  sousTraitantOuvert: { terrainRole: 'intervenant', canViewQuitus: true },
  ferme: { terrainRole: 'compagnon', canViewQuitus: false },
  delegue: { terrainRole: 'compagnon', canViewQuitus: false, canManageQuitus: true },
};
let env;
const dbOf = uid => env.authenticatedContext(uid).firestore();
const filesOf = uid => env.authenticatedContext(uid).storage();
const seed = write => env.withSecurityRulesDisabled(context => write(context.firestore(), context));
const request = (uid, extra = {}) => ({
  items: 'Vis', quantity: 2, urgency: 'Normal', description: '', attachmentName: '', attachmentData: '', projectCode: code,
  teamId: 'team-a', scopeType: 'team', createdByUid: uid, requesterUid: uid, requester: uid, requesterId: null,
  status: 'En attente', createdAt: '2026-12-26', receivedDate: null, ...extra,
});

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
  await seed(async (db, context) => {
    await setDoc(doc(db, 'chantiers', code), { code, name: 'Chantier', createdByUid: 'patron', status: 'active', billingPlan: 'pro' });
    await setDoc(doc(db, 'chantier_teams', 'team-a'), { projectCode: code, name: 'A', status: 'active' });
    for (const [uid, extra] of Object.entries(people)) {
      await setDoc(doc(db, 'users', uid), { uid, status: 'approved', canViewRequests: true, canViewReclamations: true });
      await setDoc(doc(db, 'chantier_members', `${uid}_${code}`), {
        userUid: uid, projectCode: code, status: 'approved', chantierRole: 'member', teamId: null, ...extra,
      });
    }
    await setDoc(doc(db, 'requests', 'r1'), request('ana'));
    await setDoc(doc(db, `chantiers/${code}/quitus`, 'q1'), { status: 'draft', createdBy: 'ana', title: 'Q' });
    await setDoc(doc(db, `chantiers/${code}/quitusForms`, 'f1'), { name: 'F', sections: [] });
    await setDoc(doc(db, 'reclamations', 'c1'), { projectCode: code, teamId: 'team-a', targetTeamIds: ['team-a'], scopeType: 'team', createdByUid: 'ana' });
    await uploadBytes(ref(context.storage(), `quitus/${code}/q1/avant.jpg`), new Uint8Array([1]), jpeg);
  });
});

test('P2-14 : l’auteur corrige ou annule sa demande tant qu’elle est en attente', async () => {
  const mine = doc(dbOf('ana'), 'requests', 'r1');
  await assertSucceeds(updateDoc(mine, { items: 'Vis 6x40', quantity: 3, urgency: 'Urgent', description: 'Zone B' }));
  await assertFails(updateDoc(mine, { quantity: 0 }));
  await assertFails(updateDoc(mine, { status: 'Validé / Commandé' }));
  await assertFails(updateDoc(mine, { requesterUid: 'bob' }));
  await assertFails(updateDoc(doc(dbOf('bob'), 'requests', 'r1'), { quantity: 9 }));
  await assertFails(deleteDoc(doc(dbOf('bob'), 'requests', 'r1')));
  await assertFails(deleteDoc(doc(dbOf('chef'), 'requests', 'r1')));
  await assertSucceeds(deleteDoc(mine));
});

test('P2-14 : une demande traitée ou un chantier archivé ne se corrige plus', async () => {
  const mine = doc(dbOf('ana'), 'requests', 'r1');
  await seed(db => updateDoc(doc(db, 'requests', 'r1'), { status: 'Validé / Commandé' }));
  await assertFails(updateDoc(mine, { quantity: 3 }));
  await assertFails(deleteDoc(mine));
  await seed(async db => {
    await updateDoc(doc(db, 'requests', 'r1'), { status: 'En attente' });
    await updateDoc(doc(db, 'chantiers', code), { status: 'archived' });
  });
  await assertFails(updateDoc(mine, { quantity: 3 }));
  await assertFails(deleteDoc(mine));
});

test('P2-15 : les quitus suivent un droit, fermé par défaut aux intervenants', async () => {
  const quitus = uid => getDocs(query(collection(dbOf(uid), `chantiers/${code}/quitus`), limit(20)));
  for (const uid of ['ana', 'patron', 'chef', 'sousTraitantOuvert', 'delegue']) {
    await assertSucceeds(quitus(uid));
    await assertSucceeds(getDoc(doc(dbOf(uid), `chantiers/${code}/quitusForms`, 'f1')));
    await assertSucceeds(getBytes(ref(filesOf(uid), `quitus/${code}/q1/avant.jpg`)));
  }
  for (const uid of ['sousTraitant', 'ferme']) {
    await assertFails(quitus(uid));
    await assertFails(getDoc(doc(dbOf(uid), `chantiers/${code}/quitusForms`, 'f1')));
    await assertFails(getBytes(ref(filesOf(uid), `quitus/${code}/q1/avant.jpg`)));
    await assertFails(uploadBytes(ref(filesOf(uid), `quitus/${code}/q1/${uid}.jpg`), new Uint8Array([1]), jpeg));
  }
});

test('P2-15 : personne ne s’ouvre les quitus depuis le navigateur', async () => {
  await assertFails(updateDoc(doc(dbOf('sousTraitant'), 'chantier_members', `sousTraitant_${code}`), { canViewQuitus: true }));
});

test('P2-05 : plus aucune photo ajoutée ni retirée une fois le chantier archivé', async () => {
  const photo = (uid, path) => ref(filesOf(uid), path);
  await assertSucceeds(uploadBytes(photo('ana', `quitus/${code}/q1/un.jpg`), new Uint8Array([1]), jpeg));
  await assertSucceeds(uploadBytes(photo('ana', `reclamations/${code}/c1/un.jpg`), new Uint8Array([1]), jpeg));
  // Recopié sur les adhésions par la fonction syncClosedChantier.
  await seed(async db => {
    await updateDoc(doc(db, 'chantiers', code), { status: 'archived' });
    await updateDoc(doc(db, 'chantier_members', `ana_${code}`), { chantierClosed: true });
  });
  await assertFails(uploadBytes(photo('ana', `quitus/${code}/q1/deux.jpg`), new Uint8Array([1]), jpeg));
  await assertFails(uploadBytes(photo('ana', `reclamations/${code}/c1/deux.jpg`), new Uint8Array([1]), jpeg));
  await assertFails(deleteObject(photo('ana', `quitus/${code}/q1/un.jpg`)));
  await assertSucceeds(getBytes(photo('ana', `quitus/${code}/q1/un.jpg`)));
});

test('P2-02 : la liste des membres suit le droit Effectifs', async () => {
  await seed(async db => {
    await updateDoc(doc(db, 'chantier_members', `bob_${code}`), { canViewWorkers: true });
    await updateDoc(doc(db, 'chantier_members', `ana_${code}`), { canViewWorkers: false });
    await updateDoc(doc(db, 'users', 'ana'), { canViewWorkers: true });
  });
  const roster = (uid, ...extra) => getDocs(query(collection(dbOf(uid), 'chantier_members'), where('projectCode', '==', code), where('status', '==', 'approved'), ...extra));
  for (const uid of ['ana', 'ferme', 'sousTraitant', 'delegue']) {
    await assertFails(roster(uid));
    await assertFails(getDoc(doc(dbOf(uid), 'chantier_members', `bob_${code}`)));
    // Les responsables, si : mêmes filtres que l'application (SITE_LEAD_FILTERS).
    for (const filter of SITE_LEAD_FILTERS) {
      const leads = await assertSucceeds(roster(uid, where(...filter)));
      assert.deepEqual(leads.docs.map(item => item.data().userUid), [filter[0] === 'chantierRole' ? 'patron' : 'chef']);
    }
    await assertFails(roster(uid, where('terrainRole', 'in', ['chef_equipe', 'compagnon'])));
    // Sa propre adhésion reste lisible : elle ouvre le chantier.
    await assertSucceeds(getDoc(doc(dbOf(uid), 'chantier_members', `${uid}_${code}`)));
    await assertSucceeds(getDocs(query(collection(dbOf(uid), 'chantier_members'), where('userUid', '==', uid))));
  }
  await assertSucceeds(roster('bob'));
  await assertSucceeds(getDoc(doc(dbOf('bob'), 'chantier_members', `ana_${code}`)));
  await assertSucceeds(roster('chef', where('teamId', '==', 'team-a')));
  await assertSucceeds(getDocs(query(collection(dbOf('patron'), 'chantier_members'), where('projectCode', '==', code))));
});
