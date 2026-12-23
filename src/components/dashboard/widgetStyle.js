import { AlertTriangle, Bell, CalendarRange, ClipboardList, Clock, HardHat, ListChecks } from 'lucide-react';

// Couleur de chaque module sur l'accueil : ambre / orange = matériel, vert = effectifs et pointage,
// bleu ou ardoise = le reste. Elle ne porte jamais seule une information : le nom est toujours écrit.
// - surface : fond pastel d'un indicateur ; panel : voile en haut d'une grande carte, qui reste blanche ;
// - icon : icône, toujours sur blanc ou pastel ; mark, soft : liseré et petites formes.
// Contrastes vérifiés dans widgetStyle.test.js : textes en slate-600 ou plus foncé sur ces fonds.
const BLUE = {
  mark: 'bg-blue-700', soft: 'bg-blue-200', tile: 'bg-blue-50', icon: 'text-blue-700',
  surface: 'border-blue-200 bg-linear-to-br from-blue-100 to-indigo-50',
  panel: 'border-blue-100 bg-linear-to-b from-blue-50 to-white to-30%',
};
const SLATE = {
  mark: 'bg-slate-500', soft: 'bg-slate-300', tile: 'bg-slate-100', icon: 'text-slate-600',
  surface: 'border-slate-300 bg-linear-to-br from-slate-200 to-slate-50',
  panel: 'border-slate-200 bg-linear-to-b from-slate-50 to-white to-30%',
};
const ORANGE = {
  mark: 'bg-orange-500', soft: 'bg-orange-200', tile: 'bg-orange-50', icon: 'text-orange-700',
  surface: 'border-orange-200 bg-linear-to-br from-orange-100 to-amber-50',
  panel: 'border-orange-100 bg-linear-to-b from-orange-50 to-white to-30%',
};
const GREEN = {
  mark: 'bg-emerald-600', soft: 'bg-emerald-200', tile: 'bg-emerald-50', icon: 'text-emerald-700',
  surface: 'border-emerald-200 bg-linear-to-br from-emerald-100 to-green-50',
  panel: 'border-emerald-100 bg-linear-to-b from-emerald-50 to-white to-30%',
};

// Icône métier et couleur de chaque widget.
export const WIDGET_STYLES = Object.freeze({
  reclamationsOpen: { Icon: AlertTriangle, ...BLUE },
  requestsPending: { Icon: ClipboardList, ...ORANGE },
  hoursWeek: { Icon: Clock, ...GREEN },
  fieldTeam: { Icon: HardHat, ...GREEN },
  today: { Icon: ListChecks, ...BLUE },
  activity: { Icon: Bell, ...SLATE },
  planning: { Icon: CalendarRange, ...BLUE },
});

// Grande carte de l'accueil.
export const panelClass = id => `min-w-0 rounded-2xl border p-4 md:rounded-3xl md:p-6 ${WIDGET_STYLES[id].panel}`;
