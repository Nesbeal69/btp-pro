import { useState } from 'react';
import { CalendarOff, Check, CheckCheck, Pencil, X } from 'lucide-react';
import { DAY_TYPES, MAX_REASON_LENGTH, entryFromRecord, formatHours, parseHours, suggestedEndTime, validateEntry } from './pointageModel';
import { ActionButton, Sheet } from './PointageUi';
import { dayTypeLabel } from './pointageDisplay';
import { formatDayLabel, formatShortDay } from './dateLabels';
import { missedDays, sentDays, splitByEntry } from './teamWeek';

const BAR_BUTTON = 'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-9';
const LIGHT = 'border-slate-300 bg-white text-slate-700 enabled:hover:border-emerald-400 enabled:hover:bg-emerald-50';

// Actions groupées : en tête du tableau sur PC, fixées en bas d'écran sur mobile.
export function BulkBar({ t, rows, onAction, onClear }) {
  const sent = sentDays(rows).length;
  const missed = missedDays(rows).length;
  return (
    <div
      role="toolbar"
      aria-label={t('attendance.bulkActions')}
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 items-center gap-2 border-t border-emerald-300 bg-emerald-100 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-6px_20px_rgb(15_23_42/0.12)] md:sticky md:inset-x-auto md:bottom-auto md:top-16 md:z-10 md:flex md:min-h-13 md:rounded-t-2xl md:border-b md:border-t-0 md:border-emerald-200 md:py-2 md:shadow-none"
    >
      <p className="text-sm font-bold tabular-nums text-emerald-950 md:mr-auto">{t('attendance.selectedWorkers', { count: rows.length })}</p>
      <button type="button" onClick={onClear} aria-label={t('attendance.clearSelection')} className={`${BAR_BUTTON} ${LIGHT} justify-self-end md:order-last`}>
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" disabled={!sent} onClick={() => onAction('validate')} className={`${BAR_BUTTON} col-span-2 border-emerald-700 bg-emerald-700 text-white enabled:hover:bg-emerald-800`}>
        <CheckCheck className="h-4 w-4" aria-hidden="true" />{t('attendance.validateCount', { count: sent })}
      </button>
      <button type="button" disabled={!missed} onClick={() => onAction('missing')} className={`${BAR_BUTTON} ${LIGHT}`}>
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.fixMissing', { count: missed })}
      </button>
      <button type="button" onClick={() => onAction('away')} className={`${BAR_BUTTON} ${LIGHT}`}>
        <CalendarOff className="h-4 w-4" aria-hidden="true" />{t('attendance.markAway')}
      </button>
    </div>
  );
}

const Note = ({ children, ...props }) => <p className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-700" {...props}>{children}</p>;

// Cadre commun : `save` renvoie false en cas d'échec ; la fenêtre reste alors ouverte avec les journées restantes.
function BulkSheet({ t, title, subtitle, saveLabel, disabled, save, onClose, onDone, children }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = () => { if (!busy) onClose(); };
  const submit = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const saved = await save();
      if (saved) onDone();
      else setFailed(saved === false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      placement="center"
      title={title}
      subtitle={subtitle}
      onClose={close}
      closeLabel={t('common.close')}
      footer={(
        <div className="flex flex-wrap justify-end gap-2">
          <ActionButton tone="neutral" disabled={busy} onClick={close}>{t('common.cancel')}</ActionButton>
          <ActionButton tone="success" disabled={busy || disabled} onClick={submit}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />{busy ? t('common.saving') : saveLabel}
          </ActionButton>
        </div>
      )}
    >
      {failed && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{t('attendance.saveFailedInline')}</p>}
      <fieldset disabled={busy} className="space-y-4">{children}</fieldset>
    </Sheet>
  );
}

function ValidateSheet({ t, locale, rows, actions, ...frame }) {
  const items = sentDays(rows);
  return (
    <BulkSheet {...frame} t={t} title={t('attendance.bulkTitle')} subtitle={t('attendance.bulkHelp')} saveLabel={t('attendance.validateCount', { count: items.length })} disabled={!items.length} save={() => actions.validateMany(items)}>
      <ul className="divide-y divide-slate-100">
        {items.map(({ id, worker, date, record }) => (
          <li key={id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="min-w-0 break-words font-semibold text-slate-900">{worker.name}<span className="block text-xs font-normal text-slate-600">{formatDayLabel(date, locale)}</span></span>
            <span className="shrink-0 font-bold tabular-nums text-slate-950">{record.dayType === DAY_TYPES.PRESENT ? t('attendance.hoursValue', { hours: formatHours(record.hours, locale) }) : dayTypeLabel(t, record.dayType)}</span>
          </li>
        ))}
      </ul>
    </BulkSheet>
  );
}

function MissingSheet({ t, locale, rows, actions, workSchedule, ...frame }) {
  const [edits, setEdits] = useState({});
  const [showErrors, setShowErrors] = useState(false);
  // Heures proposées selon l'horaire du chantier ; la fin de journée suit les heures corrigées.
  const items = missedDays(rows).map(item => {
    const proposed = entryFromRecord(null, item.date, workSchedule);
    const { hours = formatHours(proposed.hours, locale), skip = false } = edits[item.id] || {};
    const parsed = parseHours(hours);
    const endTime = parsed > 0 && proposed.startTime ? suggestedEndTime(proposed.startTime, parsed, workSchedule) : '';
    return { ...item, hours, skip, result: validateEntry({ ...proposed, hours, startTime: endTime ? proposed.startTime : '', endTime }) };
  });
  const chosen = items.filter(item => !item.skip);
  const edit = (id, patch) => setEdits(current => ({ ...current, [id]: { ...current[id], ...patch } }));
  const save = async () => {
    if (chosen.some(item => !item.result.ok)) {
      setShowErrors(true);
      return null;
    }
    return actions.correctMany(chosen.map(({ worker, date, result }) => ({ worker, date, value: result.value })));
  };
  return (
    <BulkSheet {...frame} t={t} title={t('attendance.missingTitle')} subtitle={t('attendance.missingHelp')} saveLabel={t('attendance.saveAndValidate')} disabled={!chosen.length} save={save}>
      <Note>{t('attendance.missingNote')}</Note>
      <ul className="divide-y divide-slate-100">
        {items.map(({ id, worker, date, hours, skip, result }) => {
          const error = showErrors && !skip && (result.errors.hours || result.errors.times);
          const dayLabel = formatDayLabel(date, locale);
          return (
            <li key={id} className="py-2.5 text-sm">
              <div className="flex items-center gap-3">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={!skip} onChange={event => edit(id, { skip: !event.target.checked })} className="h-5 w-5 shrink-0 accent-emerald-700" />
                  <span className="min-w-0 break-words font-semibold text-slate-900">{worker.name}<span className="block text-xs font-normal text-slate-600">{dayLabel}</span></span>
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  disabled={skip}
                  value={hours}
                  onChange={event => edit(id, { hours: event.target.value })}
                  aria-label={t('attendance.hoursFor', { name: worker.name, day: dayLabel })}
                  aria-invalid={Boolean(error)}
                  className={`h-11 w-20 rounded-xl border px-3 text-right text-base font-bold tabular-nums text-slate-950 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600 ${error ? 'border-red-400 bg-red-50' : 'border-slate-300 bg-white'}`}
                />
                <span aria-hidden="true" className="text-slate-600">h</span>
              </div>
              {error && <p role="alert" className="text-right text-xs font-semibold text-red-700">{t(`attendance.errors.${error}`)}</p>}
            </li>
          );
        })}
      </ul>
    </BulkSheet>
  );
}

const chipClass = on => `min-h-11 rounded-xl border px-3 text-xs font-bold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-9 ${on ? 'border-emerald-400 bg-emerald-100 text-emerald-900' : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-400'}`;

function AwaySheet({ t, locale, today, rows, columns, actions, ...frame }) {
  const [dayType, setDayType] = useState(DAY_TYPES.LEAVE);
  const [dates, setDates] = useState(() => columns.filter(date => date === today));
  const [reason, setReason] = useState('');
  const { free, taken } = splitByEntry(rows, dates);
  const toggle = date => setDates(current => (current.includes(date) ? current.filter(item => item !== date) : [...current, date]));
  const save = () => {
    const { value } = validateEntry({ dayType, reason });
    return actions.correctMany(free.map(({ worker, date }) => ({ worker, date, value })));
  };
  return (
    <BulkSheet {...frame} t={t} title={t('attendance.awayTitle')} subtitle={rows.map(row => row.worker.name).join(', ')} saveLabel={t('attendance.saveDays', { count: free.length })} disabled={!free.length} save={save}>
      <div role="group" aria-label={t('attendance.form.dayType')}>
        <p className="mb-1.5 text-xs font-bold text-slate-700">{t('attendance.form.dayType')}</p>
        <div className="flex flex-wrap gap-2">
          {[DAY_TYPES.LEAVE, DAY_TYPES.ABSENCE].map(type => <button key={type} type="button" aria-pressed={type === dayType} onClick={() => setDayType(type)} className={chipClass(type === dayType)}>{dayTypeLabel(t, type)}</button>)}
        </div>
      </div>
      <div role="group" aria-label={t('attendance.days')}>
        <p className="mb-1.5 text-xs font-bold text-slate-700">{t('attendance.days')}</p>
        <div className="flex flex-wrap gap-2">
          {columns.map(date => <button key={date} type="button" data-day={date} aria-pressed={dates.includes(date)} onClick={() => toggle(date)} className={chipClass(dates.includes(date))}>{formatShortDay(date, locale).weekday} {Number(date.slice(8))}</button>)}
        </div>
      </div>
      <label className="block text-xs font-bold text-slate-700">
        {t('attendance.form.reasonOptional')}
        <input type="text" maxLength={MAX_REASON_LENGTH} value={reason} onChange={event => setReason(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600" />
      </label>
      {taken.length > 0 && <Note role="status">{t('attendance.alreadyEntered', { list: taken.map(({ worker, date }) => `${worker.name} (${formatDayLabel(date, locale)})`).join(', ') })}</Note>}
    </BulkSheet>
  );
}

const SHEETS = { validate: ValidateSheet, missing: MissingSheet, away: AwaySheet };

// `rows` suit les données en direct : une journée saisie entre-temps sort de la liste, elle n'est jamais écrasée.
export function BulkDialog({ kind, ...props }) {
  const Dialog = SHEETS[kind];
  return <Dialog {...props} />;
}
