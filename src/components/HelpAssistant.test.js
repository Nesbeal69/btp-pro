import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let HelpAssistant;
let AppHeader;
let I18nContext;
let helpAudience;
let t;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  ({ default: HelpAssistant } = await server.ssrLoadModule('/src/components/HelpAssistant.jsx'));
  ({ default: AppHeader } = await server.ssrLoadModule('/src/components/AppHeader.jsx'));
  ({ I18nContext } = await server.ssrLoadModule('/src/i18n/I18nContext.js'));
  ({ helpAudience } = await server.ssrLoadModule('/src/help/helpContent.js'));
  const { translations } = await server.ssrLoadModule('/src/i18n/translations.js');
  t = (key, values = {}) => String(key.split('.').reduce((value, part) => value?.[part], translations.fr) ?? key)
    .replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? ''));
});
after(async () => { await server.close(); });

const render = props => renderToStaticMarkup(React.createElement(HelpAssistant, {
  t, onNavigate: () => {}, onClose: () => {}, ...props,
}));

test('the help window opens directly on search and common questions, without overview cards', () => {
  const html = render({ audience: helpAudience({}), canAccess: () => true });
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-label="Fermer"/);
  assert.match(html, /type="search"/);
  assert.ok(html.includes('Questions fréquentes'));
  assert.doesNotMatch(html, /role="tablist"|Aperçu|<h4[^>]*>Accueil<\/h4>/);
  assert.doesNotMatch(html, /\{\{/);
});

test('a worker is not offered admin or validator actions; validators and admins are', () => {
  const worker = render({ audience: helpAudience({}), canAccess: () => true });
  assert.ok(worker.includes('Comment pointer mes heures ?'));
  for (const reserved of ['Comment assigner une journée', 'Comment valider les pointages', 'Comment changer les horaires',
    'Comment créer une équipe']) {
    assert.ok(!worker.includes(reserved), reserved);
  }
  const lead = render({ audience: helpAudience({ isTeamLead: true }), canAccess: () => true });
  assert.ok(lead.includes('Comment assigner une journée ou une tâche ?'));
  assert.ok(lead.includes('Comment valider les pointages de l’équipe ?'));
  assert.ok(!lead.includes('Comment changer les horaires'));
  const admin = render({ audience: helpAudience({ isAdmin: true }), canAccess: () => true });
  assert.ok(admin.includes('Comment changer les horaires du chantier ?'));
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
  const header = extra => renderToStaticMarkup(React.createElement(I18nContext.Provider, { value: { language: 'fr', setLanguage: () => {}, t } },
    React.createElement(AppHeader, { ...props, ...extra })));
  const withHelp = header({ help: { onOpen: () => {} } });
  assert.match(withHelp, /aria-label="Aide"/);
  assert.ok(withHelp.indexOf('aria-label="Aide"') < withHelp.indexOf('aria-label="Notifications"'), 'avant la cloche');
  const withoutHelp = header();
  assert.doesNotMatch(withoutHelp, /aria-label="Aide"/);
  assert.doesNotMatch(withoutHelp, /role="combobox"/);
  assert.match(header({ getSearchEntries: () => [] }), /role="combobox"[^>]*aria-label="Rechercher"/);
});
