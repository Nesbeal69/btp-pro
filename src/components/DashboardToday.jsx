import { useState } from 'react';
import { ArrowUpRight, CheckCircle2, ChevronDown } from 'lucide-react';
import { hasTodayContent } from '../utils/dashboardToday';
import DataPending from './ui/DataPending';
import { SECONDARY_BUTTON } from './ui/focus';
import WidgetMark from './dashboard/WidgetMark';
import { FOCUS } from './ui/focus';
import { PANEL_LINK, PANEL_TITLE } from './dashboard/widgetStyle';

// Accueil : « À traiter aujourd'hui » (ou « Mes actions » pour un compagnon).
// `view` vient de buildTodayDashboard (src/utils/dashboardToday.js) : rien n'est lu ici.
// `onNavigate(target)` ouvre l'onglet concerné avec le bon filtre.

// Orange = urgent, ambre = à suivre, ardoise = le reste.
const SEVERITY_STYLES = Object.freeze({
  high: 'bg-orange-100 text-orange-800 ring-orange-300',
  mid: 'bg-amber-100 text-amber-900 ring-amber-300',
  low: 'bg-white text-slate-800 ring-slate-300',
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

export default function DashboardToday({ t, view, status = 'ready', onNavigate, hints = {} }) {
  const [expanded, setExpanded] = useState(false);
  if (!hasTodayContent(view)) return null;
  const terrain = view.profile === 'terrain';
  const hiddenCount = view.calm ? 0 : Math.max(0, view.actions.length - DESKTOP_VISIBLE_ACTIONS);

  return (
    <section aria-labelledby="dashboard-today-title" className={PANEL_LINK}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="dashboard-today-title" className={PANEL_TITLE}>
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

      {view.calm && status !== 'ready' ? <DataPending t={t} status={status} /> : view.calm ? (
        <div className="app-well mt-3 px-4 py-5 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-black text-slate-950">{t('dashboard.today.calmTitle')}</p>
          <p className="mt-0.5 text-xs text-slate-600">{t('dashboard.today.calmText')}</p>
          {view.shortcuts.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {view.shortcuts.map(shortcut => (
                <button
                  key={shortcut.id}
                  type="button"
                  onClick={() => onNavigate(shortcut.target)}
                  className={SECONDARY_BUTTON}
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
            const hint = hints[action.id];
            return (
              <li
                key={action.id}
                className={`${!expanded && index >= DESKTOP_VISIBLE_ACTIONS ? 'md:hidden' : ''}`}
              >
                {/* Toute la ligne est le bouton : une seule cible, au doigt comme au clavier. */}
                <button type="button" data-row-open onClick={() => onNavigate(action.target)} className={`flex w-full items-center gap-3 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-blue-50 ${FOCUS}`}>
                <span className={`flex h-7 min-w-8 shrink-0 items-center justify-center rounded-md px-1.5 text-[13px] font-bold tabular-nums ring-1 ring-inset ${SEVERITY_STYLES[action.severity]}`}>
                  {action.count}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[13px] font-bold text-slate-950">
                    <span className="line-clamp-2 md:line-clamp-1">{t(`dashboard.today.actions.${action.id}`, { count: action.count })}</span>
                  </span>
                  {hint && <span className="block truncate text-xs text-slate-600">{hint}</span>}
                </span>
                <span className={`${SECONDARY_BUTTON} shrink-0 md:min-h-8!`}>{t(`dashboard.today.verbs.${action.verb}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
