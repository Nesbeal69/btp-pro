import { Eye, EyeOff, Key, SlidersHorizontal } from 'lucide-react';
import { isoWeekOf } from '../../utils/isoWeek';
import { FOCUS, SECONDARY_BUTTON } from '../ui/focus';

// Bonjour et date seulement : le chantier est dans le fil d'Ariane, sa fiche dans Entreprise / Projet.
// `reordering` : les réglages laissent la place au mode en cours.
// `projectCode` : fourni seulement aux gestionnaires du chantier ; masqué par défaut.
export default function DashboardHeader({
  t, locale, today, firstName, projectCode = '', codeVisible, onToggleCode, onCustomize, reordering = false,
}) {
  const date = new Date(`${today}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <header className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-extrabold leading-tight text-slate-950">{t('dashboard.hello', { name: firstName })}</h1>
        <p className="text-sm text-slate-600">
          {t('dashboard.headerDate', { date: date.charAt(0).toLocaleUpperCase(locale) + date.slice(1), week: isoWeekOf(today).week })}
        </p>
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        {projectCode && (
          <div className="app-key relative flex min-h-11 min-w-0 items-center gap-2 pl-2.5 text-[13px] font-semibold has-focus-visible:border-blue-600 has-focus-visible:bg-(--app-tint) md:min-h-9">
            <Key className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span className={`text-slate-700 ${codeVisible ? 'max-sm:sr-only' : ''}`}>{t('dashboard.projectCode')}</span>
            {codeVisible && <strong className="break-all font-mono text-slate-950">{projectCode}</strong>}
            <button
              type="button"
              onClick={onToggleCode}
              title={t(codeVisible ? 'dashboard.hideCode' : 'dashboard.showCode')}
              aria-label={t(codeVisible ? 'dashboard.hideCode' : 'dashboard.showCode')}
              aria-expanded={codeVisible}
              className={`ml-auto flex h-10 w-10 items-center justify-center rounded-md text-slate-600 transition-colors hover:text-slate-950 md:h-8 md:w-8 ${codeVisible ? '' : 'after:absolute after:inset-0'} ${FOCUS}`}
            >
              {codeVisible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        )}
        {!reordering && (
          <button type="button" id="dashboard-customize-button" onClick={onCustomize} aria-haspopup="dialog" className={SECONDARY_BUTTON}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> {t('dashboard.customize.button')}
          </button>
        )}
      </div>
    </header>
  );
}
