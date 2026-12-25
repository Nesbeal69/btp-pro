import { Fragment } from 'react';
import { ArrowUpRight, Phone, SlidersHorizontal } from 'lucide-react';
import { dashboardWidget, layoutRows } from '../../utils/dashboardLayout';
import { formatHours } from '../pointage/pointageModel';
import { formatDayLabel, formatShortDay, formatWeekRange } from '../pointage/dateLabels';
import DataPending from '../ui/DataPending';
import { FOCUS, SECONDARY_BUTTON } from '../ui/focus';
import PendingValue from '../ui/PendingValue';
import UserAvatar from '../UserAvatar';
import { NO_TEAM_TONE } from '../workers/workerStyle';
import DashboardReorder from './DashboardReorder';
import ReclamationsCard from './ReclamationsCard';
import PanelTitle from './PanelTitle';
import { KPI_VALUE, PANEL_LINK, PANEL_TITLE } from './widgetStyle';

// Mobile : toujours une colonne.
const COLUMNS = {
  kpi: { equal: 'sm:grid-cols-2', left: 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]', right: 'sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]' },
  // Grandes cartes : 7/12 et 5/12, dans l'ordre choisi.
  panel: { equal: 'md:grid-cols-2', left: 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]', right: 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' },
};
const rowColumns = ({ size, ids: [left, right] }) => {
  if (!right) return '';
  const leftWide = Boolean(dashboardWidget(left).wide);
  if (leftWide === Boolean(dashboardWidget(right).wide)) return COLUMNS[size].equal;
  return COLUMNS[size][leftWide ? 'left' : 'right'];
};
const TEAM_VISIBLE = 5;

// Demandes de matériel : le chiffre d'abord, toute la carte est un bouton.
function RequestsCard({ t, value, status, onOpen }) {
  return (
    <button type="button" data-kpi="requestsPending" onClick={onOpen} className={`${PANEL_LINK} flex items-center gap-4 text-left ${FOCUS}`}>
      <span className={KPI_VALUE}>{status === 'ready' ? value : <PendingValue t={t} status={status} />}</span>
      <span className="min-w-0">
        <span className={PANEL_TITLE}>{t('nav.material')} <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" /></span>
        <span className="block text-[13px] text-slate-700">{t('dashboard.widgets.requestsWaiting')}</span>
      </span>
    </button>
  );
}

function HoursCard({ t, locale, data, status, personal, onOpen }) {
  const { days, total } = data;
  const max = Math.max(...days.map(day => day.hours), 0);
  const label = hours => t('dashboard.widgets.hoursValue', { hours: formatHours(hours, locale) });
  return (
    <section aria-labelledby="dashboard-hours-title" className={`${PANEL_LINK} flex flex-col`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <PanelTitle id="dashboard-hours-title" mark="hoursWeek" onOpen={onOpen}>
            {t(personal ? 'dashboard.widgets.hoursMine' : 'dashboard.widgets.hoursWeek')}
          </PanelTitle>
          <p className="text-xs text-slate-600 md:text-sm">{formatWeekRange(days.map(day => day.date), locale)}</p>
        </div>
        <p className="shrink-0 text-[1.75rem] font-black leading-none tabular-nums text-slate-950">{status === 'ready' ? label(total) : <PendingValue t={t} status={status} />}</p>
      </div>
      {status !== 'ready' ? <DataPending t={t} status={status} /> : max > 0 ? (
        <ul className="mt-3 flex flex-1">
          {days.map(day => (
            <li key={day.date} title={`${formatDayLabel(day.date, locale)} : ${label(day.hours)}`} className="flex min-w-0 flex-1 flex-col text-center">
              <span className="sr-only">{`${formatDayLabel(day.date, locale)} : ${label(day.hours)}`}</span>
              <span aria-hidden="true" className="flex h-32 flex-col justify-end border-b border-slate-300 px-1 sm:px-2 md:h-40">
                <span className={`mb-1.5 whitespace-nowrap text-[11px] font-bold tabular-nums sm:text-sm ${day.isToday ? 'text-blue-700' : 'text-slate-700'}`}>
                  {day.hours > 0 ? label(day.hours) : '–'}
                </span>
                {day.hours > 0 && (
                  <span
                    className={`mx-auto w-full max-w-14 rounded-t-sm ${day.isToday ? 'bg-blue-600' : 'bg-slate-300'}`}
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
        <p className="mt-4 flex flex-1 items-center justify-center app-well px-4 py-8 text-center text-sm text-slate-600">
          {t('dashboard.widgets.hoursEmpty')}
        </p>
      )}
      <button type="button" onClick={onOpen} className={`${SECONDARY_BUTTON} relative z-1 mt-3 sm:self-start`}>
        {t('dashboard.widgets.openHours')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}

// `phones` : uid → numéro, seulement ceux que ce compte a le droit de voir (même règle que l'écran Effectifs).
function TeamCard({ t, members, status, roleLabels, teamTones, phones, wide, onOpen }) {
  const teamToneOf = teamId => teamTones?.get(teamId) || NO_TEAM_TONE;
  return (
    <section aria-labelledby="dashboard-team-title" className={`${PANEL_LINK} flex flex-col`}>
      <div className="flex items-baseline justify-between gap-3">
        <PanelTitle id="dashboard-team-title" mark="fieldTeam" onOpen={onOpen}>{t('dashboard.widgets.fieldTeam')}</PanelTitle>
        <span className="text-[13px] font-semibold tabular-nums text-slate-600">{status === 'ready' ? members.length : <PendingValue t={t} status={status} />}</span>
      </div>
      {status !== 'ready' ? <DataPending t={t} status={status} /> : members.length > 0 ? (
        <ul className={`mt-2 ${wide ? 'grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3' : 'divide-y divide-slate-100'}`}>
          {members.slice(0, wide ? 6 : TEAM_VISIBLE).map(member => (
            <li key={member.uid} className="flex min-w-0 items-center gap-2.5 py-1.5">
              <UserAvatar user={{ initial: member.initials }} size="h-8 w-8" tone={teamToneOf(member.teamId)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-slate-950">{member.name}</span>
                <span className="block truncate text-xs text-slate-600">{roleLabels[member.role] || t('common.worker')}</span>
              </span>
              {phones?.get(member.uid) && (
                <a href={`tel:${phones.get(member.uid).replace(/\s+/g, '')}`} title={t('workers.phoneDirect')} aria-label={`${t('workers.phoneDirect')} : ${member.name}`} className={`app-icon relative z-1 ${FOCUS}`}>
                  <Phone className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="app-well mt-3 px-4 py-6 text-center text-sm text-slate-600">{t('dashboard.widgets.teamEmpty')}</p>
      )}
      <div className="mt-auto pt-3">
        <button type="button" onClick={onOpen} className={`${SECONDARY_BUTTON} relative z-1 w-full sm:w-auto`}>
          {t('dashboard.widgets.openTeam')}
        </button>
      </div>
    </section>
  );
}

const NO_APPOINTMENTS = { total: 0, today: 0 };

// `ids` : widgets visibles dans l'ordre choisi, déjà limités aux droits. Aucune lecture ici.
// `reorder` : mode « Réorganiser » actif (réglages de DashboardReorder) ; sinon null, aucun geste sur les cartes.
// `appointments` : résultat de buildReclamationAppointments.
// `status` : id → 'loading' | 'error' | 'ready' ; un chiffre n'est écrit que si sa donnée est arrivée.
// `teamTones` : couleur de chaque équipe, la même que sur l'écran Effectifs.
// `panels` : widgets rendus par l'accueil (id → élément) ; null = rien à montrer, la place est rendue aux autres.
export default function DashboardWidgets({ t, locale, ids, panels = {}, counts, status = {}, appointments = NO_APPOINTMENTS, hours, hoursPersonal, team, roleLabels, teamTones = null, phones = null, onNavigate, onCustomize, reorder = null }) {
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
      ? <HoursCard key={id} t={t} locale={locale} data={hours} status={status[id] || 'ready'} personal={hoursPersonal} onOpen={open} />
      : <TeamCard key={id} t={t} members={team} status={status[id] || 'ready'} roleLabels={roleLabels} teamTones={teamTones} phones={phones} wide={alone} onOpen={open} />;
  };

  const renderKpi = id => {
    const open = () => onNavigate(dashboardWidget(id).target);
    return id === 'reclamationsOpen'
      ? <ReclamationsCard key={id} t={t} count={counts[id] || 0} status={status[id] || 'ready'} appointments={appointments} onOpen={open} onOpenToday={() => onNavigate('rdvToday')} />
      : <RequestsCard key={id} t={t} value={counts[id] || 0} status={status[id] || 'ready'} onOpen={open} />;
  };

  if (reorder) {
    return (
      <DashboardReorder
        t={t}
        {...reorder}
        renderCard={id => (panels[id] === null ? null : dashboardWidget(id).size === 'kpi' ? renderKpi(id) : renderPanel(id, false))}
      />
    );
  }

  return (
    <div className="space-y-3 md:space-y-5">
      {layoutRows(ids.filter(id => panels[id] !== null)).map(row => {
        if (row.size === 'kpi') {
          return (
            <div key={row.ids.join()} className={`grid gap-3 md:gap-4 ${rowColumns(row)}`}>
              {row.ids.map(id => renderKpi(id))}
            </div>
          );
        }
        return (
          <div key={row.ids.join()} className={`grid grid-cols-1 gap-3 md:gap-5 ${rowColumns(row)}`}>
            {row.ids.map(id => renderPanel(id, row.ids.length === 1))}
          </div>
        );
      })}
    </div>
  );
}
