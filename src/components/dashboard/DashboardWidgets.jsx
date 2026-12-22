import { AlertTriangle, ArrowUpRight, Calendar, ClipboardList, SlidersHorizontal } from 'lucide-react';
import { dashboardWidget, layoutRows } from '../../utils/dashboardLayout';
import { formatHours } from '../pointage/pointageModel';
import { formatDayLabel, formatShortDay, formatWeekRange } from '../pointage/dateLabels';

const KPI_STYLES = Object.freeze({
  reclamationsOpen: { Icon: AlertTriangle, tone: 'bg-blue-50 border-blue-100', iconTone: 'bg-white' },
  rdvToday: { Icon: Calendar, tone: 'bg-white border-slate-200', iconTone: 'bg-blue-50' },
  requestsPending: { Icon: ClipboardList, tone: 'bg-blue-100 border-blue-200', iconTone: 'bg-white' },
});

const KPI_COLUMNS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' };
const TEAM_VISIBLE = 5;
const CARD = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 md:rounded-3xl md:p-6';

function KpiCard({ t, id, value, hint, onOpen }) {
  const { Icon, tone, iconTone } = KPI_STYLES[id];
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex min-w-0 items-start gap-4 rounded-2xl border p-3 sm:items-center text-left transition hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:rounded-3xl md:p-5 ${tone}`}
    >
      <span className={`hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-blue-700 sm:flex ${iconTone}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-black leading-none tabular-nums text-slate-950 md:text-3xl">{value}</span>
        <span className="mt-1.5 block text-xs font-medium leading-tight text-slate-700 md:text-sm">{t(`dashboard.widgets.${id}`)}</span>
        {hint && <span className="mt-1 block text-[11px] leading-tight text-slate-600">{hint}</span>}
      </span>
    </button>
  );
}

function HoursCard({ t, locale, data, personal, onOpen }) {
  const { days, total } = data;
  const max = Math.max(...days.map(day => day.hours), 0);
  const label = hours => t('dashboard.widgets.hoursValue', { hours: formatHours(hours, locale) });
  return (
    <section aria-labelledby="dashboard-hours-title" className={`${CARD} flex flex-col`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="dashboard-hours-title" className="text-base font-black text-slate-950 md:text-lg">
            {t(personal ? 'dashboard.widgets.hoursMine' : 'dashboard.widgets.hoursWeek')}
          </h2>
          <p className="text-xs text-slate-500 md:text-sm">{formatWeekRange(days.map(day => day.date), locale)}</p>
        </div>
        <p className="shrink-0 text-2xl font-black leading-none tabular-nums text-slate-950 md:text-3xl">{label(total)}</p>
      </div>
      {max > 0 ? (
        <ul className="mt-5 flex flex-1">
          {days.map(day => (
            <li key={day.date} title={`${formatDayLabel(day.date, locale)} : ${label(day.hours)}`} className="flex min-w-0 flex-1 flex-col text-center">
              <span className="sr-only">{`${formatDayLabel(day.date, locale)} : ${label(day.hours)}`}</span>
              <span aria-hidden="true" className="flex h-44 flex-col justify-end border-b border-slate-200 px-1 sm:px-2 md:h-60 md:px-3">
                <span className={`mb-1.5 whitespace-nowrap text-[11px] font-bold tabular-nums sm:text-sm ${day.isToday ? 'text-blue-700' : 'text-slate-700'}`}>
                  {day.hours > 0 ? label(day.hours) : '–'}
                </span>
                {day.hours > 0 && (
                  <span
                    className={`mx-auto w-full max-w-20 rounded-t-lg ${day.isToday ? 'bg-blue-700' : 'bg-blue-200'}`}
                    // 82 % : place gardée pour la valeur au-dessus de la barre la plus haute.
                    style={{ height: `${Math.max(2, (day.hours / max) * 82)}%` }}
                  />
                )}
              </span>
              <span aria-hidden="true" className={`mt-2 truncate text-xs sm:text-sm ${day.isToday ? 'font-bold text-blue-700' : 'text-slate-600'}`}>
                {formatShortDay(day.date, locale).weekday}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 flex flex-1 items-center justify-center rounded-2xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
          {t('dashboard.widgets.hoursEmpty')}
        </p>
      )}
      <button type="button" onClick={onOpen} className="mt-4 inline-flex min-h-10 items-center gap-1 self-start text-sm font-bold text-blue-700 hover:underline">
        {t('dashboard.widgets.openHours')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}

function TeamCard({ t, members, roleLabels, wide, onOpen }) {
  return (
    <section aria-labelledby="dashboard-team-title" className={`${CARD} flex flex-col`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-team-title" className="text-base font-black text-slate-950 md:text-lg">{t('dashboard.widgets.fieldTeam')}</h2>
        <span className="text-sm font-bold tabular-nums text-slate-500">{members.length}</span>
      </div>
      {members.length > 0 ? (
        <ul className={`mt-2 ${wide ? 'grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3' : 'divide-y divide-slate-100'}`}>
          {members.slice(0, wide ? 6 : TEAM_VISIBLE).map(member => (
            <li key={member.uid} className="flex min-w-0 items-center gap-3 py-2.5">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-black text-blue-800">{member.initials}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-slate-950">{member.name}</span>
                <span className="block truncate text-xs text-slate-600">{roleLabels[member.role] || t('common.worker')}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">{t('dashboard.widgets.teamEmpty')}</p>
      )}
      <div className="mt-auto pt-4">
        <button type="button" onClick={onOpen} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50">
          {t('dashboard.widgets.openTeam')}
        </button>
      </div>
    </section>
  );
}

// `ids` : widgets visibles dans l'ordre choisi, déjà limités aux droits. Aucune lecture ici.
export default function DashboardWidgets({ t, locale, ids, counts, hints = {}, hours, hoursPersonal, team, roleLabels, onNavigate, onCustomize }) {
  if (ids.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center">
        <p className="text-sm text-slate-600">{t('dashboard.customize.allHidden')}</p>
        <button type="button" onClick={onCustomize} className="mt-2 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-blue-700 hover:underline">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> {t('dashboard.customize.button')}
        </button>
      </div>
    );
  }

  const renderPanel = (id, alone) => {
    const open = () => onNavigate(dashboardWidget(id).target);
    return id === 'hoursWeek'
      ? <HoursCard key={id} t={t} locale={locale} data={hours} personal={hoursPersonal} onOpen={open} />
      : <TeamCard key={id} t={t} members={team} roleLabels={roleLabels} wide={alone} onOpen={open} />;
  };

  return (
    <div className="space-y-3 md:space-y-5">
      {layoutRows(ids).map(row => {
        if (row.size === 'kpi') {
          return (
            <div key={row.ids.join()} className={`grid gap-2 md:gap-5 ${KPI_COLUMNS[row.ids.length]}`}>
              {row.ids.map(id => (
                <KpiCard key={id} t={t} id={id} value={counts[id] || 0} hint={hints[id]} onOpen={() => onNavigate(dashboardWidget(id).target)} />
              ))}
            </div>
          );
        }
        const columns = row.ids.length < 2 ? '' : row.ids[0] === 'hoursWeek' ? 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : 'md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]';
        return (
          <div key={row.ids.join()} className={`grid gap-3 md:gap-5 ${columns}`}>
            {row.ids.map(id => renderPanel(id, row.ids.length === 1))}
          </div>
        );
      })}
    </div>
  );
}
