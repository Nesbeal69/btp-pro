import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let lazyModule;
let lazyView;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ lazyModule, lazyView } = await server.ssrLoadModule('/src/components/ui/lazyView.jsx'));
});
after(async () => { await server.close(); });

test('écran différé : attente au premier affichage, puis affichage direct avec ses props', async () => {
  let loads = 0;
  const request = lazyModule(async () => { loads += 1; return { Page: ({ label }) => React.createElement('p', null, label) }; });
  const Page = lazyView(request, 'Page', React.createElement('i', null, 'attente'));
  assert.equal(loads, 0, 'rien n’est chargé avant l’affichage');
  assert.match(renderToStaticMarkup(React.createElement(Page, { label: 'prêt' })), /attente/);
  await request();
  assert.equal(renderToStaticMarkup(React.createElement(Page, { label: 'prêt' })), '<p>prêt</p>');
});

test('écran différé : un chargement manqué peut être redemandé', async () => {
  let attempts = 0;
  const request = lazyModule(async () => { attempts += 1; if (attempts === 1) throw new Error('réseau'); return { default: 'ok' }; });
  await assert.rejects(request());
  assert.equal(request.loaded(), null);
  assert.equal((await request()).default, 'ok');
});
