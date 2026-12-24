import { useId, useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Sheet } from './ui/Sheet';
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

// Horaires du chantier, réservés aux administrateurs : un petit bouton (onglet Effectifs)
// ouvre une fenêtre compacte. `schedule` : valeur enregistrée sur le chantier (null = horaires par défaut).
export default function WorkScheduleSettings({ t, locale, schedule, isCustom, onSave, onReset, onNotify }) {
  const [draft, setDraft] = useState(null);
  const formatHours = hours => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(hours);

  return (
    <>
      <button
        type="button"
        onClick={() => setDraft(workScheduleDraft(schedule))}
        aria-haspopup="dialog"
        className="app-key inline-flex min-h-11 items-center justify-center gap-1.5 px-2 text-[13px] font-bold text-slate-700 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:px-3.5 sm:text-sm"
      >
        <CalendarClock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        {t('workSchedule.button')}
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${isCustom ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
          {t('workSchedule.weeklyShort', { hours: formatHours(weeklyTargetHours(schedule)) })}
        </span>
      </button>
      {draft && (
        <WorkScheduleDialog
          t={t}
          formatHours={formatHours}
          draft={draft}
          setDraft={setDraft}
          isCustom={isCustom}
          onClose={() => setDraft(null)}
          onSave={onSave}
          onReset={onReset}
          onNotify={onNotify}
        />
      )}
    </>
  );
}

function WorkScheduleDialog({ t, formatHours, draft, setDraft, isCustom, onClose, onSave, onReset, onNotify }) {
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const candidate = useMemo(() => workScheduleFromDraft(draft), [draft]);
  const errors = useMemo(() => new Set(workScheduleErrors(candidate)), [candidate]);
  const valid = errors.size === 0;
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
      onClose();
    } catch (error) {
      console.error('Erreur horaires du chantier :', error);
      onNotify?.(t('workSchedule.saveError'), 'error');
      setBusy(false);
    }
  };

  const timeClass = 'w-[5.5rem] rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs font-semibold text-slate-900 disabled:border-transparent disabled:bg-transparent disabled:text-slate-300';
  const fieldClass = 'mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900';

  return (
    <Sheet
      placement="center"
      title={t('workSchedule.title')}
      subtitle={t('workSchedule.description')}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-black text-slate-900" aria-live="polite">
            {valid ? t('workSchedule.weeklyTotal', { hours: formatHours(weeklyTargetHours(candidate)) }) : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {isCustom && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(onReset, 'workSchedule.resetDone')}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
              >
                {t('workSchedule.reset')}
              </button>
            )}
            <button
              type="submit"
              form={formId}
              disabled={!valid || busy}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy ? t('workSchedule.saving') : t('common.save')}
            </button>
          </div>
        </div>
      )}
    >
      <form
        id={formId}
        className="space-y-4"
        onSubmit={event => {
          event.preventDefault();
          if (valid && !busy) run(() => onSave(candidate), 'workSchedule.saved');
        }}
      >
        <fieldset disabled={busy}>
          <legend className="sr-only">{t('workSchedule.title')}</legend>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {DAY_KEYS.map(key => {
              const day = draft.days[key];
              const dayLabel = t(`workSchedule.days.${key}`);
              const orderError = day.worked && errors.has(`day:${key}`);
              const minutes = day.worked && !orderError ? workedMinutesBetween(candidate, day.start, day.end) : 0;
              return (
                <li key={key} className="px-3 py-1.5">
                  <div className="flex items-center gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={day.worked}
                        onChange={event => updateDay(key, { worked: event.target.checked })}
                        className="h-4 w-4 shrink-0 rounded text-emerald-600"
                        aria-label={`${dayLabel} · ${t('workSchedule.worked')}`}
                      />
                      <span className={`truncate ${day.worked ? '' : 'text-slate-400'}`}>{dayLabel}</span>
                    </label>
                    <input
                      type="time"
                      value={day.start}
                      disabled={!day.worked}
                      onChange={event => updateDay(key, { start: event.target.value })}
                      aria-label={`${dayLabel} · ${t('workSchedule.start')}`}
                      aria-invalid={orderError || undefined}
                      className={timeClass}
                    />
                    <span className="text-xs text-slate-300" aria-hidden="true">–</span>
                    <input
                      type="time"
                      value={day.end}
                      disabled={!day.worked}
                      onChange={event => updateDay(key, { end: event.target.value })}
                      aria-label={`${dayLabel} · ${t('workSchedule.end')}`}
                      aria-invalid={orderError || undefined}
                      className={timeClass}
                    />
                    <span className="w-12 shrink-0 text-right text-[11px] font-bold text-slate-600">
                      {day.worked
                        ? (orderError ? '' : t('workSchedule.dayHours', { hours: formatHours(minutes / 60) }))
                        : '—'}
                    </span>
                  </div>
                  {orderError && (
                    <p className="mt-1 text-[11px] font-semibold text-red-700">{t('workSchedule.errors.dayOrder')}</p>
                  )}
                </li>
              );
            })}
          </ul>
          {errors.has('noWorkingDay') && (
            <p className="mt-2 text-[11px] font-semibold text-red-700">{t('workSchedule.errors.noWorkingDay')}</p>
          )}
        </fieldset>

        <fieldset disabled={busy} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-semibold text-slate-600">
              {t('workSchedule.lunchStart')}
              <input
                type="time"
                value={draft.lunchStart}
                onChange={event => setDraft(current => ({ ...current, lunchStart: event.target.value }))}
                aria-invalid={!lunchValid || undefined}
                className={fieldClass}
              />
              {!lunchValid && <span className="mt-1 block text-[11px] text-red-700">{t('workSchedule.errors.lunchStart')}</span>}
            </label>
            <label className="block text-[11px] font-semibold text-slate-600">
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
                className={fieldClass}
              />
              {errors.has('breakMinutes') && (
                <span className="mt-1 block text-[11px] text-red-700">{t('workSchedule.errors.breakMinutes')}</span>
              )}
            </label>
          </div>
          <p className="text-[11px] text-slate-500">{t('workSchedule.breakHelp')}</p>

          <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-slate-50 p-3">
            <input
              type="checkbox"
              checked={draft.quietHoursOff}
              onChange={event => setDraft(current => ({ ...current, quietHoursOff: event.target.checked }))}
              className="mt-0.5 h-4 w-4 shrink-0 rounded text-emerald-600"
            />
            <span>
              <span className="block text-xs font-bold text-slate-800">{t('workSchedule.quietHoursOff')}</span>
              <span className="mt-0.5 block text-[11px] text-slate-500">{t('workSchedule.quietHoursOffHelp')}</span>
            </span>
          </label>
        </fieldset>
      </form>
    </Sheet>
  );
}
