import assert from 'node:assert/strict';
import test from 'node:test';
import { filterRequests, isOwnRequest, legacyRequesterId, requestCounts, supplyTitle } from './materialRequests.js';

test('the legacy numeric id is optional and follows the profile, as in the Firestore rules', () => {
  assert.equal(legacyRequesterId({ userIdNum: 301, id: 'x' }), 301);
  assert.equal(legacyRequesterId({ userIdNum: 0, id: 'legacy-7' }), 'legacy-7');
  assert.equal(legacyRequesterId({ userIdNum: '', id: '' }), null);
  assert.equal(legacyRequesterId({}), null);
  assert.equal(legacyRequesterId(null), null);
});

test('own requests are recognised by UID, and by the legacy id for older requests', () => {
  assert.equal(isOwnRequest({ requesterUid: 'alice' }, { uid: 'alice', legacyId: null }), true);
  assert.equal(isOwnRequest({ requesterUid: 'bob', requesterId: 302 }, { uid: 'alice', legacyId: null }), false);
  assert.equal(isOwnRequest({ requesterId: 301 }, { uid: 'alice', legacyId: 301 }), true);
  assert.equal(isOwnRequest({ requesterId: '301' }, { uid: 'alice', legacyId: 301 }), true);
  assert.equal(isOwnRequest({ requesterId: null }, { uid: '', legacyId: null }), false);
  assert.equal(isOwnRequest(null, { uid: 'alice' }), false);
});

const req = (firestoreId, extra = {}) => ({ firestoreId, items: `article ${firestoreId}`, quantity: 1, urgency: 'Normal', status: 'En attente', requester: 'Karim Démo', requesterUid: 'karim', createdAt: '2026-12-20', ...extra });
const list = [
  req('a', { urgency: 'Critique', createdAt: '2026-12-23' }),
  req('b', { urgency: 'Urgent', requester: 'Léa Exemple', requesterUid: 'lea', description: 'monte-charge' }),
  req('c', { status: 'Validé / Commandé', urgency: 'Urgent' }),
  req('d', { status: 'Validé / Commandé', receivedDate: '2026-12-22' }),
  req('e', { status: 'Reçu au dépôt' }), req('f', { status: 'Refusé' }), req('g', { status: undefined }),
];
const ids = options => filterRequests(list, options).map(request => request.firestoreId).sort().join('');

test('titre de fourniture : majuscules adoucies, références et sigles intacts', () => {
  for (const [items, title] of [
    ['COUDES MULTICOUCHE Ø20 À SERTIR', 'Coudes multicouche Ø20 à sertir'],
    ['TUBE PER 16 GAINÉ BLEU', 'Tube PER 16 gainé bleu'], ['VIS M12X50 INOX', 'Vis M12X50 inox'],
    ['Plaques BA13 hydrofuges 2500 x 1200', 'Plaques BA13 hydrofuges 2500 x 1200'],
    ['gants taille 9', 'Gants taille 9'], ['Disj. 16A courbe C', 'Disj. 16A courbe C'], ['PVC', 'PVC'], ['', ''], [undefined, ''],
  ]) assert.equal(supplyTitle(items), title);
});

test('titre de fourniture : « … » dès qu’une partie est masquée', () => {
  assert.equal(supplyTitle('Disques diamant 230 mm. Prendre ceux pour béton'), 'Disques diamant 230 mm…');
  assert.ok(supplyTitle('Coudes ; tés ; vannes').includes('vannes')); // une liste n'est pas réduite au premier article
  for (const items of ['x'.repeat(200), 'mot '.repeat(60)]) {
    assert.ok(supplyTitle(items).length <= 65 && supplyTitle(items).endsWith('…'));
  }
});

test('compteurs : en attente, urgentes en attente, validées non reçues', () => {
  assert.deepEqual(requestCounts(list), { pending: 3, urgent: 2, toReceive: 1 });
  assert.deepEqual(requestCounts(undefined), { pending: 0, urgent: 0, toReceive: 0 });
});

test('filtres : statut, réception, demandeur et recherche ; plus récentes d’abord', () => {
  assert.equal(ids(), 'abcdefg');
  assert.equal(ids({ status: 'En attente' }), 'abg');
  assert.equal(ids({ status: 'urgent' }), 'ab');
  assert.equal(ids({ status: 'Validé / Commandé' }), 'cde');
  assert.equal(ids({ status: 'toReceive' }), 'c');
  assert.equal(ids({ status: 'received' }), 'de');
  assert.equal(ids({ status: 'Refusé' }), 'f');
  assert.equal(ids({ owner: { uid: 'lea', legacyId: null } }), 'b');
  assert.equal(ids({ query: ' MONTE-charge ' }), 'b');
  assert.equal(filterRequests(list)[0].firestoreId, 'a');
});
