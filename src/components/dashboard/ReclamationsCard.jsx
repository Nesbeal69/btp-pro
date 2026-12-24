import { CalendarClock } from 'lucide-react';
import { placeName } from '../../utils/reclamationText';
import { WIDGET_STYLES } from './widgetStyle';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

// Réclamations en cours, puis leurs prochains RDV. La largeur de la carte, et non celle de l'écran, décide si la
// liste passe à droite du chiffre. `compact` : carte raccourcie du mode « Réorganiser ».
export default function ReclamationsCard({ t, locale, count, appointments, compact = false, onOpen, onOpenAppointment, onOpenOverdue }) {
  const { Icon, icon, surface } = WIDGET_STYLES.reclamationsOpen;
  const { items, more, overdue } = appointments;
  const shown = compact ? items.slice(0, 1) : items;
  const dayLabel = ({ date, isToday }) => (isToday
    ? t('dashboard.widgets.rdvDayToday')
    : new Date(`${date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' }));

  return (
    <section aria-labelledby="dashboard-reclamations-title" data-kpi="reclamationsOpen" className={`@container min-w-0 rounded-2xl border p-3 md:rounded-3xl md:p-5 ${surface}`}>
      <div className="flex h-full flex-col gap-3 @md:flex-row @md:items-center @md:gap-5">
        <button type="button" onClick={onOpen} className={`flex shrink-0 items-center gap-3 rounded-2xl text-left md:gap-4 ${FOCUS}`}>
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-[inset_0_-2px_0_rgb(18_26_44/0.1),0_2px_5px_rgb(18_26_44/0.18)] md:h-14 md:w-14 ${icon}`}>
            <Icon className="h-5 w-5 md:h-6 md:w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span id="dashboard-reclamations-title" className="block text-sm font-bold leading-tight text-slate-800">{t('dashboard.widgets.reclamationsOpen')}</span>
            <span className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-black leading-none tabular-nums text-slate-950 md:text-4xl">{count}</span>
              <span className="text-sm font-semibold text-slate-700">{t('dashboard.inProgress')}</span>
            </span>
          </span>
        </button>
        <div className={`min-w-0 flex-1 border-t border-blue-200 pt-2 @md:border-l @md:border-t-0 @md:pl-4 @md:pt-0 ${compact ? 'hidden @md:block' : ''}`}>
          {shown.length > 0 ? (
            <ul aria-label={t('dashboard.widgets.rdvTitle')}>
              {shown.map(item => (
                <li key={item.id}>
                  <button type="button" onClick={() => onOpenAppointment(item)} className={`flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-1.5 py-1 text-left transition hover:bg-white/70 md:min-h-9 ${FOCUS}`}>
                    <span className="w-20 shrink-0 text-xs tabular-nums leading-tight text-slate-700">
                      <span className="block font-bold text-slate-950">{item.time || t('dashboard.widgets.rdvNoTime')}</span>
                      {dayLabel(item)}
                    </span>
                    <span className="min-w-0 text-xs leading-tight text-slate-700">
                      <span className="block truncate font-bold text-slate-950">{placeName(item)}</span>
                      <span className="block truncate">{item.summary}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 px-1.5 text-sm text-slate-700">
              <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" /> {t('dashboard.widgets.rdvNone')}
            </p>
          )}
          {!compact && (more > 0 || overdue > 0) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 px-1.5 text-xs tabular-nums text-slate-700">
              {more > 0 && <span>{t('dashboard.widgets.rdvMore', { count: more })}</span>}
              {overdue > 0 && (
                <button type="button" onClick={onOpenOverdue} className={`min-h-11 rounded font-bold text-red-700 underline underline-offset-2 md:min-h-6 ${FOCUS}`}>
                  {t('dashboard.widgets.rdvOverdue', { count: overdue })}
                </button>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
