import { Calendar as CalendarIcon, Copy, Download, FileText, Home, Trash2 } from 'lucide-react';
import { PLAN_SLOT_TYPES } from '../utils/workSchedule';
import { planRecipientName } from '../utils/planningAssignments';
import { planColor, resolveTaskColor } from '../utils/planColors';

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
      className={`bg-white border rounded-3xl p-6 shadow-sm hover:shadow-md transition-all relative overflow-hidden flex flex-col justify-between items-start gap-6 dark:bg-white ${stacked ? '' : 'md:flex-row md:items-center'} ${
        isToday ? 'border-cyan-500 ring-2 ring-cyan-500/20 bg-gradient-to-r from-cyan-50/30 to-white' : 'border-slate-200/80'
      }`}
    >
      <div className={`space-y-3 flex-1 ${stacked ? "w-full" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-3 py-1 rounded-xl font-mono font-bold text-xs flex items-center gap-1.5 ${
            isToday ? 'bg-cyan-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 border border-slate-200'
          }`}>
            <CalendarIcon className="w-3.5 h-3.5" /> {isToday ? t('planning.today') : dateLabel(plan.date)}
          </span>

          <span className="px-3 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 flex items-center gap-1">
            👥 {t('planning.for')} <strong className="text-slate-900">{planRecipientName(plan) || t('planning.team')}</strong>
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
              <div key={tIdx} className={`p-3.5 bg-slate-50 rounded-2xl border border-l-4 border-slate-200/80 space-y-1.5 ${planColor(resolveTaskColor(task).id).block}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border ${badgeColor}`}>
                    {slotLabel(task.slotType)?.toUpperCase()} ({task.timeLabel})
                  </span>
                  {task.category && (
                    <span className="inline-flex max-w-[12rem] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${planColor(resolveTaskColor(task).id).swatch}`} aria-hidden="true" />
                      <span className="truncate">{task.category}</span>
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Home className="w-4 h-4 text-cyan-600 shrink-0" /> {task.title}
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

      <div className={`w-full shrink-0 ${stacked ? '' : 'md:w-72'} space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-200/70`}>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t('planning.technicalRoute')}</span>
        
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
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> {t('planning.openPdf')}
              </button>
            </div>
          ))
        ) : (
          <p className="text-xs text-slate-400 italic">{t('planning.noDocument')}</p>
        )}

        {canManage && (
          <div className="pt-2 border-t border-slate-200/60 flex justify-end gap-2">
            <button 
              onClick={() => onEdit(plan)} 
              className="text-[10px] bg-amber-50 hover:bg-amber-100 text-amber-700 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1"
              title={t('planning.editRoute')}
            >
              ✏️ {t('common.edit')}
            </button>

            {onDuplicate && (
              <button
                onClick={() => onDuplicate(plan)}
                className="text-[10px] bg-cyan-50 hover:bg-cyan-100 text-cyan-800 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1"
                title={t('planning.duplicate.title')}
              >
                <Copy className="w-3 h-3" aria-hidden="true" /> {t('planning.duplicate.action')}
              </button>
            )}

            <button 
              onClick={() => onDelete(plan)}
              className="text-[10px] bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1"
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
