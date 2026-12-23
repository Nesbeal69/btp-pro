import { lazy, Suspense, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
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
  const button = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-bold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-blue-600';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-black tracking-tight text-slate-950 md:text-3xl">{t('nav.attendance')}</h2>
          <p className="text-sm text-slate-600">{mode === 'team' ? t('attendance.teamDescription') : t('attendance.description')}</p>
        </div>
        <nav className="order-last flex w-full flex-wrap items-center gap-2 md:order-none md:w-auto" aria-label={t('common.week')}>
          {!isCurrentWeek && currentWeek && (
            <button type="button" className={`${button} w-full border border-slate-300 bg-white px-3 md:w-auto md:text-xs`} onClick={() => onWeekChange(currentWeek)}>
              {t('attendance.thisWeek')}
            </button>
          )}
          <div className="flex w-full items-center rounded-xl border border-slate-300 bg-white md:w-auto">
            <button type="button" className={`${button} w-11`} onClick={() => onWeekChange(shiftIsoWeek(week, -1))} aria-label={t('common.previousWeek')} title={t('common.previousWeek')}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <p className="min-w-40 flex-1 text-center text-sm font-bold leading-tight tabular-nums text-slate-950">
              {t('attendance.weekLabel', { week: week.week, year: week.year })}
              <span className="block text-xs font-normal text-slate-600">{formatWeekRange(weekDates, locale)}</span>
            </p>
            <button type="button" className={`${button} w-11`} onClick={() => onWeekChange(shiftIsoWeek(week, 1))} aria-label={t('common.nextWeek')} title={t('common.nextWeek')}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </nav>
        {mode !== 'none' && (
          <button type="button" onClick={() => setReportOpen(true)} aria-haspopup="dialog" aria-label={t('attendance.report.button')} title={t('attendance.report.button')} className={`${button} shrink-0 border border-slate-300 bg-white px-3.5`}>
            <Download className="h-4 w-4" aria-hidden="true" />{t('attendance.report.short')}
          </button>
        )}
      </div>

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
          onOpenWeek={onWeekChange}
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
