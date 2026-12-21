import { Fragment, useMemo, useState } from 'react';
import { AlertTriangle, Archive, Building2, CheckCircle2, ChevronDown, Edit3, History, RotateCcw } from 'lucide-react';
import { buildHousingRows, countByUrgency, filterByUrgency, housingTrades, isDone, passageEvents, URGENCIES, urgencyOf } from './reclamationsModel';

const URGENCY_KEYS = { Critique: 'urgencyCritical', Urgent: 'urgencyUrgent', Normal: 'urgencyNormal' };
const URGENCY_STYLES = {
  Critique: 'border-red-200 bg-red-50 text-red-700',
  Urgent: 'border-orange-200 bg-orange-50 text-orange-700',
  Normal: 'border-slate-200 bg-slate-50 text-slate-700',
};
const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold';
const ACTION = 'inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50';
const MAX_TRADES = 2;

const formatDate = (value, locale) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

export default function ReclamationsTable({
  groups, view, t, dateLocale, today, teamLabels, canUpdateStatus, canEdit, isAdmin,
  onUpdate, onEdit, onHistory, onArchive, onRestore, initialExpanded = [],
}) {
  const [urgency, setUrgency] = useState('all');
  const [expanded, setExpanded] = useState(() => new Set(initialExpanded));
  const archives = view === 'archives';
  const tt = (key, values) => t(`complaints.table.${key}`, values);

  const rows = useMemo(() => buildHousingRows(groups, view), [groups, view]);
  const counts = useMemo(() => countByUrgency(rows), [rows]);
  const visibleRows = useMemo(() => filterByUrgency(rows, urgency), [rows, urgency]);

  const toggle = key => event => {
    event?.stopPropagation();
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };
  const call = (action, item) => event => { event.stopPropagation(); action(item); };

  const urgencyBadge = value => (value
    ? <span className={`${BADGE} ${URGENCY_STYLES[value]}`}>{tt(URGENCY_KEYS[value])}</span>
    : <span className="text-xs text-slate-400">—</span>);
  const statusBadge = item => {
    if (archives) return <span className={`${BADGE} border-slate-200 bg-slate-100 text-slate-700`}>{tt('statusArchived')}</span>;
    if (isDone(item)) return <span className={`${BADGE} border-emerald-200 bg-emerald-50 text-emerald-700`}>{tt('statusDone')}</span>;
    return <span className={`${BADGE} border-amber-200 bg-amber-50 text-amber-700`}>{tt('statusOpen')}</span>;
  };
  const tradeBadge = label => (
    <span key={label} className={`${BADGE} max-w-full truncate border-violet-200 bg-violet-50 text-violet-700`} title={label}>{label}</span>
  );
  const tradeList = row => {
    const labels = housingTrades(row, teamLabels);
    if (!labels.length) return <span className="text-xs text-slate-400">—</span>;
    const extra = labels.length - MAX_TRADES;
    return (
      <>
        {labels.slice(0, MAX_TRADES).map(tradeBadge)}
        {extra > 0 && <span className={`${BADGE} border-slate-200 bg-white text-slate-600`} title={labels.slice(MAX_TRADES).join(', ')}>{tt('moreTrades', { count: extra })}</span>}
      </>
    );
  };
  const counter = row => {
    if (archives) return <span className={`${BADGE} border-slate-200 bg-slate-100 text-slate-700`}>{tt('countArchived', { count: row.items.length })}</span>;
    return (
      <div className="flex flex-wrap gap-1">
        {row.activeCount > 0 && <span className={`${BADGE} border-amber-200 bg-amber-50 text-amber-700`}>{tt('countOpen', { count: row.activeCount })}</span>}
        {row.resolvedCount > 0 && <span className={`${BADGE} border-emerald-200 bg-emerald-50 text-emerald-700`}>{tt('countDone', { count: row.resolvedCount })}</span>}
      </div>
    );
  };
  const buildingLabel = row => (row.building ? tt('building', { name: row.building }) : tt('noBuilding'));
  const apartmentLabel = row => tt('apartment', { name: row.apartment || '—' });
  const housingDetails = row => [row.floor ? tt('floor', { floor: row.floor }) : '', row.clientName].filter(Boolean).join(' · ');
  const appointment = item => {
    if (archives || isDone(item) || !item.hasRdv || !item.rdvDate) return null;
    const overdue = item.rdvDate < today;
    const isToday = item.rdvDate === today;
    const date = isToday ? t('common.today') : new Date(`${item.rdvDate}T00:00:00`).toLocaleDateString(dateLocale, { day: '2-digit', month: 'short' });
    return (
      <span className={`inline-flex w-fit items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${overdue ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>
        {overdue ? t('complaints.overdue') : t('complaints.upcoming')} · {date}{item.rdvTime ? ` ${item.rdvTime}` : ''}
      </span>
    );
  };
  const toggleButton = (row, isOpen, panelId) => (
    <button
      type="button"
      onClick={toggle(row.key)}
      aria-expanded={isOpen}
      aria-controls={panelId}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
    >
      {isOpen ? tt('collapse') : tt('expand')}
      <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
  );

  // Panneau déplié : toutes les réclamations du logement, actives en haut, résolues en bas.
  const panel = (row, panelId) => (
    <div id={panelId} className="space-y-3 bg-slate-50/70 px-4 py-4 sm:px-5" onClick={event => event.stopPropagation()}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{tt('housingClaims', { count: row.items.length })}</p>
      <ul className="space-y-3">
        {row.items.map((item, index) => {
          const events = passageEvents(item);
          const passages = (item.passages || []).length;
          const labels = teamLabels(item);
          return (
            <li key={item.firestoreId || index} className={`space-y-3 rounded-2xl border bg-white p-4 ${isDone(item) && !archives ? 'border-slate-200/70 opacity-90' : 'border-slate-200'}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                {urgencyBadge(urgencyOf(item))}
                {statusBadge(item)}
                {labels.map(tradeBadge)}
                {appointment(item)}
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{item.observation}</p>
              <p className="text-[11px] text-slate-500">{tt('reportedBy', { name: item.createdBy || '—', date: formatDate(item.createdAt, dateLocale) })}</p>
              {events.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-black text-slate-900">{tt('relatedEvents', { count: events.length })}</p>
                  <ol className="space-y-1.5 border-l border-slate-200 pl-4">
                    {events.map(event => (
                      <li key={event.key} className="relative text-xs text-slate-600">
                        <span className="absolute -left-[20.5px] top-1.5 h-2 w-2 rounded-full bg-slate-300" aria-hidden="true" />
                        <span className="font-semibold text-slate-800">{formatDate(event.date, dateLocale)}</span>
                        {event.author && ` · ${event.author}`}
                        {event.text && <span className="block break-words text-slate-700">{event.text}</span>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                {archives ? (
                  <>
                    <button type="button" onClick={call(onHistory, item)} className={ACTION}>
                      <History className="h-4 w-4" aria-hidden="true" /> {tt('history', { count: passages })}
                    </button>
                    {isAdmin && (
                      <button type="button" onClick={call(onRestore, item)} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
                        <RotateCcw className="h-4 w-4" aria-hidden="true" /> {tt('restore')}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {canUpdateStatus(item) && (
                      <button type="button" onClick={call(onUpdate, item)} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {tt('update')}
                      </button>
                    )}
                    {canEdit(item) && (
                      <button type="button" onClick={call(onEdit, item)} className={ACTION}>
                        <Edit3 className="h-4 w-4" aria-hidden="true" /> {tt('edit')}
                      </button>
                    )}
                    <button type="button" onClick={call(onHistory, item)} className={ACTION}>
                      <History className="h-4 w-4" aria-hidden="true" /> {tt('history', { count: passages })}
                    </button>
                    {isAdmin && (
                      <button type="button" onClick={call(onArchive, item)} className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">
                        <Archive className="h-4 w-4" aria-hidden="true" /> {tt('archive')}
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );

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

  const empty = (
    <div className="space-y-3 px-4 py-16 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        {archives ? <Archive className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
      </div>
      <h4 className="text-sm font-bold text-slate-800">{archives ? t('complaints.noArchived') : t('complaints.noFound')}</h4>
      <p className="mx-auto max-w-xs text-xs text-slate-400">{archives ? t('complaints.noArchivedDescription') : t('complaints.noFoundDescription')}</p>
    </div>
  );

  const panelId = (prefix, index) => `reclamations-${prefix}-${index}`;

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-200 dark:bg-white">
      <div className="border-b border-slate-100 px-4 py-3 sm:px-5">{filters}</div>

      {visibleRows.length === 0 ? empty : (
        <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[960px] table-fixed text-left">
              <thead className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="w-[18%] px-5 py-3">{tt('colHousing')}</th>
                  <th scope="col" className="w-[9%] px-3 py-3">{tt('colUrgency')}</th>
                  <th scope="col" className="w-[13%] px-3 py-3">{tt('colTrade')}</th>
                  <th scope="col" className="w-[25%] px-3 py-3">{tt('colDescription')}</th>
                  <th scope="col" className="w-[12%] px-3 py-3">{tt('colStatus')}</th>
                  <th scope="col" className="w-[12%] px-3 py-3">{tt('colReportedBy')}</th>
                  <th scope="col" className="w-[11%] px-5 py-3 text-right"><span className="sr-only">{tt('colActions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row, index) => {
                  const isOpen = expanded.has(row.key);
                  const id = panelId('d', index);
                  return (
                    <Fragment key={row.key}>
                      <tr onClick={toggle(row.key)} className={`h-[72px] cursor-pointer border-t border-slate-100 align-middle transition-colors hover:bg-slate-50 ${isOpen ? 'bg-blue-50/50' : ''}`}>
                        <td className="px-5 py-2">
                          <div className="flex items-center gap-3">
                            <Building2 className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(row)}</p>
                              <p className="truncate text-sm font-bold text-slate-900">{apartmentLabel(row)}</p>
                              <p className="truncate text-[11px] text-slate-500">{housingDetails(row)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2">{urgencyBadge(row.maxUrgency)}</td>
                        <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{tradeList(row)}</div></td>
                        <td className="px-3 py-2">
                          <p className="truncate text-xs text-slate-800" title={row.priorityItem?.observation}>{row.priorityItem?.observation}</p>
                        </td>
                        <td className="px-3 py-2">{counter(row)}</td>
                        <td className="px-3 py-2">
                          <p className="truncate text-xs font-semibold text-slate-800">{row.latestItem?.createdBy}</p>
                          <p className="text-[11px] text-slate-500">{formatDate(row.latestItem?.createdAt, dateLocale)}</p>
                        </td>
                        <td className="px-5 py-2 text-right">{toggleButton(row, isOpen, id)}</td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={7} className="border-t border-slate-100 p-0">{panel(row, id)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-slate-100 lg:hidden">
            {visibleRows.map((row, index) => {
              const isOpen = expanded.has(row.key);
              const id = panelId('m', index);
              return (
                <li key={row.key}>
                  <div onClick={toggle(row.key)} className={`cursor-pointer space-y-2 px-4 py-3 transition-colors hover:bg-slate-50 ${isOpen ? 'bg-blue-50/50' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(row)}</p>
                        <p className="truncate text-sm font-bold text-slate-900">
                          {apartmentLabel(row)}
                          {housingDetails(row) && <span className="font-normal text-slate-500"> · {housingDetails(row)}</span>}
                        </p>
                      </div>
                      {urgencyBadge(row.maxUrgency)}
                    </div>
                    <div className="flex flex-wrap gap-1">{counter(row)}{housingTrades(row, teamLabels).length > 0 && tradeList(row)}</div>
                    <p className="truncate text-xs text-slate-800">{row.priorityItem?.observation}</p>
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">{row.latestItem?.createdBy}</span> · {formatDate(row.latestItem?.createdAt, dateLocale)}
                      </p>
                      {toggleButton(row, isOpen, id)}
                    </div>
                  </div>
                  {isOpen && panel(row, id)}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
