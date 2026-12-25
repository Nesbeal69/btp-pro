import { useState } from 'react';
import { Building2, CreditCard, Clock, Crown, FileText, HardDrive, Lock, Pencil, Plus, RefreshCw, ShieldCheck, UserCog, Users, Warehouse } from 'lucide-react';
import { formatBytes } from '../documents/documentsModel';
import { hasFullPlan } from '../../utils/billingPlans';
import { subscriptionView } from '../../utils/billingSubscription';
import { companyInitials, companyProfileFromCompany, formatSiret, identityIsFallback } from '../../utils/companyProfile';
import { companyAccounts, companyErrorKey, delegationNotice, workspaceStats } from '../../utils/companyWorkspace';
import ConfirmSheet from '../ConfirmSheet';
import { DANGER_BUTTON, FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import { InfoValue, Logo } from '../ui/InfoValue';
import PageHeader from '../ui/PageHeader';
import Panel from '../ui/Panel';
import StatStrip from '../ui/StatStrip';
import ChantierAdminsPanel from './ChantierAdminsPanel';
import CompanyAccounts from './CompanyAccounts';
import CompanyProfileForm from './CompanyProfileForm';
import CompanySites from './CompanySites';
import ProjectChoice from './ProjectChoice';

function Identity({ t, company, canEdit, onSave, onNotify }) {
  const [editing, setEditing] = useState(false);
  const profile = companyProfileFromCompany(company);
  const empty = t('companySite.project.empty');
  return (
    <Panel
      id="company-identity"
      icon={FileText}
      title={t('companySite.company.title')}
      description={t('companySite.company.subtitle')}
      action={canEdit && !editing && (
        <button type="button" onClick={() => setEditing(true)} className={SECONDARY_BUTTON}>
          <Pencil className="h-4 w-4" aria-hidden="true" /> {t('common.edit')}
        </button>
      )}
    >
      {editing ? <CompanyProfileForm t={t} company={company} onSave={onSave} onNotify={onNotify} onClose={() => setEditing(false)} /> : (
        <div className="flex flex-col gap-4 sm:flex-row">
          <Logo logo={profile.logo} initials={companyInitials(profile.name)} />
          <dl className="grid min-w-0 flex-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            <InfoValue label={t('companySite.company.name')} value={profile.name} empty={empty} />
            <InfoValue label={profile.siret.length === 9 ? 'SIREN' : 'SIRET'} value={formatSiret(profile.siret)} empty={empty} />
            <InfoValue wrap label={t('companySite.company.address')} value={profile.address} empty={empty} />
            <InfoValue wrap label={t('companySite.company.contactTitle')} value={[profile.phone, profile.email].filter(Boolean).join('\n')} empty={empty} />
          </dl>
        </div>
      )}
      {canEdit && !editing && identityIsFallback(company) && <p className="mt-3 text-[13px] text-amber-900">{t('companySite.identity.fallbackHint')}</p>}
    </Panel>
  );
}

// Formule et date de renouvellement. Paiement et factures restent chez Stripe (BillingPanel) : rien n'est géré ici.
function Subscription({ t, locale, planId, company, onOpenBilling }) {
  const view = subscriptionView(company);
  const dateText = date => date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <Panel
      id="company-subscription"
      icon={CreditCard}
      title={t('billing.subscription.menu')}
      action={onOpenBilling && <button type="button" onClick={onOpenBilling} className={SECONDARY_BUTTON}>{t(view?.open ? 'billing.subscription.manage' : 'companySite.plan.upgrade')}</button>}
    >
      <p className="text-sm font-bold text-slate-950">{t('companySite.plan.badge', { plan: t(`companySite.plan.names.${planId}`) })}</p>
      {view && <p className={`text-[13px] ${view.failing ? 'font-semibold text-red-700' : 'text-slate-600'}`}>{t(`billing.subscription.status.${view.status}`)}</p>}
      {view?.paid && !view.failing && view.periodEnd && (
        <p className="text-[13px] text-slate-600">{t(view.cancelAtPeriodEnd ? 'billing.subscription.endsOn' : 'billing.subscription.renewsOn', { date: dateText(view.periodEnd) })}</p>
      )}
    </Panel>
  );
}

// Comptes occupés dans la formule. `limit` null : formule sans plafond.
function Seats({ t, accounts, onShowAccounts }) {
  const full = accounts.limit != null && accounts.used >= accounts.limit;
  return (
    <Panel
      id="company-seats"
      icon={Users}
      title={t('companyPage.seats.title')}
      action={<button type="button" onClick={onShowAccounts} className={SECONDARY_BUTTON}>{t('companyPage.seats.show')}</button>}
    >
      <p className="text-sm font-bold tabular-nums text-slate-950">
        {accounts.limit == null ? t('companyPage.seats.unlimited', { used: accounts.used }) : t('companyPage.seats.used', { used: accounts.used, limit: accounts.limit })}
      </p>
      {accounts.limit != null && (
        <div role="progressbar" aria-labelledby="company-seats" aria-valuemin={0} aria-valuemax={accounts.limit} aria-valuenow={Math.min(accounts.used, accounts.limit)} className="mt-2 h-2 overflow-hidden rounded bg-slate-200">
          <span className={`block h-full ${full ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, (accounts.used / accounts.limit) * 100)}%` }} />
        </div>
      )}
      <p className="mt-2 text-[13px] text-slate-600">{t(full ? 'companyPage.seats.full' : 'companyPage.seats.hint')}</p>
    </Panel>
  );
}

// Fichiers de l'entreprise, tous chantiers confondus (total tenu par le serveur, recompté chaque nuit).
function Storage({ t, locale, storage }) {
  const full = storage.used >= storage.limit;
  return (
    <Panel id="company-storage" icon={HardDrive} title={t('companyPage.storage.title')}>
      <p className="text-sm font-bold tabular-nums text-slate-950">{t('companyPage.storage.used', { used: formatBytes(storage.used, locale), limit: formatBytes(storage.limit, locale) })}</p>
      <div role="progressbar" aria-labelledby="company-storage" aria-valuemin={0} aria-valuemax={storage.limit} aria-valuenow={Math.min(storage.used, storage.limit)} className="mt-2 h-2 overflow-hidden rounded bg-slate-200">
        <span className={`block h-full ${full ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, (storage.used / storage.limit) * 100)}%` }} />
      </div>
      <p className="mt-2 text-[13px] text-slate-600">{t(full ? 'companyPage.storage.full' : 'companyPage.storage.hint')}</p>
    </Panel>
  );
}

function Admins({ t, people, isOwner, planId, onAdd, onRevoke }) {
  return (
    <Panel
      id="company-admins"
      icon={ShieldCheck}
      title={t('companyView.companyAdminsTitle')}
      description={t('companyView.companyAdminsSubtitle')}
      action={isOwner && <button type="button" onClick={onAdd} className={SECONDARY_BUTTON}><UserCog className="h-4 w-4" aria-hidden="true" /> {t('companyView.addCompanyAdmin')}</button>}
    >
      {!hasFullPlan(planId) && <p className="mb-2 rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-slate-700">{t('companyView.delegationPro')}</p>}
      <ul className="divide-y divide-slate-200">
        {people.map(person => (
          <li key={person.uid} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-950">{person.name || t('companyView.unnamed')}</span>
              <span className="flex items-center gap-1 text-xs text-slate-600">
                {person.owner && <Crown className="h-3 w-3 text-amber-700" aria-hidden="true" />} {t(person.owner ? 'companyView.owner' : 'companyView.allSitesAdmin')}
              </span>
            </span>
            {isOwner && !person.owner && <button type="button" onClick={() => onRevoke(person)} className={DANGER_BUTTON}>{t('companyView.revoke')}</button>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// Onglet « Entreprise » (/entreprise) : tout ce qui dépasse un chantier. Réservé au créateur et aux administrateurs de
// l'entreprise ; le serveur (Cloud Functions) et la règle companies/{id} vérifient les mêmes droits.
// - `workspace` ({ data, error, loading, reload }, useCompanyWorkspace) : créateurs de chantier seulement. Un
//   administrateur délégué (null) garde le profil, le dépôt et la liste de ses chantiers, sans les comptes.
// - `projects` : chantiers déjà chargés, utilisés sans `workspace`.
// - `plan` : { id, used, limit, locked, canCreate }, formule réelle du compte et quota de chantiers.
// Ni devis, ni facture, ni comptabilité : l'abonnement s'ouvre dans BillingPanel, les factures sont chez Stripe.
export default function CompanyPage({
  t, locale, today, company, canEditCompany, onSaveCompany, workspace = null, projects = [], currentCode = '', plan = null, planId = 'essentiel',
  callFunction, onOpenChantier, onCreateChantier, onOpenBilling = null, onUpgrade = null, depotCount = null, depot = null, equipmentSettings = null, onNotify,
}) {
  const [panel, setPanel] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [opening, setOpening] = useState('');
  const data = workspace?.data || null;
  const isOwner = data?.me?.isOwner === true;
  const accounts = companyAccounts(data);
  const sites = workspace ? data?.chantiers || [] : projects.map(project => ({ ...project, status: project.archived ? 'archived' : project.readOnly ? 'readonly' : 'active' }));
  const stats = workspaceStats({ ...data, chantiers: sites });
  const pendingCount = accounts.filter(account => account.status === 'pending').length;
  const name = company?.name || company?.legalName || data?.company?.name || '';
  const value = number => (workspace?.loading ? '…' : number);
  const showAccounts = () => document.getElementById('company-accounts')?.scrollIntoView({ block: 'start' });

  const open = async code => {
    if (opening) return;
    setOpening(code);
    try {
      await onOpenChantier(code);
    } catch (error) {
      console.error('Ouverture du chantier :', error);
      onNotify(t(companyErrorKey(error)), 'error');
      setOpening('');
    }
  };
  const delegate = async payload => {
    const result = await callFunction('setChantierAdmins', payload);
    setPanel(null);
    const notice = delegationNotice({ action: payload.action, ...result });
    onNotify(t(notice.key, { count: notice.count }), 'success');
    workspace.reload();
  };
  const chooseActive = async codes => {
    const result = await callFunction('chooseActiveChantiers', { codes });
    onNotify(t(result.applied ? 'companyPage.choice.applied' : 'companyPage.choice.saved'), 'success');
    workspace.reload();
  };
  const confirmRevoke = async () => {
    setRevokeBusy(true);
    try {
      await delegate({ userUids: [revoking.uid], target: 'all', action: 'revoke' });
    } catch (error) {
      console.error('Retrait administrateur :', error);
      onNotify(t(companyErrorKey(error)), 'error');
    } finally {
      setRevoking(null);
      setRevokeBusy(false);
    }
  };

  const hasQuota = plan?.limit != null;
  return (
    <div className="space-y-3 md:space-y-4" data-company-page>
      <PageHeader
        title={name || t('scope.companyWorkspace')}
        description={t('companyPage.subtitle')}
        actions={(workspace || plan?.canCreate) && (
          <>
            {workspace && (
              <button type="button" onClick={workspace.reload} disabled={workspace.loading} aria-label={t('companyPage.refresh')} title={t('companyPage.refresh')} className={`app-icon flex h-11 max-w-11 items-center justify-center md:h-9 md:w-9 ${FOCUS}`}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {plan?.canCreate && (
              <button type="button" onClick={onCreateChantier} className={PRIMARY_BUTTON}>
                {hasQuota && plan.locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />} {t('companySite.plan.newChantier')}
              </button>
            )}
          </>
        )}
      />

      {!workspace?.error && (
        <StatStrip
          label={t('companyPage.stats.label')}
          items={[
            { id: 'sites', label: t('companyView.stats.active'), value: value(stats.active), Icon: Building2 },
            ...(workspace ? [
              { id: 'people', label: t('companyPage.stats.people'), value: value(accounts.length - pendingCount), Icon: Users },
              { id: 'pending', label: t('companyPage.stats.pending'), value: value(pendingCount), Icon: Clock, tone: pendingCount > 0 ? 'watch' : 'ok' },
            ] : []),
            ...(depotCount == null ? [] : [{ id: 'depot', label: t('companyPage.stats.depot'), value: depotCount, Icon: Warehouse }]),
          ]}
        />
      )}

      {data?.projectChoice && (
        <ProjectChoice
          key={`${data.projectChoice.lockAt}:${data.projectChoice.kept.join()}`}
          t={t} locale={locale} choice={data.projectChoice} sites={sites} canChoose={!workspace.loading}
          onChoose={chooseActive} onUpgrade={onUpgrade} onNotify={onNotify}
        />
      )}

      <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-3 md:space-y-4 lg:col-span-7">
          {workspace?.error ? (
            <Panel id="company-sites" icon={Building2} title={t('companyView.sitesTitle')}>
              <p role="alert" className="text-sm font-semibold text-red-700">{t(workspace.error)}</p>
              <button type="button" onClick={workspace.reload} className={`mt-3 ${SECONDARY_BUTTON}`}><RefreshCw className="h-4 w-4" aria-hidden="true" /> {t('companyView.retry')}</button>
            </Panel>
          ) : (
            <CompanySites
              t={t} locale={locale} today={today} sites={sites} detailed={Boolean(workspace)} loading={workspace?.loading} currentCode={currentCode}
              opening={opening} onOpen={open} onManageAdmins={workspace ? codes => setPanel({ codes, scope: 'some' }) : null}
              description={hasQuota ? t('companySite.plan.quota', { used: plan.used, limit: plan.limit }) : ''}
            >
              {hasQuota && plan.locked && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
                  <p className="min-w-0 flex-1 basis-60">{t('companySite.plan.locked', { limit: plan.limit })}</p>
                  {onUpgrade && <button type="button" onClick={onUpgrade} className={SECONDARY_BUTTON}>{t('companySite.plan.upgrade')}</button>}
                </div>
              )}
            </CompanySites>
          )}
          <Identity t={t} company={company} canEdit={canEditCompany} onSave={onSaveCompany} onNotify={onNotify} />
          {equipmentSettings}
        </div>
        <div className="min-w-0 space-y-3 md:space-y-4 lg:col-span-5">
          {data?.accounts && <Seats t={t} accounts={data.accounts} onShowAccounts={showAccounts} />}
          {data?.storage && <Storage t={t} locale={locale} storage={data.storage} />}
          <Subscription t={t} locale={locale} planId={planId} company={company} onOpenBilling={onOpenBilling} />
          {depot && <Panel id="company-depot" icon={Warehouse} title={t('dataScope.depot')} description={t('dataScope.depotHint')}>{depot}</Panel>}
          {data && (
            <Admins
              t={t} isOwner={isOwner} planId={planId} people={(data.people || []).filter(person => person.companyAdmin)}
              onAdd={() => setPanel({ codes: [], scope: 'all' })} onRevoke={setRevoking}
            />
          )}
        </div>
      </div>
      {data && <CompanyAccounts t={t} locale={locale} accounts={accounts} />}

      {panel && data && (
        <ChantierAdminsPanel
          t={t} people={data.people} chantiers={data.chantiers} isOwner={isOwner} initialCodes={panel.codes} initialScope={panel.scope}
          onSubmit={delegate} onClose={() => setPanel(null)} onUpgrade={onOpenBilling}
        />
      )}
      {revoking && (
        <ConfirmSheet
          t={t} danger busy={revokeBusy} title={t('companyView.revokeTitle', { name: revoking.name })} body={t('companyView.revokeBody')}
          confirmLabel={t('companyView.revoke')} onConfirm={confirmRevoke} onCancel={() => setRevoking(null)}
        />
      )}
    </div>
  );
}
