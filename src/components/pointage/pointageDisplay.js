import { DAY_TYPES, STATES, formatHours } from './pointageModel.js';

export const STATE_STYLES = {
  [STATES.MISSING]: 'border-amber-300 bg-amber-50 text-amber-800',
  [STATES.DRAFT]: 'border-slate-300 bg-slate-100 text-slate-700',
  [STATES.SUBMITTED]: 'border-sky-200 bg-sky-50 text-sky-800',
  [STATES.VALIDATED]: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  [STATES.REJECTED]: 'border-red-200 bg-red-50 text-red-700',
  change: 'border-violet-200 bg-violet-50 text-violet-800',
  future: 'border-slate-200 bg-white text-slate-500',
};

export function dayTypeLabel(t, dayType) {
  if (dayType === DAY_TYPES.LEAVE) return t('attendance.dayType.leave');
  if (dayType === DAY_TYPES.ABSENCE) return t('attendance.dayType.absence');
  return t('attendance.dayType.present');
}

// Résumé lisible d'une journée : « 7,5 h · 08:00–16:30 », « Congés », « Absence · motif ».
export function describeDay(t, day, locale) {
  if (!day) return '';
  if (day.dayType === DAY_TYPES.PRESENT || day.status === DAY_TYPES.PRESENT) {
    const hours = t('attendance.hoursValue', { hours: formatHours(day.hours, locale) });
    return day.startTime && day.endTime ? `${hours} · ${day.startTime}–${day.endTime}` : hours;
  }
  const label = dayTypeLabel(t, day.dayType || day.status);
  return day.absenceReason ? `${label} · ${day.absenceReason}` : label;
}
