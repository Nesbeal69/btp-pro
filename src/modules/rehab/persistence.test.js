import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let server;
let persistence;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  persistence = await server.ssrLoadModule('/src/modules/rehab/persistence.ts');
});
after(async () => { await server.close(); });

const task = (id, quitus) => ({ id, titre: id, type: 'standard', sousEtapes: [], faite: false, ...(quitus ? { quitus } : {}) });
const housing = (id, numero, taches = []) => ({ id, batiment: 'A', cage: '', etage: '1', numero, typologie: '', locataire: '', telephone: '', consignes: '', taches });
const empty = () => ({ logements: [], tasks: [], presets: [], quitusModels: [] });

test('isole les données locales par chantier et refuse les données corrompues', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const a = persistence.localRehabStorage(storage, 'SITE-1');
  const b = persistence.localRehabStorage(storage, 'SITE-2');
  a.write('logements', [housing('a', '1')]);
  assert.deepEqual(b.read('logements'), []);
  assert.equal(a.read('logements')[0].id, 'a');
  assert.equal(persistence.normalizeRehabProjectCode(' site-1 '), 'SITE-1');
  assert.throws(() => persistence.normalizeRehabProjectCode('SITE/1'));
  values.set('rehab:SITE-1', '{}');
  assert.throws(() => a.read('logements'), /invalides/);
  assert.equal(values.get('rehab:SITE-1'), '{}');
});

test('distingue nouveaux éléments, signatures identiques et conflits sans remplacer les anciens', () => {
  const signed = { signePar: 'Test', date: '2026-01-01', signatureDataUrl: 'data:image/png;base64,abc' };
  const local = { logements: [housing('a', '1', [task('same', signed), task('conflict', signed), task('new')]), housing('b', '2')], presets: [], quitusModels: [{ id: 'm', nom: 'Local', sections: [] }] };
  const remote = { ...empty(), logements: [housing('a', '1', [])].map(({ taches: _taches, ...item }) => item), tasks: [{ logementId: 'a', tache: task('same', signed) }, { logementId: 'a', tache: task('conflict', { ...signed, signePar: 'Autre' }) }], quitusModels: [{ id: 'm', nom: 'Distant', sections: [] }] };
  const plan = persistence.previewMigration(local, remote);
  assert.equal(plan.find((item) => item.id === 'same').status, 'identical');
  assert.equal(plan.find((item) => item.id === 'conflict').status, 'conflict');
  assert.match(plan.find((item) => item.id === 'conflict').reason, /signé/);
  assert.equal(plan.find((item) => item.id === 'new').status, 'new');
  assert.equal(plan.find((item) => item.id === 'm').status, 'conflict');
});

test('signale les logements et identifiants locaux ambigus', () => {
  const local = { logements: [housing('a', '1'), housing('b', '1')], presets: [], quitusModels: [{ id: 'm', nom: '1', sections: [] }, { id: 'm', nom: '2', sections: [] }] };
  const plan = persistence.previewMigration(local, empty());
  assert.ok(plan.every((item) => item.status === 'conflict'));
  const remote = { ...empty(), logements: [{ ...housing('other', '1'), taches: undefined }] };
  assert.equal(persistence.previewMigration({ ...local, logements: [housing('a', '1')] }, remote)[0].status, 'conflict');
});

test('signale les modèles et tâches de même nom sous un autre identifiant', () => {
  const { taches: _taches, ...remoteHousing } = housing('a', '1');
  const local = { logements: [housing('a', '1', [{ ...task('local'), titre: 'Pose' }])], presets: [], quitusModels: [{ id: 'local', nom: 'Contrôle', sections: [] }] };
  const remote = { ...empty(), logements: [remoteHousing], tasks: [{ logementId: 'a', tache: { ...task('remote'), titre: 'Pose' } }], quitusModels: [{ id: 'remote', nom: 'contrôle', sections: [] }] };
  const plan = persistence.previewMigration(local, remote);
  assert.equal(plan.find((item) => item.kind === 'modele').status, 'conflict');
  assert.equal(plan.find((item) => item.kind === 'tache').status, 'conflict');
});

test('importe seulement les créations atomiques et signale une concurrence', async () => {
  const remote = empty();
  const calls = [];
  const store = {
    async read(code) { calls.push(code); return structuredClone(remote); },
    async createHousing(code, value) { calls.push(code); remote.logements.push(value); return true; },
    async createTask(code, value, expected) {
      calls.push(code);
      assert.deepEqual(remote.logements[0], expected);
      if (value.tache.id === 'race') return false;
      remote.tasks.push(value);
      return true;
    },
    async createPreset() { throw new Error('inattendu'); },
    async createQuitusModel() { throw new Error('inattendu'); },
  };
  const signed = { signePar: 'X', date: '2026-01-01', signatureDataUrl: 'data:image/png;base64,abc' };
  const local = { logements: [housing('a', '1', [task('race', signed), task('ok', signed)])], presets: [], quitusModels: [] };
  const result = await persistence.importMigration(' site-1 ', local, store);
  assert.deepEqual(result, { imported: 2, conflicts: 1 });
  assert.ok(calls.every((code) => code === 'SITE-1'));
  assert.equal(remote.tasks.length, 1);
  assert.deepEqual(remote.tasks[0].tache.quitus, signed);
  assert.equal(local.logements[0].taches.length, 2);
});
