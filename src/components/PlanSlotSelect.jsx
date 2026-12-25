import { PLAN_SLOT_TYPES, isPlanSlotAvailable, planSlotLabel } from '../utils/workSchedule';

const SLOT_OPTIONS = [
  { value: PLAN_SLOT_TYPES.MORNING, key: 'planning.morning' },
  { value: PLAN_SLOT_TYPES.AFTERNOON, key: 'planning.afternoon' },
  { value: PLAN_SLOT_TYPES.FULL_DAY, key: 'planning.fullDay' },
  { value: PLAN_SLOT_TYPES.CUSTOM, key: 'planning.customSlot' },
];

// Créneau d'une tâche de planning, calé sur l'horaire du chantier pour la date choisie :
// un créneau absent ce jour-là (après-midi du vendredi…) reste visible mais désactivé.
export default function PlanSlotSelect({ t, label, workSchedule, date, task, onChange, className = '' }) {
  const unavailable = !isPlanSlotAvailable(workSchedule, date, task.slotType);
  return (
    <div>
      <label className="block text-sm font-bold text-slate-800">
        {label}
        <select
          value={task.slotType}
          onChange={event => {
            const slotType = event.target.value;
            const timeLabel = planSlotLabel(workSchedule, date, slotType);
            // Créneau personnalisé : on garde l'horaire saisi.
            onChange({ slotType, timeLabel: timeLabel == null ? task.timeLabel : timeLabel });
          }}
          aria-invalid={unavailable || undefined}
          className={`mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-semibold text-slate-950 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${className}`}
        >
          {SLOT_OPTIONS.map(option => {
            const available = isPlanSlotAvailable(workSchedule, date, option.value);
            return (
              <option key={option.value} value={option.value} disabled={!available}>
                {t(option.key)}{available ? '' : ` (${t('planning.slotUnavailable')})`}
              </option>
            );
          })}
        </select>
      </label>
      {unavailable && (
        <p className="mt-1 text-xs font-semibold text-amber-800" role="status">{t('planning.slotUnavailableHelp')}</p>
      )}
    </div>
  );
}
