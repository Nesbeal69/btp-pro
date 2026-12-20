import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let CompanyAccounts;
let ChantierCard;
let companyAccounts;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: CompanyAccounts } = await server.ssrLoadModule('/src/components/company/CompanyAccounts.jsx'));
  ({ ChantierCard } = await server.ssrLoadModule('/src/pages/CompanyWorkspace.jsx'));
  ({ companyAccounts } = await server.ssrLoadModule('/src/utils/companyWorkspace.js'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const data = {
  chantiers: [{ code: 'CHT-A', name: 'Atelier' }],
  people: [
    { uid: 'own', name: 'Dana Owner', owner: true, companyAdmin: true, access: [{ code: 'CHT-A', admin: true, mission: null }] },
    { uid: 'cond', name: 'Lou Conducteur', access: [{ code: 'CHT-A', conductor: true, dispatcher: true, mission: null }] },
  ],
  pendingRequests: [{ uid: 'new', name: 'Noa Nouveau', code: 'CHT-A', requestedAt: '2026-12-20T08:00:00.000Z', mission: null }],
};

test('section Comptes : lecture seule, rôles en badges, statut actif / en attente, filtres comptés', () => {
  const html = renderToStaticMarkup(React.createElement(CompanyAccounts, { t, locale: 'fr-FR', accounts: companyAccounts(data) }));
  assert.match(html, /companyView\.accounts\.title/);
  assert.match(html, /companyView\.accounts\.filters\.all · 3/);
  assert.match(html, /companyView\.accounts\.filters\.pending · 1/);
  assert.match(html, /companyView\.accounts\.roles\.conductor/);
  assert.match(html, /companyView\.accounts\.roles\.dispatcher/);
  assert.equal(html.split('companyView.accounts.status.pending').length - 1, 1);
  assert.equal(html.split('companyView.accounts.status.active').length - 1, 2);
  assert.match(html, /companyView\.accounts\.requestedOn/);
  assert.match(html, /companyView\.owner/);
  assert.match(html, /companyView\.accounts\.readOnly/);
  // Aucune action d'écriture dans la section (validation et rôles restent dans le chantier).
  assert.doesNotMatch(html, /companyView\.revoke|approve|<form/);
  assert.equal(html.split('<button').length - 1, 6, 'filter tabs only');
});

test('section Comptes vide et carte chantier : badge « en attente » seulement s\'il y a des demandes', () => {
  const empty = renderToStaticMarkup(React.createElement(CompanyAccounts, { t, accounts: [] }));
  assert.match(empty, /companyView\.accounts\.empty/);
  const card = pendingCount => renderToStaticMarkup(React.createElement(ChantierCard, {
    t, chantier: { code: 'CHT-A', name: 'Atelier', status: 'active', billingPlan: 'pro', memberCount: 3, pendingCount, admins: [] },
    selected: false, onToggle() {}, opening: '', onOpen() {}, onManage() {},
  }));
  assert.match(card(2), /companyView\.pendingCount:\{&quot;count&quot;:2\}/);
  assert.doesNotMatch(card(0), /companyView\.pendingCount/);
  assert.doesNotMatch(card(undefined), /companyView\.pendingCount/, 'older payload without pendingCount');
});
