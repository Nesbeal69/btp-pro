import { Fragment } from 'react';
import { ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import { dashboardWidget, layoutRows } from '../../utils/dashboardLayout';
import { formatHours } from '../pointage/pointageModel';
import { formatDayLabel, formatShortDay, formatWeekRange } from '../pointage/dateLabels';
import UserAvatar from '../UserAvatar';
import { NO_TEAM_TONE } from '../workers/workerStyle';
import DashboardReorder from './DashboardReorder';
import ReclamationsCard from './ReclamationsCard';
import WidgetMark from './WidgetMark';
import { WIDGET_STYLES, panelClass } from './widgetStyle';

// Mobile : toujours une colonne.
const COLUMNS = {
  kpi: { equal: 'sm:grid-cols-2', left: 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]', right: 'sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]' },
  panel: { equal: 'md:grid-cols-2', left: 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]', right: 'md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]' },
};
const rowColumns = ({ size, ids: [left, right] }) => {
  if (!right) return '';
  const leftWide = Boolean(dashboardWidget(left).wide);
  if (leftWide === Boolean(dashboardWidget(right).wide)) return COLUMNS[size].equal;
  return COLUMNS[size][leftWide ? 'left' : 'right'];
};
const TEAM_VISIBLE = 5;

// Indicateur : fond pastel du module, icône dans un disque blanc, libellé au-dessus du chiffre.
function KpiCard({ t, id, value, onOpen }) {
  const { Icon, icon, surface } = WIDGET_STYLES[id];
  return (
    <button
      type="button"
      data-kpi={id}
      onClick={onOpen}
      className={`app-lift flex min-w-0 items-center gap-3 rounded-2xl border p-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:gap-4 md:rounded-3xl md:p-5 ${surface}`}
    >
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-[inset_0_-2px_0_rgb(18_26_44/0.1),0_2px_5px_rgb(18_26_44/0.18)] sm:max-md:h-10 sm:max-md:w-10 md:h-14 md:w-14 ${icon}`}>
        <Icon className="h-5 w-5 md:h-6 md:w-6" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold leading-tight text-slate-800">{t(`dashboard.widgets.${id}`)}</span>
        <span className="mt-1 block text-3xl font-black leading-none tabular-nums text-slate-950 md:text-4xl">{value}</span>
      </span>
    </button>
  );
}

function HoursCard({ t, locale, data, personal, onOpen }) {
  const { days, total } = data;
  const max = Math.max(...days.map(day => day.hours), 0);
  const label = hours => t('dashboard.widgets.hoursValue', { hours: formatHours(hours, locale) });
  return (
    <section aria-labelledby="dashboard-hours-title" className={`${panelClass('hoursWeek')} flex flex-col`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="dashboard-hours-title" className="flex items-center gap-2 text-base font-black text-slate-950 md:text-lg">
            <WidgetMark id="hoursWeek" />
            {t(personal ? 'dashboard.widgets.hoursMine' : 'dashboard.widgets.hoursWeek')}
          </h2>
          <p className="text-xs text-slate-600 md:text-sm">{formatWeekRange(days.map(day => day.date), locale)}</p>
        </div>
        <p className="shrink-0 text-3xl font-black leading-none tabular-nums text-slate-950 md:text-4xl">{label(total)}</p>
      </div>
      {max > 0 ? (
        <ul className="mt-5 flex flex-1">
          {days.map(day => (
            <li key={day.date} title={`${formatDayLabel(day.date, locale)} : ${label(day.hours)}`} className="flex min-w-0 flex-1 flex-col text-center">
              <span className="sr-only">{`${formatDayLabel(day.date, locale)} : ${label(day.hours)}`}</span>
              <span aria-hidden="true" className="flex h-44 flex-col justify-end border-b-2 border-slate-300 px-1 sm:px-2 md:h-60 md:px-3">
                <span className={`mb-1.5 whitespace-nowrap text-[11px] font-bold tabular-nums sm:text-sm ${day.isToday && day.hours > 0 ? 'self-center rounded-md bg-indigo-600 px-1.5 text-white sm:px-2.5' : 'text-slate-700'}`}>
                  {day.hours > 0 ? label(day.hours) : '–'}
                </span>
                {day.hours > 0 && (
                  <span
                    className={`mx-auto w-full max-w-20 rounded-t-lg shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] ${day.isToday ? 'bg-linear-to-b from-indigo-500 to-indigo-600' : 'bg-linear-to-b from-indigo-200 to-indigo-300'}`}
                    // 82 % : place gardée pour la valeur au-dessus de la barre la plus haute.
                    style={{ height: `${Math.max(2, (day.hours / max) * 82)}%` }}
                  />
                )}
              </span>
              <span aria-hidden="true" className={`mt-2 truncate text-xs sm:text-sm ${day.isToday ? 'font-extrabold text-indigo-800' : 'text-slate-600'}`}>
                {formatShortDay(day.date, locale).weekday}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 flex flex-1 items-center justify-center app-well px-4 py-8 text-center text-sm text-slate-600">
          {t('dashboard.widgets.hoursEmpty')}
        </p>
      )}
      <button type="button" onClick={onOpen} className="app-key mt-4 inline-flex min-h-11 w-full items-center justify-center gap-1.5 px-4 text-sm font-bold text-blue-700 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:w-auto sm:self-start">
        {t('dashboard.widgets.openHours')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}

function TeamCard({ t, members, roleLabels, teamTones, wide, onOpen }) {
  const teamToneOf = teamId => teamTones?.get(teamId) || NO_TEAM_TONE;
  return (
    <section aria-labelledby="dashboard-team-title" className={`${panelClass('fieldTeam')} flex flex-col`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-team-title" className="flex items-center gap-2 text-base font-black text-slate-950 md:text-lg"><WidgetMark id="fieldTeam" /> {t('dashboard.widgets.fieldTeam')}</h2>
        <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-sm font-extrabold tabular-nums text-emerald-800">{members.length}</span>
      </div>
      {members.length > 0 ? (
        <ul className={`mt-2 ${wide ? 'grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3' : 'divide-y divide-slate-100'}`}>
          {members.slice(0, wide ? 6 : TEAM_VISIBLE).map(member => (
            <li key={member.uid} className="flex min-w-0 items-center gap-3 py-2.5">
              <UserAvatar user={{ initial: member.initials }} size="h-10 w-10" shape="rounded-xl" tone={teamToneOf(member.teamId)} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-slate-950">{member.name}</span>
                <span className="block truncate text-xs text-slate-600">{roleLabels[member.role] || t('common.worker')}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="app-well mt-3 px-4 py-6 text-center text-sm text-slate-600">{t('dashboard.widgets.teamEmpty')}</p>
      )}
      <div className="mt-auto pt-4">
        <button type="button" onClick={onOpen} className="app-key min-h-11 w-full px-4 text-sm font-bold text-blue-700 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          {t('dashboard.widgets.openTeam')}
        </button>
      </div>
    </section>
  );
}

const NO_APPOINTMENTS = { items: [], more: 0, overdue: 0 };

// `ids` : widgets visibles dans l'ordre choisi, déjà limités aux droits. Aucune lecture ici.
// `reorder` : mode « Réorganiser » actif (réglages de DashboardReorder) ; sinon null, aucun geste sur les cartes.
// `appointments` : résultat de buildReclamationAppointments.
// `teamTones` : couleur de chaque équipe, la même que sur l'écran Effectifs.
// `panels` : widgets rendus par l'accueil (id → élément) ; null = rien à montrer, la place est rendue aux autres.
export default function DashboardWidgets({ t, locale, ids, panels = {}, counts, appointments = NO_APPOINTMENTS, onOpenAppointment, hours, hoursPersonal, team, roleLabels, teamTones = null, onNavigate, onCustomize, reorder = null }) {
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
    if (Object.hasOwn(panels, id)) return <Fragment key={id}>{panels[id]}</Fragment>;
    const open = () => onNavigate(dashboardWidget(id).target);
    return id === 'hoursWeek'
      ? <HoursCard key={id} t={t} locale={locale} data={hours} personal={hoursPersonal} onOpen={open} />
      : <TeamCard key={id} t={t} members={team} roleLabels={roleLabels} teamTones={teamTones} wide={alone} onOpen={open} />;
  };

  const renderKpi = (id, compact) => {
    const open = () => onNavigate(dashboardWidget(id).target);
    return id === 'reclamationsOpen'
      ? (
        <ReclamationsCard
          key={id} t={t} locale={locale} count={counts[id] || 0} appointments={appointments} compact={compact}
          onOpen={open} onOpenAppointment={onOpenAppointment} onOpenOverdue={() => onNavigate('rdvOverdue')}
        />
      )
      : <KpiCard key={id} t={t} id={id} value={counts[id] || 0} onOpen={open} />;
  };

  if (reorder) {
    return (
      <DashboardReorder
        t={t}
        {...reorder}
        renderCard={id => (panels[id] === null ? null : dashboardWidget(id).size === 'kpi' ? renderKpi(id, true) : renderPanel(id, false))}
      />
    );
  }

  return (
    <div className="space-y-3 md:space-y-5">
      {layoutRows(ids.filter(id => panels[id] !== null)).map(row => {
        if (row.size === 'kpi') {
          return (
            <div key={row.ids.join()} className={`grid gap-2 md:gap-5 ${rowColumns(row)}`}>
              {row.ids.map(id => renderKpi(id, false))}
            </div>
          );
        }
        return (
          <div key={row.ids.join()} className={`grid gap-3 md:gap-5 ${rowColumns(row)}`}>
            {row.ids.map(id => renderPanel(id, row.ids.length === 1))}
          </div>
        );
      })}
    </div>
  );
}
