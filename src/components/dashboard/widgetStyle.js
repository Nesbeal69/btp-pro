import { AlertTriangle, Bell, CalendarRange, ClipboardList, Clock, HardHat, ListChecks } from 'lucide-react';

// Couleur de chaque module sur l'accueil : pêche = matériel, lilas = heures pointées, vert = équipe terrain,
// bleu ou ardoise = le reste (palette .app-theme de src/index.css). Elle ne porte jamais seule une information : le nom est toujours écrit.
// - surface : fond pastel d'un indicateur ; panel : grande carte, blanche (relief dans src/index.css) ;
// - icon : icône, toujours sur blanc ou pastel ; mark, soft : liseré et petites formes.
// Contrastes vérifiés dans widgetStyle.test.js : textes en slate-600 ou plus foncé sur ces fonds.
const PANEL = 'border-slate-200 bg-white';
const BLUE = {
  mark: 'bg-blue-700', soft: 'bg-blue-200', tile: 'bg-blue-50', icon: 'text-blue-700',
  surface: 'border-blue-200 bg-linear-to-br from-blue-100 to-blue-50',
  panel: PANEL,
};
const SLATE = {
  mark: 'bg-slate-500', soft: 'bg-slate-300', tile: 'bg-slate-100', icon: 'text-slate-600',
  surface: 'border-slate-300 bg-linear-to-br from-slate-200 to-slate-50',
  panel: PANEL,
};
const ORANGE = {
  mark: 'bg-orange-500', soft: 'bg-orange-200', tile: 'bg-orange-50', icon: 'text-orange-700',
  surface: 'border-orange-200 bg-linear-to-br from-orange-100 to-orange-50',
  panel: PANEL,
};
const GREEN = {
  mark: 'bg-emerald-600', soft: 'bg-emerald-200', tile: 'bg-emerald-50', icon: 'text-emerald-700',
  surface: 'border-emerald-200 bg-linear-to-br from-emerald-100 to-green-50',
  panel: PANEL,
};
const LILAC = {
  mark: 'bg-indigo-500', soft: 'bg-indigo-200', tile: 'bg-indigo-50', icon: 'text-indigo-700',
  surface: 'border-indigo-200 bg-linear-to-br from-indigo-100 to-indigo-50',
  panel: PANEL,
};

// Icône métier et couleur de chaque widget.
export const WIDGET_STYLES = Object.freeze({
  reclamationsOpen: { Icon: AlertTriangle, ...BLUE },
  requestsPending: { Icon: ClipboardList, ...ORANGE },
  hoursWeek: { Icon: Clock, ...LILAC },
  fieldTeam: { Icon: HardHat, ...GREEN },
  today: { Icon: ListChecks, ...BLUE },
  activity: { Icon: Bell, ...SLATE },
  planning: { Icon: CalendarRange, ...BLUE },
});

// Grande carte de l'accueil.
export const panelClass = id => `min-w-0 rounded-2xl border p-4 md:rounded-3xl md:p-6 ${WIDGET_STYLES[id].panel}`;
