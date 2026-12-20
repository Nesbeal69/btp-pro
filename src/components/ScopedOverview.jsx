import { useState } from 'react';
import { ArrowRightLeft, Building2, Loader2, MapPin, Warehouse } from 'lucide-react';
import { ACTIVE_SCOPE, ALL_SCOPE, DEPOT_SCOPE, canKeepAssignee, scopeRow, transferTargets } from '../utils/dataScope';

// Filtre multi-chantiers et vue d'ensemble en lecture (badge chantier sur chaque ligne).
// « Ce chantier » garde l'onglet habituel ; les autres choix affichent cette vue. Les actions restent sur
// le chantier actif, sauf le transfert d'un outil (Cloud Function transferEquipment, contrôles serveur).

function choiceLabel(t, choice) {
  if (choice.value === ACTIVE_SCOPE) return t('dataScope.active');
  if (choice.value === ALL_SCOPE) return t('dataScope.all');
  if (choice.value === DEPOT_SCOPE) return t('dataScope.depot');
  return choice.name || choice.value;
}

export function ScopeBar({ t, kind, choices, value, onChange }) {
  if (!choices.length) return null;
  const id = `scope-${kind}`;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <Building2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
      <label htmlFor={id} className="text-xs font-bold text-slate-700">{t('dataScope.label')}</label>
      <select
        id={id}
        value={value}
        onChange={event => onChange(event.target.value)}
        className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-200"
      >
        {choices.map(choice => <option key={choice.value} value={choice.value}>{choiceLabel(t, choice)}</option>)}
      </select>
      {value !== ACTIVE_SCOPE && <span className="text-xs text-slate-500">{t('dataScope.readOnlyHint')}</span>}
    </div>
  );
}

function Badge({ t, row }) {
  return (
    <span className={`inline-flex max-w-[14rem] items-center gap-1 truncate rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
      row.depot ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-indigo-200 bg-indigo-50 text-indigo-700'
    }`}>
      {row.depot ? <Warehouse className="h-3 w-3" aria-hidden="true" /> : <MapPin className="h-3 w-3" aria-hidden="true" />}
      <span className="truncate">{row.depot ? t('dataScope.depot') : row.badge}</span>
    </span>
  );
}

function TransferControl({ t, row, targets, busy, onTransfer }) {
  const [target, setTarget] = useState('');
  const [keepAssignee, setKeepAssignee] = useState(false);
  if (!targets.length) return null;
  const canKeep = canKeepAssignee(row, target);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <label className="sr-only" htmlFor={`transfer-${row.id}`}>{t('dataScope.transferTo')}</label>
      <select
        id={`transfer-${row.id}`}
        value={target}
        onChange={event => setTarget(event.target.value)}
        className="min-h-9 max-w-[11rem] rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-700"
      >
        <option value="">{t('dataScope.transferTo')}</option>
        {targets.map(choice => <option key={choice.value} value={choice.value}>{choiceLabel(t, choice)}</option>)}
      </select>
      <button
        type="button"
        disabled={!target || busy}
        onClick={() => onTransfer(row, target, canKeep && keepAssignee)}
        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-bold text-white disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />}
        {t('dataScope.transfer')}
      </button>
      {canKeep && (
        <label className="flex basis-full items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          <input type="checkbox" checked={keepAssignee} onChange={event => setKeepAssignee(event.target.checked)} className="h-3.5 w-3.5 accent-indigo-600" />
          {t('dataScope.keepAssignee')}
        </label>
      )}
    </div>
  );
}

export default function ScopedOverview({
  t, kind, documents = [], loading = false, error = false, projectNames = new Map(),
  managed = [], depotCompanyId = '', canTransfer = false, busyId = '', onTransfer,
}) {
  const rows = documents.map(item => scopeRow(kind, item, projectNames))
    .sort((a, b) => (a.depot === b.depot ? 0 : a.depot ? 1 : -1) || a.badge.localeCompare(b.badge, 'fr') || a.title.localeCompare(b.title, 'fr'));
  if (loading) {
    return <p className="flex items-center gap-2 rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t('dataScope.loading')}</p>;
  }
  if (error) return <p className="rounded-2xl bg-red-50 p-6 text-sm font-semibold text-red-700" role="alert">{t('dataScope.error')}</p>;
  if (!rows.length) return <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">{t(`dataScope.empty.${kind}`)}</p>;
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {rows.map(row => (
        <li key={row.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge t={t} row={row} />
              {row.status && <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{row.status}</span>}
            </div>
            <p className="truncate text-sm font-bold text-slate-900">{row.title || t('dataScope.untitled')}</p>
            {row.detail && <p className="truncate text-xs text-slate-500">{row.detail}</p>}
          </div>
          {kind === 'tools' && canTransfer && onTransfer && (
            <TransferControl t={t} row={row} targets={transferTargets(row, { managed, depotCompanyId })} busy={busyId === row.id} onTransfer={onTransfer} />
          )}
        </li>
      ))}
    </ul>
  );
}

// Chantier d'une création / demande : pré-rempli sur le chantier actif, verrouillé s'il n'y en a qu'un.
// Avec plusieurs chantiers et `onChange`, le choix bascule sur le chantier choisi (le formulaire est
// rouvert avec son brouillon). Sans `onChange` : affichage seul, avec une aide.
export function ProjectField({ t, activeCode, projects = [], onChange, hint = '' }) {
  const active = projects.find(project => project.code === activeCode);
  const label = active ? `${active.name} · ${active.code}` : activeCode;
  const selectable = Boolean(onChange) && projects.length > 1;
  return (
    <div>
      <p className="mb-1 block text-xs font-bold text-slate-700">{t('dataScope.projectField')}</p>
      {selectable ? (
        <select
          aria-label={t('dataScope.projectField')}
          value={activeCode}
          onChange={event => onChange(event.target.value)}
          className="w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-800"
        >
          {projects.map(project => <option key={project.code} value={project.code}>{project.name} · {project.code}</option>)}
        </select>
      ) : (
        <p className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 text-sm font-semibold text-slate-700" aria-readonly="true">
          <MapPin className="h-4 w-4 text-slate-500" aria-hidden="true" /> {label}
        </p>
      )}
      {(selectable || hint) && <p className="mt-1 text-xs text-slate-500">{selectable ? t('dataScope.projectFieldSwitch') : hint}</p>}
    </div>
  );
}
