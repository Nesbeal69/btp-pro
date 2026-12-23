import { ChevronDown, PackageCheck } from 'lucide-react';
import { ORDERED, isRequestReceived, requestStatus } from '../../utils/materialRequests';
import { UrgencyBadge } from '../reclamations/ReclamationParts';
import { PRIMARY, SECONDARY, STATUS_STYLES } from './requestStyle';

export const Urgency = ({ t, urgency }) => (urgency === 'Critique' || urgency === 'Urgent'
  ? <UrgencyBadge t={t} item={{ urgency }} />
  : <span className="text-xs text-slate-600">{t('requests.normal')}</span>);

// Statut modifiable (admin) ou en lecture, puis réception. `actions` porte les droits réels.
export function StatusCell({ t, locale, request, actions }) {
  const status = requestStatus(request);
  const { labelKey, badge } = STATUS_STYLES[status] || { badge: 'border-slate-300 bg-slate-50 text-slate-700' };
  return (
    <div className="min-w-0">
      {actions.canManage ? (
        <span className="relative z-10 inline-flex w-full max-w-full @4xl:w-auto">
          <select
            value={status}
            onChange={event => actions.onStatus(request.firestoreId, event.target.value)}
            aria-label={t('requests.statusReception')}
            className={`min-h-11 w-full cursor-pointer appearance-none truncate rounded-lg border py-1 pl-2.5 pr-7 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 @4xl:min-h-8 @4xl:text-xs ${badge}`}
          >
            {!STATUS_STYLES[status] && <option value={status}>{status}</option>}
            {Object.entries(STATUS_STYLES).map(([value, style]) => <option key={value} value={value}>{t(style.labelKey)}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" aria-hidden="true" />
        </span>
      ) : <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-semibold ${badge}`}>{labelKey ? t(labelKey) : status}</span>}
      {isRequestReceived(request) && (
        <p className="mt-1 flex items-center gap-1 text-xs tabular-nums text-emerald-800">
          <PackageCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t('requests.receivedLabel')} {request.receivedDate ? `${t('requests.onDate')} ${new Date(`${request.receivedDate}T12:00:00`).toLocaleDateString(locale)}` : t('requests.atDepot')}
        </p>
      )}
    </div>
  );
}

// « Marquer reçu » : seulement pour une demande validée et pas encore reçue, comme dans l'enregistrement.
export function ReceiveButton({ t, request, actions, primary = false, className = '' }) {
  if (!actions.canManage || request.status !== ORDERED || isRequestReceived(request)) return null;
  return (
    <button type="button" disabled={Boolean(actions.receivingId)} onClick={() => actions.onReceive(request)} className={`${primary ? PRIMARY : SECONDARY} ${className}`}>
      {actions.receivingId === request.firestoreId ? t('common.saving') : t('requests.markReceived')}
    </button>
  );
}
