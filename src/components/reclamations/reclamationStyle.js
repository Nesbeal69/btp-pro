import { AlertTriangle, CalendarClock, Check, Clock, Minus, Wrench } from 'lucide-react';

// Indicateurs : fond pastel et icône sur disque blanc, comme sur l'accueil. Contrastes testés.
export const KPI_STYLES = Object.freeze({
  critical: { Icon: AlertTriangle, icon: 'text-red-700', surface: 'border-red-200 bg-linear-to-br from-red-100 to-rose-50' },
  open: { Icon: Wrench, icon: 'text-blue-700', surface: 'border-blue-200 bg-linear-to-br from-blue-100 to-indigo-50' },
  rdvToday: { Icon: CalendarClock, icon: 'text-violet-700', surface: 'border-violet-200 bg-linear-to-br from-violet-100 to-violet-50' },
});

export const URGENCY_STYLES = Object.freeze({
  Critique: { labelKey: 'complaints.urgencyCritical', Icon: AlertTriangle, badge: 'border-red-300 bg-red-50 text-red-800', edge: 'border-l-red-500' },
  Urgent: { labelKey: 'complaints.urgencyUrgent', Icon: Clock, badge: 'border-amber-300 bg-amber-50 text-amber-900', edge: 'border-l-amber-500' },
  Normal: { labelKey: 'complaints.urgencyNormal', Icon: Minus, badge: 'border-slate-300 bg-slate-50 text-slate-700', edge: 'border-l-blue-400' },
  Fait: { labelKey: 'complaints.statusDone', Icon: Check, badge: 'border-emerald-300 bg-emerald-50 text-emerald-900', edge: 'border-l-emerald-500' },
});

const BUTTON = 'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 md:min-h-9 md:text-xs';
export const PRIMARY = `${BUTTON} bg-blue-700 text-white hover:bg-blue-800`;
// Action principale de la page (« Nouvelle réclamation »).
export const CTA = 'app-cta inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
export const SECONDARY = `${BUTTON} border border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50`;
