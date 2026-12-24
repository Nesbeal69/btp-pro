import { CalendarClock } from 'lucide-react';
import { FOCUS } from '../ui/focus';
import PanelTitle from './PanelTitle';
import { KPI_VALUE, PANEL_LINK } from './widgetStyle';

// Réclamations en cours et leur nombre de RDV. Les RDV du jour ont leur propre bouton, en orange, pour ne pas être
// oubliés ; il n'existe pas les autres jours. Le détail est dans l'agenda des réclamations.
export default function ReclamationsCard({ t, count, appointments, onOpen, onOpenToday }) {
  const { total, today } = appointments;
  return (
    <section aria-labelledby="dashboard-reclamations-title" data-kpi="reclamationsOpen" className={`${PANEL_LINK} @container`}>
      <div className="flex h-full flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          <span className={KPI_VALUE}>{count}</span>
          <div className="min-w-0">
            <PanelTitle id="dashboard-reclamations-title" onOpen={onOpen}>{t('dashboard.widgets.reclamationsTitle')}</PanelTitle>
            <p className="text-[13px] text-slate-700">{total > 0 ? t('dashboard.widgets.rdvIncluded', { count: total }) : t('dashboard.widgets.rdvNone')}</p>
          </div>
        </div>
        {today > 0 && (
          <button
            type="button"
            onClick={onOpenToday}
            className={`app-choice relative z-1 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border-orange-500 bg-orange-100 px-4 text-sm font-bold text-orange-800 @md:w-auto md:min-h-10 ${FOCUS}`}
          >
            <CalendarClock className="h-4.5 w-4.5 shrink-0" aria-hidden="true" /> {t('dashboard.widgets.rdvTodayCount', { count: today })}
          </button>
        )}
        {today === 0 && total > 0 && <p className="text-[13px] text-slate-600">{t('dashboard.widgets.rdvNoneToday')}</p>}
      </div>
    </section>
  );
}
