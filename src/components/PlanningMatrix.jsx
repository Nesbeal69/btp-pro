import { useState } from 'react';
import { ArrowUpRight, ChevronDown, Palette, Plus, Users } from 'lucide-react';
import PlanAbsenceBadge from './PlanAbsenceBadge';
import { Sheet } from './ui/Sheet';
import { MATRIX_FILTERS } from '../utils/planningMatrix';
import UserAvatar from './UserAvatar';
import { NO_TEAM_TONE, initials } from './workers/workerStyle';
import { planColor, planColorLegend, taskColorStyle } from '../utils/planColors';

// Grille du planning (ordinateur) : `matrix` vient de buildPlanningMatrix (src/utils/planningMatrix.js).
// Case vide = aucune tâche nominative : fond neutre en pointillé, sans texte. Les diffusions d'équipe
// ou de chantier sont sur des lignes à part, explicitement marquées, jamais dans les cases des membres.

const capitalize = text => (text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text);
const dayHeader = (date, locale) => {
  const value = new Date(`${date}T12:00:00Z`);
  return {
    weekday: capitalize(value.toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' })),
    day: value.toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }),
    long: value.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
  };
};

function TaskChip({ task, onOpen, tone = 'member', slotLabel }) {
  const meta = taskMeta(task, slotLabel);
  return (
    <button
      type="button"
      onClick={onOpen}
      title={[task.category, task.title, task.description, meta].filter(Boolean).join(' · ')}
      // Couleur de la catégorie (bordure gauche marquée + fond teinté) ; sans catégorie, surface grise à
      // bordure nette ; diffusion en pointillé.
      className={`block w-full min-w-0 rounded-lg border px-2 py-1.5 text-left shadow-xs transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${taskColorStyle(task).cell} ${
        tone === 'member' ? '' : 'border-dashed'
      }`}
    >
      {task.category && <span className="block truncate text-[11px] font-semibold text-slate-700">{task.category}</span>}
      <span className="line-clamp-2 text-[13px] font-extrabold leading-snug text-slate-950">{task.title || task.description}</span>
      {meta && <span className="block truncate text-[11px] font-medium tabular-nums text-slate-700">{meta}</span>}
    </button>
  );
}

// Horaire d'abord : c'est lui qui doit rester lisible dans une case étroite.
const taskMeta = (task, slotLabel) => [task.timeLabel, task.slotType ? slotLabel(task.slotType) : ''].filter(Boolean).join(' · ');

// Le badge « +N » ouvre la liste complète de la case (onShowAll), sans ouvrir la première tâche.
// `renderCellDetail({ tasks, row, date, broadcast, close })` remplace la liste simple (cartes de la vue Liste).
function TaskCell({ tasks, onOpen, onShowAll, tone, slotLabel, allLabel }) {
  if (!tasks.length) return null;
  return (
    <div className="space-y-1">
      <TaskChip task={tasks[0]} onOpen={() => onOpen(tasks[0])} tone={tone} slotLabel={slotLabel} />
      {tasks.length > 1 && (
        <button
          type="button"
          onClick={event => { event.stopPropagation(); onShowAll(); }}
          title={tasks.slice(1).map(task => task.title || task.description).filter(Boolean).join(' · ')}
          aria-haspopup="dialog"
          aria-label={allLabel}
          className="inline-block rounded-md bg-slate-900 px-2 py-0.5 text-xs font-black text-white transition hover:bg-blue-700"
        >
          +{tasks.length - 1}
        </button>
      )}
    </div>
  );
}

export default function PlanningMatrix({
  t, locale, today, matrix, filter, onFilterChange, showSaturday, onToggleSaturday, isCurrentWeek, onToday,
  canCreate, onCreate, onOpenTask, onOpenMember, slotLabel = value => value, renderCellDetail = null, teamTones = new Map(),
}) {
  const [collapsed, setCollapsed] = useState(() => new Set());
  // Liste de la case ouverte par « +N » : { title, tasks, row, date, broadcast }.
  const [cellList, setCellList] = useState(null);
  const toggleGroup = id => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const columns = matrix.dates.length;
  const headers = matrix.dates.map(date => ({ date, ...dayHeader(date, locale) }));
  // Légende : couleurs des tâches affichées cette semaine (lignes visibles et diffusions).
  const colorLegend = planColorLegend([
    ...matrix.projectCells.flatMap(cell => cell.tasks),
    ...matrix.groups.flatMap(group => [
      ...group.teamCells.flatMap(cell => cell.tasks),
      ...group.members.flatMap(row => row.cells.flatMap(cell => cell.tasks)),
    ]),
  ]);
  const longDate = date => headers.find(item => item.date === date)?.long || date;
  const showAll = (title, tasks, row, date, broadcast = '') => setCellList({ title, tasks, row, date, broadcast });
  const cellProps = (tasks, row, date, title, broadcast) => ({
    tasks,
    slotLabel,
    allLabel: t('planning.matrix.allTasks', { count: tasks.length }),
    onOpen: task => onOpenTask(task, row, date),
    onShowAll: () => showAll(title, tasks, row, date, broadcast),
  });
  const gridStyle = { gridTemplateColumns: `minmax(12.5rem, 15rem) repeat(${columns}, minmax(8.5rem, 1fr))` };

  const broadcastRow = (id, label, cells) => (
    <div key={id} className="grid border-b border-slate-200 bg-slate-50" style={gridStyle}>
      <div className="sticky left-0 z-10 flex items-center gap-2 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
        <Users className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      {cells.map(cell => (
        <div key={cell.date} className="border-l border-slate-100 p-1.5">
          <TaskCell tone="broadcast" {...cellProps(cell.tasks, null, cell.date, `${label} · ${longDate(cell.date)}`, label)} />
        </div>
      ))}
    </div>
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" aria-label={t('planning.matrix.title')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <p className="text-sm font-semibold text-slate-700">
          {matrix.memberCount === 0
            ? t('planning.matrix.noMembers')
            : t('planning.matrix.summary', { empty: matrix.emptyCount, members: matrix.incompleteMembers, total: matrix.memberCount })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-0.5 rounded-xl bg-slate-200 p-1" role="group" aria-label={t('planning.matrix.filterLabel')}>
            {[MATRIX_FILTERS.ALL, MATRIX_FILTERS.INCOMPLETE].map(value => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => onFilterChange(value)}
                className={`min-h-8 rounded-lg px-3 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${filter === value ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-700 hover:text-slate-950'}`}
              >
                {t(`planning.matrix.filters.${value}`)}
              </button>
            ))}
          </div>
          {!matrix.saturdayHasTasks && (
            <label className="flex items-center app-key min-h-10 cursor-pointer gap-2 px-3 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={showSaturday} onChange={event => onToggleSaturday(event.target.checked)} className="h-4 w-4 rounded accent-blue-600" />
              {t('planning.matrix.showSaturday')}
            </label>
          )}
          <button
            type="button"
            onClick={onToday}
            disabled={isCurrentWeek}
            className="app-key min-h-10 px-3 text-sm font-bold text-slate-800 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-default disabled:opacity-50"
          >
            {t('planning.matrix.today')}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        {/* Largeur minimale fixe : la semaine tient sur un écran d’ordinateur, quel que soit le texte des tâches. */}
        <div style={{ minWidth: `${12.5 + columns * 8.5}rem` }}>
          <div className="app-rail grid" style={gridStyle}>
            <div className="sticky left-0 z-10 flex items-center bg-(--app-rail) px-3 py-2 text-sm font-bold text-white">{t('planning.matrix.member')}</div>
            {headers.map(header => (
              <div
                key={header.date}
                aria-current={header.date === today ? 'date' : undefined}
                className={`border-l border-white/10 px-2 py-2 text-center ${header.date === today ? 'bg-blue-600 text-white' : 'text-(--app-rail-ink)'}`}
              >
                <span className="block text-sm font-black text-white">{header.weekday}</span>
                <span className="block text-xs font-semibold">{header.day}</span>
              </div>
            ))}
          </div>

          {matrix.hasProjectTasks && broadcastRow('project', t('planning.matrix.projectRow'), matrix.projectCells)}

          {matrix.groups.length === 0 && (
            <p className="px-4 py-10 text-center text-sm font-semibold text-slate-600">
              {filter === MATRIX_FILTERS.INCOMPLETE ? t('planning.matrix.allAssigned') : t('planning.matrix.noMembers')}
            </p>
          )}

          {matrix.groups.map(group => {
            const isCollapsed = collapsed.has(group.id);
            const toneOf = row => teamTones.get(row.teamId) || NO_TEAM_TONE;
            return (
              <div key={group.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={!isCollapsed}
                  className="flex w-full items-center gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2.5 text-left text-sm font-black text-slate-950 transition hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <ChevronDown className={`h-4 w-4 text-slate-600 transition-transform ${isCollapsed ? '-rotate-90' : ''}`} aria-hidden="true" />
                  <span className={`h-3 w-3 shrink-0 rounded-full ${toneOf(group.members[0])}`} aria-hidden="true" />
                  {group.label}
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-700">{group.members.length}</span>
                </button>
                {!isCollapsed && (
                  <>
                    {group.hasTeamTasks && broadcastRow(`${group.id}-team`, t('planning.matrix.teamRow'), group.teamCells)}
                    {group.members.map(row => (
                      <div key={row.key} className="grid border-b border-slate-200" style={gridStyle}>
                        <div className="sticky left-0 z-10 flex min-w-0 items-center gap-2.5 bg-white px-3 py-2">
                          <UserAvatar user={{ photoURL: row.member?.photoURL, initial: initials(row.member || { name: row.name }) }} size="h-8 w-8" shape="rounded-lg" text="text-[11px]" tone={toneOf(row)} />
                          <button
                            type="button"
                            onClick={() => onOpenMember(row)}
                            aria-haspopup="dialog"
                            title={t('planning.matrix.memberSheet.open', { name: row.name })}
                            className="min-h-10 min-w-0 flex-1 truncate text-left text-sm font-bold text-slate-950 underline-offset-2 hover:text-blue-700 hover:underline"
                          >
                            {row.name}
                          </button>
                          {row.emptyCount > 0 && (
                            <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-extrabold tabular-nums text-amber-900" title={t('planning.matrix.rowEmpty', { count: row.emptyCount })}>
                              {row.emptyCount}
                            </span>
                          )}
                        </div>
                        {row.cells.map(cell => {
                          const header = headers.find(item => item.date === cell.date);
                          if (cell.tasks.length > 0) {
                            return (
                              <div key={cell.date} className={`border-l border-slate-100 p-1.5 ${cell.date === today ? 'bg-blue-50/40' : ''}`}>
                                <TaskCell {...cellProps(cell.tasks, row, cell.date, `${row.name} · ${longDate(cell.date)}`)} />
                                {cell.absence && (
                                  <PlanAbsenceBadge t={t} kind={cell.absence} className="mt-1" />
                                )}
                              </div>
                            );
                          }
                          if (cell.absence) {
                            return (
                              <div key={cell.date} className="flex items-center border-l border-slate-100 p-1.5">
                                <PlanAbsenceBadge t={t} kind={cell.absence} />
                              </div>
                            );
                          }
                          const emptyClass = `m-1.5 flex min-h-10 items-center justify-center rounded-lg border border-dashed ${cell.working ? 'border-slate-300 bg-slate-50' : 'border-slate-200 bg-transparent'}`;
                          return (
                            <div key={cell.date} className="border-l border-slate-100">
                              {canCreate ? (
                                <button
                                  type="button"
                                  onClick={() => onCreate(row, cell.date)}
                                  aria-label={t('planning.matrix.assignCell', { name: row.name, date: header?.long || cell.date })}
                                  className={`group w-[calc(100%-0.75rem)] ${emptyClass} transition hover:border-blue-400 hover:bg-blue-50`}
                                >
                                  <Plus className="h-4 w-4 text-slate-400 transition group-hover:text-blue-700 group-focus-visible:text-blue-700" aria-hidden="true" />
                                </button>
                              ) : (
                                <div className={emptyClass} />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {colorLegend.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 px-4 py-2.5" aria-label={t('planning.colors.legendTitle')}>
          <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
            <Palette className="h-3.5 w-3.5" aria-hidden="true" /> {t('planning.colors.legendTitle')}
          </span>
          {colorLegend.map(entry => (
            <span key={entry.category} className="flex min-w-0 max-w-[16rem] items-center gap-1.5 text-xs text-slate-700" title={entry.titles.join(' · ')}>
              <span className={`h-3 w-3 shrink-0 rounded-sm ${planColor(entry.id).swatch}`} aria-hidden="true" />
              <span className="truncate">
                <strong className="font-bold">{entry.category}</strong>
                {entry.titles.length > 0 && ` · ${entry.titles.join(', ')}${entry.more ? ` +${entry.more}` : ''}`}
              </span>
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-xs text-slate-600">
            <PlanAbsenceBadge t={t} kind="leave" />
            <PlanAbsenceBadge t={t} kind="absence" />
          </span>
        </div>
      )}
      <p className="border-t border-slate-100 px-4 py-2.5 text-xs leading-5 text-slate-600">{t('planning.matrix.legend')}</p>

      {cellList && (
        <Sheet
          title={cellList.title}
          subtitle={t('planning.matrix.allTasks', { count: cellList.tasks.length })}
          onClose={() => setCellList(null)}
          closeLabel={t('common.close')}
          placement={renderCellDetail ? 'wide' : 'center'}
        >
          {renderCellDetail ? renderCellDetail({ ...cellList, close: () => setCellList(null) }) : (
          <ul className="space-y-2">
            {cellList.tasks.map(task => (
              <li key={`${task.plan?.firestoreId || ''}-${task.index}`}>
                <button
                  type="button"
                  onClick={() => { setCellList(null); onOpenTask(task, cellList.row, cellList.date); }}
                  className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-3 text-left transition hover:shadow-md ${taskColorStyle(task).cell}`}
                >
                  <span className="min-w-0">
                    <span className="block text-base font-extrabold text-slate-950">{task.title || task.description}</span>
                    {taskMeta(task, slotLabel) && <span className="mt-0.5 block text-sm font-semibold tabular-nums text-slate-700">{taskMeta(task, slotLabel)}</span>}
                    {task.title && task.description && <span className="mt-1 block text-sm text-slate-700">{task.description}</span>}
                    {cellList.broadcast && (
                      <span className="mt-1 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">{cellList.broadcast}</span>
                    )}
                  </span>
                  <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          )}
        </Sheet>
      )}
    </section>
  );
}
