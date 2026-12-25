import { useState } from 'react';
import { LayoutGrid, List, Plus } from 'lucide-react';
import { groupByUnit, readDisplay, reclamationCounts, reclamationSections, storeDisplay } from '../../utils/reclamations';
import EmptyState from '../ui/EmptyState';
import PageHeader from '../ui/PageHeader';
import SearchField from '../ui/SearchField';
import Segmented from '../ui/Segmented';
import DataPending from '../ui/DataPending';
import StatStrip from '../ui/StatStrip';
import { FOCUS } from '../ui/focus';
import ReclamationAgenda from './ReclamationAgenda';
import { ReclamationCard } from './ReclamationCard';
import ReclamationDetailSheet from './ReclamationDetailSheet';
import { UrgencyBadge } from './ReclamationParts';
import ReclamationTable from './ReclamationTable';
import { CTA, KPI_STYLES } from './reclamationStyle';

const FIELD = `app-field text-sm ${FOCUS}`;

const withFirst = (entry, id) => entry && { ...entry, items: [...entry.items].sort((a, b) => (b.firestoreId === id) - (a.firestoreId === id)) };

// Page Réclamations. Toutes les données viennent d'App.jsx (aucune lecture ici) ; `actions` porte les droits réels.
// `view` : 'cards' (signalements), 'agenda' ou 'archives'.
// `dialogOpen` : une fenêtre d'App.jsx est ouverte par-dessus le détail ; Échap ne doit pas fermer celui-ci.
export default function ReclamationsPage({
  t, locale, today, active, archived, dataStatus = 'ready', view, onView, query, onQuery, status, onStatus,
  canAdd, onAdd, actions, teamLabels, agenda, dialogOpen = false,
}) {
  const [display, setDisplay] = useState(readDisplay);
  const [opened, setOpened] = useState(null); // { unit, id } : lieu ouvert, réclamation cliquée en premier
  const choose = change => { const next = { ...display, ...change }; setDisplay(next); storeDisplay(next); };
  const entryActions = { ...actions, onOpen: (unit, id) => setOpened({ unit, id }) };

  const counts = reclamationCounts(active, today);
  const showArchives = view === 'archives';
  const source = showArchives ? archived : active;
  const sections = view === 'agenda' ? [] : reclamationSections(source, { today, grouping: display.grouping, status, query, archived: showArchives });
  const openEntry = opened && withFirst(groupByUnit(source, { today, archived: showArchives }).find(entry => entry.unit === opened.unit), opened.id);

  const kpis = [
    // Passage par un indicateur : le choix enregistré de l'utilisateur n'est pas remplacé.
    { id: 'urgent', text: t('complaints.kpiUrgent'), onClick: () => { onView('cards'); onStatus('À faire'); onQuery(''); setDisplay({ ...display, grouping: 'urgency' }); } },
    { id: 'open', text: t('complaints.kpiOpen'), onClick: () => { onView('cards'); onStatus('À faire'); onQuery(''); } },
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
    <div className="space-y-3 md:space-y-4">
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
        {view === 'cards' && (
          <select value={status} onChange={event => onStatus(event.target.value)} aria-label={t('complaints.statusFilter')} className={`${FIELD} px-2.5`}>
            <option value="À faire">{t('complaints.kpiOpen')}</option>
            <option value="Fait">{t('complaints.resolved')}</option>
            <option value="all">{t('complaints.allStatuses')}</option>
          </select>
        )}
        {view === 'cards' && (
          <Segmented
            className="w-full sm:w-auto"
            label={t('complaints.groupBy')}
            value={display.grouping}
            onChange={grouping => choose({ grouping })}
            options={[{ id: 'unit', text: t('complaints.byUnit') }, { id: 'urgency', text: t('complaints.byUrgency') }]}
          />
        )}
        {view !== 'agenda' && (
          <Segmented
            quiet
            className="w-full sm:w-auto"
            label={t('complaints.display')}
            value={display.layout}
            onChange={layout => choose({ layout })}
            options={[{ id: 'cards', text: t('complaints.cards'), Icon: LayoutGrid }, { id: 'list', text: t('complaints.list'), Icon: List }]}
          />
        )}
      </div>

      {showArchives && <p className="text-[13px] text-slate-600">{t('complaints.archivesHint')}</p>}

      {view === 'agenda' ? (
        <ReclamationAgenda t={t} locale={locale} today={today} agenda={agenda} actions={entryActions} />
      ) : sections.length > 0 && display.layout === 'list' ? (
        <ReclamationTable t={t} locale={locale} sections={sections} archived={showArchives} actions={entryActions} />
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
          title={t(showArchives && !query.trim() ? 'complaints.noArchived' : 'complaints.noFound')}
          description={t(showArchives && !query.trim() ? 'complaints.noArchivedDescription' : 'complaints.noFoundDescription')}
        />
      )}

      {openEntry && (
        <ReclamationDetailSheet
          t={t} locale={locale} today={today} entry={openEntry} archived={showArchives} actions={entryActions} teamLabels={teamLabels}
          onClose={() => { if (!dialogOpen) setOpened(null); }}
        />
      )}
    </div>
  );
}
