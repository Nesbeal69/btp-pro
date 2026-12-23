import { Hourglass, PackageCheck, TriangleAlert } from 'lucide-react';
import { ORDERED, PENDING, REJECTED } from '../../utils/materialRequests';

// Teintes ambre et orange du module Matériel. Contrastes testés.
export const KPI_STYLES = Object.freeze({
  pending: { Icon: Hourglass, filter: PENDING, labelKey: 'requests.pending', icon: 'text-amber-700', surface: 'border-amber-200 bg-linear-to-br from-amber-100 to-amber-50' },
  urgent: { Icon: TriangleAlert, filter: 'urgent', labelKey: 'requests.kpiUrgent', icon: 'text-orange-700', surface: 'border-orange-200 bg-linear-to-br from-orange-100 to-orange-50' },
  toReceive: { Icon: PackageCheck, filter: 'toReceive', labelKey: 'requests.toReceive', icon: 'text-amber-700', surface: 'border-yellow-200 bg-linear-to-br from-yellow-100 to-orange-50' },
});

export const STATUS_STYLES = Object.freeze({
  [PENDING]: { labelKey: 'requests.pending', badge: 'border-amber-300 bg-amber-50 text-amber-900' },
  [ORDERED]: { labelKey: 'requests.validated', badge: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
  [REJECTED]: { labelKey: 'requests.rejected', badge: 'border-slate-300 bg-slate-50 text-slate-700' },
});

export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
const BUTTON = `inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-bold transition disabled:opacity-60 md:min-h-9 md:text-xs ${FOCUS}`;
export const PRIMARY = `${BUTTON} bg-amber-700 text-white hover:bg-amber-800`;
// Action principale de la page (« Nouvelle demande »).
export const CTA = `app-cta inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap px-4 text-sm font-bold transition ${FOCUS}`;
export const SECONDARY = `${BUTTON} border border-slate-300 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50`;
export const DANGER = `${BUTTON} border border-red-200 bg-white text-red-700 hover:bg-red-50`;
