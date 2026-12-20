import { Plane, UserX } from 'lucide-react';

// Congés / absence (issus du pointage) : pastille neutre en pointillé et en italique, volontairement
// distincte des tâches de production colorées.
export default function PlanAbsenceBadge({ t, kind, className = '' }) {
  const Icon = kind === 'leave' ? Plane : UserX;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold italic text-slate-600 ${className}`}>
      <Icon className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
      {t(`planning.matrix.absence.${kind}`)}
    </span>
  );
}
