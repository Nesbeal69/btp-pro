import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createLocalData, LOCAL_DATA_KEY, SESSION_ONLY_KEY } from './localData.js';
import { hasSessionTrace, shellView, waitForOtherTab } from './shellStart.js';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = path => readFileSync(resolve(src, path), 'utf8');
const area = (entries = {}) => {
  const values = new Map(Object.entries(entries));
  return {
    getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key),
    key: index => [...values.keys()][index] ?? null, get length() { return values.size; },
  };
};
const trace = (local, session) => hasSessionTrace({ storage: () => area(local), session: () => area(session) });

test('repères : compte sur l’appareil, chantier à purger ou session d’onglet', () => {
  assert.equal(trace(), false);
  assert.equal(trace({ batirplus_has_account: 'true', loginTimestamp: '1' }), false, 'déjà venu, mais plus rien à purger');
  assert.equal(trace({ [LOCAL_DATA_KEY]: '{"uid":"a"}' }), true);
  assert.equal(trace({ [LOCAL_DATA_KEY]: '{"uid":"a","purge":true}' }), true);
  assert.equal(trace({ [LOCAL_DATA_KEY]: 'illisible' }), true, 'dans le doute, l’application décide');
  assert.equal(trace({}, { [SESSION_ONLY_KEY]: 'true' }), true);
  assert.equal(hasSessionTrace({ storage: () => { throw new Error('refusé'); }, session: () => { throw new Error('refusé'); } }), false);
});

test('repères : posés et retirés par localData lui-même', async () => {
  const storage = area();
  const session = area();
  const data = createLocalData({
    storage: () => storage, session: () => session, open: () => ({}), close: async () => {}, erase: async () => {}, onOpen: () => {}, eraseDelay: 20,
  });
  const seen = () => hasSessionTrace({ storage: () => storage, session: () => session });
  await data.claim('a');
  assert.equal(seen(), true, 'session durable');
  await data.release();
  assert.equal(seen(), false, 'déconnexion : formulaire rapide à la prochaine ouverture');
  await data.prepare(false);
  assert.equal(seen(), true, '« Rester connecté » décoché');
  await data.release();
  assert.equal(seen(), false);
});

test('effacement impossible : le repère reste, l’application repasse avant le formulaire', async () => {
  const storage = area();
  const session = area();
  const data = createLocalData({
    storage: () => storage, session: () => session, open: () => ({}), close: async () => {}, erase: () => new Promise(() => {}), onOpen: () => {}, eraseDelay: 10,
  });
  await data.claim('a');
  await data.release();
  assert.equal(hasSessionTrace({ storage: () => storage, session: () => session }), true);
});

test('écran : jamais de formulaire avant la réponse d’Auth, ni avant la purge', () => {
  const view = (values = {}) => shellView({ trace: false, account: undefined, stage: '', ready: false, ...values });
  assert.equal(view(), 'loading', 'Auth n’a pas répondu');
  assert.equal(view({ account: 'a' }), 'loading', 'session ouverte : pas de clignotement');
  assert.equal(view({ account: null }), 'guest');
  assert.equal(view({ account: null, stage: 'loading' }), 'guest', 'application montée derrière le formulaire');
  assert.equal(view({ account: null, trace: true }), 'loading', 'session expirée : purge d’abord');
  assert.equal(view({ account: null, trace: true, stage: 'loading' }), 'loading');
  assert.equal(view({ account: null, trace: true, stage: 'guest', ready: true }), 'guest', 'purge faite');
  assert.equal(view({ account: null, stage: 'loading', ready: true }), 'loading', 'connexion en cours');
  assert.equal(view({ account: null, stage: 'user', ready: true }), 'user');
});

test('autre onglet : l’application attend qu’Auth voie la session qu’il vient d’ouvrir', async () => {
  const run = async ({ trace: atStart = false, hasTrace = true, seenAfter = Infinity, limit = 60 }) => {
    let checks = 0;
    const start = Date.now();
    await waitForOtherTab({ trace: atStart, hasTrace: () => hasTrace, account: () => (++checks > seenAfter ? 'a' : null), limit, step: 1 });
    return { checks, waited: Date.now() - start };
  };
  assert.equal((await run({ hasTrace: false })).checks, 1, 'aucune session ailleurs : pas d’attente');
  assert.equal((await run({ trace: true })).checks, 0, 'repère déjà là à l’ouverture : purge sans attente');
  assert.equal((await run({ seenAfter: 3, limit: 5000 })).checks, 4, 'monte dès qu’Auth répond');
  assert.ok((await run({})).waited >= 50, 'attente bornée');
});

// Fichiers atteints par les imports statiques : ce que le visiteur télécharge avant l'écran de connexion.
function staticGraph(entry) {
  const files = new Set();
  const packages = new Set();
  const visit = file => {
    if (files.has(file)) return;
    files.add(file);
    for (const [, name] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)) {
      if (!name.startsWith('.')) { packages.add(name); continue; }
      const base = resolve(dirname(file), name);
      const found = [base, `${base}.js`, `${base}.jsx`].find(path => /\.jsx?$/.test(path) && existsSync(path));
      if (found) visit(found);
    }
  };
  visit(resolve(src, entry));
  return { files: [...files].map(file => file.slice(src.length + 1).replaceAll('\\', '/')), packages: [...packages] };
}

test('coque : ni application, ni Firestore, ni autre langue dans le premier chargement', () => {
  const { files, packages } = staticGraph('main.jsx');
  assert.ok(files.includes('AppShell.jsx') && files.includes('components/AuthScreen.jsx') && files.includes('firebaseAuth.js'));
  for (const file of ['App.jsx', 'firebase.js', 'privateViews.jsx', 'vitrine/Vitrine.jsx', 'i18n/translations.js', 'i18n/locales/en.js']) {
    assert.ok(!files.includes(file), file);
  }
  assert.deepEqual(packages.filter(name => name.startsWith('firebase/')).sort(), ['firebase/app', 'firebase/app-check', 'firebase/auth']);
});

test('coque : elle ne connecte, ne déconnecte et n’efface rien elle-même', () => {
  assert.doesNotMatch(source('AppShell.jsx'), /signIn|signOut|createUser|setPersistence|createLocalData|indexedDB|\.(claim|release|prepare)\(|(set|remove)Item/);
});

test('téléchargement anticipé : mêmes repères que la coque', () => {
  const run = (local = {}, session = {}) => {
    const links = [];
    vm.runInNewContext(readFileSync(resolve(src, '../public/recovery.js'), 'utf8'), {
      window: { addEventListener() {}, localStorage: area(local), sessionStorage: area(session) },
      document: {
        querySelector: () => ({ content: '/assets/App-a.js /assets/b.js' }),
        createElement: () => ({}), head: { appendChild: link => links.push(`${link.rel} ${link.href}`) },
      },
    });
    return links;
  };
  assert.deepEqual(run(), []);
  assert.deepEqual(run({ batirplus_has_account: 'true' }), []);
  assert.deepEqual(run({ [LOCAL_DATA_KEY]: '{"uid":"a"}' }), ['modulepreload /assets/App-a.js', 'modulepreload /assets/b.js']);
  assert.equal(run({}, { [SESSION_ONLY_KEY]: 'true' }).length, 2);
});
