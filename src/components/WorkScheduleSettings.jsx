import { useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import {
  DAY_KEYS,
  MAX_BREAK_MINUTES,
  timeToMinutes,
  weeklyTargetHours,
  workScheduleDraft,
  workScheduleErrors,
  workScheduleFromDraft,
  workedMinutesBetween,
} from '../utils/workSchedule';

// Horaires du chantier, réservés aux administrateurs (onglet Effectifs).
// `schedule` : valeur enregistrée sur le chantier (null = horaires par défaut).
// Le composant est remonté (prop `key`) quand la valeur enregistrée change.
export default function WorkScheduleSettings({ t, locale, schedule, isCustom, onSave, onReset, onNotify }) {
  const [draft, setDraft] = useState(() => workScheduleDraft(schedule));
  const [busy, setBusy] = useState(false);

  const candidate = useMemo(() => workScheduleFromDraft(draft), [draft]);
  const errors = useMemo(() => new Set(workScheduleErrors(candidate)), [candidate]);
  const valid = errors.size === 0;
  const formatHours = hours => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(hours);
  const lunchValid = timeToMinutes(draft.lunchStart) != null;

  const updateDay = (key, patch) => setDraft(current => ({
    ...current,
    days: { ...current.days, [key]: { ...current.days[key], ...patch } },
  }));

  const run = async (action, successKey) => {
    setBusy(true);
    try {
      await action();
      onNotify?.(t(successKey), 'success');
    } catch (error) {
      console.error('Erreur horaires du chantier :', error);
      onNotify?.(t('workSchedule.saveError'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = 'rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400';

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm md:p-6" aria-labelledby="work-schedule-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <h3 id="work-schedule-title" className="text-sm font-bold text-slate-900">{t('workSchedule.title')}</h3>
            <p className="mt-1 text-xs text-slate-500">{t('workSchedule.description')}</p>
          </div>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${isCustom ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
          {t(isCustom ? 'workSchedule.customBadge' : 'workSchedule.defaultBadge')}
        </span>
      </div>

      <form
        className="space-y-4"
        onSubmit={event => {
          event.preventDefault();
          if (!valid || busy) return;
          run(() => onSave(candidate), 'workSchedule.saved');
        }}
      >
        <fieldset disabled={busy} className="space-y-1.5">
          <legend className="sr-only">{t('workSchedule.title')}</legend>
          {DAY_KEYS.map(key => {
            const day = draft.days[key];
            const dayLabel = t(`workSchedule.days.${key}`);
            const orderError = day.worked && errors.has(`day:${key}`);
            const minutes = day.worked && !orderError ? workedMinutesBetween(candidate, day.start, day.end) : 0;
            return (
              <div key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-slate-50 px-3 py-2">
                <label className="flex w-36 cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={day.worked}
                    onChange={event => updateDay(key, { worked: event.target.checked })}
                    className="h-4 w-4 rounded text-emerald-600"
                  />
                  {dayLabel}
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  {t('workSchedule.start')}
                  <input
                    type="time"
                    value={day.start}
                    disabled={!day.worked}
                    onChange={event => updateDay(key, { start: event.target.value })}
                    aria-label={`${dayLabel} · ${t('workSchedule.start')}`}
                    aria-invalid={orderError || undefined}
                    className={fieldClass}
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  {t('workSchedule.end')}
                  <input
                    type="time"
                    value={day.end}
                    disabled={!day.worked}
                    onChange={event => updateDay(key, { end: event.target.value })}
                    aria-label={`${dayLabel} · ${t('workSchedule.end')}`}
                    aria-invalid={orderError || undefined}
                    className={fieldClass}
                  />
                </label>
                <span className="ml-auto text-[11px] font-bold text-slate-700">
                  {day.worked
                    ? (orderError ? '' : t('workSchedule.dayHours', { hours: formatHours(minutes / 60) }))
                    : t('workSchedule.notWorked')}
                </span>
                {orderError && (
                  <p className="w-full text-[11px] font-semibold text-red-700">{t('workSchedule.errors.dayOrder')}</p>
                )}
              </div>
            );
          })}
          {errors.has('noWorkingDay') && (
            <p className="text-[11px] font-semibold text-red-700">{t('workSchedule.errors.noWorkingDay')}</p>
          )}
        </fieldset>

        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">
            {t('workSchedule.lunchStart')}
            <input
              type="time"
              value={draft.lunchStart}
              onChange={event => setDraft(current => ({ ...current, lunchStart: event.target.value }))}
              aria-invalid={!lunchValid || undefined}
              className={`mt-1 block w-full ${fieldClass}`}
            />
            {!lunchValid && <span className="mt-1 block text-[11px] text-red-700">{t('workSchedule.errors.lunchStart')}</span>}
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            {t('workSchedule.breakMinutes')}
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_BREAK_MINUTES}
              step="5"
              value={draft.breakMinutes}
              onChange={event => setDraft(current => ({ ...current, breakMinutes: event.target.value }))}
              aria-invalid={errors.has('breakMinutes') || undefined}
              className={`mt-1 block w-full ${fieldClass}`}
            />
            {errors.has('breakMinutes') && (
              <span className="mt-1 block text-[11px] text-red-700">{t('workSchedule.errors.breakMinutes')}</span>
            )}
          </label>
          <p className="text-[11px] text-slate-500 sm:col-span-2">{t('workSchedule.breakHelp')}</p>

          <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
            <input
              type="checkbox"
              checked={draft.quietHoursOff}
              onChange={event => setDraft(current => ({ ...current, quietHoursOff: event.target.checked }))}
              className="mt-0.5 h-4 w-4 rounded text-emerald-600"
            />
            <span>
              <span className="block text-xs font-bold text-slate-800">{t('workSchedule.quietHoursOff')}</span>
              <span className="block text-[11px] text-slate-500">{t('workSchedule.quietHoursOffHelp')}</span>
            </span>
          </label>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <p className="text-sm font-black text-slate-900" aria-live="polite">
            {valid ? t('workSchedule.weeklyTotal', { hours: formatHours(weeklyTargetHours(candidate)) }) : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            {isCustom && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(async () => {
                  await onReset();
                  setDraft(workScheduleDraft(null));
                }, 'workSchedule.resetDone')}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {t('workSchedule.reset')}
              </button>
            )}
            <button
              type="submit"
              disabled={!valid || busy}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy ? t('workSchedule.saving') : t('workSchedule.save')}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
