import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArrowLeft, CheckCircle2, CircleAlert, ChevronRight, ClipboardSignature, Columns3, Copy, Eye, FileText, Folder, Loader2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { deletionDate, deletionDay } from '../../utils/archiveExpiry';
import ConfirmSheet from '../ConfirmSheet';
import EmptyState from '../ui/EmptyState';
import { CANCEL_BUTTON, FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import PageHeader from '../ui/PageHeader';
import SearchField from '../ui/SearchField';
import Segmented from '../ui/Segmented';
import { Sheet } from '../ui/Sheet';
import StatStrip from '../ui/StatStrip';
import QuitusField from './QuitusField';
import QuitusFill, { errorKey } from './QuitusFill';
import QuitusFormEditor, { FormPreview } from './QuitusFormEditor';
import { ColumnSheet, QuitusTable } from './QuitusTable';
import {
  activeForms, allFields, applySaved, createForm, createQuitus, documentName, duplicateForm, filterQuitus, folderColumns, folderNameTaken,
  formFromOwnTemplate, formFromTemplate, isColumnShown, knownBuildings, MAX_TEMPLATES, newId, ownTemplate, ownTemplates, reclamationForm, quitusFolders, quitusHeader, RECLAMATION_FORM_ID, quitusTitle, SEARCH_COLUMNS, shortId, TEMPLATE_IDS, templateNamed, withReclamationForm,
} from './quitusModel';

const ICON_BUTTON = `app-icon ${FOCUS}`;
const EMPTY = [];

// Dossier des réclamations : pas d'archivage tant qu'un autre n'est pas désigné.
const ReclamationTag = ({ t }) => <span title={t('quitus.forComplaintsHint')} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800" data-quitus-complaints><CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />{t('quitus.forComplaints')}</span>;

function FolderRow({ t, locale, folder, complete, forReclamations, total, canEdit, onOpen, onEdit, onCopy, onArchive }) {
  const drafts = folder.items.filter(item => item.status !== 'signed').length;
  const signed = folder.items.length - drafts;
  const { form, name, state } = folder;
  // Date affichée seulement si elle est sûre : tous les quitus chargés, aucun signé.
  const deletion = state === 'archived' && complete && !signed && folder.id !== RECLAMATION_FORM_ID ? deletionDate(form.updatedAt) : null;
  const tool = (Icon, label, onClick) => <button type="button" onClick={onClick} aria-label={label} title={label} className={ICON_BUTTON}><Icon className="h-4 w-4" aria-hidden="true" /></button>;
  return (
    <li className="flex items-center gap-1 pr-2 transition-colors hover:bg-slate-50 md:pr-3" data-quitus-folder={folder.id}>
      <button type="button" onClick={() => onOpen(folder.id)} className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left focus-visible:-outline-offset-2! md:px-4 ${FOCUS}`}>
        <Folder className={`h-5 w-5 shrink-0 ${state === 'active' ? 'text-blue-600' : 'text-slate-500'}`} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
          <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-950">{name}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold tabular-nums">
            {forReclamations && <ReclamationTag t={t} />}
            {state !== 'active' && <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{t(`quitus.folders.${state}Tag`)}</span>}
            {deletion && <span className="font-normal text-slate-700">{t('quitus.folders.deletedOn', { date: deletionDay(deletion, locale) })}</span>}
            {!folder.items.length && <span className="font-normal text-slate-600">{t('quitus.folders.none')}</span>}
            {drafts > 0 && <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">{t('quitus.folders.drafts', { count: total(drafts) })}</span>}
            {signed > 0 && <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">{t('quitus.folders.signed', { count: total(signed) })}</span>}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
      </button>
      {canEdit && state === 'active' && (
        <>
          {tool(Pencil, t('quitus.editNamed', { name }), () => onEdit(form))}
          {tool(Copy, t('quitus.editor.copy', { name }), () => onCopy(form))}
          {!forReclamations && tool(Archive, t('quitus.folders.archiveNamed', { name }), () => onArchive(form, true))}
        </>
      )}
      {canEdit && state === 'archived' && tool(RotateCcw, t('quitus.folders.restoreNamed', { name }), () => onArchive(form, false))}
    </li>
  );
}

// Dossiers, dossier ouvert ou recherche dans tous les dossiers, sans accès réseau (testé en rendu serveur).
export function QuitusView({
  t, locale, items, forms, loading, error, hasMore, loadingMore, onMore, context, folderId, onFolder, archives = false, onArchives, search, onSearch, status, onStatus,
  columns = {}, onColumns, onNew, onOpen, onDelete, onNewForm, onEditForm, onCopyForm, onArchiveForm, onReclamationForm,
}) {
  const shown = useMemo(() => filterQuitus(items, { search, status }), [items, search, status]);
  const folders = useMemo(() => quitusFolders(items, forms, t), [items, forms, t]);
  const reclamationId = reclamationForm(forms, '')?.id;
  const total = value => `${value}${hasMore ? '+' : ''}`;
  const count = wanted => total(items.filter(item => item.status === wanted).length);
  const folder = folderId ? folders.find(entry => entry.id === folderId) : null;
  // Dossiers archivés : à part, derrière le bouton « Archives ».
  const archivedFolders = folders.filter(entry => entry.state === 'archived');
  const listed = archives ? archivedFolders : ['active', 'legacy'].flatMap(state => folders.filter(entry => entry.state === state));
  const inArchives = archives && !folder;
  const filtered = Boolean(search.trim()) || status !== 'all';
  const filter = wanted => () => onStatus(status === wanted ? 'all' : wanted);
  const canWrite = !context.readOnly;
  const canEdit = context.canManage && canWrite;
  const folderName = item => documentName(item, forms, t);
  const scope = folder ? folder.items : archives ? archivedFolders.flatMap(entry => entry.items) : null;
  const inScope = scope && new Set(scope.map(item => item.id));
  const rows = inScope ? shown.filter(item => inScope.has(item.id)) : shown;
  const visible = folder ? folderColumns(folder).filter(column => isColumnShown(column, columns[folder.id] || EMPTY)) : SEARCH_COLUMNS;
  const table = <QuitusTable t={t} locale={locale} caption={folder ? folder.name : t('quitus.title')} items={rows} columns={visible} context={context} folderName={folderName} onOpen={onOpen} onDelete={onDelete} />;
  return (
    <section className="space-y-4" data-quitus-tab>
      <PageHeader
        title={t('quitus.title')}
        description={t('quitus.description')}
        actions={canWrite && !inArchives && (
          <>
            {canEdit && !folder && <button type="button" disabled={loading} onClick={onNewForm} className={SECONDARY_BUTTON}><Folder className="h-4 w-4" aria-hidden="true" />{t('quitus.newForm')}</button>}
            {(!folder || folder.state === 'active') && <button type="button" disabled={loading} onClick={() => onNew(folder?.form || null)} className={PRIMARY_BUTTON}><Plus className="h-4 w-4" aria-hidden="true" />{t('quitus.new')}</button>}
          </>
        )}
      />
      {context.readOnly && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t('quitus.readOnly')}</p>}
      {!folder && !archives && (
        <StatStrip
          label={t('quitus.title')}
          items={[
            { id: 'draft', label: t('quitus.stats.draft'), value: count('draft'), Icon: ClipboardSignature, tone: 'watch', onClick: filter('draft') },
            { id: 'signed', label: t('quitus.stats.signed'), value: count('signed'), Icon: CheckCircle2, tone: 'ok', onClick: filter('signed') },
            { id: 'forms', label: t('quitus.stats.forms'), value: activeForms(forms).length, Icon: Folder, tone: 'info', onClick: () => { onStatus('all'); onSearch(''); } },
          ]}
        />
      )}
      {inArchives && (
        <div className="flex flex-wrap items-center gap-2" data-quitus-archives>
          <button type="button" autoFocus onClick={() => onArchives(false)} className={CANCEL_BUTTON}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{t('quitus.folders.all')}</button>
          <h3 className="min-w-0 flex-1 break-words text-base font-bold text-slate-950">{t('quitus.folders.archives')}</h3>
          <p className="w-full text-[13px] text-slate-600">{t('quitus.folders.archivesHint')}</p>
        </div>
      )}
      {folder && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" autoFocus onClick={() => onFolder('')} className={CANCEL_BUTTON}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{t(archives ? 'quitus.folders.archives' : 'quitus.folders.all')}</button>
          <h3 className="min-w-0 flex-1 break-words text-base font-bold text-slate-950">{folder.name}{folder.state !== 'active' && <span className="ml-2 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{t(`quitus.folders.${folder.state}Tag`)}</span>}</h3>
          {canEdit && folder.state === 'active' && <button type="button" onClick={() => onEditForm(folder.form)} className={CANCEL_BUTTON}><Pencil className="h-4 w-4" aria-hidden="true" />{t('quitus.edit')}</button>}
          {canEdit && folder.id === reclamationId && <ReclamationTag t={t} />}
          {canEdit && folder.state === 'active' && folder.id !== reclamationId && <button type="button" onClick={() => onReclamationForm(folder.form)} className={CANCEL_BUTTON}><CircleAlert className="h-4 w-4" aria-hidden="true" />{t('quitus.forComplaintsUse')}</button>}
          <button type="button" onClick={() => onColumns(folder)} className={CANCEL_BUTTON}><Columns3 className="h-4 w-4" aria-hidden="true" />{t('quitus.columns.action')}</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <SearchField value={search} onChange={onSearch} label={t('quitus.search')} />
        <Segmented quiet label={t('quitus.statusLabel')} value={status} onChange={onStatus} options={['all', 'draft', 'signed'].map(id => ({ id, text: t(`quitus.filter.${id}`) }))} className="w-full sm:w-auto" />
        {!folder && !archives && archivedFolders.length > 0 && <button type="button" onClick={() => onArchives(true)} className={CANCEL_BUTTON}><Archive className="h-4 w-4" aria-hidden="true" />{t('quitus.folders.archives')} <span className="tabular-nums">({archivedFolders.length})</span></button>}
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quitus.loading')}</p>
      ) : (
        <>
          {status === 'draft' && items.length > 0 && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-quitus-scope>{t(hasMore ? 'quitus.draftScopeMore' : 'quitus.draftScope', { count: items.length })}</p>}
          {items.length > 0 && status !== 'draft' && <p className="text-[13px] tabular-nums text-slate-600">{t('quitus.loadedCount', { count: total(items.length) })}</p>}
          {folder || filtered
            ? (rows.length ? table : !error && <EmptyState title={t(filtered ? 'quitus.noResults' : 'quitus.folders.empty')} />)
            : listed.length ? (
              <ul className="app-panel divide-y divide-slate-200">
                {listed.map(entry => (
                  <FolderRow key={entry.id} t={t} locale={locale} complete={!hasMore} folder={entry} forReclamations={canEdit && entry.id === reclamationId} total={total} canEdit={canEdit} onOpen={onFolder} onEdit={onEditForm} onCopy={onCopyForm} onArchive={onArchiveForm} />
                ))}
              </ul>
            ) : !error && (archives ? <EmptyState title={t('quitus.folders.noArchives')} /> : (
              <EmptyState
                title={t('quitus.noForms')} description={t(canEdit ? 'quitus.noFormsManager' : 'quitus.noFormsMember')}
                action={canEdit && <button type="button" onClick={onNewForm} className={SECONDARY_BUTTON}><Plus className="h-4 w-4" aria-hidden="true" />{t('quitus.newForm')}</button>}
              />
            ))}
          {hasMore && (
            <div className="flex flex-col items-center gap-2">
              {folder && !filtered && <p className="text-center text-[13px] text-slate-600" data-quitus-older>{t('quitus.folders.older', { count: items.length })}</p>}
              {(search || status === 'signed') && <p className="text-[13px] text-slate-600">{t('quitus.partialSearch', { count: items.length })}</p>}
              <button type="button" disabled={loadingMore} onClick={onMore} className={SECONDARY_BUTTON}>{loadingMore && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t('quitus.more')}</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function PickOption({ Icon, name, detail, onClick }) {
  return (
    <button type="button" onClick={onClick} className={`app-choice flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left ${FOCUS}`}>
      <Icon className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
      <span className="min-w-0"><span className="block break-words text-sm font-semibold text-slate-950">{name}</span>{detail && <span className="block text-[13px] text-slate-600">{detail}</span>}</span>
    </button>
  );
}

// Nouveau quitus : le dossier est obligatoire. `onCreate` : responsables seulement.
export function FolderSheet({ t, forms, onPick, onCreate, onClose }) {
  return (
    <Sheet placement="center" title={t('quitus.pickTitle')} closeLabel={t('common.close')} onClose={onClose}>
      {forms.length > 0 ? (
        <div className="space-y-2">
          <h4 className="text-[13px] font-semibold text-slate-600">{t('quitus.projectForms')}</h4>
          {forms.map(form => <PickOption key={form.id} Icon={Folder} name={form.name} detail={t('quitus.fieldCount', { count: allFields(form.sections).length })} onClick={() => onPick(form)} />)}
        </div>
      ) : <p className="text-sm text-slate-700">{t('quitus.noForms')} {t(onCreate ? 'quitus.noFormsManager' : 'quitus.noFormsMember')}</p>}
      {onCreate && <button type="button" onClick={onCreate} className={SECONDARY_BUTTON}><Plus className="h-4 w-4" aria-hidden="true" />{t('quitus.pickFormTitle')}</button>}
    </Sheet>
  );
}

// Nouveau dossier : page blanche, modèle personnel ou modèle prêt à l'emploi, puis éditeur. L'œil montre le modèle avant de le choisir.
export function TemplateSheet({ t, api, templates, onPick, onUseOwn, onDelete, onClose }) {
  const [viewing, setViewing] = useState(null); // { form, use }
  const row = (key, name, detail, form, use, remove) => (
    <div key={key} className="flex items-center gap-1" data-quitus-template={key}>
      <div className="min-w-0 flex-1"><PickOption Icon={FileText} name={name} detail={detail} onClick={use} /></div>
      <button type="button" onClick={() => setViewing({ form: form(), use })} aria-label={t('quitus.ownTemplates.preview', { name })} title={t('quitus.ownTemplates.preview', { name })} className={ICON_BUTTON}><Eye className="h-4 w-4" aria-hidden="true" /></button>
      {remove && <button type="button" onClick={remove} aria-label={t('quitus.deleteNamed', { name })} title={t('quitus.deleteNamed', { name })} className={ICON_BUTTON}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>}
    </div>
  );
  if (viewing) {
    return (
      <Sheet key="preview" placement="center" title={t('quitus.ownTemplates.preview', { name: viewing.form.name })} closeLabel={t('common.close')} onClose={onClose}>
        <FormPreview t={t} api={api} form={viewing.form} />
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setViewing(null)} className={CANCEL_BUTTON}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{t('quitus.back')}</button>
          <button type="button" onClick={viewing.use} className={PRIMARY_BUTTON}>{t('quitus.ownTemplates.use')}</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet key="list" placement="center" title={t('quitus.pickFormTitle')} closeLabel={t('common.close')} onClose={onClose}>
      <PickOption Icon={FileText} name={t('quitus.blankForm')} detail={t('quitus.blankFormHint')} onClick={() => onPick(createForm(t))} />
      {templates.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[13px] font-semibold text-slate-600">{t('quitus.ownTemplates.mine')}</h4>
          <p className="text-[13px] text-slate-600">{t('quitus.ownTemplates.mineHint')}</p>
          {templates.map(item => row(item.id, item.name, t('quitus.fieldCount', { count: allFields(item.sections).length }), () => item, () => onUseOwn(item), () => onDelete(item)))}
        </div>
      )}
      <div className="space-y-2">
        <h4 className="text-[13px] font-semibold text-slate-600">{t('quitus.readyForms')}</h4>
        {TEMPLATE_IDS.map(id => row(id, t(`quitus.templates.${id}`), t(`quitus.templateHints.${id}`), () => formFromTemplate(id, t), () => onPick({ ...formFromTemplate(id, t), id: newId() })))}
      </div>
    </Sheet>
  );
}

// Formulaire en cours d'édition, gardé en mémoire (cet onglet du navigateur seulement) si l'on change de module.
let keptEditor = null;

// Gestion (dossiers, formulaires, colonnes, suivi) : responsables, sur ordinateur. Sinon, parcours terrain.
// La taille d'écran ne change que l'affichage : les règles Firestore contrôlent le droit, quel que soit l'appareil.
export default function QuitusTab({ t, locale, api, db, projectCode, projectName, uid, userName, canManage, readOnly, columns, onSaveColumns, savedTemplates, onSaveTemplate, onNotify, origin = null, onExit }) {
  const [page, setPage] = useState({ items: new Map(), cursor: null, full: false, loading: true });
  const [loadedForms, setForms] = useState(null);
  const [error, setError] = useState('');
  const [formsReady, setFormsReady] = useState(false);
  const [folderId, setFolderId] = useState('');
  const [archives, setArchives] = useState(false); // dossiers archivés affichés à la place des autres
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [loadingMore, setLoadingMore] = useState(false);
  const [picking, setPicking] = useState(''); // 'folder' : nouveau quitus ; 'form' : nouveau dossier ; 'form-fill' : nouveau dossier, puis quitus
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(() => (!origin && canManage && !readOnly && keptEditor?.projectCode === projectCode ? { form: keptEditor.form, thenFill: keptEditor.thenFill } : null));
  const [asking, setAsking] = useState(null); // { kind: 'delete' | 'archive' | 'template' | 'replace', item }
  const [choosing, setChoosing] = useState(null); // dossier dont on règle les colonnes
  const [busy, setBusy] = useState(false);
  const [arriving, setArriving] = useState(Boolean(origin)); // ouverture demandée depuis une réclamation
  const paged = useRef(false); // pages suivantes chargées : le curseur n'est plus celui de la première page
  const managing = useMediaQuery('(min-width: 64rem)') && canManage;
  const context = { uid, canManage, readOnly };
  // Dossiers illisibles : « Réclamations » n'est pas ajouté, car il a pu être personnalisé ou archivé.
  const forms = useMemo(() => (formsReady ? withReclamationForm(loadedForms, t) : loadedForms || EMPTY), [loadedForms, formsReady, t]);
  const templates = useMemo(() => ownTemplates(savedTemplates), [savedTemplates]);

  useEffect(() => {
    const fail = failure => {
      console.error('Quitus illisibles :', failure);
      setPage(current => ({ ...current, loading: false }));
      setForms(current => current || []);
      setError(t('quitus.errors.load'));
    };
    const stopQuitus = api.subscribeQuitus(db, projectCode, ({ items, removedIds, cursor, full }) => {
      const keep = paged.current;
      setPage(current => {
        const merged = new Map(current.items);
        removedIds.forEach(id => merged.delete(id));
        items.forEach(item => merged.set(item.id, item));
        return { items: merged, loading: false, cursor: keep ? current.cursor : cursor, full: keep ? current.full : full };
      });
    }, fail);
    const stopForms = api.subscribeForms(db, projectCode, items => { setForms(items.sort((a, b) => a.name.localeCompare(b.name))); setFormsReady(true); }, fail);
    return () => { stopQuitus(); stopForms(); };
    // `t` change de référence avec la langue : inutile de relire pour autant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, db, projectCode]);

  const items = useMemo(() => [...page.items.values()], [page.items]);
  const buildings = useMemo(() => knownBuildings(items), [items]);
  const saved = useCallback(quitus => setPage(current => {
    const next = applySaved(current.items, quitus);
    return next === current.items ? current : { ...current, items: next };
  }), []);
  const more = async () => {
    setLoadingMore(true);
    try {
      const older = await api.readOlderQuitus(db, projectCode, page.cursor);
      paged.current = true;
      setPage(current => ({ ...current, items: new Map([...older.items.map(item => [item.id, item]), ...current.items]), cursor: older.cursor, full: older.full }));
    } catch (failure) {
      console.error('Quitus suivants illisibles :', failure);
      onNotify(t('quitus.errors.load'), 'error');
    } finally { setLoadingMore(false); }
  };
  const run = async (action, message) => {
    setBusy(true);
    try {
      await action();
      onNotify(t(message), 'success');
      setAsking(null);
    } catch (failure) {
      console.error('Action refusée :', failure);
      onNotify(t(errorKey(failure)), 'error');
    } finally { setBusy(false); }
  };
  const archive = (form, archived) => run(() => api.archiveForm(db, { projectCode, form, archived, uid }), archived ? 'quitus.folders.archived' : 'quitus.folders.restored');
  const storeTemplate = (id, form) => run(() => onSaveTemplate(id, ownTemplate(form)), 'quitus.ownTemplates.saved');
  // Même nom qu'un modèle existant : on demande avant de le remplacer.
  const saveTemplate = async form => {
    const same = templateNamed(templates, form.name);
    if (same) { setAsking({ kind: 'replace', item: { id: same.id, name: same.name, form } }); return; }
    if (templates.length >= MAX_TEMPLATES) throw Object.assign(new Error('templateLimit'), { quitusCode: 'templateLimit' });
    await storeTemplate(newId(), form);
  };
  const confirm = () => (asking.kind === 'archive' ? archive(asking.item, true)
    : asking.kind === 'replace' ? storeTemplate(asking.item.id, asking.item.form)
    : asking.kind === 'template' ? run(() => onSaveTemplate(asking.item.id, null), 'quitus.ownTemplates.deleted') : run(async () => {
    await api.deleteQuitus(db, { projectCode, quitus: asking.item });
    setPage(current => { const next = new Map(current.items); next.delete(asking.item.id); return { ...current, items: next }; });
  }, 'quitus.deleted'));
  const thenFill = editing?.thenFill === true;
  const keepDraft = useCallback(form => { keptEditor = form ? { projectCode, form, thenFill } : null; }, [projectCode, thenFill]);
  const show = action => { setPicking(''); action(); window.scrollTo(0, 0); };
  const fill = form => show(() => { setArchives(false); setFolderId(form.id); setOpen(createQuitus(form, origin)); });
  const edit = (form, options = {}) => show(() => setEditing({ form, ...options }));

  // Depuis une réclamation : son quitus s'ouvre directement, sinon un nouveau dans le dossier prévu, sinon on choisit.
  const ready = !page.loading && loadedForms !== null;
  useEffect(() => {
    if (!arriving || !ready) return undefined;
    let current = true;
    const arrive = async () => {
      if (error) throw new Error(error);
      if (!origin.quitusId) {
        const form = reclamationForm(forms, origin.folderId);
        if (form) setOpen(createQuitus(form, origin)); else setPicking('folder');
        return;
      }
      const found = page.items.get(origin.quitusId) || await api.readQuitus(db, projectCode, origin.quitusId);
      if (!current) return;
      if (!found) throw new Error('Quitus introuvable');
      setOpen(found);
      if (found.status !== origin.quitusStatus && found.reclamationId === origin.id) api.syncReclamation(db, found).catch(failure => console.warn('Statut de la réclamation non mis à jour :', failure));
    };
    arrive().catch(failure => {
      console.error('Quitus de la réclamation illisible :', failure);
      if (current) { onNotify(t('quitus.errors.load'), 'error'); onExit(); }
    }).finally(() => { if (current) setArriving(false); });
    return () => { current = false; };
    // Une seule arrivée : les données reçues ensuite ne rouvrent rien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arriving, ready]);

  const askedName = asking && (asking.kind === 'delete' ? `${quitusTitle(asking.item)} (${shortId(asking.item.id)})` : asking.item.name);
  const [askTitle, askBody, askLabel] = {
    archive: ['quitus.folders.archiveTitle', 'quitus.folders.archiveBody', 'quitus.folders.archive'],
    delete: ['quitus.deleteTitle', 'quitus.deleteBody', 'quitus.delete'],
    template: ['quitus.deleteTitle', 'quitus.ownTemplates.deleteBody', 'quitus.delete'],
    replace: ['quitus.ownTemplates.replaceTitle', 'quitus.ownTemplates.replaceBody', 'quitus.ownTemplates.replace'],
  }[asking?.kind] || [];
  const confirmation = asking && (
    <ConfirmSheet
      t={t} danger={asking.kind === 'delete' || asking.kind === 'template'} busy={busy} onConfirm={confirm} onCancel={() => setAsking(null)}
      title={t(askTitle, { name: askedName })} body={t(askBody)} confirmLabel={t(askLabel)}
    />
  );

  // Éditeur ouvert : gardé si la fenêtre rétrécit, pour ne pas perdre la saisie.
  if (editing) {
    return (
      <>
      <QuitusFormEditor
        key={editing.form.id} t={t} api={api} projectCode={projectCode} forms={forms} initial={editing.form} restored={keptEditor?.form === editing.form} onDraft={keepDraft} onClose={() => { setEditing(null); if (origin) onExit(); }} onSaveTemplate={saveTemplate}
        onSave={async form => {
          if (folderNameTaken(forms, form)) throw Object.assign(new Error('folderExists'), { quitusCode: 'folderExists' });
          const stored = await api.saveForm(db, { projectCode, form, uid });
          keepDraft(null);
          onNotify(t('quitus.formSaved'), 'success');
          setEditing(null);
          setSearch('');
          setStatus('all');
          if (thenFill) fill(stored);
          else { setArchives(false); setFolderId(form.id); }
        }}
      />
      {confirmation}
      </>
    );
  }
  if (open) {
    return <QuitusFill key={open.id} t={t} locale={locale} api={api} db={db} projectCode={projectCode} projectName={projectName} uid={uid} userName={userName} initial={open} header={quitusHeader(open, forms)} headerKnown={formsReady} buildings={buildings} readOnly={readOnly} origin={origin} onClose={origin ? onExit : () => setOpen(null)} onSaved={saved} onNotify={onNotify} />;
  }
  if (arriving) return <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quitus.loading')}</p>;
  const closePicking = () => { setPicking(''); if (origin) onExit(); };
  const shared = {
    t, locale, items, forms, loading: page.loading || !loadedForms, error, hasMore: page.full, loadingMore, onMore: more, context,
    onOpen: item => show(() => setOpen(item)), onDelete: item => setAsking({ kind: 'delete', item }),
  };
  return (
    <>
      {!managing ? <QuitusField {...shared} onFill={fill} /> : <QuitusView
        {...shared} folderId={folderId} onFolder={id => { setFolderId(id); setSearch(''); setStatus('all'); }} archives={archives} onArchives={value => { setArchives(value); setSearch(''); setStatus('all'); }} search={search} onSearch={setSearch} status={status} onStatus={setStatus}
        columns={columns} onColumns={setChoosing}
        onNew={form => (form ? fill(form) : setPicking('folder'))}
        onNewForm={() => setPicking('form')} onEditForm={form => edit(form)}
        onCopyForm={form => edit(duplicateForm(form, t('quitus.copyOf', { name: form.name })))}
        onReclamationForm={form => run(() => api.setReclamationFolder(db, { projectCode, forms, form, uid }), 'quitus.forComplaintsSaved')}
        onArchiveForm={(form, archived) => (archived ? setAsking({ kind: 'archive', item: form }) : archive(form, false))}
      />}
      {(managing || origin) && picking === 'folder' && <FolderSheet t={t} forms={activeForms(forms)} onPick={fill} onCreate={managing ? () => setPicking('form-fill') : null} onClose={closePicking} />}
      {managing && (picking === 'form' || picking === 'form-fill') && <TemplateSheet t={t} api={api} templates={templates} onUseOwn={item => edit(formFromOwnTemplate(item, forms), { thenFill: picking === 'form-fill' })} onDelete={item => { setPicking(''); setAsking({ kind: 'template', item }); }} onPick={form => edit(form, { thenFill: picking === 'form-fill' })} onClose={closePicking} />}
      {managing && choosing && (
        <ColumnSheet
          t={t} columns={folderColumns(choosing)} toggled={columns?.[choosing.id] || EMPTY} onClose={() => setChoosing(null)}
          onApply={async toggled => {
            setChoosing(null);
            if (!await onSaveColumns(choosing.id, toggled)) onNotify(t('quitus.columns.localOnly'), 'info');
          }}
        />
      )}
      {confirmation}
    </>
  );
}
