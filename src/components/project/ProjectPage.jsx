import { useState } from 'react';
import {
  AlertTriangle, Archive, ArrowUpRight, Building2, CalendarDays, ClipboardList, FileText, FolderOpen, ListChecks, MapPin, Pencil, Phone, Settings, Shield,
  UserCog, Users, Wrench,
} from 'lucide-react';
import { exportHeader } from '../../utils/companyProfile';
import { formatDay, mapsUrl, projectAddress, projectLeads, projectPeople, startsLater, toolSummary } from '../../utils/projectOverview';
import { FOCUS, SECONDARY_BUTTON } from '../ui/focus';
import { InfoValue, Logo } from '../ui/InfoValue';
import PageHeader from '../ui/PageHeader';
import Panel from '../ui/Panel';
import StatStrip from '../ui/StatStrip';
import UserAvatar from '../UserAvatar';

const TAG = 'inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold';
const TEAM_PREVIEW = 8;

// Entrée par code chantier : intérim d'office (désactivé par défaut). Sinon, chaque demande attend
// la décision de l'administrateur (salarié, mission ou refus).
function EntryPolicyToggle({ t, enabled, onChange }) {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try { await onChange(!enabled); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-start justify-between gap-3 border-t border-slate-200 pt-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-950">{t('access.autoInterim.title')}</p>
        <p className="text-[13px] text-slate-600">{t(enabled ? 'access.autoInterim.on' : 'access.autoInterim.off')}</p>
      </div>
      <button
        type="button" role="switch" aria-checked={enabled} aria-label={t('access.autoInterim.title')} disabled={busy} onClick={toggle}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${FOCUS} ${enabled ? 'bg-blue-600' : 'bg-slate-400'}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );
}

function OpenTab({ label, onClick }) {
  return <button type="button" onClick={onClick} className={SECONDARY_BUTTON}>{label} <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>;
}

function Person({ person, roleLabels, tone, phone, callLabel }) {
  return (
    <li className="flex min-w-0 items-center gap-2.5">
      <UserAvatar user={{ initial: person.initial }} size="h-9 w-9" tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-950">{person.name || '—'}</span>
        <span className="block truncate text-xs text-slate-600">{roleLabels[person.role] || person.role}</span>
      </span>
      {phone && (
        <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} aria-label={`${callLabel} ${person.name}`} title={phone} className={`app-icon flex h-11 w-11 shrink-0 items-center justify-center md:h-8 md:w-8 ${FOCUS}`}>
          <Phone className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
    </li>
  );
}

// Onglet « Projet » : la fiche du chantier actif, pour tous ses membres approuvés.
// - Aucune lecture : fiche, adhésions, réclamations, demandes et outillage sont déjà chargés, au périmètre du rôle.
// - `canAccess(tab)` : mêmes droits que les onglets ; un module non permis n'apparaît pas (ni chiffre, ni raccourci).
// - `phones` : numéros déjà visibles dans Effectifs. Le code du chantier n'est montré qu'à un administrateur.
// - Client, référence et réglages restent réservés aux administrateurs (chantier_private, Cloud Functions).
export default function ProjectPage({
  t, locale, today, project, projectCode, archived = false, readOnly = false, isAdmin = false, memberships = [], roleLabels = {}, phones = new Map(), teamTones = new Map(),
  counts, dataStatus = {}, taskCount = 0, tools = [], allTools = false, canAccess, onNavigate, company = null,
  onEditProject = null, scheduleSettings = null, onChangeEntryPolicy = null, onArchive = null,
}) {
  const people = projectPeople(memberships, projectCode);
  // Sans le droit Effectifs, seuls les responsables et les chefs d'équipe sont chargés : tous vont dans ce panneau,
  // et ni le nombre de membres ni l'équipe ne s'affichent (ils seraient faux).
  const seesTeam = canAccess('workers');
  const leads = seesTeam ? projectLeads(people) : people;
  const others = people.filter(person => !leads.includes(person));
  const address = projectAddress(project);
  const empty = t('companySite.project.empty');
  const equipment = toolSummary(tools);
  const later = startsLater(project, today);
  const dates = [['projectForm.fields.startDate', project.plannedStartDate], ['projectForm.fields.endDate', project.plannedEndDate]]
    .map(([key, value]) => [key, formatDay(value, locale)]).filter(([, value]) => value);
  const person = item => (
    <Person key={item.uid} person={item} roleLabels={roleLabels} tone={teamTones.get(item.teamId) || 'bg-slate-600'} phone={phones.get(item.uid)} callLabel={t('projectPage.call')} />
  );
  const todayRows = [
    canAccess('planning') && { tab: 'planning', Icon: CalendarDays, text: t('projectPage.today.tasks', { count: taskCount }) },
    canAccess('reclamations') && { tab: 'rdvToday', Icon: AlertTriangle, text: t('projectPage.today.appointments', { count: counts.rdvToday }), alert: counts.rdvOverdue > 0 && t('projectPage.today.overdue', { count: counts.rdvOverdue }) },
    canAccess('requests') && { tab: 'requests', Icon: ClipboardList, text: t('projectPage.today.requests', { count: counts.requestsPending }), alert: counts.requestsUrgent > 0 && t('projectPage.today.urgent', { count: counts.requestsUrgent }) },
    canAccess('security') && counts.mySignatures > 0 && { tab: 'security', Icon: Shield, text: t('projectPage.today.signatures', { count: counts.mySignatures }), alert: '' },
  ].filter(Boolean);
  const header = isAdmin && company ? exportHeader({ company, project }) : null;

  return (
    <div className="space-y-3 md:space-y-4" data-project-page>
      <PageHeader
        title={project.name || projectCode}
        description={t('projectPage.subtitle')}
        actions={onEditProject && (
          <button type="button" onClick={onEditProject} className={SECONDARY_BUTTON}><Pencil className="h-4 w-4" aria-hidden="true" /> {t('projectForm.infoButton')}</button>
        )}
      />
      <p className="flex flex-wrap items-center gap-1.5">
        <span className={`${TAG} ${archived || later ? 'border-slate-300 bg-white text-slate-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
          {archived ? t(readOnly ? 'billing.readOnly.badge' : 'companyView.status.archived') : later ? t('companyPage.startsOn', { date: formatDay(project.plannedStartDate, locale) }) : t('companyView.status.active')}
        </span>
        {project.projectType && <span className={`${TAG} border-slate-300 bg-white text-slate-700`}>{t(`projectForm.types.${project.projectType}`)}</span>}
        {isAdmin && <span className={`${TAG} border-slate-300 bg-white font-mono text-slate-700`}>{t('companySite.project.code', { code: projectCode })}</span>}
      </p>

      <StatStrip
        t={t}
        label={t('projectPage.stats.label')}
        items={[
          canAccess('reclamations') && { id: 'reclamations', label: t('projectPage.stats.complaints'), value: counts.reclamationsOpen, status: dataStatus.reclamationsOpen, Icon: AlertTriangle, tone: counts.reclamationsUrgent > 0 ? 'problem' : counts.reclamationsOpen > 0 ? 'watch' : 'ok', onClick: () => onNavigate('reclamations') },
          canAccess('requests') && { id: 'requests', label: t('projectPage.stats.requests'), value: counts.requestsPending, status: dataStatus.requestsPending, Icon: ClipboardList, tone: counts.requestsPending > 0 ? 'watch' : 'ok', onClick: () => onNavigate('requests') },
          seesTeam && { id: 'people', label: t('projectPage.stats.people'), value: people.length, status: dataStatus.fieldTeam, Icon: Users, onClick: () => onNavigate('workers') },
          canAccess('tools') && { id: 'tools', label: t(allTools ? 'projectPage.stats.tools' : 'projectPage.stats.myTools'), value: equipment.total, status: dataStatus.tools, Icon: Wrench, tone: equipment.flagged > 0 ? 'watch' : 'info', onClick: () => onNavigate('tools') },
        ].filter(Boolean)}
      />

      <div className="grid gap-3 md:gap-4 lg:grid-cols-3">
        <Panel id="project-access" icon={MapPin} title={t('projectPage.access.title')}>
          <dl className="space-y-3">
            <InfoValue wrap label={t('companySite.project.address')} value={address} empty={empty} />
            <InfoValue wrap label={t('projectPage.access.notes')} value={project.notes} empty={empty} />
            {dates.map(([key, value]) => <InfoValue key={key} label={t(key)} value={value} />)}
          </dl>
          {address && (
            <a href={mapsUrl(address)} target="_blank" rel="noreferrer" className={`mt-3 ${SECONDARY_BUTTON}`}>
              {t('projectPage.access.directions')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </Panel>

        <Panel id="project-leads" icon={UserCog} title={t('projectPage.leads')}>
          {leads.length > 0 ? <ul className="space-y-2.5">{leads.map(person)}</ul> : <p className="text-sm text-slate-600">{empty}</p>}
        </Panel>

        <Panel id="project-today" icon={ListChecks} title={t('projectPage.today.title')}>
          {todayRows.length > 0 ? (
            <ul className="divide-y divide-slate-200">
              {todayRows.map(({ tab, Icon, text, alert }) => (
                <li key={tab}>
                  <button type="button" onClick={() => onNavigate(tab)} className={`flex min-h-11 w-full items-center gap-2.5 text-left text-sm text-slate-800 hover:text-blue-700 ${FOCUS}`}>
                    <Icon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{text}</span>
                    {alert && <span className={`${TAG} shrink-0 border-red-200 bg-red-50 text-red-700`}>{alert}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">{t('projectPage.today.none')}</p>}
        </Panel>
      </div>

      <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-3 md:space-y-4 lg:col-span-7">
          {canAccess('tools') && (
            <Panel
              id="project-tools" icon={Wrench} title={t(allTools ? 'projectPage.tools.title' : 'projectPage.tools.mine')}
              description={equipment.flagged > 0 ? t('projectPage.tools.flagged', { count: equipment.flagged }) : ''}
              action={<OpenTab label={t('nav.tools')} onClick={() => onNavigate('tools')} />}
            >
              {equipment.total > 0 ? (
                <ul className="divide-y divide-slate-200 text-sm">
                  {[...equipment.categories, ...(equipment.others ? [{ name: t('projectPage.tools.others'), count: equipment.others }] : [])].map(({ name, count }) => (
                    <li key={name} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 truncate text-slate-800">{name || t('projectPage.tools.noCategory')}</span>
                      <span className="font-bold tabular-nums text-slate-950">{count}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-slate-600">{t('projectPage.tools.none')}</p>}
              {canAccess('requests') && <div className="mt-3"><OpenTab label={t('projectPage.tools.request')} onClick={() => onNavigate('requests')} /></div>}
            </Panel>
          )}
          {isAdmin && (scheduleSettings || onChangeEntryPolicy || onArchive) && (
            <Panel id="project-settings" icon={Settings} title={t('projectPage.settings')}>
              <div className="space-y-3">
                {scheduleSettings}
                {onChangeEntryPolicy && <EntryPolicyToggle t={t} enabled={project.autoInterim === true} onChange={onChangeEntryPolicy} />}
                {onArchive && (
                  <button type="button" onClick={onArchive} className={SECONDARY_BUTTON}>
                    <Archive className="h-4 w-4" aria-hidden="true" /> {t('billing.archive.action')}
                  </button>
                )}
              </div>
            </Panel>
          )}
        </div>
        <div className="min-w-0 space-y-3 md:space-y-4 lg:col-span-5">
          {seesTeam && <Panel id="project-team" icon={Users} title={t('projectPage.team', { count: people.length })} action={<OpenTab label={t('nav.workers')} onClick={() => onNavigate('workers')} />}>
            {others.length > 0
              ? <ul className="grid gap-2.5 sm:grid-cols-2">{others.slice(0, TEAM_PREVIEW).map(person)}</ul>
              : <p className="text-sm text-slate-600">{t('projectPage.teamEmpty')}</p>}
            {others.length > TEAM_PREVIEW && <p className="mt-2.5 text-[13px] text-slate-600">{t('projectPage.teamMore', { count: others.length - TEAM_PREVIEW })}</p>}
          </Panel>}
          {canAccess('documents') && (
            <Panel id="project-documents" icon={FileText} title={t('projectPage.documents.title')} description={t('projectPage.documents.hint')}>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onNavigate('documents')} className={SECONDARY_BUTTON}><FolderOpen className="h-4 w-4" aria-hidden="true" /> {t('nav.documents')}</button>
                {canAccess('security') && <button type="button" onClick={() => onNavigate('security')} className={SECONDARY_BUTTON}><Shield className="h-4 w-4" aria-hidden="true" /> {t('nav.security')}</button>}
              </div>
            </Panel>
          )}
          {header && (
            <Panel id="project-export" icon={Building2} title={t('companySite.export.title')} description={t('companySite.export.subtitle')}>
              <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3">
                <Logo logo={header.logo} initials={header.initials} size="h-11 w-11" />
                <div className="min-w-0 text-xs text-slate-600">
                  <p className="truncate text-sm font-bold text-slate-950">{header.title || empty}</p>
                  {[header.subtitle, ...header.companyLines, header.projectLine].filter(Boolean).map(line => <p key={line} className="truncate">{line}</p>)}
                </div>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
