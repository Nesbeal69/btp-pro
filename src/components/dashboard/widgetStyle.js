import { AlertTriangle, Bell, CalendarRange, ClipboardList, Clock, HardHat, ListChecks } from 'lucide-react';

// Icône métier de chaque widget. Les modules n'ont pas de couleur : sur l'accueil, la couleur ne signale qu'un statut
// (orange ou ambre = à traiter, rouge = en retard, vert = validé) et le bleu ce qui est actif ou cliquable.
export const WIDGET_ICONS = Object.freeze({
  reclamationsOpen: AlertTriangle,
  requestsPending: ClipboardList,
  hoursWeek: Clock,
  fieldTeam: HardHat,
  today: ListChecks,
  activity: Bell,
  planning: CalendarRange,
});

// Panneau de l'accueil, et son titre.
export const PANEL = 'app-panel min-w-0 p-3.5 md:p-4';
// Panneau qui ouvre un onglet : toute la carte est cliquable (voir PanelTitle).
export const PANEL_LINK = `${PANEL} app-panel-action`;
export const KPI_VALUE = 'shrink-0 text-[2.5rem] font-black leading-none tabular-nums text-slate-950';
export const PANEL_TITLE = 'flex items-center gap-2 text-[15px] font-extrabold leading-tight text-slate-950';
