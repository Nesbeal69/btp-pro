import { Hourglass, PackageCheck, TriangleAlert } from 'lucide-react';
import { FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import { ORDERED, PENDING, REJECTED } from '../../utils/materialRequests';

// Couleurs réservées aux statuts : ambre = en attente, orange = urgent, vert = validé. Contrastes testés.
export const KPI_STYLES = Object.freeze({
  pending: { Icon: Hourglass, filter: PENDING, labelKey: 'requests.pending', icon: 'text-amber-700' },
  urgent: { Icon: TriangleAlert, filter: 'urgent', labelKey: 'requests.kpiUrgent', icon: 'text-orange-700' },
  toReceive: { Icon: PackageCheck, filter: 'toReceive', labelKey: 'requests.toReceive', icon: 'text-slate-500' },
});

export const STATUS_STYLES = Object.freeze({
  [PENDING]: { labelKey: 'requests.pending', badge: 'border-amber-300 bg-amber-50 text-amber-900' },
  [ORDERED]: { labelKey: 'requests.validated', badge: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
  [REJECTED]: { labelKey: 'requests.rejected', badge: 'border-slate-300 bg-slate-50 text-slate-700' },
});

export { FOCUS };
export const PRIMARY = PRIMARY_BUTTON;
// Action principale de la page (« Nouvelle demande »).
export const CTA = PRIMARY_BUTTON;
export const SECONDARY = SECONDARY_BUTTON;
export const DANGER = `${SECONDARY_BUTTON} text-red-700!`;
