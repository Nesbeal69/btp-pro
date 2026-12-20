import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLOWED_CONTENT_TYPE, MAX_FILE_BYTES, breadcrumb, canArchive, canCreateIn, canDelete, canEdit, canRead, canShare,
  creationShare, documentQuerySpecs, formatBytes, isDetached, isDocumentManager, mergeSnapshots, newItemData, previewKind,
  shareState, sortItems, storagePathFor, uploadContentType, validName, validateUpload, visibleItems,
} from './documentsModel.js';

const folder = (id, extra = {}) => ({ id, kind: 'folder', name: id, parentId: '', ancestorIds: [], ownerId: 'own', shareMode: 'chantier', sharedWithUids: [], shareEdit: false, shareSource: id, archived: false, ...extra });
const file = (id, extra = {}) => ({ ...folder(id), kind: 'file', size: 10, contentType: 'application/pdf', ...extra });

test('droits : chantier, sélection, privé ; propriétaire et administrateur', () => {
  const selected = folder('s', { shareMode: 'selected', sharedWithUids: ['w1'] });
  const priv = folder('p', { shareMode: 'private' });
  assert.equal(canRead(folder('c'), { uid: 'w2' }), true);
  assert.equal(canRead(selected, { uid: 'w1' }), true);
  assert.equal(canRead(selected, { uid: 'w2' }), false);
  assert.equal(canRead(priv, { uid: 'w1' }), false);
  assert.equal(canRead(priv, { uid: 'own' }), true);
  assert.equal(canRead(priv, { uid: 'adm', isManager: true }), true);
  assert.equal(canEdit(selected, { uid: 'w1' }), false);
  assert.equal(canEdit({ ...selected, shareEdit: true }, { uid: 'w1' }), true);
  assert.equal(canEdit(folder('e', { shareEdit: true }), { uid: 'any' }), true);
  assert.equal(isDocumentManager({ chantierRole: 'admin' }), true);
  assert.equal(isDocumentManager({ terrainRole: 'direction_chantier' }), true);
  assert.equal(isDocumentManager({ terrainRole: 'compagnon' }), false);
});

test('archives : propriétaire ou administrateur seulement, jamais d\'accès élargi', () => {
  const archived = folder('a', { archived: true, shareEdit: true });
  assert.equal(canRead(archived, { uid: 'w1' }), false, 'archivé partagé : invisible aux autres membres');
  assert.equal(canEdit(archived, { uid: 'w1' }), false);
  assert.equal(canRead(archived, { uid: 'own' }), true);
  assert.equal(canRead(archived, { uid: 'adm', isManager: true }), true);
  const editable = folder('x', { shareEdit: true });
  assert.equal(canEdit(editable, { uid: 'w1' }), true);
  assert.equal(canArchive(editable, { uid: 'w1' }), false, 'éditeur ≠ archivage');
  assert.equal(canArchive(editable, { uid: 'own' }), true);
  assert.equal(canArchive(editable, { uid: 'adm', isManager: true }), true);
  assert.equal(canShare(editable, { uid: 'w1' }), false);
  assert.equal(canDelete(editable, { uid: 'own' }), false, 'archiver avant de supprimer');
  assert.equal(canDelete(archived, { uid: 'own' }), true);
});

test('création : partage choisi (chantier, privé, sélection en deux temps) ou hérité du dossier', () => {
  const root = newItemData({ id: 'n1', kind: 'folder', name: '  Plans  ', uid: 'u1', userName: 'U Un', share: 'chantier', shareEdit: true });
  assert.deepEqual(root, {
    kind: 'folder', name: 'Plans', parentId: '', ancestorIds: [], ownerId: 'u1', ownerName: 'U Un', archived: false,
    shareMode: 'chantier', sharedWithUids: [], shareEdit: true, shareSource: 'n1',
  });
  assert.equal(newItemData({ id: 'n2', kind: 'folder', name: 'X', uid: 'u1', share: 'inherit' }).shareMode, 'private', 'racine sans parent : privé');
  assert.equal(newItemData({ id: 'n3', kind: 'folder', name: 'X', uid: 'u1', share: 'private', shareEdit: true }).shareEdit, false);
  assert.deepEqual(creationShare('selected', null), { mode: 'private', followUp: 'selected' });
  const parent = folder('p', { ancestorIds: ['top'], parentId: 'top', shareMode: 'selected', sharedWithUids: ['u1'], shareEdit: true, shareSource: 'top' });
  const child = newItemData({ id: 'f1', kind: 'file', name: 'Plan R+1.pdf', parent, uid: 'u1', projectCode: 'CHT-1', file: { name: 'Plan R+1.pdf', size: 42, type: 'application/pdf' } });
  assert.equal(child.parentId, 'p');
  assert.deepEqual(child.ancestorIds, ['top', 'p']);
  assert.equal(child.shareMode, 'selected');
  assert.deepEqual(child.sharedWithUids, ['u1']);
  assert.equal(child.shareSource, 'top');
  assert.equal(child.storagePath, 'chantierDocs/CHT-1/f1/Plan_R_1.pdf');
  assert.equal(child.uploadState, 'pending');
  const own = newItemData({ id: 'f2', kind: 'folder', name: 'Moi', parent, uid: 'u1', share: 'private' });
  assert.equal(own.shareMode, 'private');
  assert.equal(own.shareSource, 'f2');
  assert.equal(canCreateIn(parent, { uid: 'u1' }), true);
  assert.equal(canCreateIn(parent, { uid: 'u2' }), false);
  assert.equal(canCreateIn({ ...parent, archived: true }, { uid: 'own' }), false);
  assert.equal(canCreateIn(file('x'), { uid: 'own' }), false);
});

test('envoi : taille, nom, types interdits et repli binaire', () => {
  assert.equal(validateUpload({ name: 'a.pdf', size: 1, type: 'application/pdf' }), null);
  assert.equal(validateUpload({ name: 'a.pdf', size: MAX_FILE_BYTES + 1, type: 'application/pdf' }), 'tooLarge');
  assert.equal(validateUpload({ name: 'a.pdf', size: 0, type: 'application/pdf' }), 'emptyFile');
  assert.equal(validateUpload({ name: 'x.svg', size: 5, type: 'image/svg+xml' }), 'blockedType');
  assert.equal(validateUpload({ name: 'x.html', size: 5, type: 'text/html' }), 'blockedType');
  assert.equal(uploadContentType({ type: 'application/acad' }), 'application/octet-stream');
  assert.equal(uploadContentType({ type: '' }), 'application/octet-stream');
  assert.equal(ALLOWED_CONTENT_TYPE.test('text/html'), false);
  assert.equal(validName('a/b'), false);
  assert.equal(validName('x'.repeat(121)), false);
  assert.equal(storagePathFor('C', 'i', 'Été é/../x.pdf'), 'chantierDocs/C/i/Ete_e_._x.pdf');
});

test('tri : dossiers d\'abord, puis nom, date, type ou taille', () => {
  const items = [
    file('b.pdf', { size: 5, updatedAt: { seconds: 3 } }),
    file('a10.xlsx', { size: 50, updatedAt: { seconds: 1 } }),
    folder('Z'),
    file('a2.docx', { size: 20, updatedAt: { seconds: 2 } }),
  ];
  assert.deepEqual(sortItems(items, 'name').map(item => item.id), ['Z', 'a2.docx', 'a10.xlsx', 'b.pdf']);
  assert.deepEqual(sortItems(items, 'size', 'desc').map(item => item.id), ['Z', 'a10.xlsx', 'a2.docx', 'b.pdf']);
  assert.deepEqual(sortItems(items, 'date').map(item => item.id), ['Z', 'a10.xlsx', 'a2.docx', 'b.pdf']);
  assert.deepEqual(sortItems(items, 'type').map(item => item.id), ['Z', 'a2.docx', 'b.pdf', 'a10.xlsx']);
});

test('arborescence : dossier courant, archives masquées, parent illisible, recherche, fil d\'Ariane', () => {
  const items = [
    folder('top'),
    folder('sub', { parentId: 'top', ancestorIds: ['top'] }),
    file('in-sub.pdf', { parentId: 'sub', ancestorIds: ['top', 'sub'] }),
    folder('old', { archived: true }),
    file('in-old.pdf', { parentId: 'old', ancestorIds: ['old'], archived: true, archivedWith: 'old' }),
    file('shared.pdf', { parentId: 'hidden', ancestorIds: ['hidden'] }),
  ];
  assert.deepEqual(visibleItems(items).map(item => item.id), ['top', 'shared.pdf']);
  assert.deepEqual(visibleItems(items, { showArchived: true }).map(item => item.id), ['old', 'top', 'shared.pdf']);
  assert.deepEqual(visibleItems(items, { folderId: 'sub' }).map(item => item.id), ['in-sub.pdf']);
  assert.deepEqual(visibleItems(items, { search: 'IN-' }).map(item => item.id), ['in-sub.pdf'], 'archivé exclu de la recherche');
  assert.deepEqual(breadcrumb('sub', items).map(item => item.id), ['top', 'sub']);
  assert.equal(isDetached(items[5], new Map(items.map(item => [item.id, item]))), true);
});

test('partage affiché, aperçu, tailles, requêtes et fusion', () => {
  assert.deepEqual(shareState(folder('a', { shareEdit: true })), { scope: 'chantier', permission: 'edit', uids: [], inherited: false });
  assert.deepEqual(
    shareState(file('f', { parentId: 'a', shareSource: 'a', shareMode: 'selected', sharedWithUids: ['w1'] })),
    { scope: 'selected', permission: 'read', uids: ['w1'], inherited: true },
  );
  assert.deepEqual(shareState(folder('p', { shareMode: 'private', shareEdit: true })).permission, 'read');
  assert.equal(previewKind(file('p')), 'pdf');
  assert.equal(previewKind(file('i', { contentType: 'image/png' })), 'image');
  assert.equal(previewKind(file('h', { contentType: 'image/heic' })), null);
  assert.equal(previewKind(folder('d')), null);
  assert.equal(formatBytes(512), '512 o');
  assert.equal(formatBytes(1536), '1,5 Ko');
  assert.deepEqual(documentQuerySpecs({ uid: 'w', isManager: true }), [[]]);
  assert.deepEqual(documentQuerySpecs({ uid: 'w' }), [
    [['ownerId', '==', 'w']],
    [['shareMode', '==', 'chantier'], ['archived', '==', false]],
    [['shareMode', '==', 'selected'], ['sharedWithUids', 'array-contains', 'w'], ['archived', '==', false]],
  ]);
  assert.deepEqual(mergeSnapshots([[{ id: 'a', v: 1 }], [{ id: 'a', v: 2 }, { id: 'b' }]]), [{ id: 'a', v: 2 }, { id: 'b' }]);
});
