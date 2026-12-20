import { useId, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowRight, ArrowRightLeft, Building2, Check, FileText, FolderKanban, Hash, ImagePlus, Loader2, Lock, Mail, MapPin, Pencil,
  Phone, Plus, Sparkles, Trash2,
} from 'lucide-react';
import { Field } from './ChantierDetailsFields';
import { fieldErrors } from '../utils/chantierDetails';
import {
  PROFILE_LIMITS, STORED_KEYS, companyProfileFromCompany, exportHeader, formatSiret, identityChanges, identityIsFallback,
  identityLocked, parseCompanyProfile,
} from '../utils/companyProfile';

const LOGO_MAX_SIDE = 256;

// Image choisie → PNG (ou JPEG si trop lourd) d'au plus 256 px de côté, en local (aucun envoi de fichier).
async function logoDataUrl(file) {
  const source = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image = await new Promise((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = reject;
    element.src = source;
  });
  const scale = Math.min(1, LOGO_MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL('image/png');
  return png.length <= PROFILE_LIMITS.logo ? png : canvas.toDataURL('image/jpeg', 0.85);
}

const errorText = (t, reason) => (reason ? t(`companySite.errors.${reason}`) : '');

function Section({ icon: Icon, title, subtitle, action, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
          </div>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Logo({ logo, initials, size = 'h-14 w-14' }) {
  return logo
    ? <img src={logo} alt="" className={`${size} shrink-0 rounded-xl border border-slate-200 bg-white object-contain`} />
    : <span className={`${size} flex shrink-0 items-center justify-center rounded-xl bg-slate-900 text-base font-black text-white`} aria-hidden="true">{initials}</span>;
}

function ReadOnlyValue({ label, value, empty }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`truncate text-sm ${value ? 'font-bold text-slate-900' : 'italic text-slate-400'}`}>{value || empty}</dd>
    </div>
  );
}

// Page « Entreprise / Projet » (onglet de gestion, administrateurs, Essentiel et Pro), en 3 sections :
// (a) Entreprise : identité (nom, SIRET / SIREN) verrouillée après l'accueil, déverrouillage confirmé ;
//     contact et logo modifiables. Valable pour tous les projets du compte, présents et futurs.
// (b) Projet actif : nom, adresse, nom d'opération pour les exports, notes, horaires, aperçu d'en-tête.
// (c) Mes projets : liste (ouvrir un autre projet), création ; quota affiché seulement si la formule
//     réelle (abonnement, comme le serveur) est Essentiel.
// Aucune lecture : le document entreprise et les projets sont déjà chargés par l'application.
// Entrée par code chantier : intérim d'office (désactivé par défaut). Sinon, chaque demande attend
// la décision de l'administrateur (salarié, mission ou refus).
function EntryPolicyToggle({ t, enabled, onChange }) {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try { await onChange(!enabled); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3">
      <div className="min-w-0">
        <p className="text-xs font-black text-slate-800">{t('access.autoInterim.title')}</p>
        <p className="text-xs text-slate-500">{t(enabled ? 'access.autoInterim.on' : 'access.autoInterim.off')}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={t('access.autoInterim.title')}
        disabled={busy}
        onClick={toggle}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${enabled ? 'bg-indigo-600' : 'bg-slate-300'}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );
}

export default function CompanyProjectPage({
  t, company, canEditCompany, onSaveCompany, project, canEditProject, onEditProject, scheduleSettings, onChangeEntryPolicy,
  projects = [], onSwitchProject, plan, projectPlanId = null, legacyProject = false, onCreateChantier, onUpgrade, onNotify,
  // Vue Entreprise : { count, onOpen } pour l'administrateur d'entreprise, null sinon. Carte d'accès sous le
  // bandeau ; le nom est déjà dans le profil (a) et les chantiers se changent depuis « Mes projets ».
  companyWorkspace = null,
  // Outillage de l'entreprise (mode de gestion, gestionnaires du parc) : administrateur d'entreprise seulement.
  equipmentSettings = null,
  equipmentDepot = null,
}) {
  const formId = useId();
  const fileRef = useRef(null);
  const [values, setValues] = useState(() => companyProfileFromCompany(company));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Identité verrouillée par défaut dès qu'elle existe ; « confirming » = avertissement avant déverrouillage.
  const locked = identityLocked(company);
  // Ancien compte : nom repris du profil de la personne à l'accueil (aucune raison sociale saisie).
  const fallbackIdentity = identityIsFallback(company);
  const [identityMode, setIdentityMode] = useState('locked');
  const identityEditable = !locked || identityMode === 'unlocked';
  const set = key => event => { setValues(current => ({ ...current, [key]: event.target.value })); setDirty(true); };

  const stored = companyProfileFromCompany(company);
  const relock = () => {
    setValues(current => ({ ...current, name: stored.name, siret: stored.siret }));
    setErrors(current => ({ ...current, name: undefined, siret: undefined }));
    setIdentityMode('locked');
  };

  // Aperçu de l'en-tête d'export avec les valeurs en cours de saisie.
  const previewCompany = Object.fromEntries(Object.entries(STORED_KEYS).map(([field, key]) => [key, values[field]]));
  const header = exportHeader({ company: previewCompany, project, labels: { siret: values.siret.length === 9 ? 'SIREN' : 'SIRET' } });

  const pickLogo = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setErrors(current => ({ ...current, logo: 'invalid' })); return; }
    try {
      const logo = await logoDataUrl(file);
      setValues(current => ({ ...current, logo }));
      setErrors(current => ({ ...current, logo: logo.length > PROFILE_LIMITS.logo ? 'tooLarge' : undefined }));
      setDirty(true);
    } catch (error) {
      console.error('Lecture du logo impossible :', error);
      setErrors(current => ({ ...current, logo: 'invalid' }));
    }
  };

  const submit = async event => {
    event.preventDefault();
    if (busy || !canEditCompany) return;
    // Identité verrouillée : on renvoie toujours les valeurs enregistrées (aucun remplacement possible).
    const input = identityEditable ? values : { ...values, name: stored.name, siret: stored.siret };
    const parsed = parseCompanyProfile(input);
    const nextErrors = fieldErrors(parsed.errors);
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;
    const unlockIdentity = locked && identityMode === 'unlocked' && identityChanges(company, parsed.values).length > 0;
    setBusy(true);
    try {
      await onSaveCompany(parsed.values, { unlockIdentity });
      setValues(parsed.values);
      setDirty(false);
      setIdentityMode('locked');
      onNotify?.(t('companySite.company.saved'), 'success');
    } catch (error) {
      console.error('Erreur enregistrement du profil entreprise :', error);
      const reason = error?.details?.reason;
      const serverErrors = fieldErrors(error?.details?.errors);
      if (Object.keys(serverErrors).length) setErrors(serverErrors);
      else setFormError(t(
        reason === 'not-company-admin' ? 'companySite.company.notAdmin'
          : reason === 'identity-locked' ? 'companySite.identity.lockedError'
            : 'companySite.company.saveFailed',
      ));
    } finally {
      setBusy(false);
    }
  };

  // Quota : formule réelle du compte. Bandeau : formule du projet actif (même source que la barre du haut).
  const isEssentiel = plan?.id === 'essentiel';
  const bannerPlanId = projectPlanId || plan?.id || null;
  const planName = bannerPlanId ? t(`companySite.plan.names.${bannerPlanId}`) : '';
  const accountDiffers = Boolean(plan?.id && projectPlanId && plan.id !== projectPlanId);
  const identityError = errorText(t, errors.name) || errorText(t, errors.siret);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 rounded-3xl border border-indigo-900/40 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-lg md:p-8">
        <div className="rounded-2xl border border-indigo-400/30 bg-indigo-600/20 p-4">
          <Building2 className="h-7 w-7 text-indigo-300" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-black tracking-wide">{t('companySite.title')}</h2>
          <p className="mt-0.5 text-xs text-slate-300">{t('companySite.subtitle')}</p>
        </div>
        {planName && (
          <span className="shrink-0 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-black">{t('companySite.plan.badge', { plan: planName })}</span>
        )}
      </div>

      {/* Vue Entreprise : accès direct, juste sous le bandeau (administrateur d'entreprise). */}
      {companyWorkspace && (
        <section aria-labelledby="company-workspace-access" className="flex flex-col gap-3 rounded-2xl border border-violet-200 bg-violet-50/50 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 id="company-workspace-access" className="flex flex-wrap items-center gap-2 text-sm font-black text-slate-900">
                {t('scope.companyWorkspace')}
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-violet-700 ring-1 ring-inset ring-violet-200">
                  {t('scope.accessibleCompanyProjects')} · {companyWorkspace.count}
                </span>
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{t('companyView.dashboardHint')}</p>
              {companyWorkspace.count === 0 && (
                <p className="mt-1 text-xs text-slate-500">{t('scope.noAccessibleCompanyProjects')}</p>
              )}
            </div>
          </div>
          <button type="button" onClick={companyWorkspace.onOpen}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-violet-700">
            {t('companyView.open')} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      )}

      {equipmentSettings}
      {equipmentDepot}

      {/* (a) Entreprise */}
      <Section icon={Building2} title={t('companySite.company.title')} subtitle={t('companySite.company.subtitle')}>
        {canEditCompany ? (
          <form id={formId} onSubmit={submit} noValidate className="space-y-5">
            <fieldset disabled={busy} className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> {t('companySite.identity.title')}
                  </p>
                  {locked && identityMode === 'locked' && (
                    <button type="button" onClick={() => setIdentityMode('confirming')}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {t('companySite.identity.unlock')}
                    </button>
                  )}
                  {locked && identityMode === 'unlocked' && (
                    <button type="button" onClick={relock}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-slate-600 hover:bg-slate-100">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" /> {t('companySite.identity.relock')}
                    </button>
                  )}
                </div>

                {identityMode === 'confirming' && (
                  <div role="alert" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="flex items-start gap-2 font-semibold">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {t('companySite.identity.warning')}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button type="button" onClick={() => setIdentityMode('unlocked')}
                        className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-400">
                        {t('companySite.identity.confirmUnlock')}
                      </button>
                      <button type="button" onClick={() => setIdentityMode('locked')}
                        className="rounded-xl px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {identityEditable ? (
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field label={t('companySite.company.name')} required icon={Building2} surface="white" error={errorText(t, errors.name)}>
                      {props => <input {...props} type="text" required maxLength={PROFILE_LIMITS.name} autoComplete="organization" value={values.name} onChange={set('name')} />}
                    </Field>
                    <Field label={t('companySite.company.siret')} hint={t('companySite.company.siretHint')} icon={Hash} surface="white" error={errorText(t, errors.siret)}>
                      {props => <input {...props} type="text" inputMode="numeric" maxLength={20} autoComplete="off" value={values.siret} onChange={set('siret')} />}
                    </Field>
                  </div>
                ) : (
                  <dl className="grid gap-3.5 sm:grid-cols-2">
                    <ReadOnlyValue label={t('companySite.company.name')} value={stored.name} empty={t('companySite.project.empty')} />
                    <ReadOnlyValue label={t('companySite.company.siret')} value={stored.siret ? formatSiret(stored.siret) : ''} empty={t('companySite.project.empty')} />
                  </dl>
                )}
                {locked && identityMode === 'locked' && (
                  <p className="mt-2 text-[11px] text-slate-500">{t(fallbackIdentity ? 'companySite.identity.fallbackHint' : 'companySite.identity.lockedHint')}</p>
                )}
                {!identityEditable && identityError && (
                  <p role="alert" className="mt-2 text-[11px] font-semibold text-red-700">{t('companySite.identity.invalidStored')}</p>
                )}
              </div>

              <div className="grid gap-5 lg:grid-cols-[auto_minmax(0,1fr)]">
                <div className="flex flex-col items-start gap-2">
                  <p className="text-xs font-black text-slate-800">{t('companySite.company.logoTitle')}</p>
                  <Logo logo={values.logo} initials={header.initials} size="h-20 w-20" />
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickLogo} />
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => fileRef.current?.click()}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">
                      <ImagePlus className="h-4 w-4" aria-hidden="true" /> {t(values.logo ? 'companySite.company.changeLogo' : 'companySite.company.addLogo')}
                    </button>
                    {values.logo && (
                      <button type="button" onClick={() => { setValues(current => ({ ...current, logo: '' })); setDirty(true); setErrors(current => ({ ...current, logo: undefined })); }}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-red-600 hover:bg-red-50">
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> {t('companySite.company.removeLogo')}
                      </button>
                    )}
                  </div>
                  <p className="max-w-[16rem] text-[11px] text-slate-500">{errorText(t, errors.logo) || t('companySite.company.logoHint')}</p>
                </div>
                <div className="space-y-3.5">
                  <p className="text-xs font-black text-slate-800">{t('companySite.company.contactTitle')}</p>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field label={t('companySite.company.phone')} icon={Phone} error={errorText(t, errors.phone)}>
                      {props => <input {...props} type="tel" maxLength={PROFILE_LIMITS.phone} autoComplete="tel" value={values.phone} onChange={set('phone')} />}
                    </Field>
                    <Field label={t('companySite.company.email')} icon={Mail} error={errorText(t, errors.email)}>
                      {props => <input {...props} type="email" maxLength={PROFILE_LIMITS.email} autoComplete="email" value={values.email} onChange={set('email')} />}
                    </Field>
                  </div>
                  <Field label={t('companySite.company.address')} icon={MapPin} error={errorText(t, errors.address)}>
                    {props => <input {...props} type="text" maxLength={PROFILE_LIMITS.address} autoComplete="street-address" value={values.address} onChange={set('address')} />}
                  </Field>
                </div>
              </div>
            </fieldset>
            {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{formError}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <p className="text-[11px] text-slate-500">{t('companySite.company.reuseHint')}</p>
              <button type="submit" disabled={busy || !dirty || identityMode === 'confirming'}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-2 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-emerald-600 disabled:opacity-60 disabled:shadow-none">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
                {busy ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Logo logo={stored.logo} initials={header.initials} />
              <dl className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <ReadOnlyValue label={t('companySite.company.name')} value={stored.name} empty={t('companySite.project.empty')} />
                <ReadOnlyValue label={t('companySite.company.siret')} value={stored.siret ? formatSiret(stored.siret) : ''} empty={t('companySite.project.empty')} />
              </dl>
            </div>
            <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t('companySite.company.readOnly')}
            </p>
          </div>
        )}
      </Section>

      {/* (b) Projet actif */}
      <Section
        icon={MapPin}
        title={t('companySite.project.title')}
        subtitle={project?.code ? t('companySite.project.code', { code: project.code }) : ''}
        action={canEditProject && (
          <button type="button" onClick={onEditProject}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.edit')}
          </button>
        )}
      >
        {project ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="space-y-3">
              <dl className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                <ReadOnlyValue label={t('companySite.project.name')} value={project.name} empty={t('companySite.project.empty')} />
                <ReadOnlyValue label={t('companySite.project.address')} value={[project.address, project.city].filter(Boolean).join(', ')} empty={t('companySite.project.empty')} />
                <ReadOnlyValue label={t('companySite.project.exportName')} value={project.exportName} empty={t('companySite.project.empty')} />
              </dl>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{t('companySite.project.notes')}</p>
                <p className={`whitespace-pre-line text-xs ${project.notes ? 'text-slate-800' : 'italic text-slate-400'}`}>{project.notes || t('companySite.project.empty')}</p>
              </div>
              {scheduleSettings && <div className="border-t border-slate-100 pt-3">{scheduleSettings}</div>}
              {canEditProject && onChangeEntryPolicy && (
                <EntryPolicyToggle t={t} enabled={project.autoInterim === true} onChange={onChangeEntryPolicy} />
              )}
            </div>
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-800">
                <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> {t('companySite.export.title')}
              </p>
              <div className="flex items-start gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
                <Logo logo={header.logo} initials={header.initials} size="h-11 w-11" />
                <div className="min-w-0 text-xs">
                  <p className="truncate text-sm font-black text-slate-900">{header.title || t('companySite.project.empty')}</p>
                  {header.subtitle && <p className="truncate font-semibold text-slate-700">{header.subtitle}</p>}
                  {header.companyLines.map(line => <p key={line} className="truncate text-slate-500">{line}</p>)}
                  {header.projectLine && <p className="truncate text-slate-500">{header.projectLine}</p>}
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">{t('companySite.export.subtitle')}</p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">{t('companySite.project.none')}</p>
        )}
      </Section>

      {/* (c) Mes projets */}
      <Section
        icon={FolderKanban}
        title={t('companySite.projects.title')}
        subtitle={isEssentiel && plan?.limit != null
          ? t('companySite.plan.quota', { used: plan.used, limit: plan.limit })
          : t('companySite.projects.subtitle', { count: projects.length })}
        action={plan?.canCreate && (
          <button type="button" onClick={onCreateChantier}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${isEssentiel && plan.locked ? 'border border-slate-200 text-slate-500 hover:bg-slate-50' : 'bg-slate-900 text-white hover:bg-slate-700'}`}>
            {isEssentiel && plan.locked ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            {t('companySite.plan.newChantier')}
          </button>
        )}
      >
        {accountDiffers && (
          <p className="mb-3 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
            {t(legacyProject ? 'companySite.plan.legacyProject' : 'companySite.plan.accountDiffers', {
              project: planName, account: t(`companySite.plan.names.${plan.id}`),
            })}
          </p>
        )}
        {isEssentiel && plan?.locked && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
            <p className="flex items-start gap-2 text-xs text-amber-900">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t('companySite.plan.locked', { limit: plan.limit })}
            </p>
            {onUpgrade && (
              <button type="button" onClick={onUpgrade} className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-400">
                {t('companySite.plan.upgrade')}
              </button>
            )}
          </div>
        )}
        {projects.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {projects.map(item => (
              <li key={item.code} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{item.name}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {[item.code, item.city, item.exportName ? t('companySite.projects.exportAs', { name: item.exportName }) : ''].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {item.archived && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{t('companySite.projects.archived')}</span>
                  )}
                  {item.current ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{t('companySite.projects.current')}</span>
                  ) : onSwitchProject && (
                    <button type="button" onClick={() => onSwitchProject(item.code)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">
                      <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t('companySite.projects.open')}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500">{t('companySite.project.none')}</p>
        )}
      </Section>
    </div>
  );
}
