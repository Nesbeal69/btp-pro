import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let ProjectPage;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: ProjectPage } = await server.ssrLoadModule('/src/components/project/ProjectPage.jsx'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const member = (uid, extra = {}) => ({ userUid: uid, projectCode: 'CUR', status: 'approved', chantierRole: 'member', terrainRole: 'compagnon', firstName: uid, name: 'Test', ...extra });
const memberships = [
  member('boss', { chantierRole: 'admin' }), member('lead', { terrainRole: 'chef_equipe', teamId: 't1' }), member('worker'), member('newcomer', { status: 'pending' }),
];
const counts = { reclamationsOpen: 3, reclamationsUrgent: 1, rdvToday: 2, rdvOverdue: 1, requestsPending: 4, requestsUrgent: 0, mySignatures: 1 };
const project = { code: 'CUR', name: 'Résidence Test', address: '2 av. Y', city: 'Paris', notes: 'Portail B', plannedStartDate: '2026-01-05' };
const tools = [{ category: 'Levage' }, { category: 'Levage' }, { category: 'Perçage' }];
const render = props => renderToStaticMarkup(React.createElement(ProjectPage, {
  t, locale: 'fr-FR', today: '2026-12-25', project, projectCode: 'CUR', memberships, counts, taskCount: 5, tools, canAccess: () => true, onNavigate() {}, ...props,
}));

test('membre : accès, responsables, équipe et état du jour ; ni réglage ni code du chantier', () => {
  const html = render({ phones: new Map([['boss', '06 00 00 00 00']]) });
  assert.match(html, /2 av\. Y, Paris/);
  assert.match(html, /Portail B/);
  assert.match(html, /href="https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=2%20av\.%20Y%2C%20Paris"/);
  assert.match(html, /href="tel:0600000000"/);
  assert.match(html, /projectPage\.team:\{&quot;count&quot;:3\}/, 'demande en attente jamais comptée');
  assert.doesNotMatch(html, /newcomer/);
  assert.match(html, /projectPage\.today\.tasks:\{&quot;count&quot;:5\}/);
  assert.doesNotMatch(html, /companySite\.project\.code|projectForm\.infoButton|project-settings|project-export|role="switch"/);
});

test('modules non permis : ni chiffre, ni raccourci', () => {
  const html = render({ canAccess: tab => tab === 'planning' });
  assert.match(html, /projectPage\.today\.tasks/);
  assert.doesNotMatch(html, /data-kpi="(reclamations|requests|tools)"|project-tools|project-documents|projectPage\.today\.(appointments|requests|signatures)/);
});

test('sans le droit Effectifs : responsables et chefs visibles, ni équipe ni nombre de membres', () => {
  const html = render({ memberships: memberships.slice(0, 2), canAccess: tab => tab !== 'workers' });
  const leads = html.slice(html.indexOf('project-leads'), html.indexOf('project-today'));
  assert.match(leads, /boss Test/);
  assert.match(leads, /lead Test/);
  assert.doesNotMatch(html, /project-team|data-kpi="people"/);
});

test('administrateur : code, modification et en-tête des exports ; chantier archivé sans réglage', () => {
  const html = render({ isAdmin: true, company: { name: 'Démo BTP' }, onEditProject() {}, onChangeEntryPolicy() {}, onArchive() {} });
  for (const key of ['companySite\\.project\\.code', 'projectForm\\.infoButton', 'project-settings', 'project-export', 'billing\\.archive\\.action']) assert.match(html, new RegExp(key));
  const archived = render({ isAdmin: true, archived: true });
  assert.match(archived, /companyView\.status\.archived/);
  assert.doesNotMatch(archived, /project-settings|billing\.archive\.action/);
});
