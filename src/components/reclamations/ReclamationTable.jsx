import { History } from 'lucide-react';
import { firstDeletion } from '../../utils/archiveExpiry';
import { availabilityOf } from '../../utils/reclamationText';
import DeletionCountdown from '../ui/DeletionCountdown';
import { RdvCell, QuitusBadge, Title, UrgencyBadge } from './ReclamationParts';
import { SECONDARY } from './reclamationStyle';

const COLUMNS = '@4xl:grid-cols-[4.5rem_4.5rem_minmax(0,1fr)_6.75rem_8rem_5rem_7.5rem] @4xl:gap-x-4 @4xl:px-3 @6xl:grid-cols-[7rem_7rem_minmax(0,1fr)_6.75rem_8rem_5rem_7.5rem]';
const EMPTY_CELL = <span className="text-slate-500">—</span>;

// Zone puis lieu : une colonne chacun dans le tableau, côte à côte sur une carte.
function PlaceCells({ entry: { building, apartment } }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-bold leading-tight tabular-nums text-slate-950 @4xl:contents">
      <div className={`min-w-0 max-w-full ${building ? '' : 'hidden @4xl:block'}`}>
        {building ? <span className="inline-block max-w-full break-words rounded-md border border-slate-300 bg-slate-50 px-1.5 font-semibold text-slate-800">{building}</span> : EMPTY_CELL}
      </div>
      <div className={`min-w-0 max-w-full break-words ${apartment || !building ? '' : 'hidden @4xl:block'}`}>{apartment ? <span>{apartment}</span> : EMPTY_CELL}</div>
    </div>
  );
}

function Row({ t, locale, entry, archived, actions }) {
  const { lead, others, passages } = entry;
  const deletion = archived && firstDeletion(entry.items);
  const action = !archived && actions.canUpdate(lead)
    ? { text: t('complaints.update'), run: () => actions.onUpdate(lead) }
    : archived && actions.canRestore && entry.items.length === 1 ? { text: t('complaints.restore'), run: () => actions.onRestore(lead) } : null;
  return (
    // Toute la ligne ouvre la fiche : le bouton du titre la recouvre, l'action reste au-dessus.
    <li
      data-entry={entry.key}
      className={`group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-200 bg-white p-3 transition-colors hover:bg-slate-50 @max-4xl:shadow-[0_1px_2px_rgba(15,23,42,0.06)] @max-4xl:hover:border-slate-400 @4xl:min-h-11 @4xl:rounded-none @4xl:border-0 @4xl:border-t @4xl:border-slate-100 @4xl:py-1.5 ${COLUMNS}`}
    >
      <PlaceCells entry={entry} />
      <span className="self-start justify-self-end @4xl:order-1 @4xl:self-center @4xl:justify-self-start"><UrgencyBadge t={t} item={lead} /></span>
      <div className="col-span-2 min-w-0 @4xl:col-span-1">
        <button
          type="button"
          onClick={() => actions.onOpen(entry.unit, lead.firestoreId)}
          title={lead.observation}
          className="line-clamp-2 w-full break-words text-left text-sm font-semibold text-slate-950 outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-blue-600 group-hover:text-blue-700 @4xl:block @4xl:truncate @4xl:after:rounded-none"
        >
          <Title t={t} item={lead} />
        </button>
        <div className="mt-0.5 flex empty:hidden"><QuitusBadge t={t} item={lead} /></div>
        {others > 0 && <p className="text-xs tabular-nums text-slate-600">{t('complaints.more', { count: others })}</p>}
      </div>
      <span className="min-w-0 @4xl:order-2">{deletion && <span className="flex items-center gap-2 text-xs text-slate-700"><span aria-hidden="true" className="@4xl:hidden">{t('complaints.columnDeletion')}</span><DeletionCountdown t={t} locale={locale} date={deletion} /></span>}{!archived && <RdvCell t={t} locale={locale} rdv={entry.rdv} hasAvailability={entry.items.some(item => availabilityOf(item.observation))} />}</span>
      <span className="justify-self-end @4xl:order-3 @4xl:justify-self-start">
        <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs tabular-nums ${passages.length ? 'bg-slate-100 font-bold text-slate-700' : 'text-slate-600'}`}>
          <History className="h-4 w-4" aria-hidden="true" />
          <span aria-hidden="true">{passages.length}</span><span className="sr-only">{t('complaints.history', { count: passages.length })}</span>
        </span>
      </span>
      {action && <button type="button" onClick={action.run} className={`${SECONDARY} @4xl:min-h-8! relative z-10 col-span-2 @md:justify-self-start @4xl:order-4 @4xl:col-span-1 @4xl:justify-self-end`}>{action.text}</button>}
    </li>
  );
}

// Vue « Liste » : tableau à colonnes si la place le permet, sinon une carte par entrée sur une colonne.
export default function ReclamationTable({ t, locale, sections, archived, actions }) {
  const entries = sections.flatMap(section => section.entries);
  const total = entries.reduce((sum, entry) => sum + (archived ? entry.items.length : entry.others + 1), 0);
  return (
    <div className="@container">
      <div className="@4xl:overflow-hidden @4xl:rounded-2xl @4xl:border @4xl:border-slate-200 @4xl:bg-white">
        <p className="pb-2 text-xs font-semibold tabular-nums text-slate-700 @4xl:bg-(--app-head) @4xl:px-3 @4xl:py-2 @4xl:text-[13px]">{t('complaints.total', { count: total })}</p>
        <div aria-hidden="true" className={`hidden border-t border-slate-200 bg-(--app-head) py-2 text-xs font-semibold text-slate-600 @4xl:grid ${COLUMNS}`}>
          {['columnZone', 'columnUnit', 'columnTitle', 'columnUrgency', archived ? 'columnDeletion' : 'columnRdv', 'columnHistory'].map(key => <span key={key}>{t(`complaints.${key}`)}</span>)}
          <span className="text-right">{t('planning.table.actions')}</span>
        </div>
        {sections.map(({ id, entries: rows }) => (
          <section key={id} aria-labelledby={id === 'all' ? undefined : `reclamations-${id}`}>
            {id !== 'all' && (
              <h3 id={`reclamations-${id}`} className="flex items-center gap-2 py-2 text-xs font-bold tabular-nums text-slate-900 @4xl:border-t @4xl:border-slate-200 @4xl:bg-slate-100 @4xl:px-3">
                <UrgencyBadge t={t} id={id} /> {rows.length}
              </h3>
            )}
            <ul className="space-y-2.5 @4xl:space-y-0">
              {rows.map(entry => <Row key={entry.key} t={t} locale={locale} entry={entry} archived={archived} actions={actions} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
