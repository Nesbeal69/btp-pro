import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let HelpAssistant;
let AppHeader;
let helpAudience;
let t;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  ({ default: HelpAssistant } = await server.ssrLoadModule('/src/components/HelpAssistant.jsx'));
  ({ default: AppHeader } = await server.ssrLoadModule('/src/components/AppHeader.jsx'));
  ({ helpAudience } = await server.ssrLoadModule('/src/help/helpContent.js'));
  const { translations } = await server.ssrLoadModule('/src/i18n/translations.js');
  t = (key, values = {}) => String(key.split('.').reduce((value, part) => value?.[part], translations.fr) ?? key)
    .replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? ''));
});
after(async () => { await server.close(); });

const render = props => renderToStaticMarkup(React.createElement(HelpAssistant, {
  t, onNavigate: () => {}, onClose: () => {}, ...props,
}));

test('the help window shows the cards, with greyed cards and no open link for inaccessible tabs', () => {
  const html = render({ audience: helpAudience({}), canAccess: tab => tab !== 'pointage' });
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-label="Fermer"/);
  for (const title of ['Accueil', 'Planning', 'Réclamations', 'Matériel', 'Pointage', 'Effectifs &amp; horaires',
    'Mode repos', 'Outillage', 'Sécurité', 'Tchat']) {
    assert.ok(html.includes(`>${title}</h4>`), title);
  }
  assert.ok(html.includes('Accès sur autorisation de votre administrateur'));
  assert.ok(html.includes('aria-label="Ouvrir l’onglet Planning"'));
  assert.ok(!html.includes('aria-label="Ouvrir l’onglet Pointage"'));
  assert.ok(html.includes('« Signaler »'), 'libellé réel cité dans la carte Outillage');
  assert.doesNotMatch(html, /\{\{/);
});

test('administrators see the site-hours hint on the staff card', () => {
  const html = render({ audience: helpAudience({ isAdmin: true }), canAccess: () => true });
  assert.ok(html.includes('Bouton « Horaires » à côté de « Créer une équipe ».'));
  const memberHtml = render({ audience: helpAudience({}), canAccess: () => true });
  assert.ok(!memberHtml.includes('Bouton « Horaires »'));
});

test('the header shows a labelled help button only when provided', () => {
  const props = {
    t,
    navItems: [],
    activeTab: 'dashboard',
    onNavigate: () => {},
    project: null,
    chat: { visible: false },
    phoneRequests: { count: 0 },
    notifications: { unread: 0, open: false, onToggle: () => {} },
    user: {},
    restMode: { enabled: true, onToggle: () => {} },
    onOpenProfile: () => {},
    onLogout: () => {},
  };
  const withHelp = renderToStaticMarkup(React.createElement(AppHeader, { ...props, help: { onOpen: () => {} } }));
  assert.match(withHelp, /aria-label="Aide"/);
  assert.ok(withHelp.indexOf('aria-label="Aide"') < withHelp.indexOf('aria-label="Notifications"'), 'avant la cloche');
  const withoutHelp = renderToStaticMarkup(React.createElement(AppHeader, props));
  assert.doesNotMatch(withoutHelp, /aria-label="Aide"/);
});
