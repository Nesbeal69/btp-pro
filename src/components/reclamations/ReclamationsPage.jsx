import { useState } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { groupByUnit, readDisplay, reclamationCounts, reclamationSections, storeDisplay } from '../../utils/reclamations';
import ReclamationAgenda from './ReclamationAgenda';
import { ReclamationCard } from './ReclamationCard';
import ReclamationDetailSheet from './ReclamationDetailSheet';
import { UrgencyBadge } from './ReclamationParts';
import ReclamationTable from './ReclamationTable';
import { KPI_STYLES, PRIMARY } from './reclamationStyle';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
const FIELD = `min-h-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 ${FOCUS}`;

function Segmented({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex w-full gap-0.5 rounded-xl bg-slate-200 p-1 sm:w-auto">
      {options.map(({ id, text, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-bold transition md:min-h-8 ${FOCUS} ${value === id ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-700 hover:text-slate-950'}`}
        >
          {Icon && <Icon className="h-4 w-4" aria-hidden="true" />} {text}
        </button>
      ))}
    </div>
  );
}

const withFirst = (entry, id) => entry && { ...entry, items: [...entry.items].sort((a, b) => (b.firestoreId === id) - (a.firestoreId === id)) };

// Page Réclamations. Toutes les données viennent d'App.jsx (aucune lecture ici) ; `actions` porte les droits réels.
// `view` : 'cards' (signalements), 'agenda' ou 'archives'.
// `dialogOpen` : une fenêtre d'App.jsx est ouverte par-dessus le détail ; Échap ne doit pas fermer celui-ci.
export default function ReclamationsPage({
  t, locale, today, active, archived, view, onView, query, onQuery, status, onStatus,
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
    { id: 'critical', text: t('complaints.kpiCritical'), onClick: () => { onView('cards'); onStatus('À faire'); onQuery(''); setDisplay({ ...display, grouping: 'urgency' }); } },
    { id: 'open', text: t('complaints.kpiOpen'), onClick: () => { onView('cards'); onStatus('À faire'); onQuery(''); } },
    { id: 'rdvToday', text: t('complaints.kpiToday'), onClick: () => { onQuery(''); onView('agenda'); agenda.onGoTo(today); } },
  ];
  const tabs = [
    { id: 'cards', text: t('complaints.reports') },
    { id: 'agenda', text: t('complaints.agenda'), count: agenda.appointments.length },
    { id: 'archives', text: t('complaints.archives'), count: archived.length },
  ];
  const renderCards = entries => (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-5">
      {entries.map(entry => <ReclamationCard key={entry.key} t={t} locale={locale} entry={entry} archived={showArchives} actions={entryActions} />)}
    </div>
  );

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-black tracking-tight text-slate-950 md:text-3xl">{t('complaints.title')}</h2>
          <p className="text-sm text-slate-600">{t('complaints.description')}</p>
        </div>
        {canAdd && (
          <button type="button" onClick={onAdd} className={`${PRIMARY} w-full sm:w-auto md:min-h-11 md:text-sm`}>
            <Plus className="h-4 w-4" aria-hidden="true" /> {t('complaints.add')}
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 md:gap-5">
        {kpis.map(({ id, text, onClick }) => {
          const { Icon, icon, surface } = KPI_STYLES[id];
          return (
            <button key={id} type="button" data-kpi={id} onClick={onClick} className={`flex min-w-0 flex-col items-start gap-2 rounded-2xl border p-3 text-left transition hover:border-blue-400 sm:flex-row sm:items-center sm:gap-4 md:rounded-3xl md:p-5 ${surface} ${FOCUS}`}>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-xs md:h-12 md:w-12 ${icon}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-xs font-medium leading-tight text-slate-700 md:text-sm">{text}</span>
                <span className="mt-1 block text-2xl font-black leading-none tabular-nums text-slate-950 md:text-3xl">{counts[id]}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-5 border-b border-slate-300 md:gap-6">
        {tabs.map(({ id, text, count }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => { setOpened(null); onView(id); }}
            className={`-mb-px min-h-11 whitespace-nowrap border-b-2 text-sm font-bold tabular-nums transition md:min-h-10 ${FOCUS} ${view === id ? 'border-blue-700 text-blue-800' : 'border-transparent text-slate-600 hover:text-slate-950'}`}
          >
            {text}{count !== undefined && ` (${count})`}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-[1_1_9rem]">
          <span className="sr-only">{t('complaints.searchPlaceholder')}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input type="search" value={query} onChange={event => onQuery(event.target.value)} placeholder={t('complaints.searchPlaceholder')} className={`${FIELD} w-full pl-9 pr-3 placeholder:text-slate-500`} />
        </label>
        {view === 'cards' && (
          <select value={status} onChange={event => onStatus(event.target.value)} aria-label={t('complaints.statusFilter')} className={`${FIELD} px-3 font-semibold`}>
            <option value="À faire">{t('complaints.kpiOpen')}</option>
            <option value="Fait">{t('complaints.resolved')}</option>
            <option value="all">{t('complaints.allStatuses')}</option>
          </select>
        )}
        {view === 'cards' && (
          <Segmented
            label={t('complaints.groupBy')}
            value={display.grouping}
            onChange={grouping => choose({ grouping })}
            options={[{ id: 'unit', text: t('complaints.byUnit') }, { id: 'urgency', text: t('complaints.byUrgency') }]}
          />
        )}
        {view !== 'agenda' && (
          <Segmented
            label={t('complaints.display')}
            value={display.layout}
            onChange={layout => choose({ layout })}
            options={[{ id: 'cards', text: t('complaints.cards'), Icon: LayoutGrid }, { id: 'list', text: t('complaints.list'), Icon: List }]}
          />
        )}
      </div>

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
      )) : (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-12 text-center">
          <p className="text-sm font-bold text-slate-900">{t(showArchives && !query.trim() ? 'complaints.noArchived' : 'complaints.noFound')}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">{t(showArchives && !query.trim() ? 'complaints.noArchivedDescription' : 'complaints.noFoundDescription')}</p>
        </div>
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
