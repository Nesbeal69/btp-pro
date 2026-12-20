import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let CompanyProjectPage;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: CompanyProjectPage } = await server.ssrLoadModule('/src/components/CompanyProjectPage.jsx'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const company = { name: 'Démo BTP', contactPhone: '01 02 03 04 05', siret: '12345678900012' };
const project = { code: 'CUR', name: 'Résidence Test', address: '2 av. Y', city: 'Paris', exportName: 'Groupement Test', notes: 'Accès portail B' };
const projects = [
  { code: 'CUR', name: 'Résidence Test', current: true, archived: false, exportName: 'Groupement Test', city: 'Paris' },
  { code: 'OLD', name: 'Ancien', current: false, archived: true, exportName: '', city: '' },
];
const render = props => renderToStaticMarkup(React.createElement(CompanyProjectPage, {
  t, company, canEditCompany: true, onSaveCompany() {}, project, canEditProject: true, onEditProject() {},
  projects, onSwitchProject() {}, onCreateChantier() {}, onUpgrade() {}, onNotify() {}, ...props,
}));

test('page pleine largeur (sans fenêtre superposée) : profil, projet actif, aperçu d’en-tête, liste des projets', () => {
  const html = render({ plan: { id: 'pro', used: 3, limit: null, locked: false, canCreate: true } });
  assert.doesNotMatch(html, /role="dialog"|aria-modal/);
  assert.match(html, /companySite\.title/);
  assert.match(html, /value="Démo BTP"/);
  assert.match(html, /Groupement Test/);
  assert.match(html, /Accès portail B/);
  assert.match(html, /companySite\.projects\.current/);
  assert.match(html, /companySite\.projects\.archived/);
  assert.match(html, /companySite\.projects\.open/);
  assert.match(html, /companySite\.plan\.unlimited/);
  assert.doesNotMatch(html, /companySite\.plan\.locked/);
});

test('Essentiel au quota : blocage clair et accès à Pro ; profil en lecture seule sans droit entreprise', () => {
  const html = render({ canEditCompany: false, plan: { id: 'essentiel', used: 1, limit: 1, locked: true, canCreate: true } });
  assert.match(html, /companySite\.plan\.locked/);
  assert.match(html, /companySite\.plan\.upgrade/);
  assert.match(html, /companySite\.company\.readOnly/);
  assert.doesNotMatch(html, /<form/);
});
