import { lazy, Suspense, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Download } from 'lucide-react';
import { isoWeekDates, isoWeekOf, shiftIsoWeek } from '../../utils/isoWeek';
import { normalizePointage } from './pointageModel';
import { formatWeekRange } from './dateLabels';
import TeamPointage from './TeamPointage';
import WorkerPointage from './WorkerPointage';

// Modale d'export chargée à l'ouverture (le PDF, lui, charge jspdf au clic).
const PointageReportDialog = lazy(() => import('./PointageReportDialog'));

export default function PointageTab({
  t,
  locale,
  today,
  week,
  onWeekChange,
  mode,
  records,
  draftScope,
  workers,
  teams,
  showTeamFilter,
  actions,
  workSchedule = null,
  projectName = '',
  selfName = '',
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const weekDates = useMemo(() => isoWeekDates(week.year, week.week), [week.year, week.week]);
  const normalized = useMemo(() => (records || []).map(normalizePointage), [records]);
  const currentWeek = isoWeekOf(today);
  const isCurrentWeek = currentWeek && currentWeek.year === week.year && currentWeek.week === week.week;
  const navButton = 'inline-flex items-center gap-1 rounded-2xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200';

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-blue-900/40 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-5 text-white shadow-lg sm:flex-row sm:items-center md:p-7">
        <div className="flex items-center gap-4">
          <div className="rounded-2xl border border-blue-400/30 bg-blue-600/20 p-3.5">
            <Clock className="h-7 w-7 text-blue-400" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-xl font-black tracking-wide">{t('attendance.title')}</h2>
            <p className="mt-0.5 text-xs text-slate-300">
              {mode === 'team' ? t('attendance.teamDescription') : t('attendance.description')}
            </p>
          </div>
        </div>
        {mode !== 'none' && (
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            aria-haspopup="dialog"
            title={t('attendance.report.button')}
            className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20 sm:self-auto"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="sm:hidden">{t('attendance.report.short')}</span>
            <span className="hidden sm:inline">{t('attendance.report.button')}</span>
          </button>
        )}
      </div>

      <nav className="flex flex-col items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row" aria-label={t('common.week')}>
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
          <button type="button" className={navButton} onClick={() => onWeekChange(shiftIsoWeek(week, -1))} aria-label={t('common.previousWeek')}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">{t('common.previousWeek')}</span>
          </button>
          <div className="text-center">
            <p className="text-sm font-black text-slate-900">{t('attendance.weekLabel', { week: week.week, year: week.year })}</p>
            <p className="text-[11px] font-semibold text-slate-500">{formatWeekRange(weekDates, locale)}</p>
          </div>
          <button type="button" className={navButton} onClick={() => onWeekChange(shiftIsoWeek(week, 1))} aria-label={t('common.nextWeek')}>
            <span className="hidden sm:inline">{t('common.nextWeek')}</span><ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {!isCurrentWeek && currentWeek && (
          <button type="button" className={`${navButton} bg-blue-50 text-blue-800 hover:bg-blue-100`} onClick={() => onWeekChange(currentWeek)}>
            {t('attendance.thisWeek')}
          </button>
        )}
      </nav>

      {mode === 'none' && (
        <p className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm font-semibold text-slate-600">
          {t('attendance.notFieldRole')}
        </p>
      )}
      {mode === 'worker' && (
        <WorkerPointage
          t={t}
          locale={locale}
          today={today}
          weekDates={weekDates}
          records={normalized}
          draftScope={draftScope}
          actions={actions}
          workSchedule={workSchedule}
        />
      )}
      {mode === 'team' && (
        <TeamPointage
          t={t}
          locale={locale}
          today={today}
          weekDates={weekDates}
          records={normalized}
          workers={workers}
          teams={teams}
          showTeamFilter={showTeamFilter}
          actions={actions}
          workSchedule={workSchedule}
        />
      )}

      {reportOpen && (
        <Suspense fallback={null}>
          <PointageReportDialog
            t={t}
            locale={locale}
            today={today}
            week={week}
            mode={mode}
            records={normalized}
            workers={workers}
            teams={teams}
            showTeamFilter={showTeamFilter}
            projectName={projectName}
            selfName={selfName}
            onClose={() => setReportOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
