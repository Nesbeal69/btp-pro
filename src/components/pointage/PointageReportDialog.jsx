import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { isoWeekDates, isoWeekOf } from '../../utils/isoWeek';
import { dayTypeLabel } from './pointageDisplay';
import { formatDayLabel, formatWeekRange } from './dateLabels';
import { formatHours } from './pointageModel';
import {
  REPORT_MAX_DAYS, REPORT_PERIODS, buildPointageReport, recentMonths, reportFileName, resolveReportPeriod,
} from './pointageReport';

// Export du pointage (Excel / PDF) à partir des pointages déjà chargés : `records` est déjà limité au
// périmètre du rôle (administrateur : chantier ; chef d'équipe : son équipe ; compagnon : lui-même).
// Les filtres équipe / membre ne sont proposés qu'en vue équipe, sur la liste déjà visible à l'écran.

const FIELD = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:bg-white';
const LABEL = 'mb-1 block text-[11px] font-bold text-slate-500';

export default function PointageReportDialog({
  t, locale, today, week, mode, records, periodState = () => 'ready', onPeriod, workers = [], teams = [], showTeamFilter = false,
  projectName = '', selfName = '', onClose,
}) {
  const weekDates = useMemo(() => isoWeekDates(week.year, week.week), [week.year, week.week]);
  const months = useMemo(() => recentMonths(today), [today]);
  const [kind, setKind] = useState(REPORT_PERIODS.WEEK);
  const [range, setRange] = useState({ from: weekDates[0], to: weekDates[6] });
  const [monthKey, setMonthKey] = useState(() => (months[0] ? `${months[0].year}-${months[0].month}` : ''));
  const [teamId, setTeamId] = useState('all');
  const [memberKey, setMemberKey] = useState('all');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const team = mode === 'team';

  const period = useMemo(() => {
    if (kind === REPORT_PERIODS.WEEK) return resolveReportPeriod({ kind, year: week.year, week: week.week });
    if (kind === REPORT_PERIODS.MONTH) {
      const [year, month] = monthKey.split('-').map(Number);
      return resolveReportPeriod({ kind, year, month });
    }
    return resolveReportPeriod({ kind, from: range.from, to: range.to });
  }, [kind, week.year, week.week, monthKey, range.from, range.to]);

  // Mois anciens lus à la demande : pas d'export tant que la période n'est pas complète.
  useEffect(() => { if (period) onPeriod?.(period); }, [period, onPeriod]);
  const dataState = period ? periodState(period) : 'ready';

  const memberOptions = useMemo(() => workers
    .filter(worker => !showTeamFilter || teamId === 'all' || (worker.teamId || '') === teamId), [workers, showTeamFilter, teamId]);

  const report = useMemo(() => (period && dataState === 'ready' ? buildPointageReport({
    records,
    workers,
    from: period.from,
    to: period.to,
    teamId: team && showTeamFilter ? teamId : 'all',
    memberKey: team ? memberKey : 'all',
    fallbackName: selfName,
  }) : null), [period, dataState, records, workers, team, showTeamFilter, teamId, memberKey, selfName]);

  const teamNames = useMemo(() => new Map(teams.map(item => [item.id, item.name])), [teams]);
  const periodText = period
    ? t('attendance.report.periodValue', { from: formatDayLabel(period.from, locale), to: formatDayLabel(period.to, locale) })
    : '';

  const labels = () => ({
    columns: {
      member: t('attendance.report.columns.member'), team: t('attendance.report.columns.team'),
      date: t('attendance.report.columns.date'), type: t('attendance.report.columns.type'),
      status: t('attendance.report.columns.status'), hours: t('attendance.report.columns.hours'),
      start: t('attendance.report.columns.start'), end: t('attendance.report.columns.end'),
      reason: t('attendance.report.columns.reason'),
    },
    summaryTitle: t('attendance.report.summaryTitle'),
    summaryColumns: {
      member: t('attendance.report.columns.member'), team: t('attendance.report.columns.team'),
      presentDays: t('attendance.report.columns.presentDays'), leaveDays: t('attendance.report.columns.leaveDays'),
      absenceDays: t('attendance.report.columns.absenceDays'), hours: t('attendance.report.columns.totalHours'),
      validatedHours: t('attendance.report.columns.validatedHours'), pending: t('attendance.report.columns.pending'),
    },
    total: t('attendance.report.total'),
    dayType: dayType => dayTypeLabel(t, dayType),
    state: day => t(`attendance.state.${day.change ? 'change' : day.state}`),
    teamName: id => (id ? teamNames.get(id) || '' : ''),
    date: date => formatDayLabel(date, locale),
    brand: 'BÂTIR+ PRO',
    title: t('attendance.report.pdfTitle'),
    project: projectName,
    period: periodText,
    generated: t('attendance.report.generated', { date: new Date().toLocaleDateString(locale) }),
    detailTitle: t('attendance.report.detailTitle'),
    memberTotal: totals => t('attendance.report.memberTotal', { hours: formatHours(totals.hours, locale), days: totals.days }),
  });

  const run = async task => {
    if (!report || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await task();
    } catch (error) {
      console.error('Export pointage :', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const downloadXlsx = () => run(async () => {
    const [{ reportToXlsx }, { XLSX_MIME }] = await Promise.all([
      import('./pointageReportXlsx'),
      import('../../utils/xlsxWriter'),
    ]);
    const url = URL.createObjectURL(new Blob([reportToXlsx(report, labels())], { type: XLSX_MIME }));
    const link = document.createElement('a');
    link.href = url;
    link.download = reportFileName(report, 'xlsx');
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const downloadPdf = () => run(async () => {
    const { downloadPointageReportPdf } = await import('./pointageReportPdf');
    await downloadPointageReportPdf(report, labels(), {
      fileName: reportFileName(report, 'pdf'),
      formatHours: value => formatHours(value, locale),
    });
  });

  const empty = report && report.members.length === 0;
  const currentWeek = isoWeekOf(today);

  return (
    <Sheet
      title={t('attendance.report.title')}
      subtitle={t('attendance.report.subtitle')}
      onClose={onClose}
      closeLabel={t('common.close')}
      placement="center"
      footer={(
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={downloadXlsx}
            disabled={!report || empty || busy}
            className="app-key inline-flex min-h-11 items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> {t('attendance.report.excel')}
          </button>
          <button
            type="button"
            onClick={downloadPdf}
            disabled={!report || empty || busy}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 app-cta px-3 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileText className="h-4 w-4" aria-hidden="true" /> {t('attendance.report.pdf')}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <fieldset>
          <legend className={LABEL}>{t('attendance.report.period')}</legend>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup">
            {[REPORT_PERIODS.WEEK, REPORT_PERIODS.RANGE, REPORT_PERIODS.MONTH].map(option => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={kind === option}
                onClick={() => setKind(option)}
                className={`rounded-lg px-2 py-2 text-xs font-bold transition ${kind === option ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {t(`attendance.report.kinds.${option}`)}
              </button>
            ))}
          </div>
        </fieldset>

        {kind === REPORT_PERIODS.WEEK && (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
            {t('attendance.weekLabel', { week: week.week, year: week.year })} · {formatWeekRange(weekDates, locale)}
            {currentWeek && currentWeek.week === week.week && currentWeek.year === week.year ? ` · ${t('attendance.report.currentWeek')}` : ''}
            <span className="mt-0.5 block text-[11px] font-normal text-slate-500">{t('attendance.report.weekHint')}</span>
          </p>
        )}

        {kind === REPORT_PERIODS.RANGE && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className={LABEL}>{t('attendance.report.from')}</span>
              <input type="date" value={range.from} max={range.to || undefined} onChange={event => setRange(value => ({ ...value, from: event.target.value }))} className={FIELD} />
            </label>
            <label className="block">
              <span className={LABEL}>{t('attendance.report.to')}</span>
              <input type="date" value={range.to} min={range.from || undefined} onChange={event => setRange(value => ({ ...value, to: event.target.value }))} className={FIELD} />
            </label>
          </div>
        )}

        {kind === REPORT_PERIODS.MONTH && (
          <label className="block">
            <span className={LABEL}>{t('attendance.report.month')}</span>
            <select value={monthKey} onChange={event => setMonthKey(event.target.value)} className={FIELD}>
              {months.map(({ year, month }) => (
                <option key={`${year}-${month}`} value={`${year}-${month}`}>
                  {new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
                </option>
              ))}
            </select>
          </label>
        )}

        {team && (
          <div className={`grid gap-2 ${showTeamFilter && teams.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {showTeamFilter && teams.length > 0 && (
              <label className="block">
                <span className={LABEL}>{t('attendance.report.columns.team')}</span>
                <select value={teamId} onChange={event => { setTeamId(event.target.value); setMemberKey('all'); }} className={FIELD}>
                  <option value="all">{t('planning.allTeams')}</option>
                  {teams.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
            )}
            <label className="block">
              <span className={LABEL}>{t('attendance.report.columns.member')}</span>
              <select value={memberKey} onChange={event => setMemberKey(event.target.value)} className={FIELD}>
                <option value="all">{t('attendance.report.allMembers')}</option>
                {memberOptions.map(worker => <option key={worker.key} value={worker.key}>{worker.name}</option>)}
              </select>
            </label>
          </div>
        )}

        <div role="status" className={`rounded-xl px-3 py-2.5 text-xs font-semibold ${!period || failed || dataState === 'error' ? 'bg-rose-50 text-rose-800' : empty ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-900'}`}>
          {!period
            ? t('attendance.report.invalidPeriod', { max: REPORT_MAX_DAYS })
            : dataState !== 'ready'
            ? t(dataState === 'error' ? 'common.dataLoadFailed' : 'common.dataLoading')
            : failed
              ? t('attendance.report.failed')
              : empty
                ? t('attendance.report.empty')
                : t('attendance.report.preview', {
                  members: report.members.length,
                  days: report.totals.days,
                  hours: formatHours(report.totals.hours, locale),
                })}
          {period && <span className="mt-0.5 block text-[11px] font-normal opacity-80">{periodText}</span>}
        </div>
      </div>
    </Sheet>
  );
}
