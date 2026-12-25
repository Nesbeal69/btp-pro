import { useState } from 'react';
import { ArrowRight, Building2, Loader2, UserCog } from 'lucide-react';
import { CHANTIER_FILTERS, filterChantiers } from '../../utils/companyWorkspace';
import { formatDay, startsLater } from '../../utils/projectOverview';
import { FOCUS, SECONDARY_BUTTON } from '../ui/focus';
import Panel from '../ui/Panel';
import SearchField from '../ui/SearchField';
import Segmented from '../ui/Segmented';

const TAG = 'inline-flex items-center whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-semibold';

function SiteStatus({ t, locale, today, site }) {
  if (site.status === 'archived') return <span className={`${TAG} border-slate-300 bg-slate-100 text-slate-700`}>{t('companyView.status.archived')}</span>;
  if (site.status === 'readonly') return <span className={`${TAG} border-amber-300 bg-amber-50 text-amber-900`}>{t('billing.readOnly.badge')}</span>;
  if (startsLater(site, today)) {
    return <span className={`${TAG} border-slate-300 bg-white text-slate-700`}>{t('companyPage.startsOn', { date: formatDay(site.plannedStartDate, locale) })}</span>;
  }
  return <span className={`${TAG} border-emerald-200 bg-emerald-50 text-emerald-800`}>{t('companyView.status.active')}</span>;
}

// Chantiers de l'entreprise : tableau dès la tablette, une carte par chantier sur téléphone.
// `sites` : lignes de listCompanyChantiers, ou chantiers déjà chargés pour un administrateur délégué (sans effectif ni
// responsables : ces colonnes ne sont alors pas affichées). Ouvrir bascule le chantier actif.
export default function CompanySites({
  t, locale, today, sites, detailed = true, loading = false, currentCode = '', opening = '', onOpen, onManageAdmins = null, description = '', action = null, children = null,
}) {
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const rows = filterChantiers(sites, { filter, search });
  const selectable = Boolean(onManageAdmins);
  const toggle = code => setSelected(current => {
    const next = new Set(current);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });
  const manage = codes => { setSelected(new Set()); onManageAdmins(codes); };
  const select = site => selectable && (
    <input
      type="checkbox"
      checked={selected.has(site.code)}
      onChange={() => toggle(site.code)}
      aria-label={t('companyView.select', { name: site.name })}
      className="h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600"
    />
  );
  const name = site => (
    <span className="min-w-0">
      <span className="block truncate text-sm font-bold text-slate-950">{site.name}</span>
      <span className="block truncate text-xs text-slate-600">{[site.city, site.code].filter(Boolean).join(' · ')}</span>
    </span>
  );
  const lead = site => {
    const [first, ...others] = site.admins || [];
    return first ? `${first.name || t('companyView.unnamed')}${others.length ? ` +${others.length}` : ''}` : '—';
  };
  const pending = site => (site.pendingCount > 0
    ? <span className={`${TAG} border-amber-300 bg-amber-50 text-amber-900`}>{site.pendingCount}</span>
    : <span className="text-slate-600">0</span>);
  const actions = site => (
    <span className="flex items-center justify-end gap-1.5">
      {selectable && (
        <button type="button" onClick={() => manage([site.code])} title={t('companyView.manageAdmins')} aria-label={`${t('companyView.manageAdmins')} : ${site.name}`} className={`app-icon flex h-11 w-11 items-center justify-center md:h-8 md:w-8 ${FOCUS}`}>
          <UserCog className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      <button type="button" onClick={() => onOpen(site.code)} disabled={Boolean(opening)} aria-label={`${t('common.open')} : ${site.name}`} className={SECONDARY_BUTTON}>
        {t('common.open')} {opening === site.code ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
      </button>
    </span>
  );

  return (
    <Panel id="company-sites" icon={Building2} title={t('companyView.sitesTitle')} description={description} action={action}>
      {children}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented quiet label={t('companyView.filterLabel')} value={filter} onChange={setFilter} options={CHANTIER_FILTERS.map(id => ({ id, text: t(`companyView.filters.${id}`) }))} />
        <SearchField value={search} onChange={setSearch} label={t('companyView.search')} />
        {selected.size > 0 && (
          <button type="button" onClick={() => manage([...selected])} className={SECONDARY_BUTTON}>
            <UserCog className="h-4 w-4" aria-hidden="true" /> {t('companyView.manageAdmins')} ({selected.size})
          </button>
        )}
      </div>

      {loading && <div aria-hidden="true" className="space-y-2">{[0, 1, 2].map(index => <span key={index} className="block h-11 animate-pulse rounded-md bg-slate-100" />)}</div>}
      {!loading && rows.length === 0 && <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">{t('companyView.empty')}</p>}
      {!loading && rows.length > 0 && (
        <>
          <table className="hidden w-full text-left text-[13px] md:table">
            <thead className="border-y border-slate-200 bg-(--app-head) text-xs text-slate-600">
              <tr>
                <th scope="col" className="px-2 py-2 font-semibold">{t('companyPage.columns.site')}</th>
                {detailed && <th scope="col" className="hidden px-2 py-2 font-semibold xl:table-cell">{t('companyPage.columns.lead')}</th>}
                {detailed && <th scope="col" className="px-2 py-2 text-right font-semibold">{t('companyPage.columns.members')}</th>}
                {detailed && <th scope="col" className="px-2 py-2 text-right font-semibold">{t('companyPage.columns.pending')}</th>}
                <th scope="col" className="px-2 py-2 font-semibold">{t('common.status')}</th>
                <th scope="col" className="px-2 py-2"><span className="sr-only">{t('common.open')}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map(site => (
                <tr key={site.code} data-site={site.code} aria-current={site.code === currentCode ? 'true' : undefined} className={site.code === currentCode ? 'bg-blue-50/60' : ''}>
                  <td className="max-w-0 px-2 py-1.5 md:w-2/5"><span className="flex items-center gap-2.5">{select(site)}{name(site)}</span></td>
                  {detailed && <td className="hidden max-w-40 truncate px-2 py-1.5 text-slate-800 xl:table-cell">{lead(site)}</td>}
                  {detailed && <td className="px-2 py-1.5 text-right tabular-nums text-slate-800">{site.memberCount}</td>}
                  {detailed && <td className="px-2 py-1.5 text-right tabular-nums">{pending(site)}</td>}
                  <td className="px-2 py-1.5"><SiteStatus t={t} locale={locale} today={today} site={site} /></td>
                  <td className="px-2 py-1.5">{actions(site)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y divide-slate-200 md:hidden">
            {rows.map(site => (
              <li key={site.code} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2.5">{select(site)}{name(site)}<span className="ml-auto shrink-0"><SiteStatus t={t} locale={locale} today={today} site={site} /></span></div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {detailed && (
                    <p className="text-[13px] text-slate-700">
                      {t('companyView.members', { count: site.memberCount })}
                      {site.pendingCount > 0 && <span className="font-semibold text-amber-900"> · {t('companyView.pendingCount', { count: site.pendingCount })}</span>}
                    </p>
                  )}
                  {actions(site)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
