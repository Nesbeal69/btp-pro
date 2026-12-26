import { useState } from 'react';
import { LayoutGrid, List, Plus, SlidersHorizontal } from 'lucide-react';
import { matchesReclamation, readDisplay, reclamationCounts, reclamationSections, storeDisplay, unitHistory } from '../../utils/reclamations';
import EmptyState from '../ui/EmptyState';
import PageHeader from '../ui/PageHeader';
import SearchField from '../ui/SearchField';
import Segmented from '../ui/Segmented';
import DataPending from '../ui/DataPending';
import StatStrip from '../ui/StatStrip';
import { CANCEL_BUTTON, FOCUS } from '../ui/focus';
import ReclamationAgenda from './ReclamationAgenda';
import { ReclamationCard } from './ReclamationCard';
import ReclamationDetailSheet from './ReclamationDetailSheet';
import ReclamationFilters, { DEFAULT_STATUS, FacetMenu, PANEL_ID, activeFilterCount } from './ReclamationFilters';
import ReclamationHistorySheet from './ReclamationHistorySheet';
import { UrgencyBadge } from './ReclamationParts';
import ReclamationTable from './ReclamationTable';
import { NO_FILTERS, applyFilters, filterCount, filterOptions } from './filterModel';
import { CTA, KPI_STYLES } from './reclamationStyle';

// Page Réclamations. Toutes les données viennent d'App.jsx (aucune lecture ici) ; `actions` porte les droits réels.
// `view` : 'cards' (signalements), 'agenda' ou 'archives'.
// `dialogOpen` : une fenêtre d'App.jsx est ouverte par-dessus le détail ; Échap ne doit pas fermer celui-ci.
export default function ReclamationsPage({
  t, locale, today, active, archived, dataStatus = 'ready', view, onView, query, onQuery, status, onStatus,
  filters = NO_FILTERS, onFilters, canAdd, onAdd, actions, teamLabels, agenda, dialogOpen = false,
}) {
  const [display, setDisplay] = useState(readDisplay);
  const [opened, setOpened] = useState(null); // { id, archived } : la seule réclamation affichée dans la fiche
  const [historyOpen, setHistoryOpen] = useState(false); // historique du lieu, par-dessus la fiche
  const [filtersOpen, setFiltersOpen] = useState(false);
  const choose = change => { const next = { ...display, ...change }; setDisplay(next); storeDisplay(next); };
  const open = (id, fromArchives) => { setHistoryOpen(false); setOpened({ id, archived: fromArchives }); };

  const counts = reclamationCounts(active, today);
  const showArchives = view === 'archives';
  const source = showArchives ? archived : active;
  const entryActions = { ...actions, onOpen: id => open(id, showArchives) };
  const filtering = filterCount(filters) > 0;
  const sectionsOf = (items, search) => reclamationSections(items, { today, grouping: display.grouping, status, query: search, archived: showArchives, teamLabels });
  const listed = view === 'agenda' ? [] : sectionsOf(source, query);
  // Les critères portent sur les réclamations de la liste, une par une ; les lieux sont ensuite regroupés.
  const candidates = listed.flatMap(section => section.entries).flatMap(entry => entry.items)
    .filter(item => (showArchives || status === 'all' || (item.status === 'Fait') === (status === 'Fait')) && matchesReclamation(item, query, teamLabels));
  const kept = applyFilters(candidates, filters, teamLabels, today);
  const options = filterOptions(candidates, filters, teamLabels, today);
  const sections = filtering ? sectionsOf(kept, '') : listed;
  // Suit les données en direct ; une réclamation archivée ou restaurée quitte sa liste, donc la fiche se ferme.
  const openItem = opened && (opened.archived ? archived : active).find(item => item.firestoreId === opened.id);
  // Téléphone : regroupement, affichage et critères sont derrière un seul bouton, à côté de la recherche.
  const activeCount = activeFilterCount(filters, status, showArchives);
  const optionClass = `w-full sm:w-auto ${filtersOpen ? '' : 'max-sm:hidden'}`;
  const facetProps = { t, options, filters, onChange: onFilters, status, onStatus };

  const kpis = [
    // Passage par un indicateur : le choix enregistré de l'utilisateur n'est pas remplacé.
    { id: 'urgent', text: t('complaints.kpiUrgent'), onClick: () => { onView('cards'); onStatus(DEFAULT_STATUS); onQuery(''); onFilters(NO_FILTERS); setDisplay({ ...display, grouping: 'urgency' }); } },
    { id: 'open', text: t('complaints.kpiOpen'), onClick: () => { onView('cards'); onStatus(DEFAULT_STATUS); onQuery(''); onFilters(NO_FILTERS); } },
    { id: 'rdvToday', text: t('complaints.kpiToday'), onClick: () => { onQuery(''); onView('agenda'); agenda.onGoTo(today); } },
  ];
  const tabs = [
    { id: 'cards', text: t('complaints.reports') },
    { id: 'agenda', text: t('complaints.agenda'), count: agenda.appointments.length },
    { id: 'archives', text: t('complaints.archives'), count: archived.length },
  ];
  const renderCards = entries => (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
      {entries.map(entry => <ReclamationCard key={entry.key} t={t} locale={locale} entry={entry} archived={showArchives} actions={entryActions} />)}
    </div>
  );

  return (
    <div className="soft-page space-y-3 md:space-y-4">
      <PageHeader title={t('complaints.title')} description={t('complaints.description')} actions={canAdd && (
        <button type="button" onClick={onAdd} className={CTA}>
          <Plus className="h-4 w-4" aria-hidden="true" /> {t('complaints.add')}
        </button>
      )} />

      <StatStrip t={t} label={t('complaints.title')} items={kpis.map(({ id, text, onClick }) => ({ id, onClick, label: text, value: counts[id], status: dataStatus, ...KPI_STYLES[id] }))} />

      <div className="flex gap-5 border-b border-slate-300 md:gap-6">
        {tabs.map(({ id, text, count }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => { setOpened(null); onView(id); }}
            className={`-mb-px min-h-11 whitespace-nowrap border-b-2 text-sm font-semibold tabular-nums transition-colors md:min-h-9 ${FOCUS} ${view === id ? 'border-blue-700 text-blue-800' : 'border-transparent text-slate-600 hover:text-slate-950'}`}
          >
            {text}{count !== undefined && dataStatus === 'ready' && ` (${count})`}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={query} onChange={onQuery} label={t('complaints.searchPlaceholder')} className="flex-[1_1_9rem]" />
        {view !== 'agenda' && (
          <button type="button" aria-expanded={filtersOpen} aria-controls={PANEL_ID} onClick={() => setFiltersOpen(!filtersOpen)} className={`${CANCEL_BUTTON} tabular-nums sm:hidden`}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> {t('complaints.filters.short')}{activeCount > 0 && ` (${activeCount})`}
          </button>
        )}
        {view === 'cards' && (
          <Segmented
            className={optionClass}
            label={t('complaints.groupBy')}
            value={display.grouping}
            onChange={grouping => choose({ grouping })}
            options={[{ id: 'unit', text: t('complaints.byUnit') }, { id: 'urgency', text: t('complaints.byUrgency') }]}
          />
        )}
        {view !== 'agenda' && (
          <Segmented
            quiet
            className={optionClass}
            label={t('complaints.display')}
            value={display.layout}
            onChange={layout => choose({ layout })}
            options={[{ id: 'cards', text: t('complaints.cards'), Icon: LayoutGrid }, { id: 'list', text: t('complaints.list'), Icon: List }]}
          />
        )}
      </div>

      {view !== 'agenda' && <ReclamationFilters {...facetProps} open={filtersOpen} onToggle={() => setFiltersOpen(!filtersOpen)} archived={showArchives} />}

      {showArchives && <p className="text-[13px] text-slate-600">{t('complaints.archivesHint')}</p>}

      {view === 'agenda' ? (
        <ReclamationAgenda t={t} locale={locale} today={today} agenda={agenda} actions={entryActions} />
      ) : sections.length > 0 && display.layout === 'list' ? (
        <ReclamationTable t={t} locale={locale} sections={sections} archived={showArchives} actions={entryActions} columnFilter={facet => <FacetMenu {...facetProps} facet={facet} variant="column" />} />
      ) : sections.length > 0 ? sections.map(({ id, entries }) => (id === 'all'
        ? <div key={id}>{renderCards(entries)}</div>
        : (
          <section key={id} aria-labelledby={`reclamations-${id}`} className="space-y-2">
            <h3 id={`reclamations-${id}`} className="flex items-center gap-2 text-sm font-bold tabular-nums text-slate-950"><UrgencyBadge t={t} id={id} /> {entries.length}</h3>
            {renderCards(entries)}
          </section>
        )
      )) : dataStatus !== 'ready' ? <DataPending t={t} status={dataStatus} /> : (
        <EmptyState
          title={t(showArchives && !query.trim() && !filtering ? 'complaints.noArchived' : 'complaints.noFound')}
          description={t(showArchives && !query.trim() && !filtering ? 'complaints.noArchivedDescription' : 'complaints.noFoundDescription')}
        />
      )}

      {openItem && (
        <ReclamationDetailSheet
          key={openItem.firestoreId}
          t={t} locale={locale} today={today} item={openItem} archived={opened.archived} actions={actions} teamLabels={teamLabels}
          onHistory={() => setHistoryOpen(true)}
          onClose={() => { if (!dialogOpen) setOpened(null); }}
        />
      )}
      {openItem && historyOpen && (
        <ReclamationHistorySheet t={t} locale={locale} entries={unitHistory(active, archived, openItem)} currentId={openItem.firestoreId} onOpen={open} onClose={() => setHistoryOpen(false)} />
      )}
    </div>
  );
}
