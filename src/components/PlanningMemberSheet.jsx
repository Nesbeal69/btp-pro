import { ArrowUpRight, CalendarDays, Info, List } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import PlanAbsenceBadge from './PlanAbsenceBadge';
import { planColor, resolveTaskColor } from '../utils/planColors';

// Fiche « Assignations de [Nom] » : `data` vient de memberWeeklyAssignments (src/utils/planningMatrix.js),
// calculé sur les feuilles et pointages déjà chargés, jamais sur un historique lu à la demande.
// Ouverte depuis une ligne de la grille : le membre est donc déjà dans le périmètre du rôle.

const capitalize = text => (text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text);

export default function PlanningMemberSheet({
  t, locale, name, data, slotLabel = value => value, canEdit, onOpenTask, onShowWeek, onClose,
}) {
  const dayLabel = date => capitalize(new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC',
  }));
  const range = dates => {
    const options = { day: 'numeric', month: 'short', timeZone: 'UTC' };
    return `${new Date(`${dates[0]}T12:00:00Z`).toLocaleDateString(locale, options)} – ${new Date(`${dates[6]}T12:00:00Z`).toLocaleDateString(locale, { ...options, year: 'numeric' })}`;
  };
  const { weeks, totals } = data;

  return (
    <Sheet
      title={t('planning.matrix.memberSheet.title', { name })}
      subtitle={t('planning.matrix.memberSheet.subtitle', { weeks: totals.weeks, assignments: totals.assignments, empty: totals.emptyDays })}
      onClose={onClose}
      closeLabel={t('common.close')}
      placement="side"
    >
      <div className="space-y-4">
        <p className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 text-[11px] leading-4 text-blue-900">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t('planning.matrix.memberSheet.loadedOnly')}
        </p>
        {!canEdit && (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600">{t('planning.matrix.memberSheet.readOnly')}</p>
        )}

        {weeks.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs font-semibold text-slate-500">
            {t('planning.matrix.memberSheet.empty')}
          </p>
        )}

        {weeks.map(week => (
          <section key={week.id} className="rounded-2xl border border-slate-200 bg-white">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
              <div className="min-w-0">
                <h3 className="flex items-center gap-1.5 text-xs font-black text-slate-900">
                  <CalendarDays className="h-3.5 w-3.5 text-cyan-600" aria-hidden="true" />
                  {t('attendance.weekLabel', { week: week.week, year: week.year })}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {range(week.dates)} · {t('planning.matrix.memberSheet.weekStats', { assignments: week.assignments, empty: week.emptyDays })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onShowWeek(week)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-cyan-700 transition hover:bg-cyan-50"
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" /> {t('planning.matrix.memberSheet.showList')}
              </button>
            </header>
            <ul className="divide-y divide-slate-100">
              {week.days.map(day => (
                <li key={day.date} className="px-3 py-2.5">
                  <p className="text-[11px] font-bold text-slate-500">{dayLabel(day.date)}</p>
                  {day.absence && <PlanAbsenceBadge t={t} kind={day.absence} className="mt-1" />}
                  {day.tasks.map(task => (
                    <button
                      key={`${task.plan?.firestoreId || ''}-${task.index}`}
                      type="button"
                      onClick={() => onOpenTask(task, day.date)}
                      className={`mt-1 flex w-full items-start justify-between gap-2 rounded-xl border border-l-4 border-slate-200/80 px-2.5 py-2 text-left transition ${planColor(resolveTaskColor(task).id).cell}`}
                    >
                      <span className="min-w-0">
                        {task.category && <span className="block truncate text-[10px] font-black uppercase tracking-wide text-slate-500">{task.category}</span>}
                        <span className="block truncate text-xs font-bold text-slate-900">{task.title || task.description}</span>
                        {(task.slotType || task.timeLabel) && (
                          <span className="block truncate text-[10px] text-slate-500">
                            {[task.slotType ? slotLabel(task.slotType) : '', task.timeLabel].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-cyan-700">
                        {t(canEdit ? 'planning.matrix.memberSheet.editOrView' : 'planning.matrix.memberSheet.view')}
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
