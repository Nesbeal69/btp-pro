import { ArrowUpRight, Download, FileText } from 'lucide-react';
import { isTeamWidePlan, planRecipientName } from '../../utils/planningAssignments';
import WidgetMark from './WidgetMark';
import { panelClass } from './widgetStyle';

// Première tâche du jour et ses documents. `task` vient de todayPlanTasks (App.jsx) ; slotLabel est déjà traduit.
export default function DashboardPlanning({ t, dateLabel, task, taskCount, slotLabel, onOpenFile, onOpenPlanning }) {
  const files = Array.isArray(task?.plan?.files) ? task.plan.files.filter(file => file?.data) : [];
  return (
    <section aria-labelledby="dashboard-planning-title" className={panelClass('planning')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-planning-title" className="flex items-center gap-2 text-base font-black text-slate-950 md:text-lg"><WidgetMark id="planning" /> {t('dashboard.todayPlanning')}</h2>
        <span className="shrink-0 text-sm font-bold text-slate-700">{dateLabel}</span>
      </div>
      {task ? (
        <div className="app-well mt-3 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="rounded-md bg-blue-600 px-2 py-0.5 text-xs font-bold tabular-nums text-white">{slotLabel}</p>
            {isTeamWidePlan(task.plan) && (
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-900">{t('planning.team')}</span>
            )}
          </div>
          <h3 className="mt-2 text-base font-extrabold text-slate-950">{task.title || t('planning.untitled')}</h3>
          {task.description && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">{task.description}</p>}
          <p className="mt-2 text-xs text-slate-600">{t('planning.for')} <strong className="text-slate-900">{planRecipientName(task.plan) || t('planning.team')}</strong></p>
          {taskCount > 1 && <p className="mt-1 text-xs font-semibold text-slate-600">{t('planning.tasksToday', { count: taskCount })}</p>}
        </div>
      ) : (
        <p className="app-well mt-3 p-3.5 text-sm text-slate-600">{t('dashboard.noTask')}</p>
      )}
      {files.length > 0 && (
        <div className="mt-3">
          <h3 className="text-xs font-bold text-slate-700">{t('planning.technicalRoute')}</h3>
          <ul className="mt-1 divide-y divide-slate-100">
            {files.slice(0, 2).map((file, index) => (
              <li key={`${file.name || 'document'}-${index}`} className="flex items-center justify-between gap-2 py-1">
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{file.name || t('planning.pdfDocument')}</span>
                </span>
                <button type="button" onClick={() => onOpenFile(file)} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-bold text-blue-700 hover:bg-blue-50">
                  <Download className="h-4 w-4" aria-hidden="true" /> {t('common.open')}
                </button>
              </li>
            ))}
          </ul>
          {files.length > 2 && <p className="text-xs text-slate-500">{t('planning.moreDocuments', { count: files.length - 2 })}</p>}
        </div>
      )}
      <button type="button" onClick={onOpenPlanning} className="app-cta mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        {t('dashboard.openPlanning')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
