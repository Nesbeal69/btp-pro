import { Plane, UserX } from 'lucide-react';

// Congés / absence (issus du pointage) : pastille neutre en pointillé et en italique, volontairement
// distincte des tâches de production colorées.
export default function PlanAbsenceBadge({ t, kind, className = '' }) {
  const Icon = kind === 'leave' ? Plane : UserX;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border border-dashed border-slate-400 bg-white px-2 py-0.5 text-xs font-semibold italic text-slate-700 ${className}`}>
      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
      {t(`planning.matrix.absence.${kind}`)}
    </span>
  );
}
