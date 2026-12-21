import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, ChevronRight, Edit3, FolderOpen, History, Layers, MousePointerClick, RotateCcw, Ticket } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { buildRows, countByUrgency, filterByUrgency, housingHistory, isDone, ticketEvents, URGENCIES, urgencyOf } from './reclamationsModel';

const URGENCY_KEYS = { Critique: 'urgencyCritical', Urgent: 'urgencyUrgent', Normal: 'urgencyNormal' };
const URGENCY_STYLES = {
  Critique: 'border-red-200 bg-red-50 text-red-700',
  Urgent: 'border-orange-200 bg-orange-50 text-orange-700',
  Normal: 'border-slate-200 bg-slate-50 text-slate-600',
};
// Accent latéral de couleur par urgence (lignes du tableau, cartes mobiles, tickets du dossier).
const URGENCY_ACCENT = {
  Critique: 'shadow-[inset_4px_0_0_0_rgb(239_68_68)]',
  Urgent: 'shadow-[inset_4px_0_0_0_rgb(251_146_60)]',
  Normal: 'shadow-[inset_4px_0_0_0_rgb(203_213_225)]',
};
const URGENCY_DOT = { Critique: 'bg-red-500', Urgent: 'bg-orange-400', Normal: 'bg-slate-300' };
const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold';
const PRIMARY = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/20 transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
const SECONDARY = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50';
const GHOST = 'inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900';

const formatDate = (value, locale) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

// Vue partagée : tableau à gauche, panneau de détails à droite (dans le flux) ;
// sur mobile, le même panneau s'ouvre par le bas au toucher d'une carte.
export default function ReclamationsTable({
  groups, view, t, dateLocale, today, teamLabels, canUpdateStatus, canEdit, isAdmin,
  onUpdate, onEdit, onHistory, onHousingHistory, onArchive, onRestore,
  initialMobileKey = null, initialPanel = 'ticket',
}) {
  const [urgency, setUrgency] = useState('all');
  const [selectedKey, setSelectedKey] = useState(initialMobileKey);
  const [mobileOpen, setMobileOpen] = useState(Boolean(initialMobileKey));
  const [panel, setPanel] = useState(initialPanel);
  const archives = view === 'archives';
  const tt = (key, values) => t(`complaints.table.${key}`, values);

  const rows = useMemo(() => buildRows(groups, view), [groups, view]);
  const counts = useMemo(() => countByUrgency(rows), [rows]);
  const visibleRows = useMemo(() => filterByUrgency(rows, urgency), [rows, urgency]);
  // Par défaut (ou si la sélection sort des filtres), la première réclamation de la liste.
  const selected = visibleRows.find(row => row.key === selectedKey) || visibleRows[0] || null;
  const selectedHousing = selected?.housingKey;
  const history = useMemo(() => (selectedHousing ? housingHistory(groups, selectedHousing) : null), [groups, selectedHousing]);
  const rowOfItem = useMemo(() => new Map(visibleRows.map(row => [row.item, row])), [visibleRows]);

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
  // Indicateur compact : autres tickets (actifs ou résolus) du même logement.
  const others = row => {
    const count = row.othersActive + row.othersResolved;
    if (count <= 0) return null;
    const label = tt('othersTitle', { active: row.othersActive, resolved: row.othersResolved });
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-px text-[10px] font-bold tabular-nums ${row.othersActive > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}
        title={label}
        aria-label={label}
      >
        <Layers className="h-3 w-3" aria-hidden="true" />{tt('others', { count })}
      </span>
    );
  };
  const appointment = item => {
    if (archives || isDone(item) || !item.hasRdv || !item.rdvDate) return null;
    const overdue = item.rdvDate < today;
    const isToday = item.rdvDate === today;
    const date = isToday ? t('common.today') : new Date(`${item.rdvDate}T00:00:00`).toLocaleDateString(dateLocale, { day: '2-digit', month: 'short' });
    return (
      <span className={`inline-flex w-fit items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${overdue ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>
        {overdue ? t('complaints.overdue') : t('complaints.upcoming')} · {date}{item.rdvTime ? ` ${item.rdvTime}` : ''}
      </span>
    );
  };

  const choose = key => { setSelectedKey(key); setPanel('ticket'); };
  const openMobile = key => () => { choose(key); setMobileOpen(true); };
  // Boutons d'action : ne déclenchent pas la sélection de la ligne ; sur mobile, ferment le panneau.
  const call = (action, payload) => event => {
    event.stopPropagation();
    setMobileOpen(false);
    action(payload);
  };

  const timeline = (events, currentItem) => (
    <ol className="relative space-y-3 pl-5 before:absolute before:bottom-1 before:left-[5px] before:top-1 before:w-px before:bg-slate-200">
      {events.map(event => {
        const done = event.kind === 'passage' && event.status === 'Fait';
        const highlighted = currentItem && event.item === currentItem;
        const dot = event.kind === 'created' ? 'border-blue-500 bg-white' : done ? 'border-emerald-500 bg-emerald-500' : 'border-slate-400 bg-white';
        return (
          <li key={event.key} className="relative text-xs">
            <span className={`absolute -left-5 top-0.5 h-[11px] w-[11px] rounded-full border-2 ${dot}`} aria-hidden="true" />
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500">
              <span className="font-semibold tabular-nums text-slate-800">{formatDate(event.date, dateLocale)}</span>
              <span>{event.kind === 'created' ? tt('eventCreated') : tt('eventPassage')}</span>
              {event.author && <span>· {event.author}</span>}
            </p>
            {event.text && (
              <p className={`mt-0.5 line-clamp-3 break-words leading-snug ${highlighted ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{event.text}</p>
            )}
          </li>
        );
      })}
    </ol>
  );

  const sectionTitle = text => <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{text}</h4>;

  const ticketPanel = row => {
    const { item, group } = row;
    return (
      <div className="space-y-5">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          {group.clientName && (
            <>
              <dt className="text-slate-500">{tt('occupantLabel')}</dt>
              <dd className="truncate font-semibold text-slate-800">{group.clientName}</dd>
            </>
          )}
          <dt className="text-slate-500">{tt('reportedByLabel')}</dt>
          <dd className="truncate font-semibold text-slate-800">
            {item.createdBy || '—'} <span className="font-normal tabular-nums text-slate-500">· {formatDate(item.createdAt, dateLocale)}</span>
          </dd>
        </dl>
        <div className="flex flex-wrap items-center gap-1.5">
          {urgencyBadge(item)}
          {statusBadge(item)}
          {teamLabels(item).length > 0 && tradeBadges(item)}
          {appointment(item)}
        </div>
        <section className="space-y-2">
          {sectionTitle(tt('fullDescription'))}
          <p className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-800">{item.observation}</p>
        </section>
        <section className="space-y-3">
          {sectionTitle(tt('ticketTimeline', { count: (item.passages || []).length }))}
          {timeline(ticketEvents(item))}
        </section>
      </div>
    );
  };

  const housingTicket = item => {
    const row = rowOfItem.get(item);
    const current = selected?.item === item;
    const content = (
      <>
        <span className="flex flex-wrap items-center gap-1.5">
          {urgencyBadge(item)}
          {statusBadge(item)}
          <span className="ml-auto text-[11px] tabular-nums text-slate-500">{formatDate(item.createdAt, dateLocale)}</span>
        </span>
        <span className="mt-1.5 line-clamp-2 break-words text-xs leading-snug text-slate-800">{item.observation}</span>
      </>
    );
    const base = `block w-full rounded-xl border bg-white py-2.5 pl-4 pr-3 text-left ${URGENCY_ACCENT[urgencyOf(item)]} ${current ? 'border-blue-300 ring-1 ring-blue-200' : 'border-slate-200'}`;
    return (
      <li key={item.firestoreId || item.createdAt}>
        {row && !current ? (
          <button type="button" onClick={() => choose(row.key)} className={`${base} transition-colors hover:border-slate-300 hover:bg-slate-50`}>{content}</button>
        ) : (
          <div className={base} aria-current={current || undefined}>{content}</div>
        )}
      </li>
    );
  };

  const housingPanel = () => {
    const active = history.items.filter(item => !isDone(item));
    const resolved = history.items.filter(isDone);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {archives ? (
            <span className={`${BADGE} border-slate-200 bg-slate-100 text-slate-700`}>{tt('countArchived', { count: history.items.length })}</span>
          ) : (
            <>
              <span className={`${BADGE} border-amber-200 bg-amber-50 tabular-nums text-amber-700`}>{tt('countOpen', { count: history.activeCount })}</span>
              <span className={`${BADGE} border-emerald-200 bg-emerald-50 tabular-nums text-emerald-700`}>{tt('countDone', { count: history.resolvedCount })}</span>
            </>
          )}
          <button type="button" onClick={call(onHousingHistory, history.items)} className="ml-auto text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline">
            {tt('fullHistory', { count: history.items.length })}
          </button>
        </div>
        {archives ? (
          <section className="space-y-2">
            {sectionTitle(tt('archivedSection', { count: history.items.length }))}
            <ul className="space-y-2">{history.items.map(housingTicket)}</ul>
          </section>
        ) : (
          <>
            {active.length > 0 && (
              <section className="space-y-2">
                {sectionTitle(tt('activeSection', { count: active.length }))}
                <ul className="space-y-2">{active.map(housingTicket)}</ul>
              </section>
            )}
            {resolved.length > 0 && (
              <section className="space-y-2">
                {sectionTitle(tt('resolvedSection', { count: resolved.length }))}
                <ul className="space-y-2">{resolved.map(housingTicket)}</ul>
              </section>
            )}
          </>
        )}
        <section className="space-y-3">
          {sectionTitle(tt('housingTimeline', { count: history.events.length }))}
          {timeline(history.events, selected?.item)}
        </section>
      </div>
    );
  };

  const panelTabs = () => (
    <div role="tablist" aria-label={tt('panelView')} className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
      {[['ticket', Ticket, tt('tabTicket')], ['housing', FolderOpen, tt('tabHousing', { count: history?.items.length || 0 })]].map(([value, Icon, label]) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={panel === value}
          onClick={() => setPanel(value)}
          className={`inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition-colors ${panel === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="truncate tabular-nums">{label}</span>
        </button>
      ))}
    </div>
  );

  const panelBody = row => (
    <div role="tabpanel">{panel === 'housing' && history ? housingPanel() : ticketPanel(row)}</div>
  );

  // Barre d'actions : Mettre à jour (primaire), Modifier (secondaire), Historique, puis Archiver (admin) en fin de barre.
  const actionBar = ({ item }) => {
    const passages = (item.passages || []).length;
    const historyButton = (
      <button type="button" onClick={call(onHistory, item)} className={GHOST} title={tt('history', { count: passages })} aria-label={tt('history', { count: passages })}>
        <History className="h-4 w-4" aria-hidden="true" /><span className="tabular-nums">{passages}</span>
      </button>
    );
    if (archives) {
      return (
        <div className="flex items-center gap-2">
          {historyButton}
          {isAdmin && (
            <button type="button" onClick={call(onRestore, item)} className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> {tt('restore')}
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2">
        {canUpdateStatus(item) && (
          <button type="button" onClick={call(onUpdate, item)} className={PRIMARY}>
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
          <button
            type="button"
            onClick={call(onArchive, item)}
            className="ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-transparent text-red-600 transition-colors hover:border-red-200 hover:bg-red-50"
            title={tt('archive')}
            aria-label={tt('archive')}
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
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
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${urgency === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
        >
          {value !== 'all' && <span className={`h-2 w-2 rounded-full ${URGENCY_DOT[value]}`} aria-hidden="true" />}
          {value === 'all' ? tt('urgencyAll') : tt(URGENCY_KEYS[value])}
          <span className="tabular-nums text-slate-400">{counts[value]}</span>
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
    <div className="rounded-[28px] bg-slate-100 p-2 ring-1 ring-slate-200/80 sm:p-3 lg:flex lg:items-start lg:gap-3">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:flex-1 dark:border-slate-200 dark:bg-white">
        <div className="border-b border-slate-200 px-3 py-2.5 sm:px-4">{filters}</div>

        {visibleRows.length === 0 ? empty : (
          <>
            <table className="hidden w-full table-fixed text-left lg:table">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="w-[34%] py-2.5 pl-5 pr-2.5 xl:w-[21%]">{tt('colHousing')}</th>
                  <th scope="col" className="w-[92px] px-2.5 py-2.5">{tt('colUrgency')}</th>
                  <th scope="col" className="hidden w-[15%] px-2.5 py-2.5 xl:table-cell">{tt('colTrade')}</th>
                  <th scope="col" className="px-2.5 py-2.5">{tt('colDescription')}</th>
                  <th scope="col" className="hidden w-[15%] px-2.5 py-2.5 xl:table-cell">{tt('colReportedBy')}</th>
                  <th scope="col" className="hidden w-[96px] px-2.5 py-2.5 2xl:table-cell">{tt('colStatus')}</th>
                  <th scope="col" className="w-[44px] py-2.5 pl-1 pr-3"><span className="sr-only">{tt('details')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(row => {
                  const active = selected?.key === row.key;
                  return (
                    <tr
                      key={row.key}
                      onClick={() => choose(row.key)}
                      aria-selected={active}
                      className={`h-[68px] cursor-pointer align-middle transition-colors ${active ? 'bg-blue-50 [&>td]:border-y [&>td]:border-blue-200' : 'hover:bg-slate-50'}`}
                    >
                      <td className={`py-2 pl-5 pr-2.5 ${URGENCY_ACCENT[urgencyOf(row.item)]}`}>
                        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(row.group)}</p>
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className={`truncate text-sm font-bold tabular-nums ${active ? 'text-blue-900' : 'text-slate-900'}`}>{apartmentLabel(row.group)}</p>
                          {others(row)}
                        </div>
                        {housingDetails(row.group) && <p className="truncate text-[11px] tabular-nums text-slate-500">{housingDetails(row.group)}</p>}
                      </td>
                      <td className={CELL}>{urgencyBadge(row.item)}</td>
                      <td className={`hidden xl:table-cell ${CELL}`}><div className="flex min-w-0 flex-wrap gap-1">{tradeBadges(row.item)}</div></td>
                      <td className={CELL}>
                        <p className="line-clamp-2 break-words text-xs leading-snug text-slate-800" title={row.item.observation}>{row.item.observation}</p>
                      </td>
                      <td className={`hidden xl:table-cell ${CELL}`}>
                        <p className="truncate text-xs font-semibold text-slate-800">{row.item.createdBy}</p>
                        <p className="text-[11px] tabular-nums text-slate-500">{formatDate(row.item.createdAt, dateLocale)}</p>
                      </td>
                      <td className={`hidden 2xl:table-cell ${CELL}`}>{statusBadge(row.item)}</td>
                      <td className="py-2 pl-1 pr-3 text-right">
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); choose(row.key); }}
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

            <ul className="space-y-2 bg-slate-50 p-2 lg:hidden">
              {visibleRows.map(row => (
                <li key={row.key}>
                  <button
                    type="button"
                    onClick={openMobile(row.key)}
                    className={`block w-full space-y-2 rounded-xl border border-slate-200 bg-white py-3 pl-5 pr-3 text-left transition-colors active:bg-slate-50 ${URGENCY_ACCENT[urgencyOf(row.item)]}`}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">{buildingLabel(row.group)}</span>
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-sm font-bold tabular-nums text-slate-900">{apartmentLabel(row.group)}</span>
                          {others(row)}
                        </span>
                        {housingDetails(row.group) && <span className="block truncate text-[11px] tabular-nums text-slate-500">{housingDetails(row.group)}</span>}
                      </span>
                      {statusBadge(row.item)}
                    </span>
                    <span className="flex flex-wrap gap-1">{urgencyBadge(row.item)}{teamLabels(row.item).length > 0 && tradeBadges(row.item)}</span>
                    <span className="line-clamp-2 break-words text-xs leading-snug text-slate-800">{row.item.observation}</span>
                    <span className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="min-w-0 truncate"><span className="font-semibold text-slate-700">{row.item.createdBy}</span> · <span className="tabular-nums">{formatDate(row.item.createdAt, dateLocale)}</span></span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <aside
        aria-label={tt('detailsTitle')}
        className="hidden w-[380px] shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg shadow-slate-900/[0.06] lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] dark:border-slate-200 dark:bg-white"
      >
        {selected ? (
          <>
            <header className="shrink-0 space-y-3 border-b border-slate-200 px-5 pb-3 pt-4">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{tt('detailsTitle')}</p>
                <h3 className="truncate text-base font-black tabular-nums text-slate-900">{subtitle(selected)}</h3>
              </div>
              {panelTabs()}
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{panelBody(selected)}</div>
            <footer className="sticky bottom-0 shrink-0 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-6px_16px_-12px_rgba(15,23,42,0.25)] backdrop-blur">
              {actionBar(selected)}
            </footer>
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
            placement="side"
            title={subtitle(selected)}
            subtitle={tt('detailsTitle')}
            closeLabel={tt('close')}
            onClose={() => setMobileOpen(false)}
            footer={actionBar(selected)}
          >
            <div className="sticky -top-4 z-10 -mx-5 -mt-4 border-b border-slate-100 bg-white px-5 pb-3 pt-4">{panelTabs()}</div>
            {panelBody(selected)}
          </Sheet>
        </div>
      )}
    </div>
  );
}
