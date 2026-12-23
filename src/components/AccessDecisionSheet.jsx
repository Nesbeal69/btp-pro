import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { EMPTY_DECISION, decisionErrors } from '../utils/accessDecision';
import { isFieldWorkerRole } from '../utils/projectScope';

// Sas d'entrée par code chantier : décision de l'administrateur sur une demande (salarié ou mission),
// et actions sur un intérimaire (ajout / transfert, clôture, passage en salarié).
// Le serveur refait tous les contrôles (droits, places de la formule, dates).

const TYPES = ['permanent', 'interim', 'external'];
const todayIso = () => new Date().toISOString().slice(0, 10);
const inputClass = 'w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-200';

// Champs de la décision (contrôlés) : rôle (si `roles`), équipe, type, date de fin d'une mission, autres
// chantiers d'un salarié. Un chef d'équipe a toujours une équipe ; direction et bureau n'en ont pas.
export function AccessDecisionFields({ t, value = EMPTY_DECISION, onChange, roles = null, teams = [], projects = [], missionQuota = null, showErrors = false }) {
  const missionLimit = missionQuota?.limit ?? null;
  const missionsFull = missionLimit != null && missionQuota.used >= missionLimit;
  const errors = showErrors ? decisionErrors(value) : [];
  const set = changes => onChange({ ...value, ...changes });
  const toggleProject = code => set({
    extraProjectCodes: value.extraProjectCodes.includes(code)
      ? value.extraProjectCodes.filter(item => item !== code)
      : [...value.extraProjectCodes, code],
  });
  return (
    <div className="space-y-3">
      {roles && (
        <div>
          <label htmlFor="access-role" className="mb-1 block text-xs font-semibold text-slate-700">{t('access.role')}</label>
          <select id="access-role" value={value.terrainRole} onChange={event => set({ terrainRole: event.target.value })} className={inputClass}>
            {roles.map(role => <AccessRoleOption key={role.terrainRole} t={t} role={role} value={role.terrainRole} />)}
          </select>
        </div>
      )}
      {isFieldWorkerRole(value.terrainRole) && (
        <div>
          <label htmlFor="access-team" className="mb-1 block text-xs font-semibold text-slate-700">{t('access.team')}</label>
          <select
            id="access-team"
            value={value.teamId}
            onChange={event => set({ teamId: event.target.value })}
            className={inputClass}
            aria-invalid={errors.includes('teamId:required') || undefined}
          >
            <option value="">{t('access.noTeam')}</option>
            {teams.map(team => <option key={team.firestoreId} value={team.firestoreId}>{team.name}</option>)}
          </select>
          <p className="mt-1 text-xs text-slate-500">{t('access.teamHint')}</p>
          {errors.includes('teamId:required') && (
            <p className="mt-1 text-xs font-semibold text-red-600" role="alert">{t('access.teamRequired')}</p>
          )}
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs font-bold text-slate-800">{t('access.typeLabel')}</legend>
        {TYPES.map(type => (
          <label
            key={type}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors ${
              value.type === type ? 'border-indigo-300 bg-indigo-50/60' : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <input
              type="radio"
              name="access-type"
              value={type}
              checked={value.type === type}
              onChange={() => set({ type, ...(type === 'permanent' ? { endAt: '' } : { extraProjectCodes: [] }) })}
              className="mt-0.5 h-4 w-4 text-indigo-600"
            />
            <span>
              <span className="block text-sm font-semibold text-slate-900">{t(`access.type.${type}`)}</span>
              <span className="block text-xs text-slate-500">{t(`access.typeHint.${type}`)}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {value.type === 'permanent' && projects.length > 0 && (
        <fieldset className="space-y-1.5 rounded-2xl border border-slate-200/70 bg-slate-50 p-3">
          <legend className="px-1 text-xs font-bold text-slate-800">{t('access.extraProjects')}</legend>
          {projects.map(project => (
            <label key={project.code} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={value.extraProjectCodes.includes(project.code)}
                onChange={() => toggleProject(project.code)}
                className="h-4 w-4 rounded text-indigo-600"
              />
              <span className="min-w-0 truncate">{project.name}</span>
              <span className="font-mono text-[11px] text-slate-400">{project.code}</span>
            </label>
          ))}
          {value.terrainRole === 'chef_equipe' && value.extraProjectCodes.length > 0 && (
            <p className="text-xs text-slate-600">{t('access.leadExtraHint')}</p>
          )}
        </fieldset>
      )}

      {value.type !== 'permanent' && (
        <div>
          <label htmlFor="access-end" className="mb-1 block text-xs font-semibold text-slate-700">{t('access.endAt')}</label>
          <input
            id="access-end"
            type="date"
            min={todayIso()}
            value={value.endAt}
            onChange={event => set({ endAt: event.target.value })}
            className={inputClass}
            aria-invalid={errors.some(error => error.startsWith('endAt')) || undefined}
          />
          <p className="mt-1 text-xs text-slate-500">{t('access.endAtHint')}</p>
          {missionLimit != null && (
            <p
              className={`mt-2 rounded-xl px-3 py-2 text-xs font-semibold ${missionsFull ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}
              role={missionsFull ? 'alert' : undefined}
            >
              {t(missionsFull ? 'access.missionQuotaFull' : 'access.missionQuota', { used: missionQuota.used, limit: missionLimit })}
            </p>
          )}
          {errors.some(error => error.startsWith('endAt')) && (
            <p className="mt-1 text-xs font-semibold text-red-600" role="alert">{t('access.endAtRequired')}</p>
          )}
        </div>
      )}
    </div>
  );
}

// Option de rôle : grisée avec son motif (formule Pro, ou aucune équipe à diriger).
export function AccessRoleOption({ t, role, value }) {
  const reason = role.proOnly ? ` · ${t('billing.proOnly')}` : role.needsTeam ? ` · ${t('access.needsTeam')}` : '';
  return <option value={value} disabled={role.disabled}>{`${t(role.label)}${reason}`}</option>;
}

function FooterButton({ tone = 'primary', busy = false, disabled = false, onClick, children }) {
  const tones = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm shadow-indigo-600/20',
    danger: 'bg-red-50 text-red-600 hover:bg-red-100',
    ghost: 'text-slate-500 hover:bg-slate-200/60 hover:text-slate-800',
  };
  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors disabled:opacity-60 ${tones[tone]}`}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

// Demande d'un compte déjà validé : valider comme salarié, garder en mission, ou refuser.
export default function AccessDecisionSheet({ t, request, roles = null, teams = [], projects = [], missionQuota = null, busy = false, onConfirm, onReject, onClose }) {
  const [decision, setDecision] = useState(EMPTY_DECISION);
  const [submitted, setSubmitted] = useState(false);
  const invalid = decisionErrors(decision).length > 0;
  const confirm = () => {
    setSubmitted(true);
    if (!invalid) onConfirm(decision);
  };
  return (
    <Sheet
      placement="center"
      title={t('access.title', { name: request.name })}
      subtitle={t('access.subtitle')}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FooterButton tone="danger" disabled={busy} onClick={onReject}>{t('access.reject')}</FooterButton>
          <div className="flex flex-wrap items-center gap-2">
            <FooterButton tone="ghost" disabled={busy} onClick={onClose}>{t('common.cancel')}</FooterButton>
            <FooterButton busy={busy} onClick={confirm}>
              {busy ? t('common.saving') : t(decision.type === 'permanent' ? 'access.confirmEmployee' : 'access.confirmMission')}
            </FooterButton>
          </div>
        </div>
      )}
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-2xl border border-slate-200/70 bg-slate-50 p-3 text-xs">
          <dt className="font-semibold text-slate-500">{t('access.origin')}</dt>
          <dd className="font-mono text-slate-800">{request.projectCode}</dd>
          <dt className="font-semibold text-slate-500">{t('access.requestedOn')}</dt>
          <dd className="text-slate-800">{request.requestedAt || t('common.unknownDate')}</dd>
          {request.contact && (
            <>
              <dt className="font-semibold text-slate-500">{t('access.contact')}</dt>
              <dd className="text-slate-800">{request.contact}</dd>
            </>
          )}
        </dl>
        <AccessDecisionFields t={t} value={decision} onChange={setDecision} roles={roles} teams={teams} projects={projects} missionQuota={missionQuota} showErrors={submitted} />
      </div>
    </Sheet>
  );
}

// Intérimaire / externe actif : ajout ou transfert vers un autre chantier administré, clôture, passage salarié.
export function MissionSheet({ t, member, projects = [], busy = false, onAssign, onEnd, onPromote, onClose }) {
  const [target, setTarget] = useState(projects[0]?.code || '');
  const [mode, setMode] = useState('add');
  const [endAt, setEndAt] = useState(member.endAt || '');
  const [submitted, setSubmitted] = useState(false);
  const missingEnd = !endAt || endAt < todayIso();
  const assign = () => {
    setSubmitted(true);
    if (target && !missingEnd) onAssign({ targetProjectCode: target, mode, endAt });
  };
  return (
    <Sheet
      placement="center"
      title={t('access.missionTitle', { name: member.name })}
      subtitle={t(`access.type.${member.type}`) + (member.endAt ? ` · ${t('access.until', { date: member.endAt })}` : '')}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <FooterButton tone="danger" disabled={busy} onClick={onEnd}>{t('access.endMission')}</FooterButton>
            <FooterButton tone="ghost" disabled={busy} onClick={onPromote}>{t('access.promote')}</FooterButton>
          </div>
          <FooterButton busy={busy} disabled={!projects.length} onClick={assign}>
            {busy ? t('common.saving') : t(mode === 'transfer' ? 'access.transfer' : 'access.add')}
          </FooterButton>
        </div>
      )}
    >
      {projects.length === 0 ? (
        <p className="text-sm text-slate-600">{t('access.noOtherProject')}</p>
      ) : (
        <div className="space-y-3">
          <div>
            <label htmlFor="mission-target" className="mb-1 block text-xs font-semibold text-slate-700">{t('access.targetProject')}</label>
            <select id="mission-target" value={target} onChange={event => setTarget(event.target.value)} className={inputClass}>
              {projects.map(project => <option key={project.code} value={project.code}>{project.name} · {project.code}</option>)}
            </select>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-xs font-semibold text-slate-700">{t('access.modeLabel')}</legend>
            {['add', 'transfer'].map(option => (
              <label key={option} className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="mission-mode" value={option} checked={mode === option} onChange={() => setMode(option)} className="mt-0.5 h-4 w-4 text-indigo-600" />
                <span>
                  <span className="block font-semibold text-slate-900">{t(`access.mode.${option}`)}</span>
                  <span className="block text-xs text-slate-500">{t(`access.modeHint.${option}`)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor="mission-end" className="mb-1 block text-xs font-semibold text-slate-700">{t('access.endAt')}</label>
            <input id="mission-end" type="date" min={todayIso()} value={endAt} onChange={event => setEndAt(event.target.value)} className={inputClass} />
            {submitted && missingEnd && <p className="mt-1 text-xs font-semibold text-red-600" role="alert">{t('access.endAtRequired')}</p>}
          </div>
        </div>
      )}
    </Sheet>
  );
}
