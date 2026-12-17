import { PLAN_SLOT_TYPES, isPlanSlotAvailable, planSlotLabel } from '../utils/workSchedule';

const SLOT_OPTIONS = [
  { value: PLAN_SLOT_TYPES.MORNING, icon: '🌅', key: 'planning.morning' },
  { value: PLAN_SLOT_TYPES.AFTERNOON, icon: '☀️', key: 'planning.afternoon' },
  { value: PLAN_SLOT_TYPES.FULL_DAY, icon: '📅', key: 'planning.fullDay' },
  { value: PLAN_SLOT_TYPES.CUSTOM, icon: '⏱️', key: 'planning.customSlot' },
];

// Créneau d'une tâche de planning, calé sur l'horaire du chantier pour la date choisie :
// un créneau absent ce jour-là (après-midi du vendredi…) reste visible mais désactivé.
export default function PlanSlotSelect({ t, label, workSchedule, date, task, onChange, className = '' }) {
  const unavailable = !isPlanSlotAvailable(workSchedule, date, task.slotType);
  return (
    <div>
      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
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
          className={`mt-1 w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold normal-case outline-none ${className}`}
        >
          {SLOT_OPTIONS.map(option => {
            const available = isPlanSlotAvailable(workSchedule, date, option.value);
            return (
              <option key={option.value} value={option.value} disabled={!available}>
                {option.icon} {t(option.key)}{available ? '' : ` (${t('planning.slotUnavailable')})`}
              </option>
            );
          })}
        </select>
      </label>
      {unavailable && (
        <p className="mt-1 text-[10px] font-semibold text-amber-700" role="status">{t('planning.slotUnavailableHelp')}</p>
      )}
    </div>
  );
}
