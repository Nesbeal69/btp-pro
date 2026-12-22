import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Archive, CalendarClock, CheckCircle2, ChevronRight, Edit3, History, Layers, Maximize2, Minimize2,
  MousePointerClick, RotateCcw, Wrench,
} from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { normalizeFieldText, toParagraphs } from '../../utils/fieldText';
import { buildRows, countByUrgency, filterByUrgency, housingHistory, isDone, ticketEvents, URGENCIES, urgencyOf } from './reclamationsModel';
import { activeFilterCount, displayValue, emptyClaimFilters, extractClaimFacets, filterRowsByClaimFilters, filterRowsBySearch, parseClaimFilters } from './claimFilters';
import ClaimFiltersToolbar from './ClaimFiltersToolbar';

const URGENCY_KEYS = { Critique: 'urgencyCritical', Urgent: 'urgencyUrgent', Normal: 'urgencyNormal' };
// Couleurs ciblées : rouge = Critique, orange = Urgent, ambre = en cours, vert = résolu, indigo = corps d'état.
const URGENCY_CHIP = {
  Critique: 'bg-red-50 text-red-700 ring-red-200',
  Urgent: 'bg-orange-50 text-orange-700 ring-orange-200',
  Normal: 'bg-slate-50 text-slate-600 ring-slate-200',
};
const URGENCY_DOT = { Critique: 'bg-red-500', Urgent: 'bg-orange-400', Normal: 'bg-slate-300' };
const URGENCY_EDGE = {
  Critique: 'shadow-[inset_3px_0_0_0_rgb(239_68_68)]',
  Urgent: 'shadow-[inset_3px_0_0_0_rgb(251_146_60)]',
  Normal: 'shadow-[inset_3px_0_0_0_rgb(226_232_240)]',
};
const URGENCY_BAR = { Critique: 'bg-red-500', Urgent: 'bg-orange-400', Normal: 'bg-slate-200' };
const TIMELINE_LIMIT = 3;

// Filtres mémorisés par chantier ; sans stockage disponible, aucun filtre.
const readStoredFilters = storageKey => {
  if (!storageKey || typeof window === 'undefined') return emptyClaimFilters();
  try { return parseClaimFilters(window.localStorage.getItem(storageKey)); } catch { return emptyClaimFilters(); }
};
const writeStoredFilters = (storageKey, filters) => {
  if (!storageKey || typeof window === 'undefined') return;
  try {
    if (activeFilterCount(filters)) window.localStorage.setItem(storageKey, JSON.stringify(filters));
    else window.localStorage.removeItem(storageKey);
  } catch {
    // Stockage indisponible (navigation privée) : les filtres restent pour la session.
  }
};

const formatDate = (value, locale) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

// Affichage : « split » (tableau + fiche à droite) ou « fullpage » (fiche seule, avec fil d'Ariane).
// Double-clic sur une ligne ou bouton Agrandir : pleine page ; la sélection et l'onglet sont conservés.
export default function ReclamationsTable({
  groups, view, t, dateLocale, today, teamLabels, canUpdateStatus, canEdit, isAdmin,
  onUpdate, onEdit, onHistory, onHousingHistory, onArchive, onRestore,
  initialMobileKey = null, initialPanel = 'ticket', initialDisplay = 'split', filterStorageKey = null, initialFilters = null,
  search: controlledSearch, onSearchChange,
}) {
  const [urgency, setUrgency] = useState('all');
  // Recherche générale : pilotée par la page si elle la fournit, sinon locale.
  const [localSearch, setLocalSearch] = useState('');
  const search = onSearchChange ? (controlledSearch || '') : localSearch;
  const setSearch = onSearchChange || setLocalSearch;
  // Filtres par facettes, propres à chaque chantier : changer de chantier recharge les siens.
  const [filterState, setFilterState] = useState(() => ({ key: filterStorageKey, filters: initialFilters || readStoredFilters(filterStorageKey) }));
  if (filterState.key !== filterStorageKey) setFilterState({ key: filterStorageKey, filters: readStoredFilters(filterStorageKey) });
  const claimFilters = filterState.filters;
  const setClaimFilters = filters => {
    setFilterState({ key: filterStorageKey, filters });
    writeStoredFilters(filterStorageKey, filters);
  };
  const [selectedKey, setSelectedKey] = useState(initialMobileKey);
  const [mobileOpen, setMobileOpen] = useState(Boolean(initialMobileKey));
  const [panel, setPanel] = useState(initialPanel);
  const [display, setDisplay] = useState(initialDisplay);
  const rootRef = useRef(null);
  const archives = view === 'archives';
  const tt = (key, values) => t(`complaints.table.${key}`, values);

  // Onglet (rows), recherche, puis facettes, puis urgence ; les compteurs suivent les filtres actifs.
  const allRows = useMemo(() => buildRows(groups, view), [groups, view]);
  const rows = useMemo(() => filterRowsBySearch(allRows, search, teamLabels), [allRows, search, teamLabels]);
  const facets = useMemo(() => extractClaimFacets(filterByUrgency(rows, urgency), claimFilters, teamLabels), [rows, urgency, claimFilters, teamLabels]);
  const filteredRows = useMemo(() => filterRowsByClaimFilters(rows, claimFilters, teamLabels), [rows, claimFilters, teamLabels]);
  const filtering = activeFilterCount(claimFilters) > 0;
  const counts = useMemo(() => countByUrgency(filteredRows), [filteredRows]);
  const visibleRows = useMemo(() => filterByUrgency(filteredRows, urgency), [filteredRows, urgency]);
  // Par défaut (ou si la sélection sort des filtres), la première réclamation de la liste.
  const selected = visibleRows.find(row => row.key === selectedKey) || visibleRows[0] || null;
  const selectedHousing = selected?.housingKey;
  const history = useMemo(() => (selectedHousing ? housingHistory(groups, selectedHousing) : null), [groups, selectedHousing]);
  const rowOfItem = useMemo(() => new Map(visibleRows.map(row => [row.item, row])), [visibleRows]);
  const fullpage = display === 'fullpage' && Boolean(selected);

  // Pleine page : remonte en haut de la zone, Échap ramène à la liste.
  useEffect(() => {
    if (!fullpage) return undefined;
    rootRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    // Une fenêtre ouverte par-dessus (Sheet) garde la main sur Échap.
    const onKeyDown = event => {
      if (event.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) setDisplay('split');
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [fullpage]);

  const urgencyChip = item => {
    const value = urgencyOf(item);
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${URGENCY_CHIP[value]}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${URGENCY_DOT[value]}`} aria-hidden="true" />
        {tt(URGENCY_KEYS[value])}
      </span>
    );
  };
  const statusIndicator = item => {
    if (archives) return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-slate-400" aria-hidden="true" />{tt('statusArchived')}</span>;
    if (isDone(item)) return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />{tt('statusDone')}</span>;
    return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />{tt('statusOpen')}</span>;
  };
  const tradeText = item => teamLabels(item).join(', ');
  const tradeIndicator = item => (tradeText(item) ? (
    <span className="inline-flex min-w-0 items-center gap-1 text-xs font-medium text-indigo-700" title={tradeText(item)}>
      <Wrench className="h-3.5 w-3.5 shrink-0 text-indigo-400" aria-hidden="true" /><span className="truncate">{tradeText(item)}</span>
    </span>
  ) : <span className="text-xs text-slate-400">—</span>);
  // « Bâtiment 23 » saisi en entier ne devient pas « Bâtiment Bâtiment 23 ».
  const buildingLabel = group => (group.building ? tt('building', { name: displayValue('buildings', group.building) }) : tt('noBuilding'));
  const apartmentLabel = group => tt('apartment', { name: displayValue('housings', group.apartment) || '—' });
  const floorLabel = group => (group.floor ? tt('floor', { floor: displayValue('floors', group.floor) }) : '');
  // Autres tickets (actifs ou résolus) du même logement.
  const others = row => {
    const count = row.othersActive + row.othersResolved;
    if (count <= 0) return null;
    const label = tt('othersTitle', { active: row.othersActive, resolved: row.othersResolved });
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1 text-[11px] font-semibold tabular-nums ${row.othersActive > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}`}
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
    const date = item.rdvDate === today
      ? t('common.today')
      : new Date(`${item.rdvDate}T00:00:00`).toLocaleDateString(dateLocale, { weekday: 'short', day: '2-digit', month: 'short' });
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${overdue ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-blue-50 text-blue-700 ring-blue-200'}`}>
        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
        {overdue ? `${t('complaints.overdue')} · ` : ''}{date}{item.rdvTime ? ` · ${item.rdvTime}` : ''}
      </span>
    );
  };

  // Une autre réclamation repart sur l'onglet Ticket ; la même garde l'onglet actif.
  const choose = key => { if (key !== selected?.key) setPanel('ticket'); setSelectedKey(key); };
  const openFullpage = key => { if (key) setSelectedKey(key); setMobileOpen(false); setDisplay('fullpage'); };
  const openMobile = key => () => { choose(key); setMobileOpen(true); };
  // Boutons d'action : ne déclenchent pas la sélection de la ligne ; sur mobile, ferment le panneau.
  const call = (action, payload) => event => {
    event.stopPropagation();
    setMobileOpen(false);
    action(payload);
  };

  const sectionTitle = text => <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{text}</h4>;

  // Historique court : le signalement (sans répéter la description), puis les derniers passages.
  const ticketTimeline = item => {
    const events = ticketEvents(item);
    const created = events.find(event => event.kind === 'created');
    const passages = events.filter(event => event.kind === 'passage');
    const shown = passages.slice(-TIMELINE_LIMIT);
    const hidden = passages.length - shown.length;
    const entries = [...(hidden > 0 ? [] : [created]), ...shown].filter(Boolean);
    return (
      <section className="space-y-3">
        {sectionTitle(tt('ticketTimeline'))}
        <ol className="relative space-y-4 pl-5 before:absolute before:bottom-1.5 before:left-[4px] before:top-1.5 before:w-px before:bg-slate-200">
          {entries.map(event => {
            const done = event.kind === 'passage' && event.status === 'Fait';
            const dot = event.kind === 'created' ? 'bg-blue-500 ring-blue-100' : done ? 'bg-emerald-500 ring-emerald-100' : 'bg-amber-400 ring-amber-100';
            return (
              <li key={event.key} className="relative text-sm">
                <span className={`absolute -left-5 top-1.5 h-[9px] w-[9px] rounded-full ring-4 ${dot}`} aria-hidden="true" />
                <p className="text-xs text-slate-500">
                  <span className="font-semibold tabular-nums text-slate-800">{formatDate(event.date, dateLocale)}</span>
                  {' · '}
                  {event.kind === 'created' ? tt('eventCreatedBy', { name: event.author || '—' }) : `${tt('eventPassage')}${event.author ? ` · ${event.author}` : ''}`}
                </p>
                {event.kind === 'passage' && event.text && (
                  <p className="mt-1 break-words leading-relaxed text-slate-700">{normalizeFieldText(event.text)}</p>
                )}
              </li>
            );
          })}
        </ol>
        {hidden > 0 && (
          <button type="button" onClick={call(onHistory, item)} className="text-xs font-semibold text-blue-700 underline-offset-2 hover:text-blue-900 hover:underline">
            {tt('showAllSteps', { count: passages.length })}
          </button>
        )}
      </section>
    );
  };

  // Ticket : une seule description complète (tout le texte saisi, aéré en paragraphes), puis l'historique.
  const ticketPanel = row => (
    <div className="space-y-7">
      <section className="space-y-3">
        {sectionTitle(tt('fullDescription'))}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-[15px] leading-relaxed text-slate-800">
          {toParagraphs(row.item.observation).map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line break-words">{paragraph}</p>
          ))}
        </div>
      </section>
      {ticketTimeline(row.item)}
    </div>
  );

  const housingTicket = item => {
    const row = rowOfItem.get(item);
    const current = selected?.item === item;
    const content = (
      <>
        <span className="flex items-center justify-between gap-2">
          {urgencyChip(item)}
          <span className="flex items-center gap-3 text-xs tabular-nums text-slate-500">
            {statusIndicator(item)}<span>{formatDate(item.createdAt, dateLocale)}</span>
          </span>
        </span>
        <span className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-slate-700">{normalizeFieldText(item.observation)}</span>
      </>
    );
    const base = `block w-full py-3 pl-5 pr-4 text-left ${URGENCY_EDGE[urgencyOf(item)]} ${current ? 'bg-blue-50/60' : ''}`;
    return (
      <li key={item.firestoreId || item.createdAt}>
        {row && !current ? (
          <button type="button" onClick={() => choose(row.key)} className={`${base} transition-colors hover:bg-slate-50`}>{content}</button>
        ) : (
          <div className={base} aria-current={current || undefined}>{content}</div>
        )}
      </li>
    );
  };

  const housingPanel = () => {
    const active = history.items.filter(item => !isDone(item));
    const resolved = history.items.filter(isDone);
    const sections = archives
      ? [['archived', tt('archivedSection', { count: history.items.length }), history.items]]
      : [['active', tt('activeSection', { count: active.length }), active], ['resolved', tt('resolvedSection', { count: resolved.length }), resolved]];
    return (
      <div className="space-y-6">
        {sections.filter(([, , items]) => items.length).map(([key, label, items]) => (
          <section key={key} className="space-y-2.5">
            {sectionTitle(label)}
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">{items.map(housingTicket)}</ul>
          </section>
        ))}
        <button type="button" onClick={call(onHousingHistory, history.items)} className="text-xs font-semibold text-blue-700 underline-offset-2 hover:text-blue-900 hover:underline">
          {tt('fullHistory', { count: history.items.length })}
        </button>
      </div>
    );
  };

  // En-tête de fiche : logement / étage, méta, un seul ensemble d'indicateurs, onglets, Agrandir / Réduire.
  const panelHeader = row => {
    const { item, group } = row;
    const meta = [
      group.clientName && tt('metaOccupant', { name: group.clientName }),
      tt('metaReportedBy', { name: item.createdBy || '—' }),
      formatDate(item.createdAt, dateLocale),
    ].filter(Boolean);
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500">{buildingLabel(group)}</p>
            <h3 className="mt-0.5 truncate text-lg font-black tabular-nums text-slate-900">{[apartmentLabel(group), floorLabel(group)].filter(Boolean).join(' · ')}</h3>
            <p className="mt-1 text-xs leading-relaxed tabular-nums text-slate-500">{meta.join(' · ')}</p>
          </div>
          <button
            type="button"
            onClick={() => (fullpage ? setDisplay('split') : openFullpage(row.key))}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
            title={fullpage ? tt('collapse') : tt('expand')}
            aria-label={fullpage ? tt('collapse') : tt('expand')}
          >
            {fullpage ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {urgencyChip(item)}
          {statusIndicator(item)}
          {tradeText(item) && tradeIndicator(item)}
          {appointment(item)}
        </div>
        <div role="tablist" aria-label={tt('panelView')} className="flex gap-6 border-b border-slate-200">
          {[['ticket', tt('tabTicket')], ['housing', tt('tabHousing', { count: history?.items.length || 0 })]].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={panel === value}
              onClick={() => setPanel(value)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 text-sm font-semibold tabular-nums transition-colors ${panel === value ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const panelBody = row => (
    <div role="tabpanel">{panel === 'housing' && history ? housingPanel() : ticketPanel(row)}</div>
  );

  // Actions : Mettre à jour (primaire), Modifier (secondaire), Historique, puis Archiver (admin) en fin de barre.
  const actionBar = ({ item }) => {
    const passages = (item.passages || []).length;
    const icon = 'inline-flex h-9 items-center justify-center gap-1 rounded-lg px-2.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800';
    const historyButton = (
      <button type="button" onClick={call(onHistory, item)} className={icon} title={tt('history', { count: passages })} aria-label={tt('history', { count: passages })}>
        <History className="h-4 w-4" aria-hidden="true" /><span className="text-xs font-semibold tabular-nums">{passages}</span>
      </button>
    );
    if (archives) {
      return (
        <div className="flex items-center gap-2">
          {isAdmin && (
            <button type="button" onClick={call(onRestore, item)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> {tt('restore')}
            </button>
          )}
          <span className="ml-auto">{historyButton}</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2">
        {canUpdateStatus(item) && (
          <button type="button" onClick={call(onUpdate, item)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/25 transition-colors hover:bg-blue-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {tt('update')}
          </button>
        )}
        {canEdit(item) && (
          <button type="button" onClick={call(onEdit, item)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50">
            <Edit3 className="h-4 w-4 text-slate-500" aria-hidden="true" /> {tt('edit')}
          </button>
        )}
        <span className="ml-auto flex items-center gap-0.5">
          {historyButton}
          {isAdmin && (
            <button type="button" onClick={call(onArchive, item)} className={`${icon} hover:!bg-red-50 hover:!text-red-700`} title={tt('archive')} aria-label={tt('archive')}>
              <Archive className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </span>
      </div>
    );
  };

  const filters = (
    <div className="flex gap-5 overflow-x-auto" role="group" aria-label={tt('urgencyFilter')}>
      {['all', ...URGENCIES].map(value => (
        <button
          key={value}
          type="button"
          aria-pressed={urgency === value}
          onClick={() => setUrgency(value)}
          className={`-mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 py-3 text-sm font-semibold transition-colors ${urgency === value ? 'border-blue-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
        >
          {value !== 'all' && <span className={`h-2 w-2 rounded-full ${URGENCY_DOT[value]}`} aria-hidden="true" />}
          {value === 'all' ? tt('urgencyAll') : tt(URGENCY_KEYS[value])}
          <span className={`rounded-full px-1.5 text-xs font-semibold tabular-nums ${urgency === value ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>{counts[value]}</span>
        </button>
      ))}
    </div>
  );

  const emptyTexts = filtering
    ? [t('complaints.filters.emptyTitle'), t('complaints.filters.emptyDescription')]
    : archives
    ? [t('complaints.noArchived'), t('complaints.noArchivedDescription')]
    : view === 'resolved'
      ? [tt('noResolved'), tt('noResolvedDescription')]
      : [t('complaints.noFound'), t('complaints.noFoundDescription')];
  const empty = (
    <div className="space-y-2 px-4 py-16 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-500">
        {archives ? <Archive className="h-5 w-5" /> : view === 'resolved' ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
      </div>
      <h4 className="text-sm font-semibold text-slate-800">{emptyTexts[0]}</h4>
      <p className="mx-auto max-w-xs text-xs text-slate-500">{emptyTexts[1]}</p>
      {filtering && (
        <button type="button" onClick={() => setClaimFilters(emptyClaimFilters())} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />{t('complaints.filters.resetAll')}
        </button>
      )}
    </div>
  );

  // Vue page complète : fil d'Ariane cliquable, puis la fiche sur toute la largeur.
  if (fullpage) {
    const { group } = selected;
    const back = () => setDisplay('split');
    return (
      <div ref={rootRef} className="scroll-mt-4 space-y-3">
        <nav aria-label={tt('breadcrumbLabel')} className="flex min-w-0 items-center gap-1.5 overflow-x-auto px-1 text-sm">
          <button type="button" onClick={back} className="shrink-0 font-semibold text-blue-700 hover:text-blue-900 hover:underline">{tt('breadcrumbRoot')}</button>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <button type="button" onClick={back} className="shrink-0 font-semibold text-blue-700 hover:text-blue-900 hover:underline">{buildingLabel(group)}</button>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <span aria-current="page" className="shrink-0 font-semibold tabular-nums text-slate-900">{apartmentLabel(group)}</span>
        </nav>
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-200 dark:bg-white">
          <div className={`h-1 ${URGENCY_BAR[urgencyOf(selected.item)]}`} aria-hidden="true" />
          <header className="px-5 pt-5 sm:px-8 sm:pt-6">{panelHeader(selected)}</header>
          <div className="mx-auto max-w-3xl px-5 py-7 sm:px-8">{panelBody(selected)}</div>
          <footer className="sticky bottom-0 border-t border-slate-200 bg-white/95 px-5 py-3.5 backdrop-blur sm:px-8">{actionBar(selected)}</footer>
        </article>
      </div>
    );
  }

  const CELL = 'px-3 py-4';
  return (
    <div ref={rootRef} className="scroll-mt-4 lg:flex lg:items-start lg:gap-4">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:flex-1 dark:border-slate-200 dark:bg-white">
        <ClaimFiltersToolbar
          search={search}
          onSearchChange={setSearch}
          facets={facets}
          filters={claimFilters}
          onChange={setClaimFilters}
          resultCount={visibleRows.length}
          t={t}
        />
        <div className="border-b border-slate-200 px-4">{filters}</div>

        {visibleRows.length === 0 ? empty : (
          <>
            <table className="hidden w-full table-fixed text-left lg:table">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="w-[34%] py-2.5 pl-5 pr-3 xl:w-[22%]">{tt('colHousing')}</th>
                  <th scope="col" className="w-[104px] px-3 py-2.5">{tt('colUrgency')}</th>
                  <th scope="col" className="hidden w-[14%] px-3 py-2.5 xl:table-cell">{tt('colTrade')}</th>
                  <th scope="col" className="px-3 py-2.5">{tt('colDescription')}</th>
                  <th scope="col" className="hidden w-[15%] px-3 py-2.5 xl:table-cell">{tt('colReportedBy')}</th>
                  <th scope="col" className="hidden w-[100px] px-3 py-2.5 2xl:table-cell">{tt('colStatus')}</th>
                  <th scope="col" className="w-[40px] py-2.5 pl-1 pr-3"><span className="sr-only">{tt('details')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(row => {
                  const active = selected?.key === row.key;
                  return (
                    <tr
                      key={row.key}
                      onClick={() => choose(row.key)}
                      onDoubleClick={() => openFullpage(row.key)}
                      aria-selected={active}
                      title={tt('openHint')}
                      className={`cursor-pointer select-none align-top transition-colors ${active ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className={`py-4 pl-5 pr-3 ${URGENCY_EDGE[urgencyOf(row.item)]}`}>
                        <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">{buildingLabel(row.group)}</p>
                        <p className="mt-0.5 flex min-w-0 items-center gap-2">
                          <span className={`truncate text-sm font-bold tabular-nums ${active ? 'text-blue-800' : 'text-slate-900'}`}>{apartmentLabel(row.group)}</span>
                          {others(row)}
                        </p>
                        {(row.group.floor || row.group.clientName) && (
                          <p className="mt-0.5 truncate text-xs tabular-nums text-slate-500">{[floorLabel(row.group), row.group.clientName].filter(Boolean).join(' · ')}</p>
                        )}
                      </td>
                      <td className={CELL}>{urgencyChip(row.item)}</td>
                      <td className={`hidden xl:table-cell ${CELL}`}>{tradeIndicator(row.item)}</td>
                      <td className={CELL}>
                        <p className="line-clamp-2 break-words text-sm leading-relaxed text-slate-700" title={normalizeFieldText(row.item.observation)}>{normalizeFieldText(row.item.observation)}</p>
                      </td>
                      <td className={`hidden xl:table-cell ${CELL}`}>
                        <p className="truncate text-xs font-semibold text-slate-700">{row.item.createdBy}</p>
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">{formatDate(row.item.createdAt, dateLocale)}</p>
                      </td>
                      <td className={`hidden 2xl:table-cell ${CELL}`}>{statusIndicator(row.item)}</td>
                      <td className="py-4 pl-1 pr-3 text-right">
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); choose(row.key); }}
                          aria-label={tt('details')}
                          title={tt('details')}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors ${active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-100 hover:text-slate-600'}`}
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
                  <button
                    type="button"
                    onClick={openMobile(row.key)}
                    className={`block w-full space-y-2 py-4 pl-5 pr-4 text-left transition-colors active:bg-slate-50 ${URGENCY_EDGE[urgencyOf(row.item)]}`}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">{buildingLabel(row.group)}{row.group.floor ? ` · ${floorLabel(row.group)}` : ''}</span>
                        <span className="mt-0.5 flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-bold tabular-nums text-slate-900">{apartmentLabel(row.group)}</span>
                          {others(row)}
                        </span>
                      </span>
                      {urgencyChip(row.item)}
                    </span>
                    <span className="line-clamp-2 break-words text-sm leading-relaxed text-slate-700">{normalizeFieldText(row.item.observation)}</span>
                    <span className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="flex min-w-0 items-center gap-3">
                        {statusIndicator(row.item)}
                        <span className="truncate">{[row.item.createdBy, formatDate(row.item.createdAt, dateLocale)].filter(Boolean).join(' · ')}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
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
        className="hidden w-[380px] shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md shadow-slate-900/5 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] dark:border-slate-200 dark:bg-white"
      >
        {selected ? (
          <>
            <div className={`h-1 shrink-0 ${URGENCY_BAR[urgencyOf(selected.item)]}`} aria-hidden="true" />
            <header className="shrink-0 px-5 pt-4">{panelHeader(selected)}</header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{panelBody(selected)}</div>
            <footer className="sticky bottom-0 shrink-0 border-t border-slate-200 bg-white px-4 py-3">{actionBar(selected)}</footer>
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
            title={tt('detailsTitle')}
            closeLabel={tt('close')}
            onClose={() => setMobileOpen(false)}
            footer={actionBar(selected)}
          >
            <div className="-mx-5 -mt-4 px-5 pt-4">{panelHeader(selected)}</div>
            {panelBody(selected)}
          </Sheet>
        </div>
      )}
    </div>
  );
}
