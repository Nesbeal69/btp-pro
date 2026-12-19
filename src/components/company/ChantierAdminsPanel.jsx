import { useState } from 'react';
import { Check, Crown, Loader2, Search, ShieldCheck, UserCog } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { companyErrorKey, delegationCandidates, isProRequiredError } from '../../utils/companyWorkspace';

const ACTIONS = Object.freeze(['grant', 'revoke']);

function CheckRow({ checked, disabled = false, onToggle, children }) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors ${
      checked ? 'border-indigo-300 bg-indigo-50/70' : 'border-slate-200 bg-white hover:border-slate-300'
    } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <input type="checkbox" className="sr-only" checked={checked} disabled={disabled} onChange={onToggle} />
      <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
        checked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-transparent'
      }`}
      >
        <Check className="h-3 w-3" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

const toggle = (set, value) => {
  const next = new Set(set);
  if (next.has(value)) next.delete(value); else next.add(value);
  return next;
};

// Nommer ou retirer des administrateurs sur 1, plusieurs ou tous les chantiers de l'entreprise.
// « Tous les chantiers » (propriétaire seulement) = rôle administrateur d'entreprise, chantiers futurs compris.
// `onSubmit({ userUids, target, action })` : appel de setChantierAdmins ; rejette en cas de refus serveur.
// `onUpgrade` (facultatif) : ouvre l'abonnement quand la délégation est refusée faute de formule Pro.
export default function ChantierAdminsPanel({
  t, people, chantiers, isOwner, initialCodes = [], initialScope = 'some', onSubmit, onClose, onUpgrade = null,
}) {
  const [action, setAction] = useState('grant');
  const [scope, setScope] = useState(isOwner ? initialScope : 'some');
  const [userUids, setUserUids] = useState(() => new Set());
  const [codes, setCodes] = useState(() => new Set(initialCodes));
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [proRequired, setProRequired] = useState(false);

  const needle = search.trim().toLowerCase();
  const candidates = delegationCandidates(people, action)
    .filter(person => !needle || String(person.name || '').toLowerCase().includes(needle));
  const selectedUsers = [...userUids].filter(uid => delegationCandidates(people, action).some(person => person.uid === uid));
  const chantierCount = scope === 'all' ? chantiers.length : codes.size;
  const ready = selectedUsers.length > 0 && (scope === 'all' || codes.size > 0);
  const activeCodes = chantiers.filter(chantier => chantier.status === 'active').map(chantier => chantier.code);

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    setProRequired(false);
    try {
      await onSubmit({
        userUids: selectedUsers,
        target: scope === 'all' ? 'all' : { projectCodes: [...codes] },
        action,
      });
    } catch (submitError) {
      console.error('Délégation des administrateurs :', submitError);
      setError(t(companyErrorKey(submitError)));
      setProRequired(isProRequiredError(submitError));
      setBusy(false);
    }
  };

  return (
    <Sheet
      placement="wide"
      tone="brand"
      icon={UserCog}
      title={t('companyView.admins.title')}
      subtitle={t('companyView.admins.subtitle')}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      headerExtra={(
        <div role="radiogroup" aria-label={t('companyView.admins.actionLabel')} className="flex w-fit rounded-xl bg-white/10 p-1 ring-1 ring-inset ring-white/15">
          {ACTIONS.map(value => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={action === value}
              onClick={() => { setAction(value); setError(''); }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${action === value ? 'bg-white text-indigo-900 shadow-sm' : 'text-blue-100 hover:text-white'}`}
            >
              {t(`companyView.admins.actions.${value}`)}
            </button>
          ))}
        </div>
      )}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-600" aria-live="polite">
            {t('companyView.admins.summary', { people: selectedUsers.length, chantiers: chantierCount })}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} disabled={busy} className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 disabled:opacity-60">
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!ready || busy}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                action === 'revoke' ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t(`companyView.admins.confirm.${action}`)}
            </button>
          </div>
        </div>
      )}
    >
      <section aria-labelledby="admins-people">
        <h4 id="admins-people" className="text-xs font-black uppercase tracking-wide text-slate-500">{t('companyView.admins.people')}</h4>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder={t('companyView.admins.searchPeople')}
            aria-label={t('companyView.admins.searchPeople')}
            className="block min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 sm:text-sm"
          />
        </div>
        <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
          {candidates.length === 0 && <p className="px-1 py-3 text-xs text-slate-500">{t('companyView.admins.noPeople')}</p>}
          {candidates.map(person => (
            <CheckRow key={person.uid} checked={userUids.has(person.uid)} onToggle={() => setUserUids(current => toggle(current, person.uid))}>
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-semibold text-slate-800">{person.name || t('companyView.unnamed')}</span>
                {person.owner && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    <Crown className="h-3 w-3" aria-hidden="true" /> {t('companyView.owner')}
                  </span>
                )}
                {person.companyAdmin && !person.owner && (
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{t('companyView.allSitesAdmin')}</span>
                )}
              </span>
            </CheckRow>
          ))}
        </div>
      </section>

      <section aria-labelledby="admins-target" className="border-t border-slate-100 pt-4">
        <h4 id="admins-target" className="text-xs font-black uppercase tracking-wide text-slate-500">{t('companyView.admins.target')}</h4>
        <div role="radiogroup" aria-labelledby="admins-target" className="mt-2 grid gap-2 sm:grid-cols-2">
          {['some', 'all'].map(value => {
            const disabled = value === 'all' && !isOwner;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={scope === value}
                disabled={disabled}
                onClick={() => setScope(value)}
                className={`rounded-xl border-2 px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  scope === value ? 'border-indigo-600 bg-indigo-50/60' : 'border-slate-200 hover:border-indigo-300'
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  {value === 'all' && <ShieldCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />}
                  {t(`companyView.admins.scope.${value}`)}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                  {disabled ? t('companyView.admins.ownerOnly') : t(`companyView.admins.scope.${value}Hint`)}
                </span>
              </button>
            );
          })}
        </div>
        {scope === 'some' && (
          <>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">{t('companyView.admins.selectedSites', { count: codes.size })}</span>
              <button
                type="button"
                onClick={() => setCodes(current => (activeCodes.every(code => current.has(code)) ? new Set() : new Set(activeCodes)))}
                className="rounded-lg px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
              >
                {t('companyView.admins.allActive')}
              </button>
            </div>
            <div className="mt-1.5 max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
              {chantiers.map(chantier => (
                <CheckRow key={chantier.code} checked={codes.has(chantier.code)} onToggle={() => setCodes(current => toggle(current, chantier.code))}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold text-slate-800">{chantier.name}</span>
                    {chantier.status === 'archived' && (
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">{t('companyView.status.archived')}</span>
                    )}
                  </span>
                </CheckRow>
              ))}
            </div>
          </>
        )}
        {scope === 'all' && (
          <p className="mt-3 rounded-xl bg-indigo-50 px-3 py-2.5 text-xs leading-relaxed text-indigo-900 ring-1 ring-indigo-200">
            {t(action === 'grant' ? 'companyView.admins.allGrantNote' : 'companyView.admins.allRevokeNote')}
          </p>
        )}
      </section>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
          <p className="min-w-0 flex-1">{error}</p>
          {proRequired && onUpgrade && (
            <button type="button" onClick={onUpgrade} className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">
              {t('billing.goPro')}
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
