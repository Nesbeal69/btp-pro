import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive, ArchiveRestore, ArrowDownAZ, ArrowUpAZ, ChevronRight, Download, Eye, File, FileImage, FileText,
  Folder, FolderOpen, FolderPlus, Loader2, Lock, Pencil, Search, Share2, Trash2, Upload, Users,
} from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import ConfirmSheet from '../ConfirmSheet';
import {
  MAX_SHARE_MEMBERS, SORT_KEYS, breadcrumb, canCreateIn, canDelete, canEdit, canShare, formatBytes, indexItems,
  isDetached, previewKind, shareState, toMillis, validName, validateUpload, visibleItems,
} from './documentsModel';

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100';
const ghostButton = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50';
const primaryButton = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50';
const iconButton = 'inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800';

function ItemIcon({ item }) {
  if (item.kind === 'folder') return <Folder className="h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />;
  const preview = previewKind(item);
  if (preview === 'image') return <FileImage className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />;
  if (preview === 'pdf') return <FileText className="h-5 w-5 shrink-0 text-red-500" aria-hidden="true" />;
  return <File className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />;
}

export function ShareBadge({ t, item }) {
  const state = shareState(item);
  const label = state.scope === 'all'
    ? t('documents.share.badgeAll')
    : t('documents.share.badgeMembers', { count: state.uids.length });
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600" data-share-badge={state.scope}>
      {state.scope === 'all' ? <Users className="h-3 w-3" aria-hidden="true" /> : <Lock className="h-3 w-3" aria-hidden="true" />}
      {label}
      {' · '}
      {t(state.permission === 'edit' ? 'documents.share.edit' : 'documents.share.read')}
    </span>
  );
}

export function DocumentRow({ t, locale, item, context, detached, onOpen, onAction }) {
  const editable = canEdit(item, context) && !context.readOnly;
  const shareable = canShare(item, context) && !context.readOnly && !item.archived;
  const pending = item.kind === 'file' && item.uploadState !== 'ready';
  const date = toMillis(item.updatedAt || item.createdAt);
  return (
    <li className={`flex items-center gap-3 px-3 py-2.5 ${item.archived ? 'bg-slate-50 opacity-70' : ''}`} data-document-row={item.id}>
      <button type="button" disabled={pending} onClick={() => onOpen(item)} className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default">
        <ItemIcon item={item} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-800">{item.name}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            {item.kind === 'file' && <span>{formatBytes(item.size, locale)}</span>}
            {date > 0 && <span>{new Date(date).toLocaleDateString(locale)}</span>}
            {item.ownerName && <span>{item.ownerName}</span>}
            {pending && <span className="font-semibold text-amber-600">{t('documents.uploadPending')}</span>}
            {detached && <span className="font-semibold text-indigo-600">{t('documents.sharedWithMe')}</span>}
            {item.archived && <span className="font-semibold text-slate-600">{t('documents.archivedBadge')}</span>}
            <ShareBadge t={t} item={item} />
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        {shareable && (
          <button type="button" className={iconButton} title={t('documents.actions.share')} aria-label={t('documents.actions.share')} onClick={() => onAction('share', item)}>
            <Share2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {editable && !item.archived && (
          <button type="button" className={iconButton} title={t('documents.actions.rename')} aria-label={t('documents.actions.rename')} onClick={() => onAction('rename', item)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {editable && (
          <button
            type="button"
            className={iconButton}
            title={t(item.archived ? 'documents.actions.restore' : 'documents.actions.archive')}
            aria-label={t(item.archived ? 'documents.actions.restore' : 'documents.actions.archive')}
            onClick={() => onAction(item.archived ? 'restore' : 'archive', item)}
          >
            {item.archived ? <ArchiveRestore className="h-4 w-4" aria-hidden="true" /> : <Archive className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
        {canDelete(item, context) && !context.readOnly && (
          <button type="button" className={`${iconButton} hover:text-red-600`} title={t('documents.actions.delete')} aria-label={t('documents.actions.delete')} onClick={() => onAction('delete', item)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}

// Vue sans accès réseau (testée en rendu serveur) : barre d'outils, fil d'Ariane, liste.
export function DocumentsView({
  t, locale, items, loading = false, error = '', context, folderId, onFolder, search, onSearch, sortKey, onSortKey,
  direction, onDirection, showArchived, onShowArchived, onOpen, onAction, onNewFolder, onPickFiles, onDropFiles, uploads = [],
}) {
  const byId = useMemo(() => indexItems(items), [items]);
  const current = folderId ? byId.get(folderId) : null;
  const trail = useMemo(() => breadcrumb(folderId, items), [folderId, items]);
  const shown = useMemo(
    () => visibleItems(items, { folderId, search, sortKey, direction, showArchived }),
    [items, folderId, search, sortKey, direction, showArchived],
  );
  const canAdd = !context.readOnly && canCreateIn(current, context) && !search;
  const [dragging, setDragging] = useState(false);

  return (
    <section className="space-y-4" data-documents-tab>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-slate-900">{t('documents.title')}</h2>
          <p className="text-sm text-slate-500">{t('documents.description')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ghostButton} disabled={!canAdd} onClick={onNewFolder} data-new-folder>
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            {t('documents.newFolder')}
          </button>
          <button type="button" className={primaryButton} disabled={!canAdd} onClick={onPickFiles} data-upload>
            <Upload className="h-4 w-4" aria-hidden="true" />
            {t('documents.upload')}
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[12rem] flex-1">
          <span className="sr-only">{t('documents.search')}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" value={search} onChange={event => onSearch(event.target.value)} placeholder={t('documents.search')} className={`${inputClass} pl-9`} />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <span>{t('documents.sortBy')}</span>
          <select value={sortKey} onChange={event => onSortKey(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm">
            {SORT_KEYS.map(key => <option key={key} value={key}>{t(`documents.sort.${key}`)}</option>)}
          </select>
        </label>
        <button
          type="button"
          className={iconButton}
          onClick={() => onDirection(direction === 'asc' ? 'desc' : 'asc')}
          title={t(direction === 'asc' ? 'documents.sortAsc' : 'documents.sortDesc')}
          aria-label={t(direction === 'asc' ? 'documents.sortAsc' : 'documents.sortDesc')}
        >
          {direction === 'asc' ? <ArrowDownAZ className="h-4 w-4" aria-hidden="true" /> : <ArrowUpAZ className="h-4 w-4" aria-hidden="true" />}
        </button>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showArchived} onChange={event => onShowArchived(event.target.checked)} />
          {t('documents.showArchived')}
        </label>
      </div>

      <nav aria-label={t('documents.breadcrumb')} className="flex flex-wrap items-center gap-1 text-sm">
        <button type="button" onClick={() => onFolder('')} className={`rounded-lg px-2 py-1 font-semibold ${folderId ? 'text-indigo-700 hover:bg-indigo-50' : 'text-slate-900'}`}>
          {t('documents.root')}
        </button>
        {trail.map(folder => (
          <span key={folder.id} className="flex items-center gap-1">
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <button type="button" onClick={() => onFolder(folder.id)} className={`rounded-lg px-2 py-1 font-semibold ${folder.id === folderId ? 'text-slate-900' : 'text-indigo-700 hover:bg-indigo-50'}`}>
              {folder.name}
            </button>
          </span>
        ))}
      </nav>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
      {context.readOnly && <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600">{t('documents.readOnly')}</p>}

      {uploads.length > 0 && (
        <ul className="space-y-1" aria-live="polite">
          {uploads.map(upload => (
            <li key={upload.key} className="flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
              {upload.error ? <span className="font-semibold text-red-700">{upload.name} — {upload.error}</span> : (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span className="truncate">{upload.name}</span>
                  <span className="ml-auto tabular-nums">{Math.round((upload.progress || 0) * 100)} %</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <div
        className={`rounded-2xl border bg-white transition-colors ${dragging ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'}`}
        onDragOver={event => { if (!canAdd) return; event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => {
          setDragging(false);
          if (!canAdd) return;
          event.preventDefault();
          onDropFiles([...(event.dataTransfer?.files || [])]);
        }}
        data-drop-zone
      >
        {loading ? (
          <p className="flex items-center gap-2 px-4 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('documents.loading')}</p>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-slate-500">
            <FolderOpen className="h-8 w-8 text-slate-300" aria-hidden="true" />
            <p>{search ? t('documents.noResults') : t('documents.empty')}</p>
            {canAdd && <p className="text-xs">{t('documents.dropHint')}</p>}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map(item => (
              <DocumentRow
                key={item.id}
                t={t}
                locale={locale}
                item={item}
                context={context}
                detached={isDetached(item, byId)}
                onOpen={onOpen}
                onAction={onAction}
              />
            ))}
          </ul>
        )}
      </div>
      {canAdd && shown.length > 0 && <p className="text-xs text-slate-500">{t('documents.dropHint')}</p>}
    </section>
  );
}

export function NameSheet({ t, title, initial = '', busy, onSubmit, onClose }) {
  const [name, setName] = useState(initial);
  const valid = validName(name);
  return (
    <Sheet
      placement="center"
      title={title}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex justify-end gap-2">
          <button type="button" className={ghostButton} onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
          <button type="button" className={primaryButton} disabled={!valid || busy} onClick={() => onSubmit(name.trim())}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t('documents.save')}
          </button>
        </div>
      )}
    >
      <label className="block space-y-1 text-sm font-semibold text-slate-700">
        <span>{t('documents.name')}</span>
        <input
          autoFocus
          value={name}
          maxLength={120}
          onChange={event => setName(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && valid && !busy) onSubmit(name.trim()); }}
          className={inputClass}
        />
      </label>
      {!valid && name && <p className="text-xs text-red-600">{t('documents.errors.invalidName')}</p>}
    </Sheet>
  );
}

// Partage d'un dossier (hérité par son contenu) ou d'un document précis.
export function ShareSheet({ t, item, members = [], busy, onSubmit, onClose }) {
  const initial = shareState(item);
  const [scope, setScope] = useState(initial.inherited ? 'inherit' : initial.scope);
  const [permission, setPermission] = useState(initial.permission);
  const [uids, setUids] = useState(initial.uids);
  const choices = members.filter(member => member.uid && member.uid !== item.ownerUid);
  const toggle = uid => setUids(current => (current.includes(uid) ? current.filter(entry => entry !== uid) : [...current, uid]));
  const valid = scope !== 'members' || (uids.length > 0 && uids.length <= MAX_SHARE_MEMBERS);
  const radio = (name, value, current, set, label, hint) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2 ${current === value ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'}`}>
      <input type="radio" name={name} value={value} checked={current === value} onChange={() => set(value)} className="mt-1" />
      <span>
        <span className="block text-sm font-semibold text-slate-800">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  );
  return (
    <Sheet
      title={t('documents.share.title', { name: item.name })}
      subtitle={t(item.kind === 'folder' ? 'documents.share.folderHint' : 'documents.share.fileHint')}
      icon={Share2}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex justify-end gap-2">
          <button type="button" className={ghostButton} onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
          <button type="button" className={primaryButton} disabled={!valid || busy} onClick={() => onSubmit({ scope, permission, uids: scope === 'members' ? uids : [] })} data-share-submit>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t('documents.share.apply')}
          </button>
        </div>
      )}
    >
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-bold text-slate-800">{t('documents.share.who')}</legend>
        {item.parentId && radio('scope', 'inherit', scope, setScope, t('documents.share.inherit'), t('documents.share.inheritHint'))}
        {radio('scope', 'all', scope, setScope, t('documents.share.all'), t('documents.share.allHint'))}
        {radio('scope', 'members', scope, setScope, t('documents.share.members'), t('documents.share.membersHint'))}
      </fieldset>
      {scope === 'members' && (
        <fieldset className="space-y-1" data-share-members>
          <legend className="mb-1 text-sm font-bold text-slate-800">{t('documents.share.pick', { count: uids.length })}</legend>
          {choices.length === 0 && <p className="text-sm text-slate-500">{t('documents.share.noMembers')}</p>}
          <ul className="max-h-56 space-y-1 overflow-y-auto">
            {choices.map(member => (
              <li key={member.uid}>
                <label className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                  <input type="checkbox" checked={uids.includes(member.uid)} onChange={() => toggle(member.uid)} />
                  <span className="font-medium text-slate-800">{member.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {scope !== 'inherit' && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-bold text-slate-800">{t('documents.share.right')}</legend>
          {radio('permission', 'read', permission, setPermission, t('documents.share.read'), t('documents.share.readHint'))}
          {radio('permission', 'edit', permission, setPermission, t('documents.share.edit'), t('documents.share.editHint'))}
        </fieldset>
      )}
      <p className="text-xs text-slate-500">{t('documents.share.ownerNote')}</p>
    </Sheet>
  );
}

export function PreviewSheet({ t, item, url, loading, error, onDownload, onClose }) {
  const kind = previewKind(item);
  return (
    <Sheet
      placement="wide"
      title={item.name}
      icon={Eye}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={(
        <div className="flex justify-end">
          <button type="button" className={primaryButton} onClick={onDownload} disabled={loading || !url}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('documents.download')}
          </button>
        </div>
      )}
    >
      {loading && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('documents.loading')}</p>}
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      {url && kind === 'image' && <img src={url} alt={item.name} className="mx-auto max-h-[60vh] rounded-xl object-contain" />}
      {url && kind === 'pdf' && <iframe src={url} title={item.name} className="h-[60vh] w-full rounded-xl border border-slate-200" />}
      {url && !kind && <p className="text-sm text-slate-600">{t('documents.noPreview')}</p>}
    </Sheet>
  );
}

const errorKey = error => {
  const reason = error?.details?.reason || '';
  if (reason) return `documents.errors.${reason}`;
  if (String(error?.code || '').includes('permission-denied') || String(error?.code || '').includes('unauthorized')) return 'documents.errors.denied';
  return 'documents.errors.generic';
};

// Conteneur : abonnement, envois, partage. `api` est injecté (documentsApi.js) pour garder la vue testable.
export default function DocumentsTab({
  t, locale = 'fr', db, api, projectCode, uid, userName = '', isManager = false, readOnly = false, members = [],
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [folderId, setFolderId] = useState('');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('name');
  const [direction, setDirection] = useState('asc');
  const [showArchived, setShowArchived] = useState(false);
  const [uploads, setUploads] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const fileInput = useRef(null);
  const context = useMemo(() => ({ uid, isManager, readOnly }), [uid, isManager, readOnly]);
  const translate = useCallback(key => t(key) === key ? t('documents.errors.generic') : t(key), [t]);

  // Remonté à chaque chantier (key) ; perte d'accès (révocation) : erreur, liste vidée, onglet masqué par App.
  useEffect(() => {
    if (!db || !projectCode || !uid) return undefined;
    return api.subscribeDocuments(db, { projectCode, uid, isManager }, next => {
      setItems(next);
      setLoading(false);
    }, () => {
      setItems([]);
      setLoading(false);
      setError(t('documents.errors.loadFailed'));
    });
  }, [db, api, projectCode, uid, isManager, t]);

  const byId = useMemo(() => indexItems(items), [items]);
  // Dossier devenu invisible (partage retiré, suppression) : retour à la racine.
  const activeFolderId = folderId && (loading || byId.has(folderId)) ? folderId : '';
  const currentFolder = activeFolderId ? byId.get(activeFolderId) || null : null;

  useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url); }, [preview?.url]);

  const run = async action => {
    setBusy(true);
    setError('');
    try {
      await action();
      setSheet(null);
    } catch (caught) {
      setError(translate(errorKey(caught)));
    } finally {
      setBusy(false);
    }
  };

  const uploadFiles = files => {
    const parent = currentFolder;
    files.forEach(file => {
      const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`;
      const invalid = validateUpload(file);
      if (invalid) {
        setUploads(current => [...current, { key, name: file.name, error: t(`documents.errors.${invalid}`) }]);
        setTimeout(() => setUploads(current => current.filter(entry => entry.key !== key)), 6000);
        return;
      }
      setUploads(current => [...current, { key, name: file.name, progress: 0 }]);
      api.uploadDocument(db, {
        projectCode, file, parent, uid, userName,
        onProgress: progress => setUploads(current => current.map(entry => (entry.key === key ? { ...entry, progress } : entry))),
      })
        .then(() => setUploads(current => current.filter(entry => entry.key !== key)))
        .catch(caught => {
          setUploads(current => current.map(entry => (entry.key === key ? { ...entry, error: translate(errorKey(caught)) } : entry)));
          setTimeout(() => setUploads(current => current.filter(entry => entry.key !== key)), 8000);
        });
    });
  };

  const openItem = async item => {
    if (item.kind === 'folder') {
      setSearch('');
      setFolderId(item.id);
      return;
    }
    setPreview({ item, url: '', loading: true, error: '' });
    try {
      const blob = await api.readDocumentBlob(item);
      setPreview(current => (current?.item.id === item.id ? { ...current, url: URL.createObjectURL(blob), loading: false } : current));
    } catch (caught) {
      setPreview(current => (current?.item.id === item.id ? { ...current, loading: false, error: translate(errorKey(caught)) } : current));
    }
  };

  const download = () => {
    if (!preview?.url) return;
    const link = document.createElement('a');
    link.href = preview.url;
    link.download = preview.item.name;
    link.click();
  };

  const onAction = (action, item) => {
    if (action === 'archive' || action === 'restore') {
      run(() => api.updateItem(db, { projectCode, id: item.id, uid, changes: { archived: action === 'archive' } }));
      return;
    }
    setSheet({ type: action, item });
  };

  return (
    <>
      <DocumentsView
        t={t}
        locale={locale}
        items={items}
        loading={loading}
        error={error}
        context={context}
        folderId={activeFolderId}
        onFolder={setFolderId}
        search={search}
        onSearch={setSearch}
        sortKey={sortKey}
        onSortKey={setSortKey}
        direction={direction}
        onDirection={setDirection}
        showArchived={showArchived}
        onShowArchived={setShowArchived}
        onOpen={openItem}
        onAction={onAction}
        onNewFolder={() => setSheet({ type: 'folder' })}
        onPickFiles={() => fileInput.current?.click()}
        onDropFiles={uploadFiles}
        uploads={uploads}
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        className="hidden"
        onChange={event => {
          uploadFiles([...(event.target.files || [])]);
          event.target.value = '';
        }}
      />
      {sheet?.type === 'folder' && (
        <NameSheet
          t={t}
          title={t('documents.newFolder')}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={name => run(() => api.createFolder(db, { projectCode, name, parent: currentFolder, uid, userName }))}
        />
      )}
      {sheet?.type === 'rename' && (
        <NameSheet
          t={t}
          title={t('documents.actions.rename')}
          initial={sheet.item.name}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={name => run(() => api.updateItem(db, { projectCode, id: sheet.item.id, uid, changes: { name } }))}
        />
      )}
      {sheet?.type === 'share' && (
        <ShareSheet
          t={t}
          item={sheet.item}
          members={members}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={share => run(() => api.shareDocument({ projectCode, itemId: sheet.item.id, ...share }))}
        />
      )}
      {sheet?.type === 'delete' && (
        <ConfirmSheet
          t={t}
          danger
          busy={busy}
          title={t('documents.deleteTitle', { name: sheet.item.name })}
          body={t(sheet.item.kind === 'folder' ? 'documents.deleteFolderBody' : 'documents.deleteFileBody')}
          confirmLabel={t('documents.actions.delete')}
          onCancel={() => setSheet(null)}
          onConfirm={() => run(() => api.deleteDocument({ projectCode, itemId: sheet.item.id }))}
        />
      )}
      {preview && (
        <PreviewSheet
          t={t}
          item={preview.item}
          url={preview.url}
          loading={preview.loading}
          error={preview.error}
          onDownload={download}
          onClose={() => setPreview(null)}
        />
      )}
    </>
  );
}
