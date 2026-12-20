import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, ArrowLeft, ArrowRight, Building2, Clock, CreditCard, Crown, Loader2, MapPin, RefreshCw, Search, ShieldCheck,
  UserCog, Users, X,
} from 'lucide-react';
import ChantierAdminsPanel from '../components/company/ChantierAdminsPanel';
import CompanyAccounts from '../components/company/CompanyAccounts';
import ConfirmSheet from '../components/ConfirmSheet';
import { CHANTIER_FILTERS, companyAccounts, companyErrorKey, delegationNotice, filterChantiers, initials, workspaceStats } from '../utils/companyWorkspace';

function Skeleton({ className = '' }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-md bg-slate-200 ${className}`} />;
}

function ChantierSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4" aria-hidden="true">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="mt-2 h-3 w-1/3" />
      <div className="mt-5 flex gap-2"><Skeleton className="h-5 w-14 rounded-full" /><Skeleton className="h-5 w-12 rounded-full" /></div>
      <Skeleton className="mt-5 h-10 w-full rounded-xl" />
    </div>
  );
}

function Avatars({ t, admins }) {
  const shown = admins.slice(0, 3);
  return (
    <div className="flex items-center" aria-label={t('companyView.adminsCount', { count: admins.length })}>
      {shown.map(admin => (
        <span
          key={admin.uid}
          title={admin.name}
          className={`-ml-1 flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-black ring-2 ring-white first:ml-0 ${
            admin.locked ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-700'
          }`}
        >
          {initials(admin.name)}
        </span>
      ))}
      {admins.length > shown.length && (
        <span className="-ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 ring-2 ring-white">
          +{admins.length - shown.length}
        </span>
      )}
    </div>
  );
}

export function ChantierCard({ t, chantier, selected, onToggle, opening, onOpen, onManage }) {
  const archived = chantier.status === 'archived';
  return (
    <article className={`group flex flex-col rounded-2xl border bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transform-none ${
      selected ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-200 hover:border-slate-300'
    }`}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          aria-label={t('companyView.select', { name: chantier.name })}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-indigo-600"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-black text-slate-900">{chantier.name}</h3>
          <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] text-slate-500">
            {chantier.city && <><MapPin className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="truncate">{chantier.city}</span><span aria-hidden="true">·</span></>}
            <span className="font-mono">{chantier.code}</span>
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${archived ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'}`}>
          {t(`companyView.status.${chantier.status}`)}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${chantier.billingPlan === 'pro' ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20' : 'bg-slate-100 text-slate-600'}`}>
          {t(`billing.plans.${chantier.billingPlan === 'pro' ? 'pro' : 'essentiel'}.name`)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
          <Users className="h-3 w-3" aria-hidden="true" /> {t('companyView.members', { count: chantier.memberCount })}
        </span>
        {chantier.pendingCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/20">
            <Clock className="h-3 w-3" aria-hidden="true" /> {t('companyView.pendingCount', { count: chantier.pendingCount })}
          </span>
        )}
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <Avatars t={t} admins={chantier.admins} />
        <button type="button" onClick={onManage} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-50">
          <UserCog className="h-3.5 w-3.5" aria-hidden="true" /> {t('companyView.manageAdmins')}
        </button>
      </div>
      <button
        type="button"
        onClick={onOpen}
        disabled={Boolean(opening)}
        className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:opacity-60"
      >
        {opening === chantier.code ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {t('companyView.openDashboard')}
        {opening !== chantier.code && <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
      </button>
    </article>
  );
}

// Vue Entreprise (/entreprise) : chantiers de l'entreprise, statut, accès au tableau de bord de chacun
// (isolé par chantier) et délégation d'administrateurs. Réservée aux administrateurs d'entreprise.
// `onOpenChantier(code)` : accès (ensureCompanyAccess) puis bascule sur le chantier ; rejette en cas d'échec.
export default function CompanyWorkspace({ t, locale, company, callFunction, onOpenChantier, onBack, onOpenBilling }) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [panel, setPanel] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [opening, setOpening] = useState('');
  const [notice, setNotice] = useState(null);
  const callRef = useRef(callFunction);

  useEffect(() => {
    let cancelled = false;
    callRef.current('listCompanyChantiers', {})
      .then(data => { if (!cancelled) setState({ loading: false, data, error: '' }); })
      .catch(loadError => {
        console.error('Vue Entreprise :', loadError);
        if (!cancelled) setState(current => ({ ...current, loading: false, error: companyErrorKey(loadError) }));
      });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const reload = () => { setState(current => ({ ...current, loading: true })); setReloadKey(key => key + 1); };
  const data = state.data;
  const stats = workspaceStats(data);
  const visible = filterChantiers(data?.chantiers, { filter, search });
  const isOwner = data?.me?.isOwner === true;
  const companyAdmins = (data?.people || []).filter(person => person.companyAdmin);
  const accounts = companyAccounts(data);
  const plan = data?.company?.plan === 'pro' ? 'pro' : 'essentiel';
  const name = data?.company?.name || company?.name || '';

  const delegate = async payload => {
    const result = await callFunction('setChantierAdmins', payload);
    setPanel(null);
    setSelected(new Set());
    const notice = delegationNotice({ action: payload.action, ...result });
    setNotice({ tone: 'success', text: t(notice.key, { count: notice.count }) });
    reload();
  };

  const open = async code => {
    if (opening) return;
    setOpening(code);
    setNotice(null);
    try {
      await onOpenChantier(code);
    } catch (openError) {
      console.error('Ouverture du chantier :', openError);
      setNotice({ tone: 'error', text: t(companyErrorKey(openError)) });
      setOpening('');
    }
  };

  const confirmRevoke = async () => {
    setRevokeBusy(true);
    try {
      await delegate({ userUids: [revoking.uid], target: 'all', action: 'revoke' });
      setRevoking(null);
    } catch (revokeError) {
      console.error('Retrait administrateur :', revokeError);
      setRevoking(null);
      setNotice({ tone: 'error', text: t(companyErrorKey(revokeError)) });
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className="relative overflow-hidden bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative mx-auto w-full max-w-6xl px-4 pb-6 pt-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-100 transition hover:bg-white/10 hover:text-white">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t('companyView.back')}
            </button>
            {onOpenBilling && (
              <button type="button" onClick={onOpenBilling} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/15 transition hover:bg-white/20">
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" /> {t('billing.subscription.menu')}
              </button>
            )}
          </div>
          <div className="mt-4 flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-inset ring-white/20">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">{t('scope.companyWorkspace')}</p>
              {name || !state.loading
                ? <h1 className="truncate text-xl font-black tracking-tight sm:text-2xl">{name || t('scope.companyWorkspace')}</h1>
                : <span aria-hidden="true" className="mt-1 block h-7 w-56 animate-pulse rounded-lg bg-white/20" />}
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {[
              ['plan', t(`billing.plans.${plan}.name`)],
              ['active', stats.active],
              ['archived', stats.archived],
              ['admins', stats.companyAdmins],
            ].map(([key, value]) => (
              <div key={key} className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-inset ring-white/10">
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-blue-200">{t(`companyView.stats.${key}`)}</dt>
                <dd className="text-base font-black">{state.loading && !data ? <span className="inline-block h-5 w-8 animate-pulse rounded bg-white/20 align-middle" /> : value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {notice && (
          <div role={notice.tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm ring-1 onboarding-step-in ${
            notice.tone === 'error' ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-emerald-50 text-emerald-900 ring-emerald-200'
          }`}
          >
            <span className="flex-1">{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label={t('common.close')} className="rounded-md p-0.5 opacity-70 hover:opacity-100">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {state.error && !data ? (
          <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white px-6 py-10 text-center">
            <AlertCircle className="h-8 w-8 text-red-500" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-800">{t(state.error)}</p>
            <button type="button" onClick={reload} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> {t('companyView.retry')}
            </button>
          </div>
        ) : (
          <>
            <section aria-labelledby="company-sites">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 id="company-sites" className="text-lg font-black text-slate-900">{t('companyView.sitesTitle')}</h2>
                  {data ? <p className="text-xs text-slate-500">{t('companyView.sitesSubtitle', { count: stats.accessible })}</p> : <Skeleton className="mt-1 h-3 w-48" />}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div role="tablist" aria-label={t('companyView.filterLabel')} className="flex rounded-xl bg-white p-1 ring-1 ring-slate-200">
                    {CHANTIER_FILTERS.map(value => (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={filter === value}
                        onClick={() => setFilter(value)}
                        className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${filter === value ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'}`}
                      >
                        {t(`companyView.filters.${value}`)}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      type="search"
                      value={search}
                      onChange={event => setSearch(event.target.value)}
                      placeholder={t('companyView.search')}
                      aria-label={t('companyView.search')}
                      className="block min-h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-base placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 sm:w-56 sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              {selected.size > 0 && (
                <div className="sticky top-2 z-10 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-white shadow-lg onboarding-step-in">
                  <span className="text-xs font-semibold">{t('companyView.selectedCount', { count: selected.size })}</span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setSelected(new Set())} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white">
                      {t('common.cancel')}
                    </button>
                    <button type="button" onClick={() => setPanel({ codes: [...selected], scope: 'some' })} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-indigo-50">
                      <UserCog className="h-3.5 w-3.5" aria-hidden="true" /> {t('companyView.manageAdmins')}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy={state.loading}>
                {state.loading && !data
                  ? Array.from({ length: 3 }, (_, index) => <ChantierSkeleton key={index} />)
                  : visible.map(chantier => (
                    <ChantierCard
                      key={chantier.code}
                      t={t}
                      chantier={chantier}
                      selected={selected.has(chantier.code)}
                      onToggle={() => setSelected(current => {
                        const next = new Set(current);
                        if (next.has(chantier.code)) next.delete(chantier.code); else next.add(chantier.code);
                        return next;
                      })}
                      opening={opening}
                      onOpen={() => open(chantier.code)}
                      onManage={() => setPanel({ codes: [chantier.code], scope: 'some' })}
                    />
                  ))}
              </div>
              {!state.loading && data && visible.length === 0 && (
                <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-8 text-center text-sm text-slate-500">{t('companyView.empty')}</p>
              )}
            </section>

            <section aria-labelledby="company-admins" className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="company-admins" className="flex items-center gap-2 text-base font-black text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" /> {t('companyView.companyAdminsTitle')}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">{t('companyView.companyAdminsSubtitle')}</p>
                </div>
                {isOwner && (
                  <button type="button" onClick={() => setPanel({ codes: [], scope: 'all' })} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700">
                    <UserCog className="h-4 w-4" aria-hidden="true" /> {t('companyView.addCompanyAdmin')}
                  </button>
                )}
              </div>
              {data && plan !== 'pro' && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-900 ring-1 ring-inset ring-indigo-200">
                  <p className="min-w-0 flex-1">{t('companyView.delegationPro')}</p>
                  {onOpenBilling && (
                    <button type="button" onClick={onOpenBilling} className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">
                      {t('billing.goPro')}
                    </button>
                  )}
                </div>
              )}
              <ul className="mt-4 divide-y divide-slate-100">
                {state.loading && !data && <li className="py-3"><Skeleton className="h-8 w-1/2" /></li>}
                {companyAdmins.map(person => (
                  <li key={person.uid} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black ${person.owner ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-700'}`}>
                        {initials(person.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-800">{person.name || t('companyView.unnamed')}</span>
                        <span className="flex items-center gap-1 text-[11px] text-slate-500">
                          {person.owner && <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />}
                          {t(person.owner ? 'companyView.owner' : 'companyView.allSitesAdmin')}
                        </span>
                      </span>
                    </span>
                    {isOwner && !person.owner && (
                      <button type="button" onClick={() => setRevoking(person)} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">
                        {t('companyView.revoke')}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <CompanyAccounts t={t} locale={locale} accounts={accounts} loading={state.loading} />
          </>
        )}
      </main>

      {panel && data && (
        <ChantierAdminsPanel
          t={t}
          people={data.people}
          chantiers={data.chantiers}
          isOwner={isOwner}
          initialCodes={panel.codes}
          initialScope={panel.scope}
          onSubmit={delegate}
          onClose={() => setPanel(null)}
          onUpgrade={onOpenBilling}
        />
      )}
      {revoking && (
        <ConfirmSheet
          t={t}
          danger
          busy={revokeBusy}
          title={t('companyView.revokeTitle', { name: revoking.name })}
          body={t('companyView.revokeBody')}
          confirmLabel={t('companyView.revoke')}
          onConfirm={confirmRevoke}
          onCancel={() => setRevoking(null)}
        />
      )}
    </div>
  );
}
