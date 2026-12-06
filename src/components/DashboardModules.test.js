import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let DashboardModules;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: DashboardModules } = await server.ssrLoadModule('/src/components/DashboardModules.jsx'));
});
after(async () => { await server.close(); });

test('la liste des modules est initialement repliée sur mobile mais visible sur desktop', () => {
  const html = renderToStaticMarkup(React.createElement(DashboardModules, { title: 'Tous les modules', hint: 'Ouvrir une carte' }, React.createElement('button', null, 'Réhab')));
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-controls="dashboard-modules"/);
  assert.match(html, /id="dashboard-modules" class="hidden [^"]*md:grid/);
  assert.match(html, /Réhab/);
});
