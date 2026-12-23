import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { appointmentOf, unitKey, urgencyOf } from '../../utils/reclamations';
import { Place, RdvBox, Title, UrgencyBadge } from './ReclamationParts';
import { PRIMARY, SECONDARY, URGENCY_STYLES } from './reclamationStyle';

const WEEKDAYS = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 1)); // du lundi au dimanche
const PANEL = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 md:p-5';
const ICON_BUTTON = 'flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 md:h-9 md:w-9';

// `agenda` : { month, counts, appointments (triés), overdue (triés), selectedDate, dateLabel, onSelect, onMonth, onGoTo }.
export default function ReclamationAgenda({ t, locale, today, agenda, actions }) {
  const { month, counts, appointments, overdue, selectedDate, dateLabel, onSelect, onMonth, onGoTo } = agenda;
  const dayAppointments = appointments.filter(item => item.rdvDate === selectedDate);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-5">
      <section className={PANEL}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-950">{t('complaints.appointments')}</h3>
            <p className="text-xs tabular-nums text-slate-600">{t('complaints.activeAppointments', { count: appointments.length })}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onMonth(-1)} aria-label={t('complaints.previousMonth')} className={ICON_BUTTON}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <span className="min-w-28 text-center text-xs font-bold capitalize text-slate-800" aria-live="polite">{month.label}</span>
            <button type="button" onClick={() => onMonth(1)} aria-label={t('complaints.nextMonth')} className={ICON_BUTTON}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
        <div aria-hidden="true" className="mb-1.5 grid grid-cols-7 gap-1 sm:gap-1.5">
          {WEEKDAYS.map(date => <span key={date.getDay()} className="text-center text-[11px] font-bold text-slate-600">{date.toLocaleDateString(locale, { weekday: 'short' })}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {month.cells.map((cell, index) => {
            if (!cell) return <div key={`empty-${index}`} />;
            const count = counts[cell.dateString] || 0;
            const selected = selectedDate === cell.dateString;
            const late = cell.dateString < today;
            return (
              <button
                key={cell.dateString}
                type="button"
                onClick={() => onSelect(cell.dateString)}
                aria-pressed={selected}
                aria-label={`${new Date(`${cell.dateString}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' })} : ${count ? t('complaints.appointmentCount', { count }) : t('complaints.noAppointments')}`}
                className={`flex min-h-12 flex-col items-center justify-center rounded-xl border tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 md:min-h-14 ${selected
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : today === cell.dateString ? 'border-blue-300 bg-blue-50 text-blue-900' : 'border-slate-100 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                <span className="text-xs font-bold">{cell.day}</span>
                {count > 0 && (
                  <span className={`flex items-center gap-1 text-[11px] font-black leading-tight ${selected ? 'text-white' : late ? 'text-red-700' : 'text-blue-700'}`}>
                    <i className="h-1.5 w-1.5 rounded-full bg-current" />{count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-blue-700" />{t('complaints.upcoming')}</span>
          <span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-red-700" />{t('complaints.overdue')}</span>
        </div>
      </section>

      <section className={`${PANEL} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-950">{dateLabel}</h3>
            <p className="text-xs tabular-nums text-slate-600">{t('complaints.appointmentsToday', { count: dayAppointments.length })}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onGoTo(today)} className={SECONDARY}>{t('common.today')}</button>
            {overdue.length > 0 && (
              <button type="button" onClick={() => onGoTo(overdue[overdue.length - 1].rdvDate)} className={`${SECONDARY} text-red-800`}>{t('complaints.viewDelays', { count: overdue.length })}</button>
            )}
          </div>
        </div>
        {dayAppointments.length > 0 ? dayAppointments.map(item => (
          <article key={item.firestoreId} className={`space-y-3 rounded-r-2xl border border-l-4 border-slate-200 p-4 ${URGENCY_STYLES[urgencyOf(item)].edge}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm"><Place item={item} /></h4>
                <p className="mt-1 text-xs text-slate-600">{[item.floor && t('complaints.floor', { name: item.floor }), item.clientName].filter(Boolean).join(' · ')}</p>
              </div>
              <UrgencyBadge t={t} item={item} />
            </div>
            <RdvBox t={t} locale={locale} rdv={appointmentOf(item, today)} />
            <p className="break-words text-sm font-semibold text-slate-950"><Title t={t} item={item} /></p>
            <div className="flex flex-wrap gap-2">
              {actions.canUpdate(item) && <button type="button" onClick={() => actions.onUpdate(item)} className={PRIMARY}>{t('complaints.update')}</button>}
              {actions.canEdit(item) && <button type="button" onClick={() => actions.onEdit(item)} className={SECONDARY}>{t('complaints.editAppointment')}</button>}
              <button type="button" onClick={() => actions.onOpen(unitKey(item), item.firestoreId)} className={SECONDARY}>{t('complaints.details')}</button>
            </div>
          </article>
        )) : (
          <div className="rounded-2xl bg-slate-50 px-4 py-10 text-center">
            <Calendar className="mx-auto mb-2 h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-700">{t('complaints.noAppointmentsToday')}</p>
            <p className="mt-1 text-xs text-slate-600">{t('complaints.pickDay')}</p>
          </div>
        )}
      </section>
    </div>
  );
}
