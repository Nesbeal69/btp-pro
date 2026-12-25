import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
const load = async path => (await server.ssrLoadModule(path)).default;
before(async () => { server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' }); });
after(async () => { await server.close(); });

const t = key => key;
const noop = () => {};
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const appointments = { total: 0, today: 0 };
const base = { t, locale: 'fr-FR', onNavigate: noop, onCustomize: noop, counts: { reclamationsOpen: 0, requestsPending: 0 }, appointments };

test('accueil : aucun chiffre ni « rien à afficher » avant l’arrivée des données', async () => {
  const Widgets = await load('/src/components/dashboard/DashboardWidgets.jsx');
  const Summary = await load('/src/components/dashboard/DaySummary.jsx');
  const status = { reclamationsOpen: 'loading', requestsPending: 'loading', fieldTeam: 'loading', planning: 'loading' };
  const widgets = props => renderToStaticMarkup(React.createElement(Widgets, {
    ...base, ids: ['reclamationsOpen', 'requestsPending', 'fieldTeam'], team: [], roleLabels: {}, ...props,
  }));
  const summary = props => renderToStaticMarkup(React.createElement(Summary, {
    ...base, today: '2026-12-25', ids: ['planning', 'reclamationsOpen', 'requestsPending'], tasks: [], name: 'Nora', slotLabel: t, timeOf: t, ...props,
  }));
  assert.doesNotMatch(text(widgets({ status })), /(^| )0( |$)|teamEmpty|rdvNone/);
  assert.equal(widgets({ status }).match(/data-pending/g).length, 3);
  assert.doesNotMatch(summary({ status }), />0<|dashboard\.noTask|rdvNone/);
  // Données reçues : un vrai 0 est écrit.
  const ready = { reclamationsOpen: 'ready', requestsPending: 'ready', fieldTeam: 'ready', planning: 'ready' };
  assert.equal(widgets({ status: ready }).match(/>0</g).length, 3);
  assert.match(summary({ status: ready }), /dashboard\.noTask/);
  // Lecture impossible : tiret, jamais 0.
  const failed = widgets({ status: { ...ready, reclamationsOpen: 'error' } });
  assert.match(failed, />—</);
  assert.equal(failed.match(/>0</g).length, 2);
});

test('« À traiter » : pas de « tout est calme » tant que les données manquent', async () => {
  const Today = await load('/src/components/DashboardToday.jsx');
  const view = { profile: 'pilotage', actions: [], shortcuts: [], calm: true };
  const render = status => renderToStaticMarkup(React.createElement(Today, { t, view, status, onNavigate: noop }));
  assert.doesNotMatch(render('loading'), /calmTitle/);
  assert.match(render('ready'), /calmTitle/);
});

test('bandeau de chiffres : couleur neutre et valeur masquée pendant le chargement', async () => {
  const StatStrip = await load('/src/components/ui/StatStrip.jsx');
  const html = renderToStaticMarkup(React.createElement(StatStrip, { t, items: [{ id: 'a', label: 'A', value: 0, tone: 'ok', status: 'loading' }] }));
  assert.match(html, /data-pending/);
  assert.doesNotMatch(html, />0<|emerald/);
});
