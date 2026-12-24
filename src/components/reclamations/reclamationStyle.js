import { AlertTriangle, CalendarClock, Check, Clock, Minus, Wrench } from 'lucide-react';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';

// Couleurs réservées aux statuts. Contrastes testés.
export const KPI_STYLES = Object.freeze({
  critical: { Icon: AlertTriangle, icon: 'text-red-700' },
  open: { Icon: Wrench, icon: 'text-slate-500' },
  rdvToday: { Icon: CalendarClock, icon: 'text-slate-500' },
});

export const URGENCY_STYLES = Object.freeze({
  Critique: { labelKey: 'complaints.urgencyCritical', Icon: AlertTriangle, badge: 'border-red-300 bg-red-50 text-red-800', edge: 'border-l-red-500' },
  Urgent: { labelKey: 'complaints.urgencyUrgent', Icon: Clock, badge: 'border-amber-300 bg-amber-50 text-amber-900', edge: 'border-l-amber-500' },
  Normal: { labelKey: 'complaints.urgencyNormal', Icon: Minus, badge: 'border-slate-300 bg-slate-50 text-slate-700', edge: 'border-l-slate-300' },
  Fait: { labelKey: 'complaints.statusDone', Icon: Check, badge: 'border-emerald-300 bg-emerald-50 text-emerald-900', edge: 'border-l-emerald-500' },
});

export const PRIMARY = PRIMARY_BUTTON;
// Action principale de la page (« Nouvelle réclamation »).
export const CTA = PRIMARY_BUTTON;
export const SECONDARY = SECONDARY_BUTTON;
