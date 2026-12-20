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

test('3 sections : entreprise (identité verrouillée), projet actif, mes projets ; Pro sans quota', () => {
  const html = render({ plan: { id: 'pro', used: 3, limit: null, locked: false, canCreate: true } });
  assert.doesNotMatch(html, /role="dialog"|aria-modal/);
  assert.equal(html.split('<section').length - 1, 3);
  const order = ['companySite.company.title', 'companySite.project.title', 'companySite.projects.title'].map(key => html.indexOf(key));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  // Identité verrouillée après l'accueil : affichée, non modifiable, déverrouillage proposé.
  assert.match(html, /companySite.identity.unlock/);
  assert.doesNotMatch(html, /value="Démo BTP"/);
  assert.match(html, />Démo BTP</);
  assert.match(html, /123 456 789 00012/);
  // Contact toujours modifiable.
  assert.match(html, /value="01 02 03 04 05"/);
  assert.match(html, /Groupement Test/);
  assert.match(html, /Accès portail B/);
  assert.match(html, /companySite.projects.current/);
  assert.match(html, /companySite.projects.archived/);
  assert.match(html, /companySite.projects.open/);
  // Formule réelle Pro : badge Pro, ni quota ni blocage.
  assert.match(html, /companySite.plan.badge:{&quot;plan&quot;:&quot;companySite.plan.names.pro&quot;}/);
  assert.doesNotMatch(html, /companySite.plan.quota|companySite.plan.locked|companySite.plan.upgrade/);
});

test('avant l’accueil (aucune identité) : nom et SIRET directement modifiables', () => {
  const html = render({ company: { contactPhone: '01' }, plan: null });
  assert.doesNotMatch(html, /companySite.identity.unlock/);
  assert.match(html, /autoComplete="organization"|autocomplete="organization"/);
});

test('Essentiel au quota : quota, blocage clair et accès à Pro ; profil en lecture seule sans droit entreprise', () => {
  const html = render({ canEditCompany: false, plan: { id: 'essentiel', used: 1, limit: 1, locked: true, canCreate: true } });
  assert.match(html, /companySite.plan.quota/);
  assert.match(html, /companySite.plan.locked/);
  assert.match(html, /companySite.plan.upgrade/);
  assert.match(html, /companySite.company.readOnly/);
  assert.doesNotMatch(html, /<form/);
});

test('projet historique en Pro, compte en Essentiel : bandeau Pro (comme la barre du haut) et explication', () => {
  const html = render({ projectPlanId: 'pro', legacyProject: true, plan: { id: 'essentiel', used: 0, limit: 1, locked: false, canCreate: true } });
  assert.match(html, /companySite.plan.badge:{&quot;plan&quot;:&quot;companySite.plan.names.pro&quot;}/);
  assert.match(html, /companySite.plan.legacyProject/);
  assert.match(html, /companySite.plan.quota/);
  assert.doesNotMatch(html, /companySite.plan.locked/);
});

test('identité reprise du profil (ancien compte) : signalée, déverrouillable', () => {
  const html = render({ company: { name: 'Prénom Nom' }, plan: null });
  assert.match(html, /companySite.identity.fallbackHint/);
  assert.match(html, /companySite.identity.unlock/);
});

test('Vue Entreprise : carte d’accès sous le bandeau, avant le profil, pour l’administrateur d’entreprise ; absente sinon', () => {
  const without = render({});
  assert.doesNotMatch(without, /scope\.companyWorkspace|companyView\.open/);
  const html = render({ companyWorkspace: { count: 2, onOpen() {} } });
  assert.equal(html.split('<section').length - 1, 4, 'access card + 3 sections');
  const accessAt = html.indexOf('scope.companyWorkspace');
  assert.ok(accessAt > html.indexOf('companySite.title') && accessAt < html.indexOf('companySite.company.title'), 'between banner and company profile');
  assert.equal(html.split('companyView.open').length - 1, 1, 'a single access button');
  assert.match(html, /aria-labelledby="company-workspace-access"/);
  assert.match(html, /scope\.accessibleCompanyProjects · 2/);
  assert.match(html, /companyView\.dashboardHint/);
  assert.match(html, /bg-violet-600[^>]*>companyView\.open\s*</);
  assert.doesNotMatch(html, /scope\.noAccessibleCompanyProjects/);
  assert.match(render({ companyWorkspace: { count: 0, onOpen() {} } }), /scope\.noAccessibleCompanyProjects/);
});

test('dépôt de l’entreprise : bloc affiché dans « Entreprise / Projet » quand il est fourni, absent sinon', () => {
  const depot = React.createElement('section', { 'data-company-depot': true }, 'DEPOT');
  const html = render({ equipmentDepot: depot });
  assert.match(html, /data-company-depot/);
  assert.ok(html.indexOf('data-company-depot') < html.indexOf('companySite.company.title'), 'avant le profil de l’entreprise');
  assert.doesNotMatch(render({}), /data-company-depot/);
});
