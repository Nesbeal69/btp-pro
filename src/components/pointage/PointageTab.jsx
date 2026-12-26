import { lazy, Suspense, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Download, Users } from 'lucide-react';
import { isoWeekDates, isoWeekOf, shiftIsoWeek } from '../../utils/isoWeek';
import { normalizePointage } from './pointageModel';
import { formatWeekRange } from './dateLabels';
import { SECONDARY_BUTTON } from '../ui/focus';
import Segmented from '../ui/Segmented';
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
  selfKey = '',
  records,
  periodState = () => 'ready',
  onReportPeriod,
  draftScope,
  workers,
  teams,
  showTeamFilter,
  actions,
  readOnly = false, // chantier archivé : consultation seule
  workSchedule = null,
  projectName = '',
  selfName = '',
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const [view, setView] = useState('team');
  const weekDates = useMemo(() => isoWeekDates(week.year, week.week), [week.year, week.week]);
  const normalized = useMemo(() => (records || []).map(normalizePointage), [records]);
  // Chef d'équipe (`selfKey`) : ses propres heures sont à part, saisies comme un compagnon et validées par un administrateur.
  const lead = mode === 'team' && selfKey !== '';
  const personal = mode === 'worker' || (lead && view === 'mine');
  const isOwn = record => String(record.userId ?? '') === selfKey;
  // Semaine ancienne pas encore lue : aucune journée ne doit paraître « oubliée » ni être ressaisie.
  const weekState = periodState({ from: weekDates[0], to: weekDates[6] });
  const currentWeek = isoWeekOf(today);
  const isCurrentWeek = currentWeek && currentWeek.year === week.year && currentWeek.week === week.week;
  const button = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-bold text-slate-700 transition hover:bg-blue-50 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-blue-600';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-slate-950">{t('nav.attendance')}</h2>
          <p className="text-sm text-slate-600">{t(!personal && mode === 'team' ? 'attendance.teamDescription' : lead ? 'attendance.leadDescription' : 'attendance.description')}</p>
        </div>
        <nav className="order-last flex w-full flex-wrap items-center gap-2 md:order-none md:w-auto" aria-label={t('common.week')}>
          {!isCurrentWeek && currentWeek && (
            <button type="button" className={`${SECONDARY_BUTTON} w-full md:w-auto`} onClick={() => onWeekChange(currentWeek)}>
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
          <button type="button" onClick={() => setReportOpen(true)} aria-haspopup="dialog" aria-label={t('attendance.report.button')} title={t('attendance.report.button')} className={`${SECONDARY_BUTTON} shrink-0`}>
            <Download className="h-4 w-4" aria-hidden="true" />{t('attendance.report.short')}
          </button>
        )}
      </div>

      {lead && (
        <Segmented
          quiet
          label={t('attendance.view.label')}
          className="min-h-11 md:w-fit"
          value={view}
          onChange={setView}
          options={[
            { id: 'team', text: t('attendance.view.team'), Icon: Users },
            { id: 'mine', text: t('attendance.view.mine'), Icon: Clock },
          ]}
        />
      )}
      {mode === 'none' && (
        <p className="mx-auto max-w-3xl app-panel p-6 text-center text-sm font-semibold text-slate-600">
          {t('attendance.notFieldRole')}
        </p>
      )}
      {mode !== 'none' && weekState !== 'ready' && (
        <p role="status" className={`app-panel p-6 text-center text-sm font-semibold ${weekState === 'error' ? 'text-red-800' : 'text-slate-600'}`}>
          {t(weekState === 'error' ? 'common.dataLoadFailed' : 'common.dataLoading')}
        </p>
      )}
      {personal && weekState === 'ready' && (
        <WorkerPointage
          t={t}
          locale={locale}
          today={today}
          weekDates={weekDates}
          records={lead ? normalized.filter(isOwn) : normalized}
          draftScope={draftScope}
          actions={actions}
          readOnly={readOnly}
          workSchedule={workSchedule}
        />
      )}
      {mode === 'team' && !personal && weekState === 'ready' && (
        <TeamPointage
          t={t}
          locale={locale}
          today={today}
          weekDates={weekDates}
          records={lead ? normalized.filter(record => !isOwn(record)) : normalized}
          workers={lead ? workers.filter(worker => worker.key !== selfKey) : workers}
          teams={teams}
          showTeamFilter={showTeamFilter}
          actions={actions}
          readOnly={readOnly}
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
            periodState={periodState}
            onPeriod={onReportPeriod}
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
