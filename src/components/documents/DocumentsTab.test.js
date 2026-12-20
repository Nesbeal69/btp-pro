import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let view;
let translations;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  view = await server.ssrLoadModule('/src/components/documents/DocumentsTab.jsx');
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const noop = () => {};
const node = (id, extra = {}) => ({
  id, kind: 'folder', name: id, parentId: '', ancestorIds: [], ownerUid: 'own', shareAll: true, allCanEdit: false,
  readers: ['own'], editors: ['own'], shareSource: id, archived: false, ...extra,
});
const items = [
  node('Plans'),
  node('Privé', { shareAll: false, readers: ['own', 'w1'], editors: ['own'] }),
  node('notice.pdf', { kind: 'file', size: 2048, contentType: 'application/pdf', uploadState: 'ready', parentId: 'Plans', ancestorIds: ['Plans'], shareSource: 'Plans' }),
  node('isolé.pdf', { kind: 'file', size: 10, contentType: 'application/pdf', uploadState: 'ready', parentId: 'inconnu', ancestorIds: ['inconnu'], shareSource: 'inconnu' }),
];
const render = (props = {}) => renderToStaticMarkup(React.createElement(view.DocumentsView, {
  t, locale: 'fr', items, context: { uid: 'w1', isManager: false, readOnly: false }, folderId: '', onFolder: noop,
  search: '', onSearch: noop, sortKey: 'name', onSortKey: noop, direction: 'asc', onDirection: noop,
  showArchived: false, onShowArchived: noop, onOpen: noop, onAction: noop, onNewFolder: noop, onPickFiles: noop, onDropFiles: noop,
  ...props,
}));

test('racine : dossiers, élément au parent illisible marqué « partagé avec moi », badges de partage', () => {
  const html = render();
  assert.match(html, /data-document-row="Plans"/);
  assert.match(html, /data-document-row="Privé"/);
  assert.match(html, /data-document-row="isolé.pdf"/);
  assert.doesNotMatch(html, /data-document-row="notice.pdf"/);
  assert.match(html, /documents.sharedWithMe/);
  assert.match(html, /data-share-badge="members"/);
  // Compagnon non propriétaire : ni partage ni renommage, mais création à la racine.
  assert.doesNotMatch(html, /aria-label="documents.actions.share"/);
  assert.doesNotMatch(html, /data-new-folder="true" disabled|disabled="" data-new-folder/);
});

test('dossier en lecture seule : ajout désactivé ; propriétaire : partage proposé ; chantier archivé : lecture seule', () => {
  const inPlans = render({ folderId: 'Plans' });
  assert.match(inPlans, /data-document-row="notice.pdf"/);
  assert.match(inPlans, /<button type="button" class="[^"]*" disabled="" data-new-folder/);
  const owner = render({ context: { uid: 'own', isManager: false, readOnly: false } });
  assert.match(owner, /aria-label="documents.actions.share"/);
  const archived = render({ context: { uid: 'own', isManager: true, readOnly: true } });
  assert.match(archived, /documents.readOnly/);
  assert.doesNotMatch(archived, /aria-label="documents.actions.share"/);
});

test('fenêtre de partage : héritage proposé hors racine, membres listés sans le propriétaire', () => {
  const html = renderToStaticMarkup(React.createElement(view.ShareSheet, {
    t, item: items[2], members: [{ uid: 'own', name: 'Proprio' }, { uid: 'w1', name: 'W Un' }], onSubmit: noop, onClose: noop,
  }));
  assert.match(html, /documents.share.inherit/);
  assert.match(html, /documents.share.fileHint/);
  assert.doesNotMatch(html, /Proprio/);
});

test('i18n : clés Documents identiques en FR, EN, PT et RO', () => {
  const keys = (value, prefix = '') => Object.entries(value).flatMap(([key, entry]) => (
    entry && typeof entry === 'object' ? keys(entry, `${prefix}${key}.`) : [`${prefix}${key}`]
  )).sort();
  const reference = keys(translations.fr.documents);
  assert.ok(reference.length > 50);
  for (const language of ['en', 'pt', 'ro']) {
    assert.deepEqual(keys(translations[language].documents), reference, language);
    assert.ok(translations[language].nav.documents, `${language} nav`);
  }
});
