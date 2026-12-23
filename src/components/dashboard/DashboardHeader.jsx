import { ArrowUpDown, CalendarRange, Eye, EyeOff, Key, MapPin, Pencil, SlidersHorizontal } from 'lucide-react';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const ACTION = `app-key-dark inline-flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm font-bold transition sm:px-4 ${FOCUS}`;

function ProjectDetails({ t, project, locale, onEdit }) {
  const formatDate = value => (value ? new Date(`${value}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const place = [project?.address, project?.city].filter(Boolean).join(', ');
  const start = formatDate(project?.plannedStartDate);
  const end = formatDate(project?.plannedEndDate);
  const dates = start && end ? `${start} → ${end}` : start || (end ? `→ ${end}` : '');
  if (!place && !dates && !project?.projectType && !onEdit) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-(--app-rail-muted)">
      {place && <span className="min-w-0 break-words">{place}</span>}
      {project?.projectType && <span>{t(`projectForm.types.${project.projectType}`)}</span>}
      {dates && (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <CalendarRange className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {dates}
        </span>
      )}
      {onEdit && (
        <button type="button" onClick={onEdit} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg font-bold text-blue-300 underline-offset-2 hover:underline md:min-h-8 ${FOCUS}`}>
          <Pencil className="h-3 w-3" aria-hidden="true" /> {t('projectForm.infoButton')}
        </button>
      )}
    </div>
  );
}

// `onReorder` : absent s'il n'y a rien à réorganiser ; `reordering` : les réglages laissent la place au mode en cours.
// `projectCode` : fourni seulement aux gestionnaires du chantier ; masqué par défaut.
export default function DashboardHeader({
  t, locale, firstName, roleLabel, project, projectName, projectCode = '', codeVisible, onToggleCode, onEditProject, onCustomize, onReorder,
  reordering = false, archived = false,
}) {
  return (
    <header className="app-rail -mx-3 -mt-3 min-w-0 overflow-hidden sm:-mx-4 sm:-mt-4 md:mx-0 md:mt-0 md:rounded-2xl md:shadow-[0_12px_28px_-10px_rgb(11_17_32/0.55)]">
      <div className="flex min-w-0 flex-col gap-4 px-4 pb-4 pt-3 md:px-6 md:py-5 xl:flex-row xl:items-center xl:justify-between xl:gap-6">
      <div className="min-w-0 space-y-1.5">
        <h1 className="break-words text-3xl font-black leading-tight tracking-tight text-white md:text-4xl">{t('dashboard.hello', { name: firstName })}</h1>
        <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-(--app-rail-ink) md:text-base">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-white">
            <MapPin className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
            <span className="min-w-0 break-words">{projectName}</span>
          </span>
          <span>{roleLabel}</span>
        </p>
        <ProjectDetails t={t} project={project} locale={locale} onEdit={onEditProject} />
      </div>
      <div className="flex items-center gap-2 sm:flex-wrap xl:shrink-0">
        {projectCode && (
          <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/15 bg-black/25 pl-3 pr-1 text-sm sm:flex-none">
            <Key className="h-4 w-4 shrink-0 text-(--app-rail-muted)" aria-hidden="true" />
            <span className={`font-semibold text-(--app-rail-ink) ${codeVisible ? 'max-sm:sr-only' : ''}`}>{t('dashboard.projectCode')}</span>
            {codeVisible && <strong className="break-all font-mono tracking-wide text-white">{projectCode}</strong>}
            <button
              type="button"
              onClick={onToggleCode}
              title={t(codeVisible ? 'dashboard.hideCode' : 'dashboard.showCode')}
              aria-label={t(codeVisible ? 'dashboard.hideCode' : 'dashboard.showCode')}
              aria-expanded={codeVisible}
              className={`ml-auto flex h-10 w-10 items-center justify-center rounded-lg text-white transition hover:bg-white/15 ${FOCUS}`}
            >
              {codeVisible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        )}
        {!reordering && onReorder && (
          <button type="button" id="dashboard-reorder-button" onClick={onReorder} title={t('dashboard.customize.reorder')} className={ACTION}>
            <ArrowUpDown className="h-4 w-4" aria-hidden="true" /> <span className="max-sm:sr-only">{t('dashboard.customize.reorder')}</span>
          </button>
        )}
        {!reordering && (
          <button type="button" onClick={onCustomize} title={t('dashboard.customize.button')} aria-haspopup="dialog" className={ACTION}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> <span className="max-sm:sr-only">{t('dashboard.customize.button')}</span>
          </button>
        )}
      </div>
      </div>
      {!archived && <div className="app-tape" aria-hidden="true" />}
    </header>
  );
}
