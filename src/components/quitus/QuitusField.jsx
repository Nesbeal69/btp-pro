// Parcours terrain : choisir un dossier, reprendre un brouillon, retrouver ses quitus signés (PDF). Aucune gestion ici.
import { useMemo } from 'react';
import { ChevronRight, Folder, Loader2, Trash2 } from 'lucide-react';
import EmptyState from '../ui/EmptyState';
import { FOCUS, SECONDARY_BUTTON } from '../ui/focus';
import PageHeader from '../ui/PageHeader';
import { StatusBadge } from './QuitusFill';
import { activeForms, byNewest, canDeleteQuitus, documentName, quitusTitle, shortId, toMillis } from './quitusModel';

const ROW = `flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left focus-visible:-outline-offset-2! md:px-4 ${FOCUS}`;

function Block({ title, children }) {
  return (
    <section className="space-y-2">
      <h3 className="text-base font-bold text-slate-950">{title}</h3>
      <ul className="app-panel divide-y divide-slate-200">{children}</ul>
    </section>
  );
}

export default function QuitusField({ t, locale, items, forms, loading, error, hasMore, loadingMore, onMore, context, onFill, onOpen, onDelete }) {
  const mine = useMemo(() => items.filter(item => item.createdBy === context.uid).sort(byNewest), [items, context.uid]);
  const folders = activeForms(forms);
  const row = item => {
    const name = documentName(item, forms, t);
    const title = item.title?.trim() || name;
    const date = toMillis(item.createdAt);
    const detail = [title !== name && name, item.place?.client, date > 0 && t('quitus.createdOn', { date: new Date(date).toLocaleDateString(locale) })].filter(Boolean).join(' · ');
    return (
      <li key={item.id} className="flex items-center gap-1 pr-2" data-quitus-row={item.id}>
        <button type="button" onClick={() => onOpen(item)} className={ROW}>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold text-slate-950">{title}</span>
            <span className="block break-words text-[13px] tabular-nums text-slate-600">{detail}</span>
          </span>
          <StatusBadge t={t} status={item.status} />
        </button>
        {canDeleteQuitus(item, context) && <button type="button" onClick={() => onDelete(item)} aria-label={t('quitus.deleteNamed', { name: `${quitusTitle(item)} (${shortId(item.id)})` })} title={t('quitus.delete')} className={`app-icon ${FOCUS}`}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>}
      </li>
    );
  };
  const drafts = mine.filter(item => item.status !== 'signed');
  const signed = mine.filter(item => item.status === 'signed');
  return (
    <section className="mx-auto max-w-3xl space-y-5" data-quitus-field-view>
      <PageHeader title={t('quitus.title')} description={t('quitus.description')} />
      {context.readOnly && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t('quitus.readOnly')}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quitus.loading')}</p>
      ) : (
        <>
          {drafts.length > 0 && <Block title={t('quitus.field.drafts')}>{drafts.map(row)}</Block>}
          {!context.readOnly && (folders.length ? (
            <Block title={t('quitus.field.fill')}>
              {folders.map(form => (
                <li key={form.id} className="flex" data-quitus-folder={form.id}>
                  <button type="button" onClick={() => onFill(form)} className={ROW}>
                    <Folder className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
                    <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-950">{form.name}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </Block>
          ) : !error && <EmptyState title={t('quitus.noForms')} description={t(context.canManage ? 'quitus.field.onComputer' : 'quitus.noFormsMember')} />)}
          {signed.length > 0 && <Block title={t('quitus.field.signed')}>{signed.map(row)}</Block>}
          {context.readOnly && !mine.length && !error && <EmptyState title={t('quitus.empty')} />}
          {hasMore && (
            <div className="flex flex-col items-center gap-2">
              <p className="text-center text-[13px] text-slate-600">{t('quitus.field.scope', { count: items.length })}</p>
              <button type="button" disabled={loadingMore} onClick={onMore} className={SECONDARY_BUTTON}>{loadingMore && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t('quitus.more')}</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
