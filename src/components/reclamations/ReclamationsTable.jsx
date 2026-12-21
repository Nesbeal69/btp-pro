import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Building2, CheckCircle2, Edit3, History, RotateCcw } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { buildRows, countByUrgency, filterByUrgency, housingHistory, isDone, URGENCIES, urgencyOf } from './reclamationsModel';

const URGENCY_KEYS = { Critique: 'urgencyCritical', Urgent: 'urgencyUrgent', Normal: 'urgencyNormal' };
const URGENCY_STYLES = {
  Critique: 'border-red-200 bg-red-50 text-red-700',
  Urgent: 'border-orange-200 bg-orange-50 text-orange-700',
  Normal: 'border-slate-200 bg-slate-50 text-slate-700',
};
const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold';
const ICON_BUTTON = 'inline-flex items-center gap-1 rounded-lg p-1.5 text-xs font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800';

const formatDate = (value, locale) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

export default function ReclamationsTable({
  groups, view, t, dateLocale, today, teamLabels, canUpdateStatus, canEdit, isAdmin,
  onUpdate, onEdit, onHistory, onHousingHistory, onArchive, onRestore, initialHousing = null,
}) {
  const [urgency, setUrgency] = useState('all');
  const [housing, setHousing] = useState(initialHousing);
  const archives = view === 'archives';
  const tt = (key, values) => t(`complaints.table.${key}`, values);

  const rows = useMemo(() => buildRows(groups, view), [groups, view]);
  const counts = useMemo(() => countByUrgency(rows), [rows]);
  const visibleRows = useMemo(() => filterByUrgency(rows, urgency), [rows, urgency]);
  const history = useMemo(() => (housing ? housingHistory(groups, housing) : null), [groups, housing]);

  const urgencyBadge = item => <span className={`${BADGE} ${URGENCY_STYLES[urgencyOf(item)]}`}>{tt(URGENCY_KEYS[urgencyOf(item)])}</span>;
  const statusBadge = item => {
    if (archives) return <span className={`${BADGE} border-slate-200 bg-slate-100 text-slate-700`}>{tt('statusArchived')}</span>;
    if (isDone(item)) return <span className={`${BADGE} border-emerald-200 bg-emerald-50 text-emerald-700`}>{tt('statusDone')}</span>;
    return <span className={`${BADGE} border-amber-200 bg-amber-50 text-amber-700`}>{tt('statusOpen')}</span>;
  };
  const tradeBadges = item => {
    const labels = teamLabels(item);
    if (!labels.length) return <span className="text-xs text-slate-400">—</span>;
    return labels.map(label => (
      <span key={label} className={`${BADGE} max-w-full truncate border-violet-200 bg-violet-50 text-violet-700`} title={label}>{label}</span>
    ));
  };
  const housingLabel = group => [
    group.building ? tt('building', { name: group.building }) : tt('noBuilding'),
    tt('apartment', { name: group.apartment || '—' }),
  ].join(' · ');
  const housingDetails = group => [group.floor ? tt('floor', { floor: group.floor }) : '', group.clientName].filter(Boolean).join(' · ');
  const appointment = item => {
    if (archives || isDone(item) || !item.hasRdv || !item.rdvDate) return null;
    const overdue = item.rdvDate < today;
    const isToday = item.rdvDate === today;
    const date = isToday ? t('common.today') : new Date(`${item.rdvDate}T00:00:00`).toLocaleDateString(dateLocale, { day: '2-digit', month: 'short' });
    return (
      <span className={`mt-1 inline-flex w-fit items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${overdue ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>
        {overdue ? t('complaints.overdue') : t('complaints.upcoming')} · {date}{item.rdvTime ? ` ${item.rdvTime}` : ''}
      </span>
    );
  };

  // Lien vers l'historique du logement, avec le nombre de réclamations actives s'il y en a plusieurs.
  const housingCell = row => (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setHousing(row.housingKey)}
        className="group block max-w-full text-left"
        title={tt('openHousing')}
      >
        <span className="block truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">
          {row.group.building ? tt('building', { name: row.group.building }) : tt('noBuilding')}
        </span>
        <span className="block truncate text-sm font-bold text-blue-700 underline-offset-2 group-hover:text-blue-900 group-hover:underline">
          {tt('apartment', { name: row.group.apartment || '—' })}
        </span>
      </button>
      <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
        {housingDetails(row.group) && <span className="truncate text-[11px] text-slate-500">{housingDetails(row.group)}</span>}
        {row.activeInHousing > 1 && (
          <span className="shrink-0 rounded-full bg-slate-900 px-1.5 py-px text-[10px] font-bold text-white" title={tt('siblingsTitle', { count: row.activeInHousing })}>
            {tt('siblingsActive', { count: row.activeInHousing })}
          </span>
        )}
      </div>
    </div>
  );

  const actions = item => {
    const passages = (item.passages || []).length;
    const historyButton = (
      <button type="button" onClick={() => onHistory(item)} className={ICON_BUTTON} title={tt('history', { count: passages })} aria-label={tt('history', { count: passages })}>
        <History className="h-4 w-4" aria-hidden="true" /><span>{passages}</span>
      </button>
    );
    if (archives) {
      return (
        <div className="flex items-center justify-end gap-0.5">
          {historyButton}
          {isAdmin && (
            <button type="button" onClick={() => onRestore(item)} className={ICON_BUTTON} title={tt('restore')} aria-label={tt('restore')}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="flex items-center justify-end gap-0.5">
        {canUpdateStatus(item) && (
          <button type="button" onClick={() => onUpdate(item)} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-700" title={tt('update')}>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {tt('update')}
          </button>
        )}
        {canEdit(item) && (
          <button type="button" onClick={() => onEdit(item)} className={ICON_BUTTON} title={tt('edit')} aria-label={tt('edit')}>
            <Edit3 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {historyButton}
        {isAdmin && (
          <button type="button" onClick={() => onArchive(item)} className={ICON_BUTTON} title={tt('archive')} aria-label={tt('archive')}>
            <Archive className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  const filters = (
    <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1" role="group" aria-label={tt('urgencyFilter')}>
      {['all', ...URGENCIES].map(value => (
        <button
          key={value}
          type="button"
          aria-pressed={urgency === value}
          onClick={() => setUrgency(value)}
          className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${urgency === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
        >
          {value === 'all' ? tt('urgencyAll') : tt(URGENCY_KEYS[value])} ({counts[value]})
        </button>
      ))}
    </div>
  );

  const emptyTexts = archives
    ? [t('complaints.noArchived'), t('complaints.noArchivedDescription')]
    : view === 'resolved'
      ? [tt('noResolved'), tt('noResolvedDescription')]
      : [t('complaints.noFound'), t('complaints.noFoundDescription')];
  const empty = (
    <div className="space-y-3 px-4 py-16 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        {archives ? <Archive className="h-6 w-6" /> : view === 'resolved' ? <CheckCircle2 className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
      </div>
      <h4 className="text-sm font-bold text-slate-800">{emptyTexts[0]}</h4>
      <p className="mx-auto max-w-xs text-xs text-slate-400">{emptyTexts[1]}</p>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-200 dark:bg-white">
      <div className="border-b border-slate-100 px-4 py-3 sm:px-5">{filters}</div>

      {visibleRows.length === 0 ? empty : (
        <>
          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full min-w-[1040px] table-fixed text-left">
              <thead className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="w-[17%] px-5 py-3">{tt('colHousing')}</th>
                  <th scope="col" className="w-[9%] px-3 py-3">{tt('colUrgency')}</th>
                  <th scope="col" className="w-[11%] px-3 py-3">{tt('colTrade')}</th>
                  <th scope="col" className="w-[23%] px-3 py-3">{tt('colDescription')}</th>
                  <th scope="col" className="w-[12%] px-3 py-3">{tt('colReportedBy')}</th>
                  <th scope="col" className="w-[9%] px-3 py-3">{tt('colStatus')}</th>
                  <th scope="col" className="w-[19%] px-5 py-3 text-right">{tt('colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(row => (
                  <tr key={row.key} className="h-[72px] align-middle transition-colors hover:bg-slate-50">
                    <td className="px-5 py-2">
                      <div className="flex items-center gap-3">
                        <Building2 className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                        {housingCell(row)}
                      </div>
                    </td>
                    <td className="px-3 py-2">{urgencyBadge(row.item)}</td>
                    <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{tradeBadges(row.item)}</div></td>
                    <td className="px-3 py-2">
                      <p className="line-clamp-2 break-words text-xs leading-snug text-slate-800" title={row.item.observation}>{row.item.observation}</p>
                      {appointment(row.item)}
                    </td>
                    <td className="px-3 py-2">
                      <p className="truncate text-xs font-semibold text-slate-800">{row.item.createdBy}</p>
                      <p className="text-[11px] text-slate-500">{formatDate(row.item.createdAt, dateLocale)}</p>
                    </td>
                    <td className="px-3 py-2">{statusBadge(row.item)}</td>
                    <td className="px-5 py-2">{actions(row.item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-slate-100 xl:hidden">
            {visibleRows.map(row => (
              <li key={row.key} className="space-y-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  {housingCell(row)}
                  {statusBadge(row.item)}
                </div>
                <div className="flex flex-wrap gap-1">{urgencyBadge(row.item)}{teamLabels(row.item).length > 0 && tradeBadges(row.item)}</div>
                <p className="line-clamp-2 break-words text-xs leading-snug text-slate-800">{row.item.observation}</p>
                {appointment(row.item)}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">{row.item.createdBy}</span> · {formatDate(row.item.createdAt, dateLocale)}
                  </p>
                  {actions(row.item)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {history && (
        <Sheet
          placement="center"
          title={tt('housingTitle')}
          subtitle={[housingLabel(history), housingDetails(history)].filter(Boolean).join(' · ')}
          closeLabel={tt('close')}
          onClose={() => setHousing(null)}
          footer={(
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setHousing(null)} className="rounded-xl px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">{tt('close')}</button>
              <button
                type="button"
                onClick={() => { const items = history.items; setHousing(null); onHousingHistory(items); }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                <History className="h-4 w-4" aria-hidden="true" /> {tt('fullHistory', { count: history.items.length })}
              </button>
            </div>
          )}
        >
          <div className="flex flex-wrap gap-1.5">
            {archives ? (
              <span className={`${BADGE} border-slate-200 bg-slate-100 text-slate-700`}>{tt('countArchived', { count: history.items.length })}</span>
            ) : (
              <>
                <span className={`${BADGE} border-amber-200 bg-amber-50 text-amber-700`}>{tt('countOpen', { count: history.activeCount })}</span>
                <span className={`${BADGE} border-emerald-200 bg-emerald-50 text-emerald-700`}>{tt('countDone', { count: history.resolvedCount })}</span>
              </>
            )}
          </div>
          {history.events.length === 0 ? (
            <p className="text-xs text-slate-400">{tt('noHousingEvents')}</p>
          ) : (
            <ol className="space-y-3 border-l border-slate-200 pl-4">
              {history.events.map(event => (
                <li key={event.key} className="relative space-y-1 text-xs text-slate-600">
                  <span className={`absolute -left-[20.5px] top-1 h-2 w-2 rounded-full ${event.kind === 'created' ? 'bg-blue-500' : 'bg-slate-300'}`} aria-hidden="true" />
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-800">{formatDate(event.date, dateLocale)}</span>
                    <span>· {event.kind === 'created' ? tt('eventCreated') : tt('eventPassage')}{event.author ? ` · ${event.author}` : ''}</span>
                    {event.kind === 'created' && urgencyBadge(event.item)}
                    {event.kind === 'created' && statusBadge(event.item)}
                  </p>
                  {event.text && <p className="whitespace-pre-wrap break-words text-slate-800">{event.text}</p>}
                </li>
              ))}
            </ol>
          )}
        </Sheet>
      )}
    </div>
  );
}
