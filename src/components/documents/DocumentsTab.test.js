import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let view;
let translations;
let model;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  view = await server.ssrLoadModule('/src/components/documents/DocumentsTab.jsx');
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
  model = await server.ssrLoadModule('/src/components/documents/documentsModel.js');
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const noop = () => {};
const node = (id, extra = {}) => ({
  id, kind: 'folder', name: id, parentId: '', ancestorIds: [], ownerId: 'own', ownerName: 'Proprio', shareMode: 'chantier',
  sharedWithUids: [], shareEdit: false, shareSource: id, archived: false, ...extra,
});
const items = [
  node('Plans'),
  node('Équipe', { shareMode: 'selected', sharedWithUids: ['w1'], shareEdit: true }),
  node('notice.pdf', { kind: 'file', size: 2048, contentType: 'application/pdf', uploadState: 'ready', parentId: 'Plans', ancestorIds: ['Plans'], shareSource: 'Plans' }),
  node('isolé.pdf', { kind: 'file', size: 10, contentType: 'application/pdf', uploadState: 'ready', parentId: 'inconnu', ancestorIds: ['inconnu'], shareSource: 'inconnu' }),
  node('perso', { ownerId: 'w1', ownerName: 'W Un', shareMode: 'private' }),
  node('vieux', { ownerId: 'w2', ownerName: 'W Deux', archived: true }),
];
const render = (props = {}) => renderToStaticMarkup(React.createElement(view.DocumentsView, {
  t, locale: 'fr', items, context: { uid: 'w1', isManager: false, readOnly: false }, folderId: '', onFolder: noop,
  search: '', onSearch: noop, sortKey: 'name', onSortKey: noop, direction: 'asc', onDirection: noop,
  showArchived: false, onShowArchived: noop, onOpen: noop, onAction: noop, onNewFolder: noop, onPickFiles: noop, onDropFiles: noop,
  ...props,
}));
const rowOf = (html, id) => {
  const start = html.indexOf(`data-document-row="${id}"`);
  return html.slice(start, html.indexOf('</li>', start));
};

test('racine : élément au parent illisible « partagé avec moi », badges chantier / sélection / privé', () => {
  const html = render();
  for (const id of ['Plans', 'Équipe', 'isolé.pdf', 'perso']) assert.match(html, new RegExp(`data-document-row="${id}"`));
  assert.doesNotMatch(html, /data-document-row="notice.pdf"/);
  assert.doesNotMatch(html, /data-document-row="vieux"/, 'archive masquée');
  assert.match(html, /documents.sharedWithMe/);
  assert.match(html, /data-share-badge="selected"/);
  assert.match(html, /data-share-badge="private"/);
  assert.match(html, /data-share-badge="chantier"/);
});

test('archivage : propriétaire ou administrateur seulement ; un éditeur peut renommer sans archiver', () => {
  const html = render();
  const team = rowOf(html, 'Équipe');
  assert.match(team, /documents.actions.rename/, 'éditeur');
  assert.doesNotMatch(team, /documents.actions.archive/);
  assert.doesNotMatch(team, /documents.actions.share/);
  const mine = rowOf(html, 'perso');
  assert.match(mine, /documents.actions.archive/);
  assert.match(mine, /documents.actions.share/);
  const admin = render({ context: { uid: 'adm', isManager: true, readOnly: false } });
  assert.match(rowOf(admin, 'Équipe'), /documents.actions.archive/);
});

test('archives : badge propriétaire pour l\'administrateur, message selon le rôle', () => {
  const admin = render({ context: { uid: 'adm', isManager: true, readOnly: false }, showArchived: true });
  const old = rowOf(admin, 'vieux');
  assert.match(old, /data-owner-badge/);
  assert.match(old, /documents.ownerBadge:\{&quot;name&quot;:&quot;W Deux&quot;\}/);
  assert.match(old, /documents.actions.restore/);
  assert.match(old, /documents.actions.delete/);
  assert.match(admin, /documents.archivesManagerHint/);
  const member = render({ showArchived: true });
  assert.match(member, /documents.archivesMemberHint/);
});

test('dossier en lecture seule : ajout désactivé ; chantier archivé : lecture seule', () => {
  const inPlans = render({ folderId: 'Plans' });
  assert.match(inPlans, /data-document-row="notice.pdf"/);
  assert.match(inPlans, /<button type="button" class="[^"]*" disabled="" data-new-folder/);
  const archived = render({ context: { uid: 'own', isManager: true, readOnly: true } });
  assert.match(archived, /documents.readOnly/);
  assert.doesNotMatch(archived, /aria-label="documents.actions.share"/);
  assert.doesNotMatch(archived, /aria-label="documents.actions.archive"/);
});

test('partage : chantier / sélection / privé, héritage hors racine, membres sans le propriétaire', () => {
  const sheet = renderToStaticMarkup(React.createElement(view.ShareSheet, {
    t, item: items[2], members: [{ uid: 'own', name: 'Proprio' }, { uid: 'w1', name: 'W Un' }], onSubmit: noop, onClose: noop,
  }));
  assert.match(sheet, /data-share-scopes="inherit,chantier,selected,private"/);
  assert.match(sheet, /documents.share.fileHint/);
  const selected = renderToStaticMarkup(React.createElement(view.ShareSheet, {
    t, item: items[1], members: [{ uid: 'own', name: 'Proprio' }, { uid: 'w1', name: 'W Un' }], onSubmit: noop, onClose: noop,
  }));
  assert.match(selected, /data-share-scopes="chantier,selected,private"/, 'racine : pas d\'héritage');
  assert.match(selected, /data-share-members/);
  assert.match(selected, /W Un/);
  assert.doesNotMatch(selected, /Proprio/);
  const priv = renderToStaticMarkup(React.createElement(view.ShareSheet, { t, item: items[4], onSubmit: noop, onClose: noop }));
  assert.doesNotMatch(priv, /documents.share.right/, 'privé : pas de droit à choisir');
});

test('nouveau dossier : compact, nom en tête, accès en 3 choix, options avancées repliées', () => {
  const html = renderToStaticMarkup(React.createElement(view.NewFolderSheet, {
    t, projectName: 'CHT-1', members: [{ uid: 'w1', name: 'W Un' }], ownerId: 'own', onSubmit: noop, onClose: noop,
  }));
  assert.match(html, /md:max-w-lg/);
  assert.match(html, /bg-slate-900\/25/, 'fond léger');
  assert.match(html, /documents\.folderSheet\.context:\{&quot;project&quot;:&quot;CHT-1&quot;\}/);
  assert.ok(html.indexOf('data-folder-name') < html.indexOf('data-access-control'), 'nom en haut');
  assert.equal((html.match(/data-access="/g) || []).length, 3);
  assert.match(html, /data-access="chantier" aria-checked="true"|aria-checked="true"[^>]*data-access="chantier"/);
  assert.match(html, /documents.folderSheet.summary.chantier/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /data-advanced-panel/);
  assert.doesNotMatch(html, /data-member-picker/);
  assert.match(html, /disabled=""[^>]*data-folder-submit/, 'nom vide : création désactivée');
});

test('nouveau dossier dans un dossier : accès hérité affiché, contexte du dossier', () => {
  const parent = node('Équipe', { shareMode: 'selected', sharedWithUids: ['w1', 'w2'], shareEdit: true });
  const html = renderToStaticMarkup(React.createElement(view.NewFolderSheet, { t, projectName: 'CHT-1', parent, onSubmit: noop, onClose: noop }));
  assert.match(html, /aria-checked="true"[^>]*data-access="selected"|data-access="selected"[^>]*aria-checked="true"/);
  assert.match(html, /documents.folderSheet.contextIn/);
  assert.match(html, /documents.folderSheet.summary.inherited/);
});

test('résumé des droits : chantier, sélection, privé, hérité', () => {
  const r = (share, parent) => model.accessSummary(t, { permission: 'read', uids: [], ...share }, parent);
  assert.equal(r({ scope: 'chantier', permission: 'edit' }), 'documents.folderSheet.summary.chantier:{"right":"documents.share.edit"}');
  assert.equal(r({ scope: 'selected', uids: ['a', 'b'] }), 'documents.folderSheet.summary.selected:{"count":2,"right":"documents.share.read"}');
  assert.equal(r({ scope: 'selected' }), 'documents.folderSheet.summary.selectedEmpty');
  assert.equal(r({ scope: 'private', permission: 'edit' }), 'documents.folderSheet.summary.private');
  assert.match(r({ scope: 'inherit' }, node('P', { shareMode: 'private' })), /summary.inherited.*summary.private/);
});

test('envoi de fichiers : partage choisi avant l’envoi ; renommage sans partage', () => {
  const inFolder = renderToStaticMarkup(React.createElement(view.UploadSheet, {
    t, locale: 'fr', files: [{ name: 'a.pdf', size: 10 }], parent: items[0], onSubmit: noop, onClose: noop,
  }));
  assert.match(inFolder, /data-share-scopes="inherit,chantier,selected,private"/);
  assert.match(inFolder, /a.pdf/);
  const rename = renderToStaticMarkup(React.createElement(view.NameSheet, { t, title: 'x', initial: 'n', onSubmit: noop, onClose: noop }));
  assert.doesNotMatch(rename, /data-share-scopes|data-access-control/);
});

test('i18n : clés Documents identiques en FR, EN, PT et RO', () => {
  const keys = (value, prefix = '') => Object.entries(value).flatMap(([key, entry]) => (
    entry && typeof entry === 'object' ? keys(entry, `${prefix}${key}.`) : [`${prefix}${key}`]
  )).sort();
  const reference = keys(translations.fr.documents);
  assert.ok(reference.length > 60);
  for (const scope of ['inherit', 'chantier', 'selected', 'private']) {
    assert.ok(translations.fr.documents.share[scope] && translations.fr.documents.share[`${scope}Hint`], scope);
  }
  for (const language of ['en', 'pt', 'ro']) {
    assert.deepEqual(keys(translations[language].documents), reference, language);
    assert.ok(translations[language].nav.documents, `${language} nav`);
  }
});
