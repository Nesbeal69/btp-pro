import { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCheck, History, Pencil, Search, X } from 'lucide-react';
import {
  DAY_TYPES,
  STATES,
  entryFromRecord,
  formatHours,
  isWorkingDay,
  splitPendingReviews,
  summarizeWeek,
  validateEntry,
} from './pointageModel';
import { ActionButton, DayValues, EntryForm, ReasonField, Sheet, StateBadge } from './PointageUi';
import { STATE_STYLES } from './pointageDisplay';
import { formatDayLabel, formatShortDay } from './dateLabels';

const FILTERS = ['all', 'toReview', 'changes', 'missing', 'absences', 'rejected'];

function matchesFilter(filter, counts) {
  switch (filter) {
    case 'toReview': return counts.submitted > 0;
    case 'changes': return counts.changes > 0;
    case 'missing': return counts.missing > 0;
    case 'absences': return counts.absences + counts.leave > 0;
    case 'rejected': return counts.rejected > 0;
    default: return true;
  }
}

function cellContent(t, locale, day, today) {
  const { record, missing, date } = day;
  if (!record) {
    if (missing) return { text: t('attendance.cell.missing'), style: STATE_STYLES[STATES.MISSING], icon: true };
    return { text: date > today ? '·' : '–', style: STATE_STYLES.future };
  }
  const text = record.dayType === DAY_TYPES.PRESENT
    ? t('attendance.hoursValue', { hours: formatHours(record.hours, locale) })
    : record.dayType === DAY_TYPES.LEAVE ? t('attendance.cell.leave') : t('attendance.cell.absence');
  const style = record.changeRequest ? STATE_STYLES.change : STATE_STYLES[record.state];
  return { text, style, change: Boolean(record.changeRequest) };
}

export default function TeamPointage({ t, locale, today, weekDates, records, workers, teams, showTeamFilter, actions, workSchedule = null }) {
  const [teamFilter, setTeamFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(() => new Set());
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  // Journées en attente depuis plus de 7 jours : hors rappel, signalées ici sans alerte.
  const olderPending = useMemo(() => splitPendingReviews(records, today).older, [records, today]);

  const recordsByWorker = useMemo(() => {
    const map = new Map();
    (records || []).forEach(record => {
      const key = String(record.userId ?? '');
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(record);
    });
    return map;
  }, [records]);

  const rows = useMemo(() => workers.map(worker => ({
    worker,
    summary: summarizeWeek(recordsByWorker.get(worker.key) || [], weekDates, today, workSchedule),
  })), [workers, recordsByWorker, weekDates, today, workSchedule]);

  const scopedRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(locale);
    return rows.filter(({ worker }) => (teamFilter === 'all' || (worker.teamId || '') === teamFilter)
      && (!query || worker.name.toLocaleLowerCase(locale).includes(query)));
  }, [rows, teamFilter, search, locale]);

  const totals = useMemo(() => scopedRows.reduce((acc, { summary }) => ({
    toReview: acc.toReview + summary.counts.submitted,
    changes: acc.changes + summary.counts.changes,
    missing: acc.missing + summary.counts.missing,
    absences: acc.absences + summary.counts.absences + summary.counts.leave,
    rejected: acc.rejected + summary.counts.rejected,
  }), { toReview: 0, changes: 0, missing: 0, absences: 0, rejected: 0 }), [scopedRows]);

  const visibleRows = scopedRows.filter(({ summary }) => matchesFilter(filter, summary.counts));
  const showWeekend = visibleRows.some(({ summary }) => summary.days.some(day => !isWorkingDay(day.date, workSchedule) && day.record));
  const columns = weekDates.filter(date => showWeekend || isWorkingDay(date, workSchedule));

  const submittedItems = row => row.summary.days
    .filter(day => day.record?.state === STATES.SUBMITTED && !day.record.changeRequest)
    .map(day => ({ record: day.record, worker: row.worker }));
  const selectedItems = visibleRows.filter(row => selected.has(row.worker.key)).flatMap(submittedItems);

  const toggleSelected = key => setSelected(current => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const openDay = (worker, day) => {
    const record = day.record;
    setSheet({
      mode: record ? 'view' : 'correct',
      worker,
      date: day.date,
      record,
      entry: { ...entryFromRecord(record, day.date, workSchedule), autoEnd: !record },
      reason: '',
      errors: {},
      failed: false,
    });
  };

  const closeSheet = () => { if (!busy) setSheet(null); };
  const patchSheet = patch => setSheet(current => (current ? { ...current, ...patch } : current));

  const run = async operation => {
    setBusy(true);
    try {
      const ok = await operation();
      if (ok) {
        setSheet(null);
        setSelected(new Set());
      } else {
        patchSheet({ failed: true });
      }
    } finally {
      setBusy(false);
    }
  };

  const requireReason = next => {
    if (!sheet.reason.trim()) {
      patchSheet({ errors: { reason: 'reviewReasonRequired' } });
      return;
    }
    next(sheet.reason.trim());
  };

  const saveCorrection = () => {
    const result = validateEntry(sheet.entry);
    if (!result.ok) {
      patchSheet({ errors: result.errors });
      return;
    }
    run(() => actions.correct(sheet.worker, sheet.date, result.value, sheet.record));
  };

  const sheetTitle = sheet
    ? sheet.mode === 'bulk' ? t('attendance.bulkTitle') : sheet.worker.name
    : '';

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder={t('attendance.searchWorker')}
              aria-label={t('attendance.searchWorker')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs font-medium text-slate-800 outline-none focus:bg-white"
            />
          </div>
          {showTeamFilter && teams.length > 0 && (
            <select
              value={teamFilter}
              onChange={event => setTeamFilter(event.target.value)}
              aria-label={t('planning.teamFilter')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none"
            >
              <option value="all">{t('planning.allTeams')}</option>
              {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          )}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('attendance.filterLabel')}>
          {FILTERS.map(key => {
            const count = key === 'all' ? scopedRows.length : totals[key];
            const active = filter === key;
            const alert = key !== 'all' && count > 0 && ['toReview', 'changes', 'missing'].includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(key)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(`attendance.filter.${key}`)}
                <span className={`rounded-full px-1.5 text-[10px] ${active ? 'bg-white/20' : alert ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        {olderPending > 0 && (
          <p className="flex items-start gap-1.5 text-[11px] leading-4 text-slate-500">
            <History className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            {t('attendance.olderPending', { count: olderPending })}
          </p>
        )}
      </section>

      {selectedItems.length > 0 && (
        <div className="sticky top-20 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-sm">
          <p className="text-xs font-bold text-emerald-900">{t('attendance.selectionCount', { count: selectedItems.length })}</p>
          <div className="flex gap-2">
            <ActionButton tone="neutral" onClick={() => setSelected(new Set())}>{t('common.cancel')}</ActionButton>
            <ActionButton tone="success" onClick={() => setSheet({ mode: 'bulk', items: selectedItems, failed: false })}>
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.validateSelection')}
            </ActionButton>
          </div>
        </div>
      )}

      {visibleRows.length === 0 ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500">
          {workers.length === 0 ? t('attendance.noWorkers') : t('attendance.noMatch')}
        </p>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="w-10 p-3"><span className="sr-only">{t('attendance.select')}</span></th>
                    <th className="p-3 font-bold">{t('common.worker')}</th>
                    {columns.map(date => {
                      const label = formatShortDay(date, locale);
                      return (
                        <th key={date} className={`p-3 text-center font-bold ${date === today ? 'text-blue-700' : ''}`}>
                          {label.weekday}<span className="block text-[10px] font-normal text-slate-400">{label.day}</span>
                        </th>
                      );
                    })}
                    <th className="p-3 text-center font-bold">{t('attendance.totalWeek')}</th>
                    <th className="p-3"><span className="sr-only">{t('attendance.actions')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRows.map(row => {
                    const pending = submittedItems(row);
                    return (
                      <tr key={row.worker.key} className="hover:bg-slate-50/70">
                        <td className="p-3 align-middle">
                          <input
                            type="checkbox"
                            checked={selected.has(row.worker.key)}
                            disabled={pending.length === 0}
                            onChange={() => toggleSelected(row.worker.key)}
                            aria-label={t('attendance.selectWorker', { name: row.worker.name })}
                            className="h-4 w-4 rounded border-slate-300 disabled:opacity-30"
                          />
                        </td>
                        <td className="p-3 align-middle font-bold text-slate-900">{row.worker.name}</td>
                        {columns.map(date => {
                          const day = row.summary.days.find(item => item.date === date);
                          const cell = cellContent(t, locale, day, today);
                          const future = date > today && !day.record;
                          return (
                            <td key={date} className="p-2 text-center align-middle">
                              <button
                                type="button"
                                disabled={future}
                                onClick={() => openDay(row.worker, day)}
                                title={formatDayLabel(date, locale)}
                                className={`inline-flex min-w-[3.75rem] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold transition hover:brightness-95 disabled:cursor-default ${cell.style} ${day.missing ? 'border-dashed' : ''}`}
                              >
                                {cell.icon && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                                {cell.change && <Pencil className="h-3 w-3" aria-hidden="true" />}
                                {cell.text}
                              </button>
                            </td>
                          );
                        })}
                        <td className="p-3 text-center align-middle">
                          <span className="block text-sm font-black text-slate-900">{t('attendance.hoursValue', { hours: formatHours(row.summary.totalHours, locale) })}</span>
                          <span className="block text-[10px] text-slate-500">{t('attendance.validatedHours', { hours: formatHours(row.summary.validatedHours, locale) })}</span>
                        </td>
                        <td className="p-3 text-right align-middle">
                          {pending.length > 0 && (
                            <ActionButton tone="success" busy={busy} onClick={() => setSheet({ mode: 'bulk', items: pending, failed: false })} className="whitespace-nowrap px-3 py-2">
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.validateCount', { count: pending.length })}
                            </ActionButton>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Legend t={t} />
          </div>

          <div className="space-y-3 md:hidden">
            {visibleRows.map(row => {
              const pending = submittedItems(row);
              return (
                <article key={row.worker.key} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selected.has(row.worker.key)}
                        disabled={pending.length === 0}
                        onChange={() => toggleSelected(row.worker.key)}
                        aria-label={t('attendance.selectWorker', { name: row.worker.name })}
                        className="h-4 w-4 rounded border-slate-300 disabled:opacity-30"
                      />
                      <span className="truncate text-sm font-black text-slate-900">{row.worker.name}</span>
                    </label>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-black text-slate-900">{t('attendance.hoursValue', { hours: formatHours(row.summary.totalHours, locale) })}</span>
                      <span className="block text-[10px] text-slate-500">{t('attendance.validatedHours', { hours: formatHours(row.summary.validatedHours, locale) })}</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {row.summary.days.filter(day => isWorkingDay(day.date, workSchedule) || day.record).map(day => {
                      const cell = cellContent(t, locale, day, today);
                      const label = formatShortDay(day.date, locale);
                      return (
                        <button
                          key={day.date}
                          type="button"
                          disabled={day.date > today && !day.record}
                          onClick={() => openDay(row.worker, day)}
                          className={`flex flex-col items-center rounded-xl border px-1 py-1.5 text-[10px] font-bold ${cell.style} ${day.missing ? 'border-dashed' : ''}`}
                        >
                          <span className="opacity-70">{label.weekday}</span>
                          <span>{cell.text}</span>
                        </button>
                      );
                    })}
                  </div>
                  {pending.length > 0 && (
                    <ActionButton tone="success" className="w-full" onClick={() => setSheet({ mode: 'bulk', items: pending, failed: false })}>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.validateCount', { count: pending.length })}
                    </ActionButton>
                  )}
                </article>
              );
            })}
            <Legend t={t} />
          </div>
        </>
      )}

      {sheet && (
        <Sheet
          title={sheetTitle}
          subtitle={sheet.mode === 'bulk' ? t('attendance.bulkHelp') : formatDayLabel(sheet.date, locale)}
          onClose={closeSheet}
          closeLabel={t('common.close')}
          footer={<SheetFooter t={t} sheet={sheet} busy={busy} actions={{
            close: closeSheet,
            setMode: mode => patchSheet({ mode, reason: '', errors: {}, failed: false }),
            validate: () => run(() => actions.validate(sheet.record, sheet.worker)),
            reject: () => requireReason(reason => run(() => actions.reject(sheet.record, sheet.worker, reason))),
            acceptChange: () => run(() => actions.acceptChange(sheet.record, sheet.worker)),
            rejectChange: () => requireReason(reason => run(() => actions.rejectChange(sheet.record, sheet.worker, reason))),
            saveCorrection,
            validateMany: () => run(() => actions.validateMany(sheet.items)),
          }} />}
        >
          {sheet.failed && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {t('attendance.saveFailedInline')}
            </p>
          )}
          {sheet.mode === 'bulk' ? (
            <ul className="space-y-1.5">
              {sheet.items.map(({ record, worker }) => (
                <li key={record.firestoreId} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="min-w-0 truncate font-bold text-slate-800">{worker.name} · <span className="font-medium">{formatDayLabel(record.date, locale)}</span></span>
                  <span className="shrink-0 font-semibold text-slate-600">
                    {record.dayType === DAY_TYPES.PRESENT
                      ? t('attendance.hoursValue', { hours: formatHours(record.hours, locale) })
                      : record.dayType === DAY_TYPES.LEAVE ? t('attendance.dayType.leave') : t('attendance.dayType.absence')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <ReviewBody t={t} locale={locale} sheet={sheet} busy={busy} patchSheet={patchSheet} workSchedule={workSchedule} />
          )}
        </Sheet>
      )}
    </div>
  );
}

function Legend({ t }) {
  const items = [
    [STATES.VALIDATED, STATE_STYLES[STATES.VALIDATED]],
    [STATES.SUBMITTED, STATE_STYLES[STATES.SUBMITTED]],
    ['change', STATE_STYLES.change],
    [STATES.REJECTED, STATE_STYLES[STATES.REJECTED]],
    [STATES.MISSING, STATE_STYLES[STATES.MISSING]],
  ];
  return (
    <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 text-[10px] font-bold">
      {items.map(([key, style]) => (
        <span key={key} className={`rounded-full border px-2 py-0.5 ${style}`}>{t(`attendance.state.${key}`)}</span>
      ))}
    </div>
  );
}

function ReviewBody({ t, locale, sheet, busy, patchSheet, workSchedule }) {
  const { record, mode } = sheet;
  return (
    <>
      {record && (
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge t={t} state={record.state} />
          {record.changeRequest && <StateBadge t={t} state={record.state} change />}
        </div>
      )}
      {record && mode !== 'correct' && (
        <DayValues
          t={t}
          locale={locale}
          day={record}
          label={record.state === STATES.VALIDATED ? t('attendance.validatedValue') : t('attendance.enteredValue')}
        />
      )}
      {record?.state === STATES.REJECTED && record.rejectReason && (
        <p className="text-xs font-semibold text-red-700">{t('attendance.rejectedBecause', { reason: record.rejectReason })}</p>
      )}
      {record?.changeRequest && mode !== 'correct' && (
        <>
          <DayValues t={t} locale={locale} day={record.changeRequest} label={t('attendance.proposedValue')} />
          {record.changeRequest.reason && (
            <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs text-violet-900">
              {t('attendance.changeReasonValue', { reason: record.changeRequest.reason })}
            </p>
          )}
        </>
      )}
      {!record && mode === 'correct' && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('attendance.fillForWorker')}</p>
      )}
      {mode === 'correct' && (
        <EntryForm
          t={t}
          locale={locale}
          entry={sheet.entry}
          errors={sheet.errors}
          disabled={busy}
          workSchedule={workSchedule}
          onChange={entry => patchSheet({ entry, errors: {}, failed: false })}
        />
      )}
      {(mode === 'reject' || mode === 'rejectChange') && (
        <ReasonField
          t={t}
          label={mode === 'reject' ? t('attendance.rejectReason') : t('attendance.rejectChangeReason')}
          value={sheet.reason}
          required
          error={sheet.errors.reason}
          onChange={reason => patchSheet({ reason, errors: {} })}
        />
      )}
    </>
  );
}

function SheetFooter({ t, sheet, busy, actions }) {
  const { record, mode } = sheet;
  const saving = busy ? t('common.saving') : null;
  let buttons;
  if (mode === 'bulk') {
    buttons = (
      <ActionButton tone="success" busy={busy} onClick={actions.validateMany}>
        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />{saving || t('attendance.validateCount', { count: sheet.items.length })}
      </ActionButton>
    );
  } else if (mode === 'correct') {
    buttons = (
      <ActionButton tone="success" busy={busy} onClick={actions.saveCorrection}>
        <Check className="h-3.5 w-3.5" aria-hidden="true" />{saving || t('attendance.saveAndValidate')}
      </ActionButton>
    );
  } else if (mode === 'reject') {
    buttons = (
      <ActionButton tone="danger" busy={busy} onClick={actions.reject}>
        <X className="h-3.5 w-3.5" aria-hidden="true" />{saving || t('attendance.confirmReject')}
      </ActionButton>
    );
  } else if (mode === 'rejectChange') {
    buttons = (
      <ActionButton tone="danger" busy={busy} onClick={actions.rejectChange}>
        <X className="h-3.5 w-3.5" aria-hidden="true" />{saving || t('attendance.confirmRejectChange')}
      </ActionButton>
    );
  } else if (record?.changeRequest) {
    buttons = (
      <>
        <ActionButton tone="danger" disabled={busy} onClick={() => actions.setMode('rejectChange')}>{t('attendance.refuseChange')}</ActionButton>
        <ActionButton tone="success" busy={busy} onClick={actions.acceptChange}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />{saving || t('attendance.acceptChange')}
        </ActionButton>
      </>
    );
  } else if (record?.state === STATES.SUBMITTED || record?.state === STATES.REJECTED) {
    buttons = (
      <>
        {record.state === STATES.SUBMITTED && (
          <ActionButton tone="danger" disabled={busy} onClick={() => actions.setMode('reject')}>{t('attendance.reject')}</ActionButton>
        )}
        <ActionButton tone="neutral" disabled={busy} onClick={() => actions.setMode('correct')}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.correct')}
        </ActionButton>
        <ActionButton tone="success" busy={busy} onClick={actions.validate}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />{saving || t('attendance.validate')}
        </ActionButton>
      </>
    );
  } else if (record?.state === STATES.VALIDATED) {
    buttons = (
      <ActionButton tone="neutral" disabled={busy} onClick={() => actions.setMode('correct')}>
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.correct')}
      </ActionButton>
    );
  }
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <ActionButton tone="neutral" disabled={busy} onClick={actions.close}>{t('common.cancel')}</ActionButton>
      {buttons}
    </div>
  );
}
