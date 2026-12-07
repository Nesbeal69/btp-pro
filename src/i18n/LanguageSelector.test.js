import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let LanguageSelector;
let I18nContext;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: LanguageSelector } = await server.ssrLoadModule('/src/i18n/LanguageSelector.jsx'));
  ({ I18nContext } = await server.ssrLoadModule('/src/i18n/I18nContext.js'));
});
after(async () => { await server.close(); });

test('le sélecteur mobile fermé affiche seulement le drapeau et conserve un libellé accessible', () => {
  const html = renderToStaticMarkup(React.createElement(I18nContext.Provider, {
    value: { language: 'fr', setLanguage: () => {}, t: () => 'Choisir la langue' },
  }, React.createElement(LanguageSelector)));
  const button = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/)?.[0];
  assert.ok(button);
  assert.match(button, /aria-label="Choisir la langue : Français"/);
  assert.match(button, /aria-expanded="false"/);
  assert.match(button, />🇫🇷<\/span>/);
  assert.doesNotMatch(button, />\s*(Français|fr)\s*</);
  assert.match(html, /class="hidden items-center gap-2 lg:inline-flex"/);
  assert.match(html, /<select\b/);
});
