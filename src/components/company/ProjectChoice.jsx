import { useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { companyErrorKey } from '../../utils/companyWorkspace';
import { FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import Panel from '../ui/Panel';

// Fin d'un abonnement : chantiers à garder actifs dans la limite de la formule. Les autres passent en lecture seule à la
// date `lockAt` (serveur, functions/projectLock.js) ; rien n'est supprimé. `choice` null : panneau absent.
export default function ProjectChoice({ t, locale, choice, sites, canChoose, onChoose, onUpgrade = null, onNotify }) {
  const candidates = sites.filter(site => site.status !== 'archived');
  // Avant l'échéance et sans choix enregistré : rien n'est coché, pour ne pas laisser croire à un choix déjà fait.
  const [selected, setSelected] = useState(() => new Set(choice.kept.length ? choice.kept
    : choice.lockAt ? [] : candidates.filter(site => site.status === 'active').slice(0, choice.limit).map(site => site.code)));
  const [busy, setBusy] = useState(false);
  const single = choice.limit === 1;
  const full = selected.size >= choice.limit;
  const toggle = code => setSelected(current => {
    if (single) return new Set([code]);
    const next = new Set(current);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });
  const save = async () => {
    setBusy(true);
    try {
      await onChoose([...selected]);
    } catch (error) {
      console.error('Choix des chantiers actifs :', error);
      onNotify(t(companyErrorKey(error)), 'error');
    } finally {
      setBusy(false);
    }
  };
  const date = choice.lockAt && new Date(choice.lockAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <Panel id="company-choice" icon={Lock} title={t('companyPage.choice.title')}>
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
        {date ? t('companyPage.choice.pending', { limit: choice.limit, date }) : t('companyPage.choice.locked', { limit: choice.limit, count: choice.readOnly })}
        {date && choice.kept.length === 0 && ` ${t('companyPage.choice.auto')}`}
        {' '}{t('companyPage.choice.kept')}
      </p>
      <fieldset disabled={!canChoose || busy} className="mt-3">
        <legend className="text-[13px] font-semibold text-slate-800">{t('companyPage.choice.legend', { limit: choice.limit })}</legend>
        <ul className="mt-1 divide-y divide-slate-200">
          {candidates.map(site => (
            <li key={site.code}>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 py-1.5 text-sm text-slate-950">
                <input
                  type={single ? 'radio' : 'checkbox'}
                  name="active-chantier"
                  checked={selected.has(site.code)}
                  disabled={!single && full && !selected.has(site.code)}
                  onChange={() => toggle(site.code)}
                  className={`h-4 w-4 shrink-0 accent-blue-600 ${FOCUS}`}
                />
                <span className="min-w-0 flex-1 truncate font-semibold">{site.name}</span>
                {site.status === 'readonly' && <span className="shrink-0 text-xs text-slate-600">{t('billing.readOnly.badge')}</span>}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={!canChoose || busy || selected.size === 0} className={PRIMARY_BUTTON}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} {t('companyPage.choice.save')}
        </button>
        {onUpgrade && <button type="button" onClick={onUpgrade} className={SECONDARY_BUTTON}>{t('companySite.plan.upgrade')}</button>}
      </div>
    </Panel>
  );
}
