import { useState } from 'react';
import {
  AlertTriangle, ChevronDown, ArrowUpRight, CheckCircle2, ClipboardList, Clock, Shield, UserCheck, Users, Wrench,
} from 'lucide-react';
import { hasTodayContent } from '../utils/dashboardToday';
import WidgetMark from './dashboard/WidgetMark';
import { panelClass } from './dashboard/widgetStyle';

// Accueil : « À traiter aujourd'hui » (ou « Mes actions » pour un compagnon).
// `view` vient de buildTodayDashboard (src/utils/dashboardToday.js) : rien n'est lu ici.
// `onNavigate(target)` ouvre l'onglet concerné avec le bon filtre.

const ACTION_ICONS = Object.freeze({
  reclamations: AlertTriangle,
  requests: ClipboardList,
  pointage: Clock,
  accounts: UserCheck,
  tools: Wrench,
  security: Shield,
  workers: Users,
});

const SEVERITY_STYLES = Object.freeze({
  high: 'bg-blue-700 text-white ring-blue-700',
  mid: 'bg-blue-100 text-blue-900 ring-blue-200',
  low: 'bg-slate-100 text-slate-700 ring-slate-200',
});

// Ordinateur : seules les premières priorités sont visibles, le reste derrière « Voir tout (N) ».
// Mobile : liste complète (inchangée).
const DESKTOP_VISIBLE_ACTIONS = 6;

const SHORTCUT_LABELS = Object.freeze({
  planning: 'nav.planning',
  reclamations: 'nav.complaints',
  pointage: 'nav.attendance',
  requests: 'nav.material',
});

export default function DashboardToday({ t, view, onNavigate, hints = {} }) {
  const [expanded, setExpanded] = useState(false);
  if (!hasTodayContent(view)) return null;
  const terrain = view.profile === 'terrain';
  const hiddenCount = view.calm ? 0 : Math.max(0, view.actions.length - DESKTOP_VISIBLE_ACTIONS);

  return (
    <section aria-labelledby="dashboard-today-title" className={panelClass('today')}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="dashboard-today-title" className="flex items-center gap-2 text-base font-black text-slate-950 md:text-lg">
          <WidgetMark id="today" />
          {t(terrain ? 'dashboard.today.myTitle' : 'dashboard.today.title')}
        </h2>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(value => !value)}
            aria-expanded={expanded}
            aria-controls="dashboard-today-list"
            className="hidden items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-blue-700 transition hover:bg-blue-50 md:inline-flex"
          >
            {expanded ? t('dashboard.today.showLess') : t('dashboard.today.showAll', { count: view.actions.length })}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>

      {view.calm ? (
        <div className="mt-3 rounded-2xl bg-slate-50 px-4 py-5 text-center">
          <CheckCircle2 className="mx-auto h-7 w-7 text-blue-700" aria-hidden="true" />
          <p className="mt-2 text-sm font-black text-slate-950">{t('dashboard.today.calmTitle')}</p>
          <p className="mt-0.5 text-xs text-slate-600">{t('dashboard.today.calmText')}</p>
          {view.shortcuts.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {view.shortcuts.map(shortcut => (
                <button
                  key={shortcut.id}
                  type="button"
                  onClick={() => onNavigate(shortcut.target)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-blue-700 ring-1 ring-inset ring-slate-200 transition hover:bg-blue-50"
                >
                  {t(SHORTCUT_LABELS[shortcut.id])} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <ul id="dashboard-today-list" className="mt-2 divide-y divide-slate-100 md:mt-1">
          {view.actions.map((action, index) => {
            const Icon = ACTION_ICONS[action.module] || ArrowUpRight;
            const hint = hints[action.id];
            return (
              <li
                key={action.id}
                className={`flex items-center gap-3 py-2.5 md:py-2 ${!expanded && index >= DESKTOP_VISIBLE_ACTIONS ? 'md:hidden' : ''}`}
              >
                <span className={`flex h-9 min-w-9 shrink-0 md:h-8 md:min-w-8 md:rounded-lg md:text-xs items-center justify-center rounded-xl px-2 text-sm font-black tabular-nums ring-1 ring-inset ${SEVERITY_STYLES[action.severity]}`}>
                  {action.count}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{t(`dashboard.today.actions.${action.id}`, { count: action.count })}</span>
                  </span>
                  {hint && <span className="block truncate text-[11px] text-slate-500">{hint}</span>}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate(action.target)}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-800 md:min-h-8 md:rounded-lg md:bg-transparent md:px-2.5 md:py-1 md:text-blue-700 md:hover:bg-blue-50"
                >
                  {t(`dashboard.today.verbs.${action.verb}`)}
                  <ArrowUpRight className="hidden h-3.5 w-3.5 md:block" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
