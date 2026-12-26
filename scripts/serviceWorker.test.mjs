// Service worker : ouverture de l'application sans réseau, sans jamais garder autre chose que ses fichiers publics.
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../public/firebase-messaging-sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://app.test';
const html = body => new Response(body, { headers: { 'content-type': 'text/html' } });
const script = body => new Response(body, { headers: { 'content-type': 'text/javascript' } });

function worker(files, { push = true } = {}) {
  const net = { online: true, files };
  const stores = new Map();
  const keyOf = request => new URL(typeof request === 'string' ? request : request.url, ORIGIN).pathname;
  const open = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      put: async (request, response) => { store.delete(keyOf(request)); store.set(keyOf(request), response); },
      match: async request => store.get(keyOf(request))?.clone(),
      keys: async () => [...store.keys()], delete: async key => store.delete(key),
    };
  };
  const listeners = {};
  const messaging = () => { if (!push) throw new Error('unsupported'); return { onBackgroundMessage() {} }; };
  vm.runInNewContext(source, {
    URL, Response, Promise, Set, Math, console: { warn() {} }, setTimeout: (run, delay, value) => { const timer = setTimeout(run, delay, value); timer.unref(); },
    importScripts() {}, firebase: { initializeApp() {}, messaging },
    caches: { open: async name => open(name), match: async request => { for (const name of stores.keys()) { const hit = await open(name).match(request); if (hit) return hit; } return undefined; } },
    fetch: async request => {
      if (!net.online) throw new TypeError('offline');
      return net.files[keyOf(request)]?.() ?? new Response('', { status: 404, headers: { 'content-type': 'text/html' } });
    },
    self: { location: { origin: ORIGIN }, clients: { claim: async () => {} }, registration: {}, addEventListener: (type, run) => { listeners[type] = run; } },
  });
  const dispatch = async (type, request) => {
    const waits = [];
    let answer;
    listeners[type]({ request, waitUntil: promise => waits.push(promise), respondWith: promise => { answer = promise; } });
    const response = answer && await answer;
    await Promise.all(waits);
    return response;
  };
  return { net, stores, dispatch, get: (path, extra = {}) => dispatch('fetch', { method: 'GET', mode: 'cors', url: new URL(path, ORIGIN).href, ...extra }) };
}
const page = { mode: 'navigate' };
const site = () => ({ '/': () => html('<script src="/assets/index-a1.js"></script>'), '/assets/index-a1.js': () => script('v1'), '/assets/tab-b2.js': () => script('tab') });

test('après une première visite, l’application s’ouvre sans réseau', async () => {
  const sw = worker(site());
  await sw.dispatch('install');
  await sw.get('/assets/tab-b2.js');
  sw.net.online = false;
  for (const path of ['/', '/?pushTab=planning', '/login', '/entreprise/']) assert.match(await (await sw.get(path, page)).text(), /index-a1/);
  assert.equal(await (await sw.get('/assets/index-a1.js')).text(), 'v1');
  assert.equal(await (await sw.get('/assets/tab-b2.js')).text(), 'tab');
});

test('avec du réseau, la page est toujours la dernière version', async () => {
  const sw = worker(site());
  await sw.dispatch('install');
  sw.net.files['/'] = () => html('version 2');
  assert.equal(await (await sw.get('/', page)).text(), 'version 2');
  sw.net.online = false;
  assert.equal(await (await sw.get('/', page)).text(), 'version 2');
});

test('ni API, ni autre site, ni page d’erreur ne sont gardés', async () => {
  const sw = worker(site());
  await sw.dispatch('install');
  assert.equal(await sw.get('/api/client-report'), undefined);
  assert.equal(await sw.get('https://firestore.googleapis.com/x'), undefined);
  assert.equal(await sw.get('/assets/index-a1.js', { method: 'POST' }), undefined);
  assert.equal((await sw.get('/assets/absent.js')).status, 404);
  assert.deepEqual([...sw.stores.values()].flatMap(store => [...store.keys()]).sort(), ['/', '/assets/index-a1.js']);
});

test('installation sans réseau ou navigateur sans push : le service worker reste utilisable', async () => {
  const offline = worker(site());
  offline.net.online = false;
  await offline.dispatch('install');
  const withoutPush = worker(site(), { push: false });
  await withoutPush.dispatch('install');
  withoutPush.net.online = false;
  assert.equal((await withoutPush.get('/', page)).ok, true);
});
