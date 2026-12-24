import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardSignature, Copy, FileText, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import ConfirmSheet from '../ConfirmSheet';
import EmptyState from '../ui/EmptyState';
import { FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import PageHeader from '../ui/PageHeader';
import SearchField from '../ui/SearchField';
import Segmented from '../ui/Segmented';
import { Sheet } from '../ui/Sheet';
import StatStrip from '../ui/StatStrip';
import QuitusFill, { errorKey, StatusBadge } from './QuitusFill';
import QuitusFormEditor from './QuitusFormEditor';
import {
  allFields, canDeleteQuitus, createForm, createQuitus, duplicateForm, filterQuitus, formFromTemplate, newId, placeLabel,
  quitusTitle, TEMPLATE_IDS, toMillis,
} from './quitusModel';

const ICON_BUTTON = `app-icon ${FOCUS}`;

function QuitusRow({ t, locale, item, context, onOpen, onDelete }) {
  const place = [item.place?.client, placeLabel(item.place, t)].filter(Boolean).join(' · ');
  const date = toMillis(item.status === 'signed' ? item.signedAt : item.updatedAt);
  return (
    <li className="flex items-center gap-2 px-3 py-2.5 transition-colors hover:bg-slate-50 md:px-4" data-quitus-row={item.id}>
      <button type="button" onClick={() => onOpen(item)} className={`flex min-h-11 min-w-0 flex-1 flex-col gap-1 rounded-lg text-left sm:flex-row sm:items-center sm:gap-4 ${FOCUS}`}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-950">{quitusTitle(item)}</span>
          <span className="block truncate text-[13px] text-slate-600">{place || t('quitus.noPlace')}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] tabular-nums text-slate-600 sm:justify-end">
          <span>{item.status === 'signed' ? item.signerName : item.createdByName}{date > 0 && `, ${new Date(date).toLocaleDateString(locale)}`}</span>
          <StatusBadge t={t} status={item.status} />
        </span>
      </button>
      {canDeleteQuitus(item, context) && (
        <button type="button" onClick={() => onDelete(item)} aria-label={t('quitus.deleteNamed', { name: quitusTitle(item) })} title={t('quitus.delete')} className={ICON_BUTTON}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>
      )}
    </li>
  );
}

// Liste des quitus et des formulaires, sans accès réseau (testée en rendu serveur).
export function QuitusView({
  t, locale, items, forms, loading, error, hasMore, loadingMore, onMore, context, view, onView, search, onSearch, status, onStatus,
  onNew, onOpen, onDelete, onNewForm, onEditForm, onCopyForm, onDeleteForm,
}) {
  const shown = useMemo(() => filterQuitus(items, { search, status }), [items, search, status]);
  const count = wanted => `${items.filter(item => item.status === wanted).length}${hasMore ? '+' : ''}`;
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
          {shown.length
            ? <ul className="app-panel divide-y divide-slate-200">{shown.map(item => <QuitusRow key={item.id} t={t} locale={locale} item={item} context={context} onOpen={onOpen} onDelete={onDelete} />)}</ul>
            : !error && <EmptyState title={t(items.length ? 'quitus.noResults' : 'quitus.empty')} description={items.length ? '' : t('quitus.emptyHint')} />}
          {hasMore && (
            <div className="flex flex-col items-center gap-2">
              {(search || status !== 'all') && <p className="text-[13px] text-slate-600">{t('quitus.partialSearch', { count: items.length })}</p>}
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
    return <QuitusFill key={open.id} t={t} locale={locale} api={api} db={db} projectCode={projectCode} projectName={projectName} uid={uid} userName={userName} initial={open} readOnly={readOnly} onClose={() => setOpen(null)} onNotify={onNotify} />;
  }
  return (
    <>
      <QuitusView
        t={t} locale={locale} items={items} forms={forms} loading={page.loading} error={error} hasMore={page.full} loadingMore={loadingMore} onMore={more}
        context={context} view={view} onView={setView} search={search} onSearch={setSearch} status={status} onStatus={setStatus}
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
