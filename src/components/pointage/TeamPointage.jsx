import { useMemo, useState } from 'react';
import { Check, History, Pencil, Search, X } from 'lucide-react';
import { isoWeekDates } from '../../utils/isoWeek';
import {
  STATES,
  entryFromRecord,
  isWorkingDay,
  summarizeWeek,
  validateEntry,
} from './pointageModel';
import { ActionButton, DayValues, EntryForm, ReasonField, Sheet, StateBadge } from './PointageUi';
import { BulkBar, BulkDialog } from './TeamBulk';
import TeamWeekTable from './TeamWeekTable';
import { formatDayLabel, formatWeekRange } from './dateLabels';
import { TEAM_FILTERS, filterTotals, matchesFilter, olderPendingWeeks } from './teamWeek';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
const CHIP = `inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition md:min-h-9 ${FOCUS}`;
const FIELD = `min-h-11 min-w-0 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 md:min-h-10 ${FOCUS}`;

export default function TeamPointage({ t, locale, today, weekDates, records, workers, teams, showTeamFilter, actions, readOnly = false, workSchedule = null, onOpenWeek }) {
  const [teamFilter, setTeamFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  // La sélection ne vaut que pour la semaine où elle a été faite.
  const [selection, setSelection] = useState({ week: '', keys: new Set() });
  const [bulk, setBulk] = useState('');
  const [olderOpen, setOlderOpen] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  // Journées en attente depuis plus de 7 jours : hors rappel, signalées ici sans alerte.
  const olderWeeks = useMemo(() => olderPendingWeeks(records, today), [records, today]);
  const olderCount = olderWeeks.reduce((sum, week) => sum + week.count, 0);
  const teamNames = useMemo(() => new Map(teams.map(team => [team.id, team.name])), [teams]);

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

  const totals = useMemo(() => filterTotals(scopedRows), [scopedRows]);
  const visibleRows = scopedRows.filter(({ summary }) => matchesFilter(filter, summary.counts));
  const showWeekend = visibleRows.some(({ summary }) => summary.days.some(day => !isWorkingDay(day.date, workSchedule) && day.record));
  const columns = weekDates.filter(date => showWeekend || isWorkingDay(date, workSchedule));

  const selected = selection.week === weekDates[0] ? selection.keys : new Set();
  const selectedRows = visibleRows.filter(row => selected.has(row.worker.key));
  const select = keys => setSelection({ week: weekDates[0], keys: new Set(keys) });
  const toggleSelected = key => select(selected.has(key) ? [...selected].filter(item => item !== key) : [...selected, key]);
  const toggleAll = () => select(selectedRows.length === visibleRows.length ? [] : visibleRows.map(row => row.worker.key));
  const changeFilter = (setter, value) => {
    setter(value);
    select([]);
  };

  const openDay = (worker, day) => {
    const record = day.record;
    if (readOnly && !record) return;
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
      if (ok) setSheet(null);
      else patchSheet({ failed: true });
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

  return (
    <div className={`space-y-4 ${selectedRows.length ? 'pb-44 md:pb-0' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('attendance.filterLabel')}>
          {TEAM_FILTERS.filter(key => key !== 'rejected' || totals.rejected > 0 || filter === key).map(key => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => changeFilter(setFilter, key)}
              className={`${CHIP} ${filter === key ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}
            >
              {t(`attendance.filter.${key}`)} <span className="font-bold tabular-nums">{totals[key]}</span>
            </button>
          ))}
          {olderCount > 0 && (
            <button type="button" aria-haspopup="dialog" onClick={() => setOlderOpen(true)} className={`${CHIP} border-dashed border-slate-300 font-medium tabular-nums text-slate-600 hover:border-blue-400`}>
              <History className="h-3.5 w-3.5" aria-hidden="true" />{t('attendance.olderShort', { count: olderCount })}
            </button>
          )}
        </div>
        <div className="flex min-w-0 flex-[1_1_20rem] gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{t('attendance.searchWorker')}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('attendance.searchWorker')} className={`${FIELD} w-full pl-9 pr-3 placeholder:text-slate-500`} />
          </label>
          {showTeamFilter && teams.length > 0 && (
            <select value={teamFilter} onChange={event => changeFilter(setTeamFilter, event.target.value)} aria-label={t('planning.teamFilter')} className={`${FIELD} max-w-[45%] px-3 font-semibold sm:max-w-52`}>
              <option value="all">{t('planning.allTeams')}</option>
              {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <p className="app-panel p-8 text-center text-sm font-semibold text-slate-600">
          {workers.length === 0 ? t('attendance.noWorkers') : t('attendance.noMatch')}
        </p>
      ) : (
        <div className="md:rounded-2xl md:border md:border-slate-200 md:bg-white">
          {selectedRows.length > 0
            ? <BulkBar t={t} rows={selectedRows} onAction={setBulk} onClear={() => select([])} />
            : <p className="pb-2 text-xs font-semibold tabular-nums text-slate-700 md:flex md:min-h-13 md:items-center md:rounded-t-2xl md:border-b md:border-slate-200 md:bg-slate-50 md:px-4 md:py-2">{t('attendance.workersCount', { count: visibleRows.length })}</p>}
          <TeamWeekTable
            t={t}
            locale={locale}
            today={today}
            rows={visibleRows}
            columns={columns}
            teamNames={teamNames}
            selected={selected}
            onToggle={readOnly ? null : toggleSelected}
            onToggleAll={toggleAll}
            onOpen={openDay}
          />
        </div>
      )}

      {bulk && (
        <BulkDialog
          kind={bulk}
          t={t}
          locale={locale}
          today={today}
          rows={selectedRows}
          columns={columns}
          actions={actions}
          workSchedule={workSchedule}
          onClose={() => setBulk('')}
          onDone={() => { setBulk(''); select([]); }}
        />
      )}

      {olderOpen && (
        <Sheet placement="center" title={t('attendance.olderTitle')} subtitle={t('attendance.olderHelp')} onClose={() => setOlderOpen(false)} closeLabel={t('common.close')}>
          <ul className="divide-y divide-slate-100">
            {olderWeeks.map(({ year, week, count }) => (
              <li key={`${year}-${week}`} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1 font-semibold text-slate-900">{t('attendance.weekLabel', { week, year })}<span className="block text-xs font-normal text-slate-600">{formatWeekRange(isoWeekDates(year, week), locale)}</span></span>
                <span className="font-bold tabular-nums text-slate-950">{count}</span>
                <ActionButton tone="neutral" onClick={() => { setOlderOpen(false); setFilter('all'); onOpenWeek({ year, week }); }}>{t('common.open')}</ActionButton>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {sheet && (
        <Sheet
          placement="center"
          title={sheet.worker.name}
          subtitle={formatDayLabel(sheet.date, locale)}
          onClose={closeSheet}
          closeLabel={t('common.close')}
          footer={<SheetFooter t={t} sheet={sheet} busy={busy} readOnly={readOnly} actions={{
            close: closeSheet,
            setMode: mode => patchSheet({ mode, reason: '', errors: {}, failed: false }),
            validate: () => run(() => actions.validate(sheet.record, sheet.worker)),
            reject: () => requireReason(reason => run(() => actions.reject(sheet.record, sheet.worker, reason))),
            acceptChange: () => run(() => actions.acceptChange(sheet.record, sheet.worker)),
            rejectChange: () => requireReason(reason => run(() => actions.rejectChange(sheet.record, sheet.worker, reason))),
            saveCorrection,
          }} />}
        >
          {sheet.failed && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {t('attendance.saveFailedInline')}
            </p>
          )}
          <ReviewBody t={t} locale={locale} sheet={sheet} busy={busy} patchSheet={patchSheet} workSchedule={workSchedule} />
        </Sheet>
      )}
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

function SheetFooter({ t, sheet, busy, readOnly, actions }) {
  const { record, mode } = sheet;
  const saving = busy ? t('common.saving') : null;
  let buttons;
  if (readOnly) {
    buttons = null;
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
      <ActionButton tone="cancel" disabled={busy} onClick={actions.close}>{t(readOnly ? 'common.close' : 'common.cancel')}</ActionButton>
      {buttons}
    </div>
  );
}
