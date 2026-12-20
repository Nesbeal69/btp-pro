import { useEffect, useId, useState } from 'react';
import { AlertTriangle, CheckCircle2, MapPin, UserCheck, Users, Wrench } from 'lucide-react';
import { ConfirmSheet, SheetButton } from './EquipmentSheets';
import { MODE_CHOICES, EQUIPMENT_MODES, applyModeToCache, modeErrorKey } from './equipmentMode';

const MODE_ICONS = { [EQUIPMENT_MODES.PROJECT]: MapPin, [EQUIPMENT_MODES.ASSIGNEE]: UserCheck };

// Gestionnaires du parc de l'entreprise (companies.equipmentManagerUids, via setEquipmentManagers).
export function EquipmentManagersForm({ t, people, managerUids, busy = false, onSave }) {
  const [selected, setSelected] = useState(() => new Set(managerUids));
  const titleId = useId();
  const toggle = uid => setSelected(previous => {
    const next = new Set(previous);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    return next;
  });
  const dirty = selected.size !== managerUids.length || managerUids.some(uid => !selected.has(uid));
  return (
    <div aria-labelledby={titleId} className="space-y-2 border-t border-slate-100 pt-3">
      <p id={titleId} className="flex items-center gap-1.5 text-xs font-black text-slate-800">
        <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> {t('tools.settings.managers.title')}
      </p>
      <p className="text-xs text-slate-500">{t('tools.settings.managers.hint')}</p>
      {people.length === 0 ? <p className="text-xs italic text-slate-400">{t('tools.settings.managers.empty')}</p> : (
        <ul className="grid gap-1 sm:grid-cols-2">
          {people.map(person => (
            <li key={person.uid}>
              <label className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-700 hover:bg-slate-50">
                <input type="checkbox" data-manager={person.uid} checked={selected.has(person.uid)} onChange={() => toggle(person.uid)} className="h-4 w-4 accent-indigo-600" />
                <span className="truncate">{person.name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end">
        <SheetButton busy={busy} disabled={!dirty} onClick={() => onSave([...selected])}>{t('tools.settings.managers.save')}</SheetButton>
      </div>
    </div>
  );
}

// Alerte du changement de mode : prêts en cours et outils confiés (rien si aucun).
export function ModeChangeAlert({ t, activeLoans = 0, assignedTools = 0 }) {
  if (activeLoans <= 0 && assignedTools <= 0) return null;
  return (
    <span role="alert" data-confirm-alert className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {t('tools.settings.confirm.alert', { loans: activeLoans, assigned: assignedTools })}
    </span>
  );
}

// Paramètres de l'outillage dans « Entreprise / Projet » (administrateur d'entreprise) : mode de gestion,
// changement confirmé (prêts en cours et outils confiés signalés), gestionnaires du parc.
export default function EquipmentSettings({ t, projectCode, call, onNotify }) {
  const [setup, setSetup] = useState(null);
  const [holders, setHolders] = useState(null);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState('');
  const titleId = useId();

  useEffect(() => {
    if (!projectCode) return undefined;
    let cancelled = false;
    call('getEquipmentSetup', { projectCode })
      .then(result => { if (!cancelled) setSetup(result); })
      .catch(error => console.error('Paramètres outillage indisponibles :', error));
    return () => { cancelled = true; };
  }, [projectCode, call]);

  const companyId = setup?.canChooseMode ? setup.companyId : '';
  useEffect(() => {
    if (!companyId) return undefined;
    let cancelled = false;
    call('listEquipmentHolders', { companyId })
      .then(result => { if (!cancelled) setHolders(result); })
      .catch(error => console.error('Personnes de l\'entreprise indisponibles :', error));
    return () => { cancelled = true; };
  }, [companyId, call]);

  if (!setup?.canChooseMode) return null;
  const mode = setup.mode || null;

  const save = async (nextMode, confirm = false) => {
    setBusy('mode');
    try {
      const result = await call('setEquipmentMode', { mode: nextMode, companyId, ...(confirm ? { confirm: true } : {}) });
      applyModeToCache(companyId, result);
      setSetup(current => ({ ...current, mode: result.mode, effectiveMode: result.mode, needsOnboarding: false }));
      setPending(null);
      onNotify?.(t('tools.settings.saved'), 'success');
      return true;
    } catch (error) {
      if (error?.details?.reason === 'confirm-required') {
        setPending({ mode: nextMode, activeLoans: error.details.activeLoans || 0, assignedTools: error.details.assignedTools || 0 });
        return false;
      }
      onNotify?.(t(modeErrorKey(error)), 'error');
      return false;
    } finally {
      setBusy('');
    }
  };
  const saveManagers = async uids => {
    setBusy('managers');
    try {
      const result = await call('setEquipmentManagers', { uids });
      setHolders(current => ({ ...current, managerUids: result.uids }));
      onNotify?.(t('tools.settings.managers.saved'), 'success');
    } catch (error) {
      console.error('Gestionnaires du parc :', error);
      onNotify?.(t(error?.details?.reason === 'manager-not-member' ? 'tools.settings.managers.notMember' : 'tools.mode.errors.generic'), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <section aria-labelledby={titleId} data-equipment-settings className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Wrench className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-0">
          <h3 id={titleId} className="text-sm font-black text-slate-900">{t('tools.settings.title')}</h3>
          <p className="text-xs text-slate-500">{t('tools.settings.subtitle')}</p>
        </div>
      </div>
      <div role="radiogroup" aria-labelledby={titleId} className="grid gap-2 sm:grid-cols-2">
        {MODE_CHOICES.map(choice => {
          const Icon = MODE_ICONS[choice];
          const current = mode === choice;
          return (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={current}
              data-mode={choice}
              disabled={Boolean(busy) || current}
              onClick={() => save(choice)}
              className={`flex min-w-0 flex-col gap-1 rounded-xl border p-3 text-left transition disabled:cursor-default ${current ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-100' : 'border-slate-200 bg-white hover:border-indigo-300'}`}
            >
              <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Icon className={`h-4 w-4 ${current ? 'text-indigo-600' : 'text-slate-400'}`} aria-hidden="true" />
                {t(`tools.mode.onboarding.${choice}.title`)}
                {current && <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />{t('tools.settings.current')}</span>}
              </span>
              <span className="text-xs text-slate-600">{t(`tools.mode.onboarding.${choice}.description`)}</span>
            </button>
          );
        })}
      </div>
      {!mode && <p className="text-xs font-semibold text-slate-500">{t('tools.settings.none')}</p>}

      {holders && (
        <EquipmentManagersForm
          key={(holders.managerUids || []).join(',')}
          t={t}
          people={holders.people || []}
          managerUids={holders.managerUids || []}
          busy={busy === 'managers'}
          onSave={saveManagers}
        />
      )}

      {pending && (
        <ConfirmSheet
          t={t}
          title={t('tools.settings.confirm.title', { mode: t(`tools.mode.onboarding.${pending.mode}.title`) })}
          body={(
            <span className="block space-y-2">
              <span className="block">{t('tools.settings.confirm.body')}</span>
              <ModeChangeAlert t={t} activeLoans={pending.activeLoans} assignedTools={pending.assignedTools} />
            </span>
          )}
          confirmLabel={t('tools.settings.confirm.action')}
          onClose={() => setPending(null)}
          onConfirm={() => save(pending.mode, true)}
        />
      )}
    </section>
  );
}
