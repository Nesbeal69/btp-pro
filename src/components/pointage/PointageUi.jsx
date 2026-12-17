import { useEffect, useId, useRef } from 'react';
import { Briefcase, CheckCircle2, Clock, Palmtree, UserX, X } from 'lucide-react';
import {
  DAY_TYPES,
  HOUR_SHORTCUTS,
  MAX_REASON_LENGTH,
  formatHours,
  parseHours,
  suggestedEndTime,
} from './pointageModel';
import { STATE_STYLES, describeDay } from './pointageDisplay';

export function StateBadge({ t, state, change = false, className = '' }) {
  const key = change ? 'change' : state;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATE_STYLES[key]} ${className}`}>
      {t(`attendance.state.${key}`)}
    </span>
  );
}

export function Sheet({ title, subtitle, onClose, closeLabel, children, footer }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previousFocus = document.activeElement;
    panelRef.current?.focus();
    const onKeyDown = event => { if (event.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs md:items-stretch md:justify-end"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl outline-none md:max-h-none md:h-full md:max-w-md md:rounded-none md:rounded-l-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-black text-slate-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
            aria-label={closeLabel}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

const DAY_TYPE_OPTIONS = [
  { value: DAY_TYPES.PRESENT, key: 'present', Icon: Briefcase },
  { value: DAY_TYPES.LEAVE, key: 'leave', Icon: Palmtree },
  { value: DAY_TYPES.ABSENCE, key: 'absence', Icon: UserX },
];

export function EntryForm({ t, locale, entry, onChange, errors = {}, disabled = false }) {
  const fieldId = useId();
  const update = patch => onChange({ ...entry, ...patch });
  const setHours = hoursText => {
    const parsed = parseHours(hoursText);
    const patch = { hours: hoursText };
    if (entry.autoEnd !== false && parsed > 0 && entry.startTime) {
      patch.endTime = suggestedEndTime(entry.startTime, parsed);
    }
    update(patch);
  };
  const setStart = startTime => {
    const parsed = parseHours(entry.hours);
    const patch = { startTime };
    if (entry.autoEnd !== false && parsed > 0 && startTime) patch.endTime = suggestedEndTime(startTime, parsed);
    update(patch);
  };
  const isPresent = entry.dayType === DAY_TYPES.PRESENT;
  const errorText = code => (code ? t(`attendance.errors.${code}`) : '');

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <div>
        <legend className="mb-2 text-xs font-bold text-slate-700">{t('attendance.form.dayType')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {DAY_TYPE_OPTIONS.map(({ value, key, Icon }) => {
            const selected = entry.dayType === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => update({ dayType: value })}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 text-xs font-bold transition ${
                  selected ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {t(`attendance.dayType.${key}`)}
              </button>
            );
          })}
        </div>
      </div>

      {isPresent ? (
        <>
          <div>
            <label htmlFor={`${fieldId}-hours`} className="mb-1.5 block text-xs font-bold text-slate-700">
              {t('attendance.form.hours')}
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {HOUR_SHORTCUTS.map(value => {
                const selected = parseHours(entry.hours) === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setHours(String(value).replace('.', ','))}
                    className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                      selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {t('attendance.hoursValue', { hours: formatHours(value, locale) })}
                  </button>
                );
              })}
            </div>
            <input
              id={`${fieldId}-hours`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={entry.hours}
              onChange={event => setHours(event.target.value)}
              placeholder={t('attendance.form.hoursPlaceholder')}
              aria-invalid={Boolean(errors.hours)}
              aria-describedby={`${fieldId}-hours-help`}
              className={`w-full rounded-xl border px-3.5 py-3 text-base font-bold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/30 ${
                errors.hours ? 'border-red-400 bg-red-50' : 'border-slate-200 bg-slate-50 focus:bg-white'
              }`}
            />
            <p id={`${fieldId}-hours-help`} className={`mt-1 text-[11px] ${errors.hours ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
              {errors.hours ? errorText(errors.hours) : t('attendance.form.hoursHelp')}
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-700">{t('attendance.form.times')}</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-[11px] font-semibold text-slate-500">
                {t('attendance.form.start')}
                <input
                  type="time"
                  value={entry.startTime}
                  onChange={event => setStart(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:bg-white"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-500">
                {t('attendance.form.end')}
                <input
                  type="time"
                  value={entry.endTime}
                  onChange={event => update({ endTime: event.target.value, autoEnd: false })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:bg-white"
                />
              </label>
            </div>
            <p className={`mt-1 text-[11px] ${errors.times ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
              {errors.times ? errorText(errors.times) : t('attendance.form.timesHelp')}
            </p>
          </div>
        </>
      ) : (
        <div>
          <label htmlFor={`${fieldId}-reason`} className="mb-1.5 block text-xs font-bold text-slate-700">
            {t('attendance.form.reasonOptional')}
          </label>
          <textarea
            id={`${fieldId}-reason`}
            rows={3}
            maxLength={MAX_REASON_LENGTH}
            value={entry.reason}
            onChange={event => update({ reason: event.target.value })}
            placeholder={t('attendance.form.reasonPlaceholder')}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:bg-white"
          />
          <p className="mt-1 text-[11px] text-slate-500">{t('attendance.form.reasonHelp')}</p>
        </div>
      )}
    </fieldset>
  );
}

export function ReasonField({ t, label, value, onChange, error, required = false }) {
  const fieldId = useId();
  return (
    <div>
      <label htmlFor={fieldId} className="mb-1.5 block text-xs font-bold text-slate-700">
        {label}{required ? ' *' : ''}
      </label>
      <textarea
        id={fieldId}
        rows={3}
        maxLength={MAX_REASON_LENGTH}
        value={value}
        onChange={event => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 outline-none ${
          error ? 'border-red-400 bg-red-50' : 'border-slate-200 bg-slate-50 focus:bg-white'
        }`}
      />
      {error && <p className="mt-1 text-[11px] font-semibold text-red-600">{t(`attendance.errors.${error}`)}</p>}
    </div>
  );
}

export function DayValues({ t, locale, day, label }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      {label && <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>}
      <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
        {day.dayType === DAY_TYPES.PRESENT || day.status === DAY_TYPES.PRESENT
          ? <Clock className="h-4 w-4 text-blue-600" aria-hidden="true" />
          : <CheckCircle2 className="h-4 w-4 text-slate-500" aria-hidden="true" />}
        {describeDay(t, day, locale)}
      </p>
    </div>
  );
}

export function ActionButton({ tone = 'primary', busy = false, children, className = '', ...props }) {
  const tones = {
    primary: 'bg-blue-600 text-white hover:bg-blue-500 shadow-sm',
    success: 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm',
    danger: 'bg-red-50 text-red-700 hover:bg-red-100',
    neutral: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
  };
  return (
    <button
      type="button"
      disabled={busy || props.disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${tones[tone]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
