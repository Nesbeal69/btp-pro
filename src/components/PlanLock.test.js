// Outillage et Quitus fermés en Essentiel : aperçu flouté sans donnée, fenêtre d'explication, cadenas du menu.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let lock;
let Sidebar;
let translations;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  lock = await server.ssrLoadModule('/src/components/PlanLock.jsx');
  Sidebar = (await server.ssrLoadModule('/src/components/AppSidebar.jsx')).default;
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
});
after(async () => { await server.close(); });

const noop = () => {};
const translate = language => (key, values = {}) => {
  const text = key.split('.').reduce((value, part) => value?.[part], translations[language]);
  assert.equal(typeof text, 'string', `${language} ${key}`);
  return text.replace(/\{\{(\w+)\}\}/g, (_, name) => values[name]);
};
const tab = (feature, props = {}, language = 'fr') => renderToStaticMarkup(React.createElement(lock.default, { t: translate(language), feature, onUpgrade: noop, onHome: noop, ...props }));

test('onglet fermé : maquette floutée et inerte, puis fenêtre avec prix, bénéfices et actions, dans les 4 langues', () => {
  for (const language of ['fr', 'en', 'pt', 'ro']) {
    for (const feature of ['tools', 'quitus']) {
      const html = tab(feature, {}, language);
      const preview = html.match(/<div[^>]*data-locked-preview[^>]*>/)[0];
      for (const part of ['inert=""', 'aria-hidden="true"', 'pointer-events-none', 'blur-']) assert.ok(preview.includes(part), part);
      assert.match(html, /role="dialog" aria-modal="true"/);
      assert.match(html, /49/);
      const t = translate(language);
      for (const key of [`${feature}.title`, `${feature}.b1`, `${feature}.b2`, `${feature}.b3`, 'cta', 'home']) assert.ok(html.includes(t(`billing.paidTab.${key}`)), `${language} ${feature} ${key}`);
      assert.doesNotMatch(html, /\{\{|undefined/);
      assert.doesNotMatch(html.slice(0, html.indexOf('role="dialog"')), /<button/, 'aucun contrôle dans la maquette');
    }
  }
});

test('sans gestion de l’abonnement : pas de bouton vers les formules, mais à qui s’adresser', () => {
  const html = tab('quitus', { onUpgrade: null });
  assert.ok(!html.includes('Voir les formules'));
  assert.ok(html.includes('administrateur du chantier'));
  assert.ok(html.includes('Retour à l’accueil'));
});

test('fenêtre d’abonnement ouverte : la maquette reste, l’explication laisse la place', () => {
  const html = tab('tools', { dialog: false });
  assert.ok(html.includes('data-locked-preview="tools"'));
  assert.ok(!html.includes('role="dialog"'));
});

test('menu : l’onglet reste visible, avec un cadenas annoncé seulement quand il est fermé', () => {
  const render = locked => renderToStaticMarkup(React.createElement(Sidebar, { t: translate('fr'), activeTab: 'dashboard', onNavigate: noop, items: [{ tab: 'dashboard', label: 'Accueil', group: 'home' }, { tab: 'quitus', label: 'Quitus', locked }] }));
  assert.match(render(true), /data-nav-locked="quitus"/);
  assert.match(render(true), /aria-label="Quitus, formule payante"/);
  assert.doesNotMatch(render(false), /data-nav-locked|formule payante/);
});

// App.jsx n'est pas rendu dans les tests : on vérifie que chaque écran réel et chaque raccourci passe par la formule.
test('application : onglets réels, lectures et raccourci des réclamations passent par la formule', async () => {
  const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
  const mounts = app.match(/\{activeTab === '(tools|quitus)' && hasAccess[^\n]*/g);
  assert.equal(mounts.length, 4);
  for (const line of mounts) assert.match(line, /toolsOpen|isPaidTabOpen\('quitus'\)/);
  assert.match(app, /const readsTools = [^\n]*toolsOpen && hasAccess\('tools'\)/);
  assert.match(app, /openReclamationQuitus = item => \{[^}]*isTabLocked\('quitus'\)\) \{ setLockedShortcut\('quitus'\); return; \}/);
  assert.match(app, /canManage=\{isAdmin \|\| hasQuitusManagementCapability\}/, 'le droit délégué par chantier ne dépend pas de la formule');
});
