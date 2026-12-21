import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Building2, CheckCircle2, Edit3, History, Info, RotateCcw } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { buildRows, countByUrgency, filterByUrgency, relatedEvents, URGENCIES, urgencyOf } from './reclamationsModel';

const URGENCY_KEYS = { Critique: 'urgencyCritical', Urgent: 'urgencyUrgent', Normal: 'urgencyNormal' };
const URGENCY_STYLES = {
  Critique: 'border-red-200 bg-red-50 text-red-700',
  Urgent: 'border-orange-200 bg-orange-50 text-orange-700',
  Normal: 'border-slate-200 bg-slate-50 text-slate-700',
};
const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold';
const ICON_BUTTON = 'rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800';

const formatDate = (value, locale) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

export default function ReclamationsTable({
  groups, view, t, dateLocale, today, teamLabels, canUpdateStatus, canEdit, isAdmin,
  onUpdate, onEdit, onHistory, onArchive, onRestore,
}) {
  const [urgency, setUrgency] = useState('all');
  const [selectedKey, setSelectedKey] = useState(null);
  const archives = view === 'archives';
  const tt = (key, values) => t(`complaints.table.${key}`, values);

  const rows = useMemo(() => buildRows(groups, view), [groups, view]);
  const counts = useMemo(() => countByUrgency(rows), [rows]);
  const visibleRows = useMemo(() => filterByUrgency(rows, urgency), [rows, urgency]);
  const selected = selectedKey ? rows.find(row => row.key === selectedKey) : null;

  const urgencyLabel = item => tt(URGENCY_KEYS[urgencyOf(item)]);
  const statusBadge = item => {
    if (archives) return <span className={`${BADGE} border-slate-200 bg-slate-100 text-slate-700`}>{tt('statusArchived')}</span>;
    if (item.status === 'Fait') return <span className={`${BADGE} border-emerald-200 bg-emerald-50 text-emerald-700`}>{tt('statusDone')}</span>;
    return <span className={`${BADGE} border-amber-200 bg-amber-50 text-amber-700`}>{tt('statusOpen')}</span>;
  };
  const urgencyBadge = item => <span className={`${BADGE} ${URGENCY_STYLES[urgencyOf(item)]}`}>{urgencyLabel(item)}</span>;
  const tradeBadges = item => {
    const labels = teamLabels(item);
    if (!labels.length) return <span className="text-xs text-slate-400">—</span>;
    return labels.map(label => (
      <span key={label} className={`${BADGE} max-w-full truncate border-violet-200 bg-violet-50 text-violet-700`} title={label}>{label}</span>
    ));
  };
  const buildingLabel = group => (group.building ? tt('building', { name: group.building }) : tt('noBuilding'));
  const apartmentLabel = group => tt('apartment', { name: group.apartment });
  const floorLabel = group => (group.floor ? tt('floor', { floor: group.floor }) : '');
  const appointment = item => {
    if (archives || item.status === 'Fait' || !item.hasRdv || !item.rdvDate) return null;
    const overdue = item.rdvDate < today;
    const isToday = item.rdvDate === today;
    const date = isToday ? t('common.today') : new Date(`${item.rdvDate}T00:00:00`).toLocaleDateString(dateLocale, { day: '2-digit', month: 'short' });
    return (
      <span className={`mt-1 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${overdue ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>
        {overdue ? t('complaints.overdue') : t('complaints.upcoming')} · {date}{item.rdvTime ? ` ${item.rdvTime}` : ''}
      </span>
    );
  };

  // Le tiroir se ferme avant d'ouvrir une autre fenêtre (statut, modification, historique, confirmation).
  const run = (action, item) => event => {
    event?.stopPropagation();
    setSelectedKey(null);
    action(item);
  };
  const open = key => event => { event?.stopPropagation(); setSelectedKey(key); };

  const rowActions = (item, key) => (
    <div className="flex items-center justify-end gap-1">
      <button type="button" onClick={open(key)} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-700">
        <Info className="h-3.5 w-3.5" aria-hidden="true" /> {tt('details')}
      </button>
      {archives ? (
        <>
          <button type="button" onClick={run(onHistory, item)} className={ICON_BUTTON} title={tt('history', { count: (item.passages || []).length })} aria-label={tt('history', { count: (item.passages || []).length })}>
            <History className="h-4 w-4" aria-hidden="true" />
          </button>
          {isAdmin && (
            <button type="button" onClick={run(onRestore, item)} className={ICON_BUTTON} title={tt('restore')} aria-label={tt('restore')}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </>
      ) : (
        <>
          {canEdit(item) && (
            <button type="button" onClick={run(onEdit, item)} className={ICON_BUTTON} title={tt('edit')} aria-label={tt('edit')}>
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          {isAdmin && (
            <button type="button" onClick={run(onArchive, item)} className={ICON_BUTTON} title={tt('archive')} aria-label={tt('archive')}>
              <Archive className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </>
      )}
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

  const events = selected ? relatedEvents(selected.item, selected.group) : [];
  const selectedItem = selected?.item;

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-200 dark:bg-white">
      <div className="border-b border-slate-100 px-4 py-3 sm:px-5">{filters}</div>

      {visibleRows.length === 0 ? empty : (
        <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[960px] table-fixed text-left">
              <thead className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="w-[17%] px-5 py-3">{tt('colHousing')}</th>
                  <th scope="col" className="w-[10%] px-3 py-3">{tt('colUrgency')}</th>
                  <th scope="col" className="w-[12%] px-3 py-3">{tt('colTrade')}</th>
                  <th scope="col" className="w-[25%] px-3 py-3">{tt('colDescription')}</th>
                  <th scope="col" className="w-[13%] px-3 py-3">{tt('colReportedBy')}</th>
                  <th scope="col" className="w-[9%] px-3 py-3">{tt('colStatus')}</th>
                  <th scope="col" className="w-[14%] px-5 py-3 text-right">{tt('colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(({ key, item, group }) => (
                  <tr
                    key={key}
                    onClick={open(key)}
                    className={`h-[76px] cursor-pointer align-middle transition-colors hover:bg-slate-50 ${selectedKey === key ? 'bg-blue-50/60' : ''}`}
                  >
                    <td className="px-5 py-2">
                      <div className="flex items-center gap-3">
                        <Building2 className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(group)}</p>
                          <p className="truncate text-sm font-bold text-slate-900">{apartmentLabel(group)}</p>
                          <p className="truncate text-[11px] text-slate-500">{[floorLabel(group), group.clientName].filter(Boolean).join(' · ')}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">{urgencyBadge(item)}</td>
                    <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{tradeBadges(item)}</div></td>
                    <td className="px-3 py-2">
                      <p className="line-clamp-2 break-words text-xs leading-snug text-slate-800" title={item.observation}>{item.observation}</p>
                      {appointment(item)}
                    </td>
                    <td className="px-3 py-2">
                      <p className="truncate text-xs font-semibold text-slate-800">{item.createdBy}</p>
                      <p className="text-[11px] text-slate-500">{formatDate(item.createdAt, dateLocale)}</p>
                    </td>
                    <td className="px-3 py-2">{statusBadge(item)}</td>
                    <td className="px-5 py-2">{rowActions(item, key)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-slate-100 lg:hidden">
            {visibleRows.map(({ key, item, group }) => (
              <li key={key} onClick={open(key)} className="cursor-pointer space-y-2 px-4 py-3 transition-colors hover:bg-slate-50">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(group)}</p>
                    <p className="truncate text-sm font-bold text-slate-900">
                      {apartmentLabel(group)}
                      {(group.floor || group.clientName) && (
                        <span className="font-normal text-slate-500"> · {[floorLabel(group), group.clientName].filter(Boolean).join(' · ')}</span>
                      )}
                    </p>
                  </div>
                  {statusBadge(item)}
                </div>
                <div className="flex flex-wrap gap-1">{urgencyBadge(item)}{teamLabels(item).length > 0 && tradeBadges(item)}</div>
                <p className="line-clamp-2 break-words text-xs leading-snug text-slate-800">{item.observation}</p>
                {appointment(item)}
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">{item.createdBy}</span> · {formatDate(item.createdAt, dateLocale)}
                  </p>
                  {rowActions(item, key)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {selected && (
        <Sheet
          placement="side"
          lightBackdrop
          title={tt('detailsTitle')}
          subtitle={[buildingLabel(selected.group), apartmentLabel(selected.group), floorLabel(selected.group)].filter(Boolean).join(' · ')}
          closeLabel={tt('close')}
          onClose={() => setSelectedKey(null)}
          footer={(
            <div className="flex flex-wrap items-center gap-2">
              {archives ? (
                <>
                  <button type="button" onClick={run(onHistory, selectedItem)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                    <History className="h-4 w-4" aria-hidden="true" /> {tt('history', { count: (selectedItem.passages || []).length })}
                  </button>
                  {isAdmin && (
                    <button type="button" onClick={run(onRestore, selectedItem)} className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                      <RotateCcw className="h-4 w-4" aria-hidden="true" /> {tt('restore')}
                    </button>
                  )}
                </>
              ) : (
                <>
                  {canUpdateStatus(selectedItem) && (
                    <button type="button" onClick={run(onUpdate, selectedItem)} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {tt('update')}
                    </button>
                  )}
                  {canEdit(selectedItem) && (
                    <button type="button" onClick={run(onEdit, selectedItem)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                      <Edit3 className="h-4 w-4" aria-hidden="true" /> {tt('edit')}
                    </button>
                  )}
                  <button type="button" onClick={run(onHistory, selectedItem)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                    <History className="h-4 w-4" aria-hidden="true" /> {tt('history', { count: (selectedItem.passages || []).length })}
                  </button>
                  {isAdmin && (
                    <button type="button" onClick={run(onArchive, selectedItem)} className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50">
                      <Archive className="h-4 w-4" aria-hidden="true" /> {tt('archive')}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        >
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            {selected.group.clientName && <p>{tt('occupant', { name: selected.group.clientName })}</p>}
            <p>{tt('reportedBy', { name: selectedItem.createdBy || '—', date: formatDate(selectedItem.createdAt, dateLocale) })}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {urgencyBadge(selectedItem)}
            {statusBadge(selectedItem)}
            {teamLabels(selectedItem).length > 0 && tradeBadges(selectedItem)}
          </div>
          {appointment(selectedItem)}
          <section className="space-y-2">
            <h4 className="text-sm font-black text-slate-900">{tt('fullDescription')}</h4>
            <p className="whitespace-pre-wrap break-words rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-800">{selectedItem.observation}</p>
          </section>
          <section className="space-y-2">
            <h4 className="text-sm font-black text-slate-900">{tt('relatedEvents', { count: events.length })}</h4>
            {events.length === 0 ? (
              <p className="text-xs text-slate-400">{tt('noEvents')}</p>
            ) : (
              <ol className="space-y-2 border-l border-slate-200 pl-4">
                {events.map(event => (
                  <li key={event.key} className="relative text-xs text-slate-600">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-slate-300" aria-hidden="true" />
                    <span className="font-semibold text-slate-800">{formatDate(event.date, dateLocale)}</span>
                    {' · '}
                    {event.kind === 'reclamation' ? tt('eventReclamation') : tt('eventPassage')}
                    {event.author && ` · ${event.author}`}
                    {event.text && <span className="block break-words text-slate-700">{event.text}</span>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </Sheet>
      )}
    </div>
  );
}
