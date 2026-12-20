// Onglet Documents : logique pure (arborescence, tri, recherche, droits, validation des envois).
//
// Données : chantiers/{code}/documents/{id}, un document par dossier ou fichier.
//   kind 'folder' | 'file', name, parentId ('' = racine), ancestorIds (du plus haut au parent),
//   ownerId, ownerName, createdAt, updatedAt,
//   archivage (Cloud Function setDocumentArchived) : archived, archivedAt, archivedBy, archivedWith (dossier
//     archivé qui a entraîné l'élément ; '' si archivé pour lui-même),
//   partage : shareMode 'chantier' | 'selected' | 'private', sharedWithUids (membres choisis), shareEdit
//     (ajout / édition accordé aux personnes partagées), shareSource (id de l'élément qui a fixé le partage),
//   fichier : size, contentType, storagePath, uploadState 'pending' | 'ready'.
// Lecture : adhésion approuvée ET (administrateur, propriétaire, ou élément non archivé partagé avec la personne).
// Les règles Firestore / Storage appliquent les mêmes droits ; ce module ne sert qu'à l'affichage.

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_NAME_LENGTH = 120;
export const MAX_DEPTH = 10;
export const MAX_SHARE_MEMBERS = 100;
export const STORAGE_ROOT = 'chantierDocs';
// Même liste que storage.rules et firestore.rules (pas de HTML, SVG ni script : rien d'exécutable).
export const ALLOWED_CONTENT_TYPE = /^(application\/pdf|image\/(jpeg|png|webp|gif|heic|heif)|text\/(plain|csv)|application\/(msword|vnd\.ms-excel|vnd\.ms-powerpoint|vnd\.openxmlformats-officedocument\.[a-z.]+|vnd\.oasis\.opendocument\.[a-z.]+|zip|octet-stream))$/;
export const SORT_KEYS = Object.freeze(['name', 'date', 'type', 'size']);

const clean = value => String(value ?? '').trim();

export function toMillis(value) {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export function validName(name) {
  const value = clean(name);
  return value.length > 0 && value.length <= MAX_NAME_LENGTH && !/[/\\]/.test(value);
}

// Type envoyé à Storage : type du navigateur s'il est autorisé, sinon binaire générique (téléchargement simple).
export function uploadContentType(file) {
  const type = clean(file?.type).toLowerCase();
  return ALLOWED_CONTENT_TYPE.test(type) ? type : 'application/octet-stream';
}

// Clé d'erreur i18n (documents.errors.*) ou null.
export function validateUpload(file) {
  if (!file || !validName(file.name)) return 'invalidName';
  if (!(file.size > 0)) return 'emptyFile';
  if (file.size > MAX_FILE_BYTES) return 'tooLarge';
  const type = clean(file.type).toLowerCase();
  if (type && !ALLOWED_CONTENT_TYPE.test(type) && /^(text\/html|image\/svg|application\/(x-)?javascript|text\/javascript)/.test(type)) return 'blockedType';
  return null;
}

export function storageFileName(name) {
  const base = clean(name).normalize('NFD').replace(/[̀-ͯ]/g, '');
  const safe = base.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/\.{2,}/g, '.').replace(/^[_.]+|_+$/g, '').slice(0, 80);
  return safe || 'fichier';
}

export function storagePathFor(projectCode, itemId, name) {
  return `${STORAGE_ROOT}/${projectCode}/${itemId}/${storageFileName(name)}`;
}

// ---------- Droits (copie des règles) ----------

export const SHARE_MODES = Object.freeze(['chantier', 'selected', 'private']);

export function isDocumentManager(membership = {}) {
  return membership?.chantierRole === 'admin' || membership?.terrainRole === 'direction_chantier';
}

const isOwner = (item, uid) => Boolean(uid && item?.ownerId === uid);

// Partagé avec la personne (hors propriétaire / administrateur) : jamais pour un élément archivé.
export function sharedWith(item, uid) {
  if (!item || item.archived) return false;
  return item.shareMode === 'chantier' || (item.shareMode === 'selected' && Boolean(uid) && (item.sharedWithUids || []).includes(uid));
}

export function canRead(item, { uid, isManager } = {}) {
  return Boolean(item && (isManager || isOwner(item, uid) || sharedWith(item, uid)));
}

export function canEdit(item, { uid, isManager } = {}) {
  return Boolean(item && (isManager || isOwner(item, uid) || (item.shareEdit === true && sharedWith(item, uid))));
}

// Partager, archiver, restaurer, supprimer : propriétaire ou administrateur du chantier.
export function canShare(item, { uid, isManager } = {}) {
  return Boolean(item && (isManager || isOwner(item, uid)));
}

export const canArchive = canShare;

// Suppression définitive : élément déjà archivé.
export function canDelete(item, context) {
  return Boolean(item?.archived && canShare(item, context));
}

// Partage tel qu'affiché dans la modale.
export function shareState(item = {}) {
  const scope = SHARE_MODES.includes(item.shareMode) ? item.shareMode : 'private';
  return {
    scope,
    permission: scope !== 'private' && item.shareEdit === true ? 'edit' : 'read',
    uids: scope === 'selected' ? [...(item.sharedWithUids || [])] : [],
    inherited: Boolean(item.parentId) && item.shareSource !== item.id,
  };
}

// Résumé en une ligne des droits actifs (hérités du dossier parent ou choisis).
export function accessSummary(t, share, parent = null) {
  const inherited = share.scope === 'inherit' && parent;
  const scope = inherited ? (parent.shareMode || 'private') : share.scope;
  const permission = inherited ? (parent.shareEdit ? 'edit' : 'read') : share.permission;
  const count = inherited ? (parent.sharedWithUids || []).length : share.uids.length;
  const right = t(permission === 'edit' ? 'documents.share.edit' : 'documents.share.read');
  let summary;
  if (scope === 'chantier') summary = t('documents.folderSheet.summary.chantier', { right });
  else if (scope === 'selected') summary = count ? t('documents.folderSheet.summary.selected', { count, right }) : t('documents.folderSheet.summary.selectedEmpty');
  else summary = t('documents.folderSheet.summary.private');
  return inherited ? t('documents.folderSheet.summary.inherited', { folder: parent.name, summary }) : summary;
}

// ---------- Création ----------

// Partage choisi à la création : 'inherit' (dossier parent), 'chantier', 'selected' ou 'private'.
// Une sélection de membres est posée ensuite par le serveur (vérification des adhésions) : l'élément
// est d'abord créé en privé.
export function creationShare(choice, parent) {
  if (choice === 'inherit' && parent) return { mode: 'inherit', followUp: null };
  if (choice === 'chantier') return { mode: 'chantier', followUp: null };
  if (choice === 'selected') return { mode: 'private', followUp: 'selected' };
  return { mode: 'private', followUp: null };
}

export function newItemData({ id, kind, name, parent = null, uid, userName = '', file = null, projectCode, share = 'inherit', shareEdit = false }) {
  const { mode } = creationShare(share, parent);
  const shareFields = mode === 'inherit'
    ? {
      shareMode: parent.shareMode,
      sharedWithUids: [...(parent.sharedWithUids || [])],
      shareEdit: parent.shareEdit === true,
      shareSource: parent.shareSource,
    }
    : { shareMode: mode, sharedWithUids: [], shareEdit: mode === 'chantier' && shareEdit === true, shareSource: id };
  return {
    kind,
    name: clean(name),
    parentId: parent ? parent.id : '',
    ancestorIds: parent ? [...(parent.ancestorIds || []), parent.id] : [],
    ownerId: uid,
    ownerName: clean(userName).slice(0, MAX_NAME_LENGTH),
    archived: false,
    ...shareFields,
    ...(kind === 'file' ? {
      size: file.size,
      contentType: uploadContentType(file),
      storagePath: storagePathFor(projectCode, id, file.name),
      uploadState: 'pending',
    } : {}),
  };
}

export function canCreateIn(parent, context) {
  if (!parent) return true;
  return parent.kind === 'folder' && !parent.archived && (parent.ancestorIds || []).length < MAX_DEPTH - 1 && canEdit(parent, context);
}

// ---------- Arborescence, tri, recherche ----------

export function indexItems(items = []) {
  return new Map(items.map(item => [item.id, item]));
}

// Masqué si l'élément ou un ancêtre visible est archivé (sauf affichage des archives).
export function isHidden(item, byId, { showArchived = false } = {}) {
  if (showArchived) return false;
  let current = item;
  const seen = new Set();
  while (current && !seen.has(current.id)) {
    if (current.archived) return true;
    seen.add(current.id);
    current = current.parentId ? byId.get(current.parentId) : null;
  }
  return false;
}

// Parent illisible (partage plus restreint) : l'élément remonte à la racine, marqué « partagé avec moi ».
export function effectiveParentId(item, byId) {
  return item.parentId && byId.has(item.parentId) ? item.parentId : '';
}

export function isDetached(item, byId) {
  return Boolean(item.parentId) && !byId.has(item.parentId);
}

export function extensionOf(item) {
  if (item.kind === 'folder') return '';
  const match = /\.([A-Za-z0-9]{1,8})$/.exec(item.name || '');
  return match ? match[1].toLowerCase() : '';
}

function compareBy(key) {
  switch (key) {
    case 'date': return (a, b) => toMillis(a.updatedAt || a.createdAt) - toMillis(b.updatedAt || b.createdAt);
    case 'size': return (a, b) => (a.size || 0) - (b.size || 0);
    case 'type': return (a, b) => extensionOf(a).localeCompare(extensionOf(b));
    default: return () => 0;
  }
}

const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr', { numeric: true, sensitivity: 'base' });

// Dossiers d'abord, puis tri demandé (nom en départage).
export function sortItems(items, key = 'name', direction = 'asc') {
  const sign = direction === 'desc' ? -1 : 1;
  const primary = compareBy(SORT_KEYS.includes(key) ? key : 'name');
  return [...items].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    const result = primary(a, b) || byName(a, b);
    return result * sign;
  });
}

export function normalizeSearch(value) {
  return clean(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Contenu affiché : enfants du dossier courant, ou résultats de recherche dans tout ce qui est visible.
export function visibleItems(items, { folderId = '', search = '', sortKey = 'name', direction = 'asc', showArchived = false } = {}) {
  const byId = indexItems(items);
  const needle = normalizeSearch(search);
  const shown = items.filter(item => !isHidden(item, byId, { showArchived }));
  const selected = needle
    ? shown.filter(item => normalizeSearch(item.name).includes(needle))
    : shown.filter(item => effectiveParentId(item, byId) === folderId);
  return sortItems(selected, sortKey, direction);
}

export function breadcrumb(folderId, items) {
  const byId = indexItems(items);
  const trail = [];
  const seen = new Set();
  let current = folderId ? byId.get(folderId) : null;
  while (current && !seen.has(current.id)) {
    trail.unshift(current);
    seen.add(current.id);
    current = current.parentId ? byId.get(current.parentId) : null;
  }
  return trail;
}

export function previewKind(item) {
  if (!item || item.kind !== 'file') return null;
  if (item.contentType === 'application/pdf') return 'pdf';
  if (/^image\/(jpeg|png|webp|gif)$/.test(item.contentType || '')) return 'image';
  return null;
}

export function formatBytes(bytes, locale = 'fr') {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} o`;
  const units = ['Ko', 'Mo', 'Go'];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
  return `${size.toLocaleString(locale, { maximumFractionDigits: size < 10 ? 1 : 0 })} ${units[unit]}`;
}

// Requêtes de lecture : exactement les branches des règles (administrateur : tout ; sinon mes éléments,
// archivés compris, puis ce qui est partagé avec moi et non archivé).
export function documentQuerySpecs({ uid, isManager }) {
  if (isManager) return [[]];
  return [
    [['ownerId', '==', uid]],
    [['shareMode', '==', 'chantier'], ['archived', '==', false]],
    [['shareMode', '==', 'selected'], ['sharedWithUids', 'array-contains', uid], ['archived', '==', false]],
  ];
}

export function mergeSnapshots(lists = []) {
  const merged = new Map();
  lists.flat().forEach(item => merged.set(item.id, item));
  return [...merged.values()];
}
