import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let DashboardToday;
let buildTodayDashboard;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: DashboardToday } = await server.ssrLoadModule('/src/components/DashboardToday.jsx'));
  ({ buildTodayDashboard } = await server.ssrLoadModule('/src/utils/dashboardToday.js'));
});
after(async () => { await server.close(); });

const t = (key, params) => (params?.count != null ? `${key}:${params.count}` : key);
const render = view => renderToStaticMarkup(React.createElement(DashboardToday, { t, view, onNavigate: () => {} }));

test('ordinateur : au-delà de 6 priorités, le reste est replié derrière « Voir tout (N) »', () => {
  const view = buildTodayDashboard({
    profile: 'pilotage',
    canAccess: () => true,
    isAdmin: true,
    counts: {
      rdvOverdue: 1, reclamationsUrgent: 2, requestsUrgent: 1, rdvToday: 3, membershipsPending: 1,
      pointagesToReview: 4, mySignatures: 1, requestsPending: 5,
    },
  });
  assert.equal(view.actions.length, 8);
  const html = render(view);
  assert.match(html, /dashboard\.today\.showAll:8/);
  assert.equal((html.match(/<li class="[^"]*md:hidden/g) || []).length, 2);
});

test('compagnon sans action : rien n’est affiché', () => {
  const view = buildTodayDashboard({ profile: 'terrain', canAccess: () => true, counts: {} });
  assert.equal(render(view), '');
});
