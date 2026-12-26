import { useId, useRef } from 'react';
import { AlertTriangle, ArrowUpRight, Calendar, CalendarClock, ClipboardList, Download, Eye, EyeOff, FileText, Home, Key, MapPin, Navigation, SlidersHorizontal, Users } from 'lucide-react';
import { dashboardWidget } from '../../utils/dashboardLayout';
import { planRecipientName } from '../../utils/planningAssignments';
import { mapsUrl, wazeUrl } from '../../utils/projectOverview';
import DataPending from '../ui/DataPending';
import { FOCUS } from '../ui/focus';
import PendingValue from '../ui/PendingValue';
import { DAY_SUMMARY_IDS } from './daySummaryWidgets';

const VISIBLE_FILES = 2;
// Planning à gauche, puis une colonne par carte chiffre, dès que la carte a 50rem de large (menu latéral ouvert ou non).
const COLUMNS = [
  '@min-[50rem]:grid-cols-1',
  '@min-[50rem]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]',
  '@min-[50rem]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] @min-[64rem]:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1fr)]',
];
const SLOT_TONES = {
  'Matin': 'border-amber-200 bg-amber-100 text-amber-900',
  'Après-midi': 'border-slate-300 bg-slate-100 text-slate-800',
  'Journée complète': 'border-emerald-200 bg-emerald-100 text-emerald-800',
};
const ACTION = `inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 font-bold text-white transition-colors hover:bg-cyan-700 ${FOCUS}`;

const BANNER_FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const BANNER_BUTTON = `flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 text-[13px] font-bold transition-colors hover:bg-white/20 md:min-h-10 ${BANNER_FOCUS}`;

// Adresse du chantier et un seul bouton « Itinéraire », qui propose Google Maps ou Waze : l'adresse n'est envoyée à Google Maps ou à Waze que si la personne appuie.
function SiteRoute({ t, address }) {
  const menuId = useId();
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const place = () => {
    const button = buttonRef.current?.getBoundingClientRect();
    if (!button || !menuRef.current) return;
    Object.assign(menuRef.current.style, { left: `${button.left}px`, top: `${button.bottom + 4}px`, width: `${Math.max(button.width, 176)}px` });
  };
  return (
    <div className="flex min-w-0 grow flex-wrap items-center gap-x-3 gap-y-2">
      <p className="flex min-w-0 items-start gap-2 text-[13px] font-semibold leading-5 max-md:w-full md:text-sm">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{address}</span>
      </p>
      <button ref={buttonRef} type="button" popoverTarget={menuId} aria-label={`${t('projectPage.access.directions')} : ${address}`} className={`${BANNER_BUTTON} max-md:w-full`}>
        <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" /> {t('projectPage.access.directions')}
      </button>
      {/* « popover » du navigateur : Échap ou un appui à côté le ferme. */}
      <div ref={menuRef} id={menuId} popover="auto" onBeforeToggle={event => { if (event.newState === 'open') place(); }} className="fixed inset-auto m-0 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
        {[['Google Maps', mapsUrl(address)], ['Waze', wazeUrl(address)]].map(([name, href]) => (
          <a key={name} href={href} target="_blank" rel="noreferrer" onClick={() => menuRef.current?.hidePopover()} className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-950 hover:bg-blue-50 ${FOCUS}`}>
            <Navigation className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" /> {name}
          </a>
        ))}
      </div>
    </div>
  );
}

// « Personnaliser » : en haut à droite ; sur téléphone, l'icône seule.
function Welcome({ t, name, roleLabel, manager, address = '', projectCode, codeVisible, onToggleCode, onCustomize }) {
  return (
    <header className="rounded-2xl bg-linear-to-r from-blue-900 via-indigo-900 to-slate-900 p-4 text-white shadow-md md:px-6 md:py-5">
      <div className="flex items-start justify-between gap-3 md:items-center md:gap-6">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold leading-tight [overflow-wrap:anywhere] md:text-2xl">{t('dashboard.welcome', { name })}</h1>
          <p className="mt-1 text-[13px] leading-5 text-slate-200 md:text-sm">{t('dashboard.intro')}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-bold">
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1">{roleLabel}</span>
            {manager && <span className="rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-emerald-200">{t('scope.projectManager')}</span>}
          </div>
        </div>
        <button type="button" id="dashboard-customize-button" onClick={onCustomize} title={t('dashboard.customize.button')} aria-haspopup="dialog" className={`${BANNER_BUTTON} shrink-0 max-md:w-11 max-md:px-0`}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> <span className="max-md:sr-only">{t('dashboard.customize.button')}</span>
        </button>
      </div>
      {(address || projectCode) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/15 pt-3 md:mt-4 md:pt-4">
          {address && <SiteRoute t={t} address={address} />}
          {projectCode && (
            <div className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-white/20 bg-black/40 py-1 pl-3 pr-1 text-[13px] font-bold max-md:w-full">
              <Key className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 max-md:grow">
                {t('dashboard.projectCode')}
                {codeVisible && <strong className="block break-all font-mono text-xs">{projectCode}</strong>}
              </span>
              <button
                type="button"
                onClick={onToggleCode}
                aria-label={t(codeVisible ? 'dashboard.hideCode' : 'dashboard.showCode')}
                aria-expanded={codeVisible}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 ${BANNER_FOCUS}`}
              >
                {codeVisible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

// La première tâche du jour et le nombre total ; les autres sont dans le planning.
function PlanningCard({ t, tasks, status, timeOf, slotLabel, onOpenFile, onOpen }) {
  const task = tasks[0];
  const files = (Array.isArray(task?.plan?.files) ? task.plan.files : []).filter(file => file?.data);
  const slot = task?.slotType || 'Journée complète';
  return (
    <article className="col-span-2 flex flex-col gap-2.5 rounded-2xl border border-cyan-500 bg-linear-to-r from-cyan-50 to-white p-3.5 shadow-sm ring-2 ring-cyan-500/15 @min-[50rem]:col-span-1 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold text-slate-950 md:text-lg">{t('dashboard.todayPlanning')}</h3>
        <span className="flex items-center gap-1.5 rounded-xl bg-cyan-600 px-2.5 py-1 text-xs font-bold text-white">
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.today')}
        </span>
      </div>
      {task ? (
        <>
          {/* S'il y a la place, la personne et l'horaire passent dans le cadre de la tâche, à droite. */}
          <div className="flex flex-col gap-2.5 @min-[64rem]:flex-row-reverse @min-[64rem]:items-center @min-[64rem]:justify-between md:rounded-xl md:border md:border-slate-200 md:bg-white md:p-3">
            <div className="flex flex-wrap gap-1.5 text-xs font-bold @min-[64rem]:max-w-1/2 @min-[64rem]:shrink-0 @min-[64rem]:justify-end">
              <span className="flex min-w-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-slate-700">
                <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{t('planning.for')} <strong className="text-slate-950">{planRecipientName(task.plan) || t('planning.team')}</strong></span>
              </span>
              <span className={`rounded-lg border px-2 py-1 tabular-nums ${SLOT_TONES[slot] || 'border-blue-200 bg-blue-100 text-blue-800'}`}>{slotLabel(slot)}, {timeOf(task)}</span>
            </div>
            <div className="min-w-0 max-md:rounded-xl max-md:border max-md:border-slate-200 max-md:bg-white max-md:p-3">
              <h4 className="flex items-start gap-2 text-sm font-extrabold text-slate-950 md:text-base">
                <Home className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 md:mt-1" aria-hidden="true" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{task.title || t('planning.untitled')}</span>
              </h4>
              {task.description && <p className="mt-1 whitespace-pre-line pl-6 text-[13px] text-slate-700 [overflow-wrap:anywhere]">{task.description}</p>}
            </div>
          </div>
          {tasks.length > 1 && <p className="text-xs font-bold text-cyan-800">{t('planning.tasksToday', { count: tasks.length })}</p>}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-bold text-slate-600">{t('planning.technicalRoute')}</p>
            {files.length === 0 && <p className="text-xs text-slate-600">{t('planning.noDocument')}</p>}
            {files.slice(0, VISIBLE_FILES).map((file, index) => {
              const name = file.name || t('planning.pdfDocument');
              return (
                <div key={index} className="flex items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-800">{name}</span>
                  <button type="button" onClick={() => onOpenFile(file)} aria-label={`${t('common.open')} : ${name}`} className={`${ACTION} min-h-10 shrink-0 px-3 text-xs lg:min-h-9`}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.open')}
                  </button>
                </div>
              );
            })}
            {files.length > VISIBLE_FILES && <p className="text-xs text-slate-600">{t('planning.moreDocuments', { count: files.length - VISIBLE_FILES })}</p>}
          </div>
        </>
      ) : status !== 'ready' ? <DataPending t={t} status={status} /> : (
        <p className="rounded-xl border border-slate-200 bg-white p-3 text-[13px] font-semibold text-slate-700">{t('dashboard.noTask')}</p>
      )}
      <button type="button" onClick={onOpen} className={`${ACTION} mt-auto min-h-11 w-full px-5 text-sm lg:min-h-10`}>
        {t('dashboard.openPlanning')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </article>
  );
}

// Le lien du bas couvre toute la carte ; un autre bouton de la carte passe au-dessus avec `relative z-1`.
function CountCard({ t, id, title, Icon, tone, count, status, linkLabel, onOpen, className, children }) {
  return (
    <article data-kpi={id} className={`relative flex min-w-0 flex-col rounded-2xl border bg-white p-3 shadow-sm transition-colors md:p-4 ${tone.card} ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-[13px] font-bold leading-tight text-slate-800 md:text-sm">{title}</h3>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl max-[359px]:hidden ${tone.icon}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
      </div>
      <p className="mb-2 mt-1 text-[1.75rem] font-black leading-none tabular-nums text-slate-950">{status === 'ready' ? count : <PendingValue t={t} status={status} />}</p>
      <div className="mb-3 text-xs text-slate-600 md:text-[13px]">{status === 'ready' && children}</div>
      <button type="button" onClick={onOpen} className={`mt-auto flex w-full items-center justify-between gap-1 border-t border-slate-200 pt-2.5 text-left text-xs font-bold after:absolute after:inset-0 after:rounded-2xl md:text-[13px] ${tone.link} ${FOCUS}`}>
        <span className="min-w-0">{linkLabel}</span> <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </button>
    </article>
  );
}

const AMBER = { card: 'border-amber-200 hover:border-amber-400', icon: 'bg-amber-50 text-amber-800', link: 'text-amber-800' };
const RED = { card: 'border-red-200 hover:border-red-400', icon: 'bg-red-50 text-red-700', link: 'text-red-700' };

// Haut de l'accueil, téléphone et ordinateur : bienvenue et résumé du jour, avec leurs couleurs propres (`.day-summary` dans src/index.css).
// `status` : id → 'loading' | 'error' | 'ready' ; un chiffre n'est écrit que si sa donnée est arrivée.
// `ids` : widgets visibles, déjà limités aux droits. Tout vient des données de l'accueil : aucune lecture ici.
export default function DaySummary({ t, locale, today, ids, counts, status = {}, appointments, tasks, timeOf, slotLabel, onOpenFile, onNavigate, ...welcome }) {
  const shown = ids.filter(id => DAY_SUMMARY_IDS.includes(id));
  const small = shown.filter(id => id !== 'planning');
  const open = id => () => onNavigate(dashboardWidget(id).target);
  const { total, today: rdvToday } = appointments;
  return (
    <div className="day-summary space-y-3 md:space-y-4">
      <Welcome t={t} {...welcome} />
      {shown.length > 0 && (
        <section aria-labelledby="day-summary-title" className="@container rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm md:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="day-summary-title" className="text-[15px] font-extrabold text-slate-950 md:text-lg">{t('dashboard.summary')}</h2>
            <span className="shrink-0 text-xs font-semibold text-slate-600 md:text-sm">
              {new Date(`${today}T12:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </div>
          <div className={`grid grid-cols-2 gap-2.5 md:gap-4 ${shown.includes('planning') ? COLUMNS[small.length] : small.length === 1 ? '@min-[50rem]:grid-cols-1' : ''}`}>
            {shown.includes('planning') && <PlanningCard t={t} tasks={tasks} status={status.planning || 'ready'} timeOf={timeOf} slotLabel={slotLabel} onOpenFile={onOpenFile} onOpen={() => onNavigate('planning')} />}
            {small.map(id => (id === 'requestsPending' ? (
              <CountCard key={id} t={t} id={id} status={status[id] || 'ready'} title={t('dashboard.pendingMaterial')} Icon={ClipboardList} tone={AMBER} count={counts[id] || 0} linkLabel={t('dashboard.filterRequests')} onOpen={open(id)} className={small.length === 1 ? 'col-span-2 @min-[50rem]:col-span-1' : ''}>
                {t('dashboard.requestsToProcess', { count: counts[id] || 0 })}
              </CountCard>
            ) : (
              <CountCard key={id} t={t} id={id} status={status[id] || 'ready'} title={t('dashboard.activeComplaints')} Icon={AlertTriangle} tone={RED} count={counts[id] || 0} linkLabel={t('dashboard.viewComplaints')} onOpen={open(id)} className={small.length === 1 ? 'col-span-2 @min-[50rem]:col-span-1' : ''}>
                {rdvToday > 0 ? (
                  <button type="button" onClick={() => onNavigate('rdvToday')} className={`relative z-1 flex min-h-10 w-full items-center gap-1.5 rounded-lg border border-orange-500 bg-orange-100 px-2 text-left font-bold text-orange-800 ${FOCUS}`}>
                    <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" /> {t('dashboard.widgets.rdvTodayCount', { count: rdvToday })}
                  </button>
                ) : (
                  <p className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {total > 0 ? t('dashboard.widgets.rdvIncluded', { count: total }) : t('dashboard.widgets.rdvNone')}
                  </p>
                )}
              </CountCard>
            )))}
          </div>
        </section>
      )}
    </div>
  );
}
