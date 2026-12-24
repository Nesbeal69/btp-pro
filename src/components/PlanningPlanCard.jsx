import { Calendar as CalendarIcon, Clock, Copy, Download, FileText, Pencil, Trash2, Users } from 'lucide-react';
import { PLAN_SLOT_TYPES } from '../utils/workSchedule';
import { planRecipientName } from '../utils/planningAssignments';
import { taskColorStyle } from '../utils/planColors';

const KEY = 'app-key inline-flex min-h-11 items-center justify-center gap-1.5 px-3 text-sm font-bold transition md:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

// Carte d'une feuille de route (vue Liste du planning et détail d'une case de la grille) :
// date + « Pour : … » (tous les destinataires de la feuille), créneaux avec horaire, logement et détail,
// feuille de route technique (PDF) et actions Modifier / Dupliquer / Supprimer selon les droits
// (canManage ; « Dupliquer » seulement si `onDuplicate` est fourni, c.-à-d. si l'utilisateur peut créer).
// Le créneau reste neutre : sur cette carte, seule la catégorie d'une tâche porte une couleur.
// `stacked` : colonne unique (fenêtre étroite), sans passage en ligne sur ordinateur.
export default function PlanningPlanCard({
  t, plan, isToday = false, stacked = false, dateLabel, slotLabel, fallbackTimeLabel, canManage = false, onOpenPdf, onEdit, onDuplicate, onDelete,
}) {
  const files = Array.isArray(plan.files) ? plan.files : [];
  const tasks = Array.isArray(plan.tasksList) && plan.tasksList.length
    ? plan.tasksList
    : [{ slotType: plan.slotType || PLAN_SLOT_TYPES.FULL_DAY, timeLabel: plan.timeLabel || fallbackTimeLabel(plan.date), title: plan.title, description: plan.description }];
  return (
    <article className={`overflow-hidden rounded-2xl border bg-white ${isToday ? 'border-blue-500' : 'border-slate-200'}`}>
      <header className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-4 py-3 md:px-5 ${isToday ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-slate-50'}`}>
        <p className={`flex items-center gap-2 text-base font-black tabular-nums ${isToday ? 'text-blue-800' : 'text-slate-950'}`}>
          <CalendarIcon className="h-4 w-4 shrink-0" aria-hidden="true" /> {isToday ? t('planning.matrix.today') : dateLabel(plan.date)}
        </p>
        <p className="flex min-w-0 items-start gap-1.5 text-sm text-slate-700">
          <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span className="min-w-0">{t('planning.for')} <strong className="text-slate-950">{planRecipientName(plan) || t('planning.team')}</strong></span>
        </p>
      </header>

      <div className={`flex flex-col gap-4 p-4 md:p-5 ${stacked ? '' : 'md:flex-row md:items-start md:gap-6'}`}>
        <ul className="w-full min-w-0 flex-1 space-y-2.5">
          {tasks.map((task, index) => {
            const color = taskColorStyle(task);
            return (
              <li key={index} className={`rounded-xl border p-3.5 ${color.block}`}>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <p className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1 text-sm font-extrabold tabular-nums text-white">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {task.timeLabel || slotLabel(task.slotType)}
                  </p>
                  {task.timeLabel && <p className="text-sm font-semibold text-slate-700">{slotLabel(task.slotType)}</p>}
                  {task.category && (
                    <p className="inline-flex max-w-[14rem] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-800 sm:ml-auto">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${color.swatch}`} aria-hidden="true" />
                      <span className="truncate">{task.category}</span>
                    </p>
                  )}
                </div>
                <h3 className="mt-2 text-base font-extrabold leading-snug text-slate-950">{task.title || t('planning.untitled')}</h3>
                {task.description && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{task.description}</p>}
              </li>
            );
          })}
        </ul>

        <div className={`w-full shrink-0 space-y-3 ${stacked ? '' : 'md:w-80'}`}>
          <section className="app-well p-3.5">
            <h3 className="text-sm font-bold text-slate-800">{t('planning.technicalRoute')}</h3>
            {files.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {files.map((file, index) => (
                  <li key={index} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900">
                      <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      <span className="truncate">{file.name || t('planning.pdfDocument')}</span>
                    </span>
                    <button type="button" onClick={() => onOpenPdf(file)} className={`${KEY} shrink-0 text-blue-700`}>
                      <Download className="h-4 w-4" aria-hidden="true" /> {t('planning.openPdf')}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-0.5 text-sm text-slate-600">{t('planning.noDocument')}</p>
            )}
          </section>

          {canManage && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onEdit(plan)} title={t('planning.editRoute')} className={`${KEY} flex-1 text-slate-800`}>
                <Pencil className="h-4 w-4" aria-hidden="true" /> {t('common.edit')}
              </button>
              {onDuplicate && (
                <button type="button" onClick={() => onDuplicate(plan)} title={t('planning.duplicate.title')} className={`${KEY} flex-1 text-slate-800`}>
                  <Copy className="h-4 w-4" aria-hidden="true" /> {t('planning.duplicate.action')}
                </button>
              )}
              <button type="button" onClick={() => onDelete(plan)} title={t('planning.deleteCard')} className={`${KEY} flex-1 text-red-700`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> {t('common.delete')}
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
