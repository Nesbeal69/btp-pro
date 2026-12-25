import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueryGate } from './snapshotGate.js';
import { combineStatus } from './readStatus.js';

const snapshot = (fromCache, changes = 0) => ({ metadata: { fromCache }, docChanges: () => Array(changes).fill({}) });

test('réponse partielle ou vide du cache ignorée, confirmation du serveur acceptée même sans changement', () => {
  let synced = 0;
  const accept = createQueryGate({ markSynced: () => { synced += 1; } });
  assert.equal(accept(snapshot(true, 1)), false, 'sa propre fiche seulement');
  assert.equal(accept(snapshot(true, 0)), false, 'hors connexion, rien en cache');
  assert.equal(synced, 0);
  assert.equal(accept(snapshot(false, 0)), true, 'le serveur confirme : vrai 0');
  assert.equal(synced, 1);
});

test('requête déjà reçue en entier : dernière liste connue tout de suite, puis seulement les vrais changements', () => {
  const accept = createQueryGate({ wasSynced: () => true });
  assert.equal(accept(snapshot(true, 0)), true);
  assert.equal(accept(snapshot(false, 0)), false, 'même contenu : pas de nouveau rendu');
  assert.equal(accept(snapshot(false, 2)), true);
});

test('lecture terminée entre-temps par un autre onglet : le cache partiel reste ignoré', () => {
  let synced = false;
  const accept = createQueryGate({ wasSynced: () => synced });
  synced = true;
  assert.equal(accept(snapshot(true, 1)), false);
  assert.equal(accept(snapshot(false, 6)), true);
});

test('un total n’est prêt que si toutes ses lectures le sont', () => {
  assert.equal(combineStatus('ready', 'loading'), 'loading');
  assert.equal(combineStatus('loading', 'error'), 'error');
  assert.equal(combineStatus('ready', 'ready'), 'ready');
});
