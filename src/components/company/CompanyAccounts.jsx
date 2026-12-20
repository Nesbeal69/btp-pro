import { useState } from 'react';
import { Crown, Search, Users } from 'lucide-react';
import { ACCOUNT_FILTERS, accountStats, filterAccounts, initials } from '../../utils/companyWorkspace';

const ROLE_STYLES = {
  admin: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  conductor: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  teamLead: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  dispatcher: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  toolManager: 'bg-teal-50 text-teal-700 ring-teal-600/20',
  mission: 'bg-orange-50 text-orange-700 ring-orange-600/20',
};

const formatDate = (value, locale) => {
  const date = new Date(String(value).length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
};

// Comptes de l'entreprise, en lecture seule : rôles, chantiers, statut (actif / en attente).
// Les changements se font dans chaque chantier (bouton « Ouvrir » des cartes).
export default function CompanyAccounts({ t, accounts, loading = false, locale }) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const counts = accountStats(accounts);
  const visible = filterAccounts(accounts, { filter, search });

  return (
    <section aria-labelledby="company-accounts" className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 id="company-accounts" className="flex items-center gap-2 text-base font-black text-slate-900">
            <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" /> {t('companyView.accounts.title')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{t('companyView.accounts.subtitle')}</p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder={t('companyView.accounts.search')}
            aria-label={t('companyView.accounts.search')}
            className="block min-h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-base placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 sm:w-56 sm:text-sm"
          />
        </div>
      </div>

      <div role="tablist" aria-label={t('companyView.accounts.filterLabel')} className="mt-4 flex flex-wrap gap-1.5">
        {ACCOUNT_FILTERS.map(value => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${filter === value ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'}`}
          >
            {t(`companyView.accounts.filters.${value}`)} · {counts[value]}
          </button>
        ))}
      </div>

      <ul className="mt-3 divide-y divide-slate-100" aria-busy={loading}>
        {loading && !accounts.length && (
          <li className="py-3"><span aria-hidden="true" className="block h-8 w-1/2 animate-pulse rounded-md bg-slate-200" /></li>
        )}
        {visible.map(account => (
          <li key={account.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex min-w-0 items-start gap-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black ${account.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                {initials(account.name)}
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-slate-800">{account.name || t('companyView.unnamed')}</span>
                  {account.owner && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                      <Crown className="h-3 w-3" aria-hidden="true" /> {t('companyView.owner')}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                  {account.chantiers.map(item => item.name).join(' · ') || t('companyView.accounts.noSite')}
                </span>
                {(account.missionEnd || account.requestedAt) && (
                  <span className="mt-0.5 block text-[11px] text-slate-500">
                    {account.status === 'pending' && account.requestedAt
                      ? t('companyView.accounts.requestedOn', { date: formatDate(account.requestedAt, locale) })
                      : t('companyView.accounts.missionUntil', { date: formatDate(account.missionEnd, locale) })}
                  </span>
                )}
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              {account.roles.map(role => (
                <span key={role} className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${ROLE_STYLES[role]}`}>
                  {t(`companyView.accounts.roles.${role}`)}
                </span>
              ))}
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${account.status === 'pending' ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20' : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'}`}>
                {t(`companyView.accounts.status.${account.status}`)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {!loading && visible.length === 0 && (
        <p className="mt-2 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-6 text-center text-sm text-slate-500">{t('companyView.accounts.empty')}</p>
      )}
      <p className="mt-3 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">{t('companyView.accounts.readOnly')}</p>
    </section>
  );
}
