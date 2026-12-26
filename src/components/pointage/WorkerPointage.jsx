import { useMemo, useState } from 'react';
import { CalendarClock, Lock, Pencil, Send, Undo2 } from 'lucide-react';
import {
  STATES,
  entryFromRecord,
  formatHours,
  isWorkingDay,
  summarizeWeek,
  validateEntry,
  workerCanEditDate,
} from './pointageModel';
import { ActionButton, DayValues, EntryForm, ReasonField, Sheet, StateBadge } from './PointageUi';
import { weeklyTargetHours } from '../../utils/workSchedule';
import { describeDay } from './pointageDisplay';
import { formatDayLabel } from './dateLabels';

const DRAFT_PREFIX = 'btp:pointage-draft';

function readDraft(scope, date) {
  try {
    const raw = window.localStorage.getItem(`${DRAFT_PREFIX}:${scope}:${date}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeDraft(scope, date, entry) {
  try {
    window.localStorage.setItem(`${DRAFT_PREFIX}:${scope}:${date}`, JSON.stringify(entry));
  } catch {
    // Stockage indisponible (navigation privée) : le brouillon n'est simplement pas conservé.
  }
}

function clearDraft(scope, date) {
  try {
    window.localStorage.removeItem(`${DRAFT_PREFIX}:${scope}:${date}`);
  } catch {
    // Rien à nettoyer.
  }
}

const sameEntry = (a, b) => ['dayType', 'hours', 'startTime', 'endTime', 'reason']
  .every(key => String(a?.[key] ?? '') === String(b?.[key] ?? ''));

export default function WorkerPointage({ t, locale, today, weekDates, records, draftScope, actions, readOnly = false, workSchedule = null }) {
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [draftVersion, setDraftVersion] = useState(0);

  const summary = useMemo(
    () => summarizeWeek(records, weekDates, today, workSchedule),
    [records, weekDates, today, workSchedule],
  );
  // Objectif déduit de l'horaire du chantier (somme des jours travaillés, pauses déduites).
  const weeklyTarget = weeklyTargetHours(workSchedule);
  const drafts = useMemo(() => {
    void draftVersion;
    return Object.fromEntries(weekDates.map(date => [date, readDraft(draftScope, date)]).filter(([, draft]) => draft));
  }, [weekDates, draftScope, draftVersion]);

  const progress = weeklyTarget > 0 ? Math.min(100, Math.round((summary.totalHours / weeklyTarget) * 100)) : 0;

  const openEntry = (date, record) => {
    const initial = record && record.state !== STATES.MISSING ? entryFromRecord(record, date, workSchedule) : entryFromRecord(null, date, workSchedule);
    const draft = drafts[date];
    setSheet({ mode: 'entry', date, record, initial, entry: draft || initial, errors: {}, failed: false });
  };
  const openChange = (date, record) => {
    const initial = entryFromRecord(record, date, workSchedule);
    setSheet({ mode: 'change', date, record, initial, entry: initial, reason: '', errors: {}, failed: false });
  };
  const openCancel = (date, record) => setSheet({ mode: 'cancel', date, record, failed: false });

  const closeSheet = () => {
    if (busy) return;
    if (sheet?.mode === 'entry') {
      if (!sameEntry(sheet.entry, sheet.initial)) writeDraft(draftScope, sheet.date, sheet.entry);
      setDraftVersion(version => version + 1);
    }
    setSheet(null);
  };

  const discardDraft = () => {
    clearDraft(draftScope, sheet.date);
    setDraftVersion(version => version + 1);
    setSheet(null);
  };

  const run = async (operation, onSuccess) => {
    setBusy(true);
    try {
      const ok = await operation();
      if (ok) {
        onSuccess?.();
        setSheet(null);
      } else {
        setSheet(current => (current ? { ...current, failed: true } : current));
      }
    } finally {
      setBusy(false);
    }
  };

  const submitEntry = () => {
    const result = validateEntry(sheet.entry);
    if (!result.ok) {
      setSheet(current => ({ ...current, errors: result.errors }));
      return;
    }
    const { date, record } = sheet;
    run(() => actions.submitDay(date, result.value, record), () => {
      clearDraft(draftScope, date);
      setDraftVersion(version => version + 1);
    });
  };

  const submitChange = () => {
    const result = validateEntry(sheet.entry);
    const errors = { ...result.errors };
    if (!sheet.reason.trim()) errors.changeReason = 'changeReasonRequired';
    if (Object.keys(errors).length) {
      setSheet(current => ({ ...current, errors }));
      return;
    }
    run(() => actions.requestChange(sheet.record, result.value, sheet.reason));
  };

  const confirmCancel = () => run(() => actions.cancelChange(sheet.record));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold text-slate-500">{t('attendance.myWeek')}</p>
            <p className="mt-1 text-2xl font-black text-slate-950">
              {t('attendance.weekTotal', {
                hours: formatHours(summary.totalHours, locale),
                target: formatHours(weeklyTarget, locale),
              })}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">{t('attendance.countValidated', { count: summary.counts.validated })}</span>
            <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-800">{t('attendance.countSubmitted', { count: summary.counts.submitted })}</span>
            {summary.counts.rejected > 0 && (
              <span className="rounded-full bg-red-50 px-2.5 py-1 text-red-700">{t('attendance.countRejected', { count: summary.counts.rejected })}</span>
            )}
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">{t('attendance.workerHelp')}</p>
      </section>

      <ol className="space-y-2.5">
        {summary.days.map(({ date, record }) => {
          const isToday = date === today;
          const isFuture = date > today;
          const editable = !readOnly && workerCanEditDate(date, today);
          const weekend = !isWorkingDay(date, workSchedule);
          const draft = drafts[date];
          const state = record ? record.state : draft ? STATES.DRAFT : STATES.MISSING;
          const change = record?.changeRequest || null;
          const showMissing = !record && !draft && !isFuture && !weekend;

          let action = null;
          if (readOnly) {
            action = null;
          } else if (isFuture) {
            action = <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500"><CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.availableOnDay')}</span>;
          } else if (!record || state === STATES.SUBMITTED || state === STATES.REJECTED) {
            if (editable) {
              const label = draft ? t('attendance.resume') : !record ? t('attendance.enterDay') : state === STATES.REJECTED ? t('attendance.fix') : t('common.edit');
              action = (
                <ActionButton tone={!record ? 'primary' : 'neutral'} onClick={() => openEntry(date, record)} className={isToday && !record ? 'ring-2 ring-blue-300' : ''}>
                  {!record ? <Send className="h-3.5 w-3.5" aria-hidden="true" /> : <Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                  {label}
                </ActionButton>
              );
            } else if (!record && !weekend) {
              action = <span className="text-[11px] font-semibold text-amber-700">{t('attendance.windowClosed')}</span>;
            }
          } else if (state === STATES.VALIDATED) {
            action = change
              ? (!change.legacy && (
                <ActionButton tone="neutral" onClick={() => openCancel(date, record)}>
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.cancelChange')}
                </ActionButton>
              ))
              : (
                <ActionButton tone="neutral" onClick={() => openChange(date, record)}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.requestChange')}
                </ActionButton>
              );
          }

          if (weekend && !record && !draft && !editable) return null;

          return (
            <li
              key={date}
              className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between ${
                isToday ? 'border-blue-400 ring-2 ring-blue-500/15' : weekend ? 'border-dashed border-slate-200' : 'border-slate-200'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-sm font-black ${isToday ? 'text-blue-700' : 'text-slate-900'}`}>
                    {formatDayLabel(date, locale)}
                  </span>
                  {isToday && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white">{t('common.today')}</span>}
                  {!isFuture && (record || draft || showMissing) && <StateBadge t={t} state={state} />}
                  {change && <StateBadge t={t} state={state} change />}
                  {state === STATES.VALIDATED && <Lock className="h-3.5 w-3.5 text-emerald-600" aria-label={t('attendance.state.validated')} />}
                </div>
                {record && <p className="text-xs font-semibold text-slate-700">{describeDay(t, record, locale)}</p>}
                {!record && draft && <p className="text-xs text-slate-500">{t('attendance.draftHint')}</p>}
                {state === STATES.REJECTED && record.rejectReason && (
                  <p className="text-xs font-semibold text-red-700">{t('attendance.rejectedBecause', { reason: record.rejectReason })}</p>
                )}
                {state === STATES.VALIDATED && !change && record.rejectReason && (
                  <p className="text-xs text-slate-600">{t('attendance.changeRefused', { reason: record.rejectReason })}</p>
                )}
                {change && (
                  <p className="text-xs text-violet-800">
                    {t('attendance.changeProposed', { value: describeDay(t, change, locale) })}
                    {change.reason ? ` — ${change.reason}` : ''}
                  </p>
                )}
              </div>
              {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
            </li>
          );
        })}
      </ol>

      {sheet && (
        <Sheet
          title={
            sheet.mode === 'change' ? t('attendance.requestChange')
              : sheet.mode === 'cancel' ? t('attendance.cancelChange')
                : t('attendance.enterDayTitle')
          }
          subtitle={formatDayLabel(sheet.date, locale)}
          onClose={closeSheet}
          closeLabel={t('common.close')}
          footer={(
            <div className="flex flex-wrap items-center justify-between gap-2">
              {sheet.mode === 'entry' && drafts[sheet.date] ? (
                <button type="button" onClick={discardDraft} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                  {t('attendance.discardDraft')}
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <ActionButton tone="cancel" onClick={closeSheet} disabled={busy}>{t('common.cancel')}</ActionButton>
                {sheet.mode === 'entry' && (
                  <ActionButton onClick={submitEntry} busy={busy}>
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />{busy ? t('common.saving') : t('attendance.send')}
                  </ActionButton>
                )}
                {sheet.mode === 'change' && (
                  <ActionButton onClick={submitChange} busy={busy}>
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />{busy ? t('common.saving') : t('attendance.sendChange')}
                  </ActionButton>
                )}
                {sheet.mode === 'cancel' && (
                  <ActionButton tone="danger" onClick={confirmCancel} busy={busy}>
                    {busy ? t('common.saving') : t('attendance.cancelChangeConfirm')}
                  </ActionButton>
                )}
              </div>
            </div>
          )}
        >
          {sheet.failed && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {t('attendance.saveFailedInline')}
            </p>
          )}
          {sheet.mode === 'entry' && (
            <>
              {sheet.record?.state === STATES.REJECTED && sheet.record.rejectReason && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {t('attendance.rejectedBecause', { reason: sheet.record.rejectReason })}
                </p>
              )}
              <EntryForm
                t={t}
                locale={locale}
                entry={sheet.entry}
                errors={sheet.errors}
                disabled={busy}
                workSchedule={workSchedule}
                onChange={entry => setSheet(current => ({ ...current, entry, errors: {}, failed: false }))}
              />
            </>
          )}
          {sheet.mode === 'change' && (
            <>
              <DayValues t={t} locale={locale} day={sheet.record} label={t('attendance.validatedValue')} />
              <p className="text-xs text-slate-600">{t('attendance.changeHelp')}</p>
              <EntryForm
                t={t}
                locale={locale}
                entry={sheet.entry}
                errors={sheet.errors}
                disabled={busy}
                workSchedule={workSchedule}
                onChange={entry => setSheet(current => ({ ...current, entry, errors: { ...current.errors, hours: undefined, times: undefined }, failed: false }))}
              />
              <ReasonField
                t={t}
                label={t('attendance.changeReason')}
                value={sheet.reason}
                required
                error={sheet.errors.changeReason}
                onChange={reason => setSheet(current => ({ ...current, reason, errors: { ...current.errors, changeReason: undefined } }))}
              />
            </>
          )}
          {sheet.mode === 'cancel' && (
            <>
              <DayValues t={t} locale={locale} day={sheet.record} label={t('attendance.validatedValue')} />
              {sheet.record.changeRequest && (
                <DayValues t={t} locale={locale} day={sheet.record.changeRequest} label={t('attendance.proposedValue')} />
              )}
              <p className="text-xs text-slate-600">{t('attendance.cancelChangeHelp')}</p>
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}

