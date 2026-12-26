import { Check, Clock, Pencil, X } from 'lucide-react';
import { DAY_TYPES, STATES, formatHours } from './pointageModel';
import { dayTypeLabel } from './pointageDisplay';
import { formatDayLabel, formatShortDay } from './dateLabels';

const STATE_ICONS = {
  [STATES.VALIDATED]: [Check, 'text-emerald-700'],
  [STATES.SUBMITTED]: [Clock, 'text-sky-700'],
  change: [Pencil, 'text-violet-700'],
  [STATES.REJECTED]: [X, 'text-red-700'],
};
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600';
const CHECKBOX = `h-5 w-5 shrink-0 cursor-pointer rounded border-slate-400 accent-blue-600 md:h-4.5 md:w-4.5 ${FOCUS}`;

function StateIcon({ state }) {
  const [Icon, color] = STATE_ICONS[state] || [];
  return Icon ? <Icon className={`h-3.5 w-3.5 shrink-0 ${color}`} aria-hidden="true" /> : null;
}

// Une journée : heures en chiffres, ou « Congés » / « Abs. » / « Oubli » en texte discret, puis l'icône d'état.
function DayCell({ t, locale, today, worker, day, onOpen, stacked = false }) {
  const { record, missing, date } = day;
  const base = `inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-transparent font-bold tabular-nums transition enabled:hover:border-slate-300 enabled:hover:bg-white ${FOCUS} ${stacked ? 'h-11 w-full min-w-0 flex-col gap-0.5 text-sm' : 'h-9 min-w-16 gap-1.5 px-1.5 text-[15px]'}`;
  const label = text => `${worker.name}, ${formatDayLabel(date, locale)} : ${text}`;
  if (!record) {
    const future = date > today;
    const text = t(missing ? 'attendance.state.missing' : future ? 'attendance.upcoming' : 'attendance.notEntered');
    return (
      <button type="button" disabled={future} onClick={() => onOpen(worker, day)} aria-label={label(text)} title={text} className={`${base} text-slate-500 disabled:cursor-default`}>
        {missing
          ? <span className="border-b border-dashed border-amber-600 text-xs font-semibold leading-tight text-amber-800">{t('attendance.cell.missing')}</span>
          : <span className="font-normal">{future ? '·' : '–'}</span>}
      </button>
    );
  }
  const state = record.changeRequest ? 'change' : record.state;
  const present = record.dayType === DAY_TYPES.PRESENT;
  const hours = t('attendance.hoursValue', { hours: formatHours(record.hours, locale) });
  const stateText = t(`attendance.state.${state}`);
  return (
    <button type="button" onClick={() => onOpen(worker, day)} aria-label={label(`${present ? hours : dayTypeLabel(t, record.dayType)}, ${stateText}`)} title={stateText} className={`${base} ${state === STATES.REJECTED ? 'text-slate-600 line-through' : 'text-slate-950'}`}>
      {present ? hours : (
        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700">
          {t(record.dayType === DAY_TYPES.LEAVE ? 'attendance.cell.leave' : 'attendance.cell.absence')}
        </span>
      )}
      <StateIcon state={state} />
    </button>
  );
}

function WeekTotal({ t, locale, summary: { totalHours, validatedHours } }) {
  const hours = value => ({ hours: formatHours(value, locale) });
  return (
    <>
      <span className="block text-lg font-extrabold leading-tight tabular-nums text-slate-950">{t('attendance.hoursValue', hours(totalHours))}</span>
      {totalHours > 0 && (
        <span className="block text-xs tabular-nums text-slate-600">
          {validatedHours === totalHours ? t('attendance.allValidated') : t('attendance.validatedHours', hours(validatedHours))}
        </span>
      )}
    </>
  );
}

function Legend({ t }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 py-3 text-xs text-slate-600 md:border-t md:border-slate-200 md:px-4">
      {Object.keys(STATE_ICONS).map(state => <span key={state} className="inline-flex items-center gap-1.5"><StateIcon state={state} />{t(`attendance.state.${state}`)}</span>)}
    </div>
  );
}

// Tableau à partir de la tablette ; sur mobile, une carte par compagnon sur une colonne. Sans `onToggle` : pas de sélection.
export default function TeamWeekTable({ t, locale, today, rows, columns, teamNames, selected, onToggle, onToggleAll, onOpen }) {
  const checkedCount = rows.filter(row => selected.has(row.worker.key)).length;
  const checkbox = worker => onToggle && (
    <input type="checkbox" checked={selected.has(worker.key)} onChange={() => onToggle(worker.key)} aria-label={t('attendance.selectWorker', { name: worker.name })} className={CHECKBOX} />
  );
  const dayOf = (row, date) => row.summary.days.find(day => day.date === date);
  const team = worker => teamNames.get(worker.teamId) && <span className="block text-xs font-normal text-slate-600">{teamNames.get(worker.teamId)}</span>;

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="text-xs text-slate-700">
              <th className="w-11 py-2 pl-4 pr-1">
                {onToggle && <input
                  type="checkbox"
                  ref={node => { if (node) node.indeterminate = checkedCount > 0 && checkedCount < rows.length; }}
                  checked={checkedCount === rows.length}
                  onChange={onToggleAll}
                  aria-label={t('attendance.selectAll')}
                  className={CHECKBOX}
                />}
              </th>
              <th scope="col" className="px-2 py-2 font-bold">{t('common.worker')}</th>
              {columns.map(date => {
                const label = formatShortDay(date, locale);
                const isToday = date === today;
                return (
                  <th key={date} scope="col" aria-current={isToday ? 'date' : undefined} className={`px-1 py-2 text-center font-bold ${isToday ? 'border-x border-blue-100 bg-blue-50 text-blue-800 shadow-[inset_0_2px_0_var(--color-blue-500)]' : ''}`}>
                    {label.weekday}<span className={`block whitespace-nowrap font-normal ${isToday ? 'text-blue-800' : 'text-slate-600'}`}>{label.day}</span>
                  </th>
                );
              })}
              <th scope="col" className="py-2 pl-2 pr-4 text-center font-bold">{t('attendance.totalWeek')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.worker.key} data-worker={row.worker.key} className={`h-14 border-t border-slate-100 ${selected.has(row.worker.key) ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}>
                <td className="py-2 pl-4 pr-1">{checkbox(row.worker)}</td>
                <th scope="row" className="break-words px-2 py-2 font-semibold text-slate-950">{row.worker.name}{team(row.worker)}</th>
                {columns.map(date => (
                  <td key={date} className={`px-1 py-2 text-center ${date === today ? 'border-x border-blue-100 bg-blue-50/70' : ''}`}>
                    <DayCell t={t} locale={locale} today={today} worker={row.worker} day={dayOf(row, date)} onOpen={onOpen} />
                  </td>
                ))}
                <td className="py-2 pl-2 pr-4 text-center"><WeekTotal t={t} locale={locale} summary={row.summary} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2.5 md:hidden">
        {rows.map(row => (
          <li key={row.worker.key} data-worker-card={row.worker.key} className={`space-y-2 rounded-2xl border p-3.5 ${selected.has(row.worker.key) ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white'}`}>
            <div className="flex items-center justify-between gap-3">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-[15px] font-bold leading-tight text-slate-950">
                {checkbox(row.worker)}
                <span className="min-w-0 break-words">{row.worker.name}{team(row.worker)}</span>
              </label>
              <div className="shrink-0 text-right"><WeekTotal t={t} locale={locale} summary={row.summary} /></div>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {columns.map(date => {
                const label = formatShortDay(date, locale);
                const isToday = date === today;
                return (
                  <div key={date} className={`min-w-0 rounded-lg border pt-1 text-center ${isToday ? 'border-blue-200 bg-blue-50' : 'border-transparent'}`}>
                    <span className={`block truncate text-xs ${isToday ? 'font-bold text-blue-800' : 'text-slate-600'}`}>{label.weekday} {Number(date.slice(8))}</span>
                    <DayCell t={t} locale={locale} today={today} worker={row.worker} day={dayOf(row, date)} onOpen={onOpen} stacked />
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <Legend t={t} />
    </>
  );
}
