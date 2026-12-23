import { Calendar as CalendarIcon, Copy, Download, FileText, Home, Pencil, Trash2, Users } from 'lucide-react';
import { PLAN_SLOT_TYPES } from '../utils/workSchedule';
import { planRecipientName } from '../utils/planningAssignments';
import { taskColorStyle } from '../utils/planColors';

// Carte d'une feuille de route (vue Liste du planning et détail d'une case de la grille) :
// date + « Pour : … » (tous les destinataires de la feuille), créneaux avec horaire, logement et détail,
// feuille de route technique (PDF) et actions Modifier / Dupliquer / Supprimer selon les droits
// (canManage ; « Dupliquer » seulement si `onDuplicate` est fourni, c.-à-d. si l'utilisateur peut créer).
// `stacked` : colonne unique (fenêtre étroite), sans passage en ligne sur ordinateur.
export default function PlanningPlanCard({
  t, plan, isToday = false, stacked = false, dateLabel, slotLabel, fallbackTimeLabel, canManage = false, onOpenPdf, onEdit, onDuplicate, onDelete,
}) {
  return (
    <div
      className={`bg-white border rounded-2xl p-4 md:p-5 relative overflow-hidden flex flex-col justify-between items-start gap-4 md:gap-6 ${stacked ? '' : 'md:flex-row md:items-center'} ${
        isToday ? 'border-blue-400' : 'border-slate-200'
      }`}
    >
      <div className="w-full min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-3 py-1 rounded-full border font-bold text-xs tabular-nums flex items-center gap-1.5 ${
            isToday ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}>
            <CalendarIcon className="w-3.5 h-3.5" /> {isToday ? t('planning.today') : dateLabel(plan.date)}
          </span>

          <span className="px-3 py-1 bg-white text-slate-700 text-xs font-medium rounded-full border border-slate-200 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" /> {t('planning.for')} <strong className="text-slate-900">{planRecipientName(plan) || t('planning.team')}</strong>
          </span>
        </div>

        <div className="space-y-3 pt-1">
          {(Array.isArray(plan.tasksList) && plan.tasksList.length ? plan.tasksList : [{ slotType: plan.slotType || PLAN_SLOT_TYPES.FULL_DAY, timeLabel: plan.timeLabel || fallbackTimeLabel(plan.date), title: plan.title, description: plan.description }]).map((task, tIdx) => {
            const badgeColor = 
              task.slotType === 'Matin' ? 'bg-amber-100 text-amber-800 border-amber-200' :
              task.slotType === 'Après-midi' ? 'bg-indigo-100 text-indigo-800 border-indigo-200' :
              task.slotType === 'Journée complète' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' :
              'bg-blue-100 text-blue-800 border-blue-200';

            return (
              <div key={tIdx} className={`p-3.5 rounded-xl border space-y-1.5 ${taskColorStyle(task).block}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border ${badgeColor}`}>
                    {slotLabel(task.slotType)?.toUpperCase()} ({task.timeLabel})
                  </span>
                  {task.category && (
                    <span className="inline-flex max-w-[12rem] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${taskColorStyle(task).swatch}`} aria-hidden="true" />
                      <span className="truncate">{task.category}</span>
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Home className="w-4 h-4 text-blue-700 shrink-0" /> {task.title}
                </h4>
                {task.description && (
                  <p className="text-xs text-slate-600 leading-relaxed font-medium">
                    {task.description}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className={`w-full shrink-0 ${stacked ? '' : 'md:w-80'} space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200`}>
        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">{t('planning.technicalRoute')}</span>
        
        {plan.files && plan.files.length > 0 ? (
          plan.files.map((fileObj, fIdx) => (
            <div key={fIdx} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 truncate">
                <div className="p-2 bg-red-100 text-red-600 rounded-xl shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <span className="text-xs text-slate-800 font-bold truncate">{fileObj.name || t('planning.pdfDocument')}</span>
              </div>
              <button 
                onClick={() => onOpenPdf(fileObj)} 
                className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 shrink-0 border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50"
              >
                <Download className="w-3.5 h-3.5" /> {t('planning.openPdf')}
              </button>
            </div>
          ))
        ) : (
          <p className="text-xs text-slate-600">{t('planning.noDocument')}</p>
        )}

        {canManage && (
          <div className="pt-2 border-t border-slate-200/60 flex flex-wrap justify-end gap-1.5">
            <button 
              onClick={() => onEdit(plan)} 
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50"
              title={t('planning.editRoute')}
            >
              <Pencil className="w-3 h-3" aria-hidden="true" /> {t('common.edit')}
            </button>

            {onDuplicate && (
              <button
                onClick={() => onDuplicate(plan)}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50"
                title={t('planning.duplicate.title')}
              >
                <Copy className="w-3 h-3" aria-hidden="true" /> {t('planning.duplicate.action')}
              </button>
            )}

            <button 
              onClick={() => onDelete(plan)}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 border-red-200 bg-white text-red-700 hover:bg-red-50"
              title={t('planning.deleteCard')}
            >
              <Trash2 className="w-3 h-3" /> {t('common.delete')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
