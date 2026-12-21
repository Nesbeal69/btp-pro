import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Building2, CheckCircle2, ChevronRight, Edit3, History, MousePointerClick, RotateCcw } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { buildRows, countByUrgency, filterByUrgency, housingHistory, isDone, URGENCIES, urgencyOf } from './reclamationsModel';

const URGENCY_KEYS = { Critique: 'urgencyCritical', Urgent: 'urgencyUrgent', Normal: 'urgencyNormal' };
const URGENCY_STYLES = {
  Critique: 'border-red-200 bg-red-50 text-red-700',
  Urgent: 'border-orange-200 bg-orange-50 text-orange-700',
  Normal: 'border-slate-200 bg-slate-50 text-slate-700',
};
const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold';
const SECONDARY = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50';

const formatDate = (value, locale) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

// Vue partagée : tableau à gauche, détails de la réclamation sélectionnée à droite (dans le flux) ;
// sur mobile, les détails s'ouvrent en plein écran au toucher d'une carte.
export default function ReclamationsTable({
  groups, view, t, dateLocale, today, teamLabels, canUpdateStatus, canEdit, isAdmin,
  onUpdate, onEdit, onHistory, onHousingHistory, onArchive, onRestore, initialMobileKey = null,
}) {
  const [urgency, setUrgency] = useState('all');
  const [selectedKey, setSelectedKey] = useState(initialMobileKey);
  const [mobileOpen, setMobileOpen] = useState(Boolean(initialMobileKey));
  const archives = view === 'archives';
  const tt = (key, values) => t(`complaints.table.${key}`, values);

  const rows = useMemo(() => buildRows(groups, view), [groups, view]);
  const counts = useMemo(() => countByUrgency(rows), [rows]);
  const visibleRows = useMemo(() => filterByUrgency(rows, urgency), [rows, urgency]);
  // Par défaut (ou si la sélection sort des filtres), la première réclamation de la liste.
  const selected = visibleRows.find(row => row.key === selectedKey) || visibleRows[0] || null;
  const selectedHousing = selected?.housingKey;
  const history = useMemo(() => (selectedHousing ? housingHistory(groups, selectedHousing) : null), [groups, selectedHousing]);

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
  const buildingLabel = group => (group.building ? tt('building', { name: group.building }) : tt('noBuilding'));
  const apartmentLabel = group => tt('apartment', { name: group.apartment || '—' });
  const housingDetails = group => [group.floor ? tt('floor', { floor: group.floor }) : '', group.clientName].filter(Boolean).join(' · ');
  const siblings = row => (row.activeInHousing > 1 ? (
    <span className="shrink-0 rounded-full bg-slate-900 px-1.5 py-px text-[10px] font-bold text-white" title={tt('siblingsTitle', { count: row.activeInHousing })}>
      {tt('siblingsActive', { count: row.activeInHousing })}
    </span>
  ) : null);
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

  const openMobile = key => () => { setSelectedKey(key); setMobileOpen(true); };
  // Boutons d'action : ne déclenchent pas la sélection de la ligne ; sur mobile, ferment le plein écran.
  const call = (action, payload) => event => {
    event.stopPropagation();
    setMobileOpen(false);
    action(payload);
  };

  const detailsBody = row => {
    const { item, group } = row;
    return (
      <>
        <div className="space-y-0.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          {group.clientName && <p>{tt('occupant', { name: group.clientName })}</p>}
          <p>{tt('reportedBy', { name: item.createdBy || '—', date: formatDate(item.createdAt, dateLocale) })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {urgencyBadge(item)}
          {statusBadge(item)}
          {teamLabels(item).length > 0 && tradeBadges(item)}
          {siblings(row)}
        </div>
        {appointment(item)}
        <section className="space-y-2">
          <h4 className="text-sm font-black text-slate-900">{tt('fullDescription')}</h4>
          <p className="whitespace-pre-wrap break-words rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-800 shadow-xs">{item.observation}</p>
        </section>
        {history && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-black text-slate-900">{tt('relatedEvents', { count: history.events.length })}</h4>
              <button type="button" onClick={call(onHousingHistory, history.items)} className="shrink-0 text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline">
                {tt('fullHistory', { count: history.items.length })}
              </button>
            </div>
            <p className="flex flex-wrap gap-1.5">
              {archives ? (
                <span className={`${BADGE} border-slate-200 bg-slate-100 text-slate-700`}>{tt('countArchived', { count: history.items.length })}</span>
              ) : (
                <>
                  <span className={`${BADGE} border-amber-200 bg-amber-50 text-amber-700`}>{tt('countOpen', { count: history.activeCount })}</span>
                  <span className={`${BADGE} border-emerald-200 bg-emerald-50 text-emerald-700`}>{tt('countDone', { count: history.resolvedCount })}</span>
                </>
              )}
            </p>
            <ol className="space-y-2.5 border-l border-slate-200 pl-4">
              {history.events.map(event => {
                const current = event.item === item;
                return (
                  <li key={event.key} className="relative text-xs text-slate-600">
                    <span className={`absolute -left-[20.5px] top-1 h-2 w-2 rounded-full ${current ? 'bg-blue-600' : 'bg-slate-300'}`} aria-hidden="true" />
                    <p className="flex flex-wrap items-center gap-1">
                      <span className="font-semibold text-slate-800">{formatDate(event.date, dateLocale)}</span>
                      <span>· {event.kind === 'created' ? tt('eventCreated') : tt('eventPassage')}{event.author ? ` · ${event.author}` : ''}</span>
                      {event.kind === 'created' && !current && statusBadge(event.item)}
                    </p>
                    {event.text && <p className={`line-clamp-3 break-words ${current ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{event.text}</p>}
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </>
    );
  };

  const detailsFooter = ({ item }) => {
    const passages = (item.passages || []).length;
    const historyButton = (
      <button type="button" onClick={call(onHistory, item)} className={SECONDARY}>
        <History className="h-4 w-4" aria-hidden="true" /> {tt('history', { count: passages })}
      </button>
    );
    if (archives) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          {historyButton}
          {isAdmin && (
            <button type="button" onClick={call(onRestore, item)} className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> {tt('restore')}
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-2">
        {canUpdateStatus(item) && (
          <button type="button" onClick={call(onUpdate, item)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {tt('update')}
          </button>
        )}
        {canEdit(item) && (
          <button type="button" onClick={call(onEdit, item)} className={SECONDARY}>
            <Edit3 className="h-4 w-4" aria-hidden="true" /> {tt('edit')}
          </button>
        )}
        {historyButton}
        {isAdmin && (
          <button type="button" onClick={call(onArchive, item)} className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50">
            <Archive className="h-4 w-4" aria-hidden="true" /> {tt('archive')}
          </button>
        )}
      </div>
    );
  };

  const subtitle = row => [buildingLabel(row.group), apartmentLabel(row.group), row.group.floor ? tt('floor', { floor: row.group.floor }) : ''].filter(Boolean).join(' · ');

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

  const CELL = 'px-2.5 py-2';
  return (
    <div className="lg:flex lg:items-start lg:gap-4">
      <div className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm lg:flex-1 dark:border-slate-200 dark:bg-white">
        <div className="border-b border-slate-100 px-4 py-3">{filters}</div>

        {visibleRows.length === 0 ? empty : (
          <>
            <table className="hidden w-full table-fixed text-left lg:table">
              <thead className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="w-[34%] py-3 pl-4 pr-2.5 xl:w-[21%]">{tt('colHousing')}</th>
                  <th scope="col" className="w-[92px] px-2.5 py-3">{tt('colUrgency')}</th>
                  <th scope="col" className="hidden w-[15%] px-2.5 py-3 xl:table-cell">{tt('colTrade')}</th>
                  <th scope="col" className="px-2.5 py-3">{tt('colDescription')}</th>
                  <th scope="col" className="hidden w-[15%] px-2.5 py-3 xl:table-cell">{tt('colReportedBy')}</th>
                  <th scope="col" className="hidden w-[96px] px-2.5 py-3 2xl:table-cell">{tt('colStatus')}</th>
                  <th scope="col" className="w-[48px] py-3 pl-1 pr-3"><span className="sr-only">{tt('details')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(row => {
                  const active = selected?.key === row.key;
                  return (
                    <tr
                      key={row.key}
                      onClick={() => setSelectedKey(row.key)}
                      aria-selected={active}
                      className={`h-[68px] cursor-pointer align-middle transition-colors ${active ? 'bg-blue-50/70 shadow-[inset_3px_0_0_0_rgb(37_99_235)]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="py-2 pl-4 pr-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Building2 className="hidden h-5 w-5 shrink-0 text-slate-400 xl:block" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(row.group)}</p>
                            <p className="truncate text-sm font-bold text-slate-900">{apartmentLabel(row.group)}</p>
                            <div className="flex min-w-0 items-center gap-1">
                              {housingDetails(row.group) && <span className="truncate text-[11px] text-slate-500">{housingDetails(row.group)}</span>}
                              {siblings(row)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className={CELL}>{urgencyBadge(row.item)}</td>
                      <td className={`hidden xl:table-cell ${CELL}`}><div className="flex min-w-0 flex-wrap gap-1">{tradeBadges(row.item)}</div></td>
                      <td className={CELL}>
                        <p className="line-clamp-2 break-words text-xs leading-snug text-slate-800" title={row.item.observation}>{row.item.observation}</p>
                      </td>
                      <td className={`hidden xl:table-cell ${CELL}`}>
                        <p className="truncate text-xs font-semibold text-slate-800">{row.item.createdBy}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(row.item.createdAt, dateLocale)}</p>
                      </td>
                      <td className={`hidden 2xl:table-cell ${CELL}`}>{statusBadge(row.item)}</td>
                      <td className="py-2 pl-1 pr-3 text-right">
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); setSelectedKey(row.key); }}
                          aria-label={tt('details')}
                          title={tt('details')}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${active ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <ul className="divide-y divide-slate-100 lg:hidden">
              {visibleRows.map(row => (
                <li key={row.key}>
                  <button type="button" onClick={openMobile(row.key)} className="block w-full space-y-2 px-4 py-3 text-left transition-colors active:bg-slate-100">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(row.group)}</span>
                        <span className="block truncate text-sm font-bold text-slate-900">{apartmentLabel(row.group)}</span>
                        <span className="flex min-w-0 items-center gap-1">
                          {housingDetails(row.group) && <span className="truncate text-[11px] text-slate-500">{housingDetails(row.group)}</span>}
                          {siblings(row)}
                        </span>
                      </span>
                      {statusBadge(row.item)}
                    </span>
                    <span className="flex flex-wrap gap-1">{urgencyBadge(row.item)}{teamLabels(row.item).length > 0 && tradeBadges(row.item)}</span>
                    <span className="line-clamp-2 break-words text-xs leading-snug text-slate-800">{row.item.observation}</span>
                    <span className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="min-w-0 truncate"><span className="font-semibold text-slate-700">{row.item.createdBy}</span> · {formatDate(row.item.createdAt, dateLocale)}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <aside
        aria-label={tt('detailsTitle')}
        className="hidden w-[380px] shrink-0 flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] dark:border-slate-200 dark:bg-white"
      >
        {selected ? (
          <>
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-black text-slate-900">{tt('detailsTitle')}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{subtitle(selected)}</p>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">{detailsBody(selected)}</div>
            <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">{detailsFooter(selected)}</div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-slate-400">
            <MousePointerClick className="h-6 w-6" aria-hidden="true" />
            <p className="text-xs font-semibold">{tt('selectPrompt')}</p>
          </div>
        )}
      </aside>

      {mobileOpen && selected && (
        <div className="lg:hidden">
          <Sheet
            placement="full"
            title={tt('detailsTitle')}
            subtitle={subtitle(selected)}
            closeLabel={tt('close')}
            onClose={() => setMobileOpen(false)}
            footer={detailsFooter(selected)}
          >
            {detailsBody(selected)}
          </Sheet>
        </div>
      )}
    </div>
  );
}
