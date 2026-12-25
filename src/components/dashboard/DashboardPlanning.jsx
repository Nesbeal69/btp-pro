import { ArrowUpRight, FileText } from 'lucide-react';
import { resolveTaskColor, taskColorStyle } from '../../utils/planColors';
import { planRecipientName } from '../../utils/planningAssignments';
import DataPending from '../ui/DataPending';
import { SECONDARY_BUTTON } from '../ui/focus';
import PanelTitle from './PanelTitle';
import { PANEL_LINK } from './widgetStyle';

const VISIBLE_TASKS = 4;
const VISIBLE_FILES = 2;

// Tâches du jour, horaire d'abord. `tasks` vient de todayPlanTasks (App.jsx) ; `timeOf(task)` : horaire déjà résolu.
// Les documents appartiennent à la feuille de route : ils sont proposés une fois, sur sa première tâche.
export default function DashboardPlanning({ t, tasks, status = 'ready', timeOf, onOpenFile, onOpenPlanning }) {
  return (
    <section aria-labelledby="dashboard-planning-title" className={`${PANEL_LINK} flex flex-col`}>
      <div className="flex items-baseline justify-between gap-3">
        <PanelTitle id="dashboard-planning-title" mark="planning" onOpen={onOpenPlanning}>{t('dashboard.todayPlanning')}</PanelTitle>
        {tasks.length > 0 && <span title={t('planning.tasksToday', { count: tasks.length })} className="shrink-0 text-[13px] font-semibold tabular-nums text-slate-600">{tasks.length}</span>}
      </div>
      {tasks.length > 0 ? (
        <ul className="@container mt-3 divide-y divide-slate-200 border-y border-slate-200">
          {tasks.slice(0, VISIBLE_TASKS).map((task, index) => {
            const files = tasks[index - 1]?.plan === task.plan ? [] : (Array.isArray(task.plan?.files) ? task.plan.files : []).filter(file => file?.data);
            const category = resolveTaskColor(task)?.category;
            return (
              <li key={index} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
                <div className="flex min-w-0 flex-1 basis-56 flex-col gap-x-4 gap-y-0.5 @md:flex-row @md:items-center">
                  <p className="w-28 shrink-0 text-[13px] font-extrabold tabular-nums text-slate-950">{timeOf(task)}</p>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-950 [overflow-wrap:anywhere]">{task.title || t('planning.untitled')}</h3>
                    {task.description && <p className={`whitespace-pre-line text-[13px] text-slate-700 [overflow-wrap:anywhere] ${tasks.length > 1 ? 'line-clamp-2' : ''}`}>{task.description}</p>}
                    <p className="text-[13px] text-slate-600">{planRecipientName(task.plan) || t('planning.team')}</p>
                    {category && (
                      <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-slate-700">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${taskColorStyle(task).swatch}`} aria-hidden="true" />
                        <span className="truncate">{category}</span>
                      </p>
                    )}
                  </div>
                </div>
                {files.length > 0 && (
                  <div className="flex max-w-full flex-wrap items-center gap-2">
                    {files.slice(0, VISIBLE_FILES).map((file, position) => {
                      const name = file.name || t('planning.pdfDocument');
                      return (
                        <button key={position} type="button" onClick={() => onOpenFile(file)} title={name} aria-label={`${t('common.open')} : ${name}`} className={`${SECONDARY_BUTTON} relative z-1 max-w-full`}>
                          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="max-w-32 truncate">{files.length > 1 ? name : t('common.open')}</span>
                        </button>
                      );
                    })}
                    {files.length > VISIBLE_FILES && <span className="text-xs text-slate-600">{t('planning.moreDocuments', { count: files.length - VISIBLE_FILES })}</span>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : status !== 'ready' ? <DataPending t={t} status={status} /> : (
        <p className="app-well mt-3 p-3.5 text-sm text-slate-600">{t('dashboard.noTask')}</p>
      )}
      <div className="mt-auto pt-3">
        <button type="button" onClick={onOpenPlanning} className={`${SECONDARY_BUTTON} relative z-1 w-full sm:w-auto`}>
          {t('dashboard.openPlanning')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
