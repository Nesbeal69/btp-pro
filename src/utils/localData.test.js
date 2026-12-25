import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalData, LOCAL_DATA_KEY, SESSION_ONLY_KEY } from './localData.js';

const memoryStorage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key), key: index => [...values.keys()][index] ?? null, get length() { return values.size; } };
};
const setup = ({ storage = memoryStorage(), session = memoryStorage(), erase } = {}) => {
  const log = [];
  let count = 0;
  let current;
  const data = createLocalData({
    storage: () => storage, session: () => session, eraseDelay: 20,
    open: persistent => ({ id: ++count, persistent }),
    close: async db => { log.push(`close ${db.id}`); },
    erase: erase || (async db => { log.push(`erase ${db.id}`); }),
    onOpen: db => { current = db; },
  });
  return { data, log, storage, session, db: () => current, owner: () => JSON.parse(storage.getItem(LOCAL_DATA_KEY) || '{}').uid };
};

test('visite sans compte : rien à effacer, Firestore n’est pas rouvert', async () => {
  const { data, log, db } = setup();
  await data.release();
  assert.deepEqual(log, []);
  assert.equal(db().persistent, true);
});

test('déconnexion : fermer, effacer, puis rouvrir une base vide', async () => {
  const { data, log, db, owner, storage } = setup();
  await data.claim('a');
  data.markSynced('k');
  ['firestore_targets_x_2', 'firestore_mutations_x_1_a', 'langue'].forEach(key => storage.setItem(key, '1'));
  assert.equal(owner(), 'a');
  assert.equal(data.wasSynced('k'), true);
  await data.release();
  assert.deepEqual(log, ['close 1', 'erase 1']);
  assert.equal(db().id, 2);
  assert.equal(owner(), undefined);
  assert.equal(data.wasSynced('k'), false);
  assert.equal(storage.length, 1, 'repères de Firestore effacés');
  assert.equal(storage.getItem('langue'), '1', 'les préférences restent');
});

test('même compte au rechargement : le cache est gardé', async () => {
  const first = setup();
  await first.data.claim('a');
  first.data.markSynced('k');
  const second = setup({ storage: first.storage });
  await second.data.claim('a');
  assert.deepEqual(second.log, []);
  assert.equal(second.data.wasSynced('k'), true);
});

test('autre compte sans déconnexion propre : le cache précédent est effacé avant toute lecture', async () => {
  const first = setup();
  await first.data.claim('a');
  const second = setup({ storage: first.storage });
  await second.data.claim('b');
  assert.deepEqual(second.log, ['close 1', 'erase 1']);
  assert.equal(second.owner(), 'b');
});

test('« Rester connecté » décoché : mémoire seulement, aucune trace, y compris après actualisation', async () => {
  const { data, session, db, owner, storage } = setup();
  await data.prepare(false);
  assert.equal(db().persistent, false);
  await data.claim('a');
  data.markSynced('k');
  assert.equal(owner(), undefined);
  assert.equal(session.getItem(SESSION_ONLY_KEY), 'true');
  assert.equal(setup({ storage, session }).db().persistent, false);
  await data.release();
  assert.equal(db().persistent, true);
});

test('effacement bloqué : la session suivante reste en mémoire et l’effacement est retenté', async () => {
  const { data, db, owner, storage } = setup({ erase: () => new Promise(() => {}) });
  await data.claim('a');
  await data.release();
  assert.equal(db().persistent, false);
  await data.claim('b');
  assert.equal(owner(), 'a', 'la marque reste tant que les données de a sont là');
  const next = setup({ storage });
  await next.data.release();
  assert.deepEqual(next.log, ['close 1', 'erase 1']);
});

test('deux onglets : la fermeture tardive de l’un n’efface pas la nouvelle session de l’autre', async () => {
  const one = setup();
  await one.data.claim('a');
  const two = setup({ storage: one.storage });
  await two.data.claim('a');
  await one.data.release();
  await one.data.claim('b');
  await two.data.release();
  assert.deepEqual(two.log, ['close 1']);
  assert.equal(two.owner(), 'b');
});

test('stockage du navigateur refusé : l’application s’ouvre quand même', async () => {
  let db;
  const denied = () => { throw new Error('SecurityError'); };
  const data = createLocalData({ storage: denied, session: denied, open: persistent => ({ persistent }), close: async () => {}, erase: async () => {}, onOpen: next => { db = next; } });
  await data.claim('a');
  assert.equal(data.wasSynced('k'), false);
  await data.release();
  assert.equal(db.persistent, true);
});

test('accès retiré à un chantier : cache marqué, puis effacé au rechargement avant toute lecture', async () => {
  const first = setup();
  await first.data.claim('a');
  assert.equal(first.data.noteProjects(['P1', 'P2'], true), false, 'premier relevé');
  assert.equal(first.data.noteProjects(['P1', 'P2', 'P3'], true), false, 'accès ajouté');
  assert.equal(first.data.noteProjects(['P1'], false), false, 'réponse du cache : rien à conclure');
  first.data.markSynced('k');
  assert.equal(first.data.noteProjects(['P1', 'P3'], true), true);
  const next = setup({ storage: first.storage });
  await next.data.claim('a');
  assert.deepEqual(next.log, ['close 1', 'erase 1']);
  assert.equal(next.data.wasSynced('k'), false);
  assert.equal(next.data.noteProjects(['P1', 'P3'], true), false, 'pas de rechargement en boucle');
  const later = setup({ storage: first.storage });
  await later.data.claim('a');
  assert.deepEqual(later.log, [], 'effacé une seule fois');
});

test('accès retiré pendant que l’application était fermée', async () => {
  const first = setup();
  await first.data.claim('a');
  first.data.noteProjects(['P1'], true);
  const next = setup({ storage: first.storage });
  await next.data.claim('a');
  assert.equal(next.data.noteProjects(['P1'], false), false);
  assert.equal(next.data.noteProjects([], true), true);
});

test('accès retiré avec deux onglets : le second se recharge sans effacer le nouveau cache du premier', async () => {
  const one = setup();
  await one.data.claim('a');
  one.data.noteProjects(['P1', 'P2'], true);
  const two = setup({ storage: one.storage });
  await two.data.claim('a');
  two.data.noteProjects(['P1', 'P2'], true);
  one.data.noteProjects(['P1'], true);
  const oneReloaded = setup({ storage: one.storage });
  await oneReloaded.data.claim('a');
  oneReloaded.data.noteProjects(['P1'], true);
  assert.equal(two.data.noteProjects(['P1'], true), true);
  const twoReloaded = setup({ storage: one.storage });
  await twoReloaded.data.claim('a');
  assert.deepEqual(twoReloaded.log, []);
});

test('« Rester connecté » décoché : rien sur l’appareil, donc aucun rechargement', async () => {
  const { data } = setup();
  await data.prepare(false);
  await data.claim('a');
  data.noteProjects(['P1'], true);
  assert.equal(data.noteProjects([], true), false);
});
