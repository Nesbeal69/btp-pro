import { ArrowUpDown, CalendarRange, Eye, EyeOff, Key, MapPin, Pencil, SlidersHorizontal } from 'lucide-react';

const ACTION = 'inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50';

function ProjectDetails({ t, project, locale, onEdit }) {
  const formatDate = value => (value ? new Date(`${value}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const place = [project?.address, project?.city].filter(Boolean).join(', ');
  const start = formatDate(project?.plannedStartDate);
  const end = formatDate(project?.plannedEndDate);
  const dates = start && end ? `${start} → ${end}` : start || (end ? `→ ${end}` : '');
  if (!place && !dates && !project?.projectType && !onEdit) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
      {place && <span className="min-w-0 break-words">{place}</span>}
      {project?.projectType && <span>{t(`projectForm.types.${project.projectType}`)}</span>}
      {dates && (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <CalendarRange className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" /> {dates}
        </span>
      )}
      {onEdit && (
        <button type="button" onClick={onEdit} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 font-semibold text-blue-700 hover:bg-blue-50">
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
  reordering = false,
}) {
  return (
    <header className="flex min-w-0 flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-6">
      <div className="min-w-0 space-y-1">
        <h1 className="break-words text-2xl font-medium tracking-tight text-slate-950 md:text-3xl">{t('dashboard.hello', { name: firstName })}</h1>
        <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-slate-600">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-slate-700">
            <MapPin className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <span className="min-w-0 break-words">{projectName}</span>
          </span>
          <span>{roleLabel}</span>
        </p>
        <ProjectDetails t={t} project={project} locale={locale} onEdit={onEditProject} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {projectCode && (
          <div className="flex min-h-10 items-center gap-2 rounded-full border border-slate-300 bg-white pl-4 pr-1.5 text-xs">
            <Key className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="font-semibold text-slate-600">{t('dashboard.projectCode')}</span>
            {codeVisible && <strong className="break-all font-mono tracking-wide text-slate-950">{projectCode}</strong>}
            <button
              type="button"
              onClick={onToggleCode}
              title={t(codeVisible ? 'dashboard.hideCode' : 'dashboard.showCode')}
              aria-label={t(codeVisible ? 'dashboard.hideCode' : 'dashboard.showCode')}
              aria-expanded={codeVisible}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              {codeVisible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        )}
        {!reordering && onReorder && (
          <button type="button" id="dashboard-reorder-button" onClick={onReorder} className={ACTION}>
            <ArrowUpDown className="h-4 w-4" aria-hidden="true" /> {t('dashboard.customize.reorder')}
          </button>
        )}
        {!reordering && (
          <button type="button" onClick={onCustomize} aria-haspopup="dialog" className={ACTION}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> {t('dashboard.customize.button')}
          </button>
        )}
      </div>
    </header>
  );
}
