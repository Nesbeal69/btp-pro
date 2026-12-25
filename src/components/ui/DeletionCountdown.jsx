import { Clock } from 'lucide-react';
import { daysLeft, deletionDay, isDeletionSoon } from '../../utils/archiveExpiry';

// Jours restants avant la suppression définitive d'une archive ; en rouge les 10 derniers jours. La date exacte est dans l'infobulle.
export default function DeletionCountdown({ t, locale, date, now }) {
  const days = daysLeft(date, now);
  const soon = isDeletionSoon(days);
  const exact = t('common.deletedOn', { date: deletionDay(date, locale) });
  return (
    <span
      title={exact}
      data-deletion={soon ? 'soon' : 'later'}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${soon ? 'border-red-300 bg-red-50 text-red-800' : 'border-slate-300 bg-slate-50 text-slate-700'}`}
    >
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      <span aria-hidden="true">{days > 0 ? t('common.daysLeft', { count: days }) : t('common.deletionTonight')}</span>
      <span className="sr-only">{exact}</span>
    </span>
  );
}
