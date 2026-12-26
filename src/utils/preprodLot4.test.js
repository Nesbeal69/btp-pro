import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { createReporter } from './clientReport.js';
import { COMPANY_PATH, LOGIN_PATH, ONBOARDING_PATH } from './appRoute.js';
import { LEGAL_IDENTITY } from '../legalIdentity.js';

const root = path => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

async function recovery({ dialog = false, rendered = false } = {}) {
  const listeners = {};
  const store = new Map();
  let reloads = 0;
  const window = {
    location: { origin: 'https://app.test', reload: () => { reloads += 1; } },
    sessionStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    setTimeout: callback => callback(),
  };
  const document = { querySelector: () => (dialog ? {} : null), getElementById: () => ({ hasChildNodes: () => rendered }) };
  vm.runInNewContext(await root('public/recovery.js'), { window, document, Date, Number, String });
  return { window, listeners, reloads: () => reloads };
}
const missing = src => ({ target: { tagName: 'SCRIPT', src } });

test('page blanche : une seule recharge quand un fichier publié manque', async () => {
  const page = await recovery();
  page.listeners.error(missing('https://autre.test/x.js'));
  assert.equal(page.reloads(), 0, 'fichier externe ignoré');
  page.listeners.error(missing('https://app.test/assets/index-a.js'));
  page.listeners.error(missing('https://app.test/assets/index-a.js'));
  page.listeners['vite:preloadError']();
  assert.equal(page.reloads(), 1);
});

test('page blanche : jamais de recharge pendant une saisie', async () => {
  const page = await recovery({ dialog: true, rendered: true });
  page.listeners['vite:preloadError']();
  assert.equal(page.reloads(), 0);
});

test('chargement d’avance ou hors connexion : un écran manquant ne recharge pas la page', async () => {
  for (const state of [{ btpPreloading: true }, { navigator: { onLine: false } }]) {
    const page = await recovery({ rendered: true });
    Object.assign(page.window, state);
    page.listeners['vite:preloadError']();
    assert.equal(page.reloads(), 0);
  }
});

test('premier chargement : fichiers versionnés gardés un an, une seule langue de secours', async () => {
  const { headers } = JSON.parse(await root('vercel.json'));
  const assets = headers.find(rule => rule.source === '/assets/(.*)');
  assert.match(assets.headers[0].value, /max-age=31536000, immutable/);
  for (const file of ['src/App.jsx', 'src/AppShell.jsx', 'src/main.jsx', 'src/i18n/I18nProvider.jsx', 'src/i18n/LanguageSelector.jsx', 'src/i18n/dictionaries.js']) {
    assert.doesNotMatch(await root(file), /^import .*(\/translations|locales\/(en|pt|ro))/m, file);
  }
});

test('adresses : un fichier absent ou une page inconnue ne renvoie plus l’accueil', async () => {
  const { rewrites, headers } = JSON.parse(await root('vercel.json'));
  const toApp = rewrites.filter(rule => rule.destination === '/index.html').map(rule => rule.source);
  for (const path of [LOGIN_PATH, ONBOARDING_PATH, COMPANY_PATH]) assert.ok(toApp.includes(path) && toApp.includes(`${path}/`), path);
  assert.ok(toApp.every(source => /^\/[a-z]+\/?$/.test(source)), 'aucune règle générale');
  // iPhone installé : pages d'identité Google servies par notre domaine, sans la politique qui bloque leurs scripts.
  assert.ok(rewrites.some(rule => rule.source === '/__/auth/:path*' && rule.destination === 'https://batirplus.firebaseapp.com/__/auth/:path*'));
  const everywhere = new RegExp(`^${headers[0].source}$`);
  assert.ok(everywhere.test('/') && everywhere.test('/login') && !everywhere.test('/__/auth/handler'));
  assert.match(await root('index.html'), /<script src="\/recovery\.js"><\/script>[\s\S]*src\/main\.jsx/);
  const names = headers[0].headers.map(header => header.key);
  for (const name of ['Content-Security-Policy', 'Content-Security-Policy-Report-Only', 'X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy']) {
    assert.ok(names.includes(name), name);
  }
  // Scripts réellement bloqués : seulement les nôtres et ceux de Google (App Check), jamais de script écrit dans la page.
  const policy = headers[0].headers.find(header => header.key === 'Content-Security-Policy').value;
  const scripts = policy.split(';').map(part => part.trim()).find(part => part.startsWith('script-src '));
  assert.equal(scripts, "script-src 'self' https://www.google.com https://www.gstatic.com https://apis.google.com");
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /base-uri 'self'/);
});

test('erreurs : pas de doublon, cinq au plus, bruit réseau ignoré', () => {
  const sent = [];
  const report = createReporter({ send: value => sent.push(value), page: () => '/login' });
  assert.equal(report(new Error('Failed to fetch')), false);
  report(new Error('a'));
  report(new Error('a'));
  for (const name of ['b', 'c', 'd', 'e', 'f']) report(new Error(name));
  assert.deepEqual(sent.map(value => value.message), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(createReporter({ send: () => { throw new Error('réseau'); } })(new Error('x')), true);
});

test('mentions légales : SIRET vide ou de 14 chiffres, exploitant avec « EI »', () => {
  assert.match(LEGAL_IDENTITY.siret, /^(\d{14})?$/);
  assert.match(LEGAL_IDENTITY.owner, /^$|\bEI$/);
});
