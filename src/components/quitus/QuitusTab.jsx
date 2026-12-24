import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronRight, ClipboardSignature, Copy, FileText, Folder, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import ConfirmSheet from '../ConfirmSheet';
import EmptyState from '../ui/EmptyState';
import { CANCEL_BUTTON, FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import PageHeader from '../ui/PageHeader';
import SearchField from '../ui/SearchField';
import Segmented from '../ui/Segmented';
import { Sheet } from '../ui/Sheet';
import StatStrip from '../ui/StatStrip';
import QuitusFill, { errorKey, StatusBadge } from './QuitusFill';
import QuitusFormEditor from './QuitusFormEditor';
import {
  allFields, applySaved, canDeleteQuitus, createForm, createQuitus, documentName, duplicateForm, filterQuitus, formFromTemplate, knownBuildings, newId,
  placeLabel, quitusByDocument, quitusByUnit, quitusTitle, shortPlace, TEMPLATE_IDS, toMillis,
} from './quitusModel';

const ICON_BUTTON = `app-icon ${FOCUS}`;

// `documentLabel` : nom du document, affiché quand la ligne n'est pas déjà dans son dossier.
function QuitusRow({ t, locale, item, documentLabel = '', context, onOpen, onDelete }) {
  const title = item.title?.trim() || documentLabel || item.formName;
  const place = [title !== documentLabel && documentLabel, item.place?.client, placeLabel({ floor: item.place?.floor }, t)].filter(Boolean).join(' · ');
  const date = toMillis(item.createdAt);
  return (
    <li className="flex items-center gap-2 px-3 py-2.5 transition-colors hover:bg-slate-50 md:px-4" data-quitus-row={item.id}>
      <button type="button" onClick={() => onOpen(item)} className={`flex min-h-11 min-w-0 flex-1 flex-col gap-1 rounded-lg text-left sm:flex-row sm:items-center sm:gap-4 ${FOCUS}`}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-950">{title}</span>
          {place && <span className="block truncate text-[13px] text-slate-600">{place}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] tabular-nums text-slate-600 sm:justify-end">
          <span>{[item.status === 'signed' ? item.signerName : item.createdByName, date > 0 && t('quitus.createdOn', { date: new Date(date).toLocaleDateString(locale) })].filter(Boolean).join(', ')}</span>
          <StatusBadge t={t} status={item.status} />
        </span>
      </button>
      {canDeleteQuitus(item, context) && (
        <button type="button" onClick={() => onDelete(item)} aria-label={t('quitus.deleteNamed', { name: quitusTitle(item) })} title={t('quitus.delete')} className={ICON_BUTTON}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>
      )}
    </li>
  );
}

const unitName = (t, name) => (name ? t('quitus.groups.apartment', { value: name }) : t('quitus.groups.noApartment'));

// Contenu d'un dossier : bâtiments, puis logements.
function FolderContent({ t, folder, row }) {
  return folder.buildings.map(building => (
    <section key={building.key} className="space-y-2" data-quitus-building={building.key}>
      <h4 className="text-sm font-bold text-slate-800">{building.name ? t('quitus.groups.building', { value: building.name }) : t('quitus.groups.noBuilding')}</h4>
      <div className="app-panel divide-y divide-slate-200">
        {building.units.map(unit => (
          <div key={unit.key} data-quitus-unit={unit.key}>
            <h5 className="bg-slate-50 px-3 py-1.5 text-[13px] font-semibold text-slate-700 md:px-4">{unitName(t, unit.name)}</h5>
            <ul className="divide-y divide-slate-200">{unit.items.map(item => row(item))}</ul>
          </div>
        ))}
      </div>
    </section>
  ));
}

// Quitus déjà filtrés, classés par document ou par logement. `total` ajoute « + » s'il reste des quitus à charger.
function QuitusGroups({ t, items, forms, grouping, folderId, folderName, expanded, total, onFolder, row }) {
  if (grouping === 'unit') {
    return quitusByUnit(items).map(({ key, items: entries }) => {
      const { place } = entries[0];
      const heading = ['building', 'apartment'].map(kind => [kind, shortPlace(kind, place?.[kind])]).filter(([, value]) => value)
        .map(([kind, value]) => t(`quitus.groups.${kind}`, { value })).join(' · ');
      return (
        <section key={key} className="space-y-2" data-quitus-unit={key}>
          <h3 className="text-sm font-bold text-slate-800">{heading || t('quitus.noPlace')}</h3>
          <ul className="app-panel divide-y divide-slate-200">{entries.map(item => row(item, documentName(item, forms, t)))}</ul>
        </section>
      );
    });
  }
  const folders = quitusByDocument(items);
  if (folderId) {
    const folder = folders.find(entry => entry.key === folderId);
    return (
      <>
        <button type="button" autoFocus onClick={() => onFolder('')} className={CANCEL_BUTTON}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{t('quitus.groups.allDocuments')}</button>
        <h3 className="break-words text-base font-bold text-slate-950">{folderName}</h3>
        {folder ? <FolderContent t={t} folder={folder} row={row} /> : <EmptyState title={t('quitus.noResults')} />}
      </>
    );
  }
  // Recherche ou filtre : les dossiers concernés s'ouvrent tous.
  if (expanded) {
    return folders.map(folder => (
      <section key={folder.key} className="space-y-3" data-quitus-folder={folder.key}>
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-950"><Folder className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />{documentName(folder.items[0], forms, t)}</h3>
        <FolderContent t={t} folder={folder} row={row} />
      </section>
    ));
  }
  return (
    <ul className="app-panel divide-y divide-slate-200">
      {folders.map(folder => {
        const drafts = folder.items.filter(item => item.status !== 'signed').length;
        const signed = folder.items.length - drafts;
        return (
          <li key={folder.key} data-quitus-folder={folder.key}>
            <button type="button" onClick={() => onFolder(folder.key)} className={`flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2! md:px-4 ${FOCUS}`}>
              <Folder className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-950">{documentName(folder.items[0], forms, t)}</span>
                <span className="flex flex-wrap gap-1.5 text-xs font-semibold tabular-nums">
                  {drafts > 0 && <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">{t('quitus.groups.drafts', { count: total(drafts) })}</span>}
                  {signed > 0 && <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">{t('quitus.groups.signed', { count: total(signed) })}</span>}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Liste des quitus et des formulaires, sans accès réseau (testée en rendu serveur).
export function QuitusView({
  t, locale, items, forms, loading, error, hasMore, loadingMore, onMore, context, view, onView, grouping, onGrouping, folderId, onFolder, search, onSearch, status, onStatus,
  onNew, onOpen, onDelete, onNewForm, onEditForm, onCopyForm, onDeleteForm,
}) {
  const shown = useMemo(() => filterQuitus(items, { search, status }), [items, search, status]);
  const total = value => `${value}${hasMore ? '+' : ''}`;
  const count = wanted => total(items.filter(item => item.status === wanted).length);
  // Dossier vidé ou supprimé entre-temps : retour à la liste des dossiers.
  const folder = grouping === 'document' && folderId ? items.find(item => (item.formId || item.formName) === folderId) : null;
  const row = (item, documentLabel) => <QuitusRow key={item.id} t={t} locale={locale} item={item} documentLabel={documentLabel} context={context} onOpen={onOpen} onDelete={onDelete} />;
  const filter = wanted => () => { onView('quitus'); onStatus(status === wanted ? 'all' : wanted); };
  const canWrite = !context.readOnly;
  const canEditForms = context.canManage && canWrite;
  return (
    <section className="space-y-4" data-quitus-tab>
      <PageHeader
        title={t('quitus.title')}
        description={t('quitus.description')}
        actions={canWrite && (
          <>
            {canEditForms && <button type="button" onClick={onNewForm} className={SECONDARY_BUTTON}><FileText className="h-4 w-4" aria-hidden="true" />{t('quitus.newForm')}</button>}
            <button type="button" disabled={loading} onClick={onNew} className={PRIMARY_BUTTON}><Plus className="h-4 w-4" aria-hidden="true" />{t('quitus.new')}</button>
          </>
        )}
      />
      {context.readOnly && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t('quitus.readOnly')}</p>}
      <StatStrip
        label={t('quitus.title')}
        items={[
          { id: 'draft', label: t('quitus.stats.draft'), value: count('draft'), Icon: ClipboardSignature, tone: 'watch', onClick: filter('draft') },
          { id: 'signed', label: t('quitus.stats.signed'), value: count('signed'), Icon: CheckCircle2, tone: 'ok', onClick: filter('signed') },
          { id: 'forms', label: t('quitus.stats.forms'), value: forms.length, Icon: FileText, tone: 'info', onClick: () => onView('forms') },
        ]}
      />
      <div className="flex flex-wrap gap-2">
        <Segmented quiet label={t('quitus.viewLabel')} value={view} onChange={onView} options={[{ id: 'quitus', text: t('quitus.title') }, { id: 'forms', text: t('quitus.forms') }]} className="w-full sm:w-auto" />
        {view === 'quitus' && (
          <>
            <Segmented quiet label={t('quitus.groups.label')} value={grouping} onChange={onGrouping} options={['document', 'unit'].map(id => ({ id, text: t(`quitus.groups.${id}`) }))} className="w-full sm:w-auto" />
            <SearchField value={search} onChange={onSearch} label={t('quitus.search')} />
            <Segmented quiet label={t('quitus.statusLabel')} value={status} onChange={onStatus} options={['all', 'draft', 'signed'].map(id => ({ id, text: t(`quitus.filter.${id}`) }))} className="w-full sm:w-auto" />
          </>
        )}
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quitus.loading')}</p>
      ) : view === 'forms' ? (
        forms.length ? (
          <ul className="app-panel divide-y divide-slate-200">
            {forms.map(form => (
              <li key={form.id} className="flex items-center gap-2 px-3 py-2.5 md:px-4" data-quitus-form={form.id}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-950">{form.name}</span>
                  <span className="block text-[13px] text-slate-600">{t('quitus.fieldCount', { count: allFields(form.sections).length })}</span>
                </span>
                {canEditForms && (
                  <>
                    <button type="button" onClick={() => onEditForm(form)} aria-label={t('quitus.editNamed', { name: form.name })} title={t('quitus.edit')} className={ICON_BUTTON}><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                    <button type="button" onClick={() => onCopyForm(form)} aria-label={t('quitus.editor.copy', { name: form.name })} title={t('quitus.editor.copy', { name: form.name })} className={ICON_BUTTON}><Copy className="h-4 w-4" aria-hidden="true" /></button>
                    <button type="button" onClick={() => onDeleteForm(form)} aria-label={t('quitus.deleteNamed', { name: form.name })} title={t('quitus.delete')} className={ICON_BUTTON}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : <EmptyState title={t('quitus.noForms')} description={t(canEditForms ? 'quitus.noFormsManager' : 'quitus.noFormsMember')} action={canEditForms && <button type="button" onClick={onNewForm} className={SECONDARY_BUTTON}><Plus className="h-4 w-4" aria-hidden="true" />{t('quitus.newForm')}</button>} />
      ) : (
        <>
          {status === 'draft' && items.length > 0 && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-quitus-scope>{t(hasMore ? 'quitus.draftScopeMore' : 'quitus.draftScope', { count: items.length })}</p>}
          {items.length > 0 && status !== 'draft' && <p className="text-[13px] tabular-nums text-slate-600">{t('quitus.loadedCount', { count: total(items.length) })}</p>}
          {shown.length || folder
            ? <QuitusGroups t={t} items={shown} forms={forms} grouping={grouping} folderId={folder ? folderId : ''} folderName={folder ? documentName(folder, forms, t) : ''} expanded={Boolean(search.trim()) || status !== 'all'} total={total} onFolder={onFolder} row={row} />
            : !error && <EmptyState title={t(items.length ? 'quitus.noResults' : 'quitus.empty')} description={items.length ? '' : t('quitus.emptyHint')} />}
          {hasMore && (
            <div className="flex flex-col items-center gap-2">
              {(search || status === 'signed') && <p className="text-[13px] text-slate-600">{t('quitus.partialSearch', { count: items.length })}</p>}
              <button type="button" disabled={loadingMore} onClick={onMore} className={SECONDARY_BUTTON}>{loadingMore && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t('quitus.more')}</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// Choix du point de départ : formulaires du chantier, modèles prêts à l'emploi, ou page blanche (éditeur).
export function PickSheet({ t, title, forms, onPick, onBlank, onClose }) {
  const row = `app-choice flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left ${FOCUS}`;
  const option = (key, name, detail, onClick) => (
    <button key={key} type="button" onClick={onClick} className={row}>
      <FileText className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
      <span className="min-w-0"><span className="block text-sm font-semibold text-slate-950">{name}</span>{detail && <span className="block text-[13px] text-slate-600">{detail}</span>}</span>
    </button>
  );
  return (
    <Sheet placement="center" title={title} closeLabel={t('common.close')} onClose={onClose}>
      {onBlank && option('blank', t('quitus.blankForm'), t('quitus.blankFormHint'), onBlank)}
      {forms.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[13px] font-semibold text-slate-600">{t('quitus.projectForms')}</h4>
          {forms.map(form => option(form.id, form.name, t('quitus.fieldCount', { count: allFields(form.sections).length }), () => onPick(form)))}
        </div>
      )}
      <div className="space-y-2">
        <h4 className="text-[13px] font-semibold text-slate-600">{t('quitus.readyForms')}</h4>
        {TEMPLATE_IDS.map(id => option(id, t(`quitus.templates.${id}`), t(`quitus.templateHints.${id}`), () => onPick(formFromTemplate(id, t))))}
      </div>
    </Sheet>
  );
}

// Formulaire en cours d'édition, gardé en mémoire (cet onglet du navigateur seulement) si l'on change de module.
let keptEditor = null;

export default function QuitusTab({ t, locale, api, db, projectCode, projectName, uid, userName, canManage, readOnly, onNotify }) {
  const [page, setPage] = useState({ items: new Map(), cursor: null, full: false, loading: true });
  const [forms, setForms] = useState([]);
  const [error, setError] = useState('');
  const [view, setView] = useState('quitus');
  const [grouping, setGrouping] = useState('document');
  const [folderId, setFolderId] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [loadingMore, setLoadingMore] = useState(false);
  const [picking, setPicking] = useState('');
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(() => (canManage && !readOnly && keptEditor?.projectCode === projectCode ? keptEditor.form : null));
  const [deleting, setDeleting] = useState(null); // { kind: 'quitus' | 'form', item }
  const [busy, setBusy] = useState(false);
  const paged = useRef(false); // pages suivantes chargées : le curseur n'est plus celui de la première page
  const context = { uid, canManage, readOnly };

  useEffect(() => {
    const fail = failure => {
      console.error('Quitus illisibles :', failure);
      setPage(current => ({ ...current, loading: false }));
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
    const stopForms = api.subscribeForms(db, projectCode, items => setForms(items.sort((a, b) => a.name.localeCompare(b.name))), fail);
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
  const remove = async () => {
    setBusy(true);
    const { kind, item } = deleting;
    try {
      if (kind === 'form') await api.deleteForm(db, { projectCode, id: item.id });
      else {
        await api.deleteQuitus(db, { projectCode, quitus: item });
        setPage(current => { const next = new Map(current.items); next.delete(item.id); return { ...current, items: next }; });
      }
      onNotify(t('quitus.deleted'), 'success');
      setDeleting(null);
    } catch (failure) {
      console.error('Suppression refusée :', failure);
      onNotify(t(errorKey(failure)), 'error');
    } finally { setBusy(false); }
  };
  const keepDraft = useCallback(form => { keptEditor = form ? { projectCode, form } : null; }, [projectCode]);
  const show = action => { setPicking(''); action(); window.scrollTo(0, 0); };

  if (editing) {
    return (
      <QuitusFormEditor
        key={editing.id} t={t} initial={editing} restored={keptEditor?.form === editing} onDraft={keepDraft} onClose={() => setEditing(null)}
        onSave={async form => {
          await api.saveForm(db, { projectCode, form, uid });
          keepDraft(null);
          onNotify(t('quitus.formSaved'), 'success');
          setView('forms');
          setEditing(null);
        }}
      />
    );
  }
  if (open) {
    return <QuitusFill key={open.id} t={t} locale={locale} api={api} db={db} projectCode={projectCode} projectName={projectName} uid={uid} userName={userName} initial={open} buildings={buildings} readOnly={readOnly} onClose={() => setOpen(null)} onSaved={saved} onNotify={onNotify} />;
  }
  return (
    <>
      <QuitusView
        t={t} locale={locale} items={items} forms={forms} loading={page.loading} error={error} hasMore={page.full} loadingMore={loadingMore} onMore={more}
        context={context} view={view} onView={setView}
        grouping={grouping} onGrouping={value => { setGrouping(value); setFolderId(''); }} folderId={folderId} onFolder={setFolderId} search={search} onSearch={setSearch} status={status} onStatus={setStatus}
        onNew={() => setPicking('quitus')} onOpen={item => show(() => setOpen(item))} onDelete={item => setDeleting({ kind: 'quitus', item })}
        onNewForm={() => setPicking('form')} onEditForm={form => show(() => setEditing(form))}
        onCopyForm={form => show(() => setEditing(duplicateForm(form, t('quitus.copyOf', { name: form.name }))))}
        onDeleteForm={item => setDeleting({ kind: 'form', item })}
      />
      {picking === 'quitus' && <PickSheet t={t} title={t('quitus.pickTitle')} forms={forms} onPick={form => show(() => { setView('quitus'); setOpen(createQuitus(form)); })} onClose={() => setPicking('')} />}
      {picking === 'form' && (
        <PickSheet
          t={t} title={t('quitus.pickFormTitle')} forms={[]} onClose={() => setPicking('')}
          onBlank={() => show(() => setEditing(createForm(t)))}
          onPick={form => show(() => setEditing({ ...form, id: newId() }))}
        />
      )}
      {deleting && <ConfirmSheet t={t} danger busy={busy} title={t('quitus.deleteTitle', { name: deleting.kind === 'form' ? deleting.item.name : quitusTitle(deleting.item) })} body={t(deleting.kind === 'form' ? 'quitus.deleteFormBody' : 'quitus.deleteBody')} confirmLabel={t('quitus.delete')} onConfirm={remove} onCancel={() => setDeleting(null)} />}
    </>
  );
}
