import { useId, useRef, useState } from 'react';
import {
  ArrowRightLeft, Building2, Check, FileText, FolderKanban, Hash, ImagePlus, Loader2, Lock, Mail, MapPin, Pencil, Phone, Plus,
  Sparkles, Trash2,
} from 'lucide-react';
import { Field } from './ChantierDetailsFields';
import { fieldErrors } from '../utils/chantierDetails';
import {
  PROFILE_LIMITS, STORED_KEYS, companyProfileFromCompany, exportHeader, parseCompanyProfile,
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

// Page « Entreprise / Projet » (onglet de gestion, administrateurs, Essentiel et Pro), pleine largeur :
// - profil de l'entreprise, valable pour tous les chantiers du compte (présents et futurs) ;
// - informations du chantier actif (nom, adresse, nom d'opération pour les exports, notes, horaires) ;
// - liste des projets de l'utilisateur (ouvrir un autre projet) ;
// - formule et nombre de chantiers : en Essentiel, un seul chantier actif (création suivante → Pro).
// Aucune lecture : le document entreprise et le chantier sont déjà chargés par l'application.
export default function CompanyProjectPage({
  t, company, canEditCompany, onSaveCompany, project, canEditProject, onEditProject, scheduleSettings,
  projects = [], onSwitchProject, plan, onCreateChantier, onUpgrade, onNotify,
}) {
  const formId = useId();
  const fileRef = useRef(null);
  const [values, setValues] = useState(() => companyProfileFromCompany(company));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const set = key => event => { setValues(current => ({ ...current, [key]: event.target.value })); setDirty(true); };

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
    const parsed = parseCompanyProfile(values);
    const nextErrors = fieldErrors(parsed.errors);
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      await onSaveCompany(parsed.values);
      setValues(parsed.values);
      setDirty(false);
      onNotify?.(t('companySite.company.saved'), 'success');
    } catch (error) {
      console.error('Erreur enregistrement du profil entreprise :', error);
      const serverErrors = fieldErrors(error?.details?.errors);
      if (Object.keys(serverErrors).length) setErrors(serverErrors);
      else setFormError(t(error?.details?.reason === 'not-company-admin' ? 'companySite.company.notAdmin' : 'companySite.company.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const planName = plan?.id ? t(`companySite.plan.names.${plan.id}`) : '';
  const quota = plan?.limit != null ? t('companySite.plan.quota', { used: plan.used, limit: plan.limit }) : t('companySite.plan.unlimited', { used: plan?.used ?? 0 });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 rounded-3xl border border-indigo-900/40 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-lg md:p-8">
        <div className="rounded-2xl border border-indigo-400/30 bg-indigo-600/20 p-4">
          <Building2 className="h-7 w-7 text-indigo-300" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-xl font-black tracking-wide">{t('companySite.title')}</h2>
          <p className="mt-0.5 text-xs text-slate-300">{t('companySite.subtitle')}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-6">
        <Section
          icon={Building2}
          title={t('companySite.company.title')}
          subtitle={t('companySite.company.subtitle')}
        >
          {canEditCompany ? (
            <form id={formId} onSubmit={submit} noValidate className="space-y-3.5">
              <fieldset disabled={busy} className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <Logo logo={values.logo} initials={header.initials} />
                  <div className="flex flex-wrap gap-2">
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickLogo} />
                    <button type="button" onClick={() => fileRef.current?.click()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">
                      <ImagePlus className="h-4 w-4" aria-hidden="true" /> {t(values.logo ? 'companySite.company.changeLogo' : 'companySite.company.addLogo')}
                    </button>
                    {values.logo && (
                      <button type="button" onClick={() => { setValues(current => ({ ...current, logo: '' })); setDirty(true); setErrors(current => ({ ...current, logo: undefined })); }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-red-600 hover:bg-red-50">
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> {t('companySite.company.removeLogo')}
                      </button>
                    )}
                  </div>
                  <p className="w-full text-[11px] text-slate-500">{errorText(t, errors.logo) || t('companySite.company.logoHint')}</p>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label={t('companySite.company.name')} required icon={Building2} error={errorText(t, errors.name)}>
                    {props => <input {...props} type="text" required maxLength={PROFILE_LIMITS.name} autoComplete="organization" value={values.name} onChange={set('name')} />}
                  </Field>
                  <Field label={t('companySite.company.siret')} hint={t('companySite.company.siretHint')} icon={Hash} error={errorText(t, errors.siret)}>
                    {props => <input {...props} type="text" inputMode="numeric" maxLength={20} autoComplete="off" value={values.siret} onChange={set('siret')} />}
                  </Field>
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
              </fieldset>
              {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{formError}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500">{t('companySite.company.reuseHint')}</p>
                <button type="submit" disabled={busy || !dirty}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-2 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-emerald-600 disabled:opacity-60 disabled:shadow-none">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
                  {busy ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          ) : (
            <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t('companySite.company.readOnly')}
            </p>
          )}
        </Section>

        </div>

        <div className="space-y-6">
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
            <dl className="grid gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
              {[
                ['name', project.name],
                ['address', [project.address, project.city].filter(Boolean).join(', ')],
                ['exportName', project.exportName],
              ].map(([key, value]) => (
                <div key={key} className="min-w-0">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{t(`companySite.project.${key}`)}</dt>
                  <dd className={`truncate ${value ? 'font-semibold text-slate-900' : 'italic text-slate-400'}`}>{value || t('companySite.project.empty')}</dd>
                </div>
              ))}
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{t('companySite.project.notes')}</dt>
                <dd className={`whitespace-pre-line ${project.notes ? 'text-slate-800' : 'italic text-slate-400'}`}>{project.notes || t('companySite.project.empty')}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-slate-500">{t('companySite.project.none')}</p>
          )}
          {scheduleSettings && <div className="mt-3 border-t border-slate-100 pt-3">{scheduleSettings}</div>}
        </Section>

        <Section icon={FileText} title={t('companySite.export.title')} subtitle={t('companySite.export.subtitle')}>
          <div className="flex items-start gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
            <Logo logo={header.logo} initials={header.initials} size="h-11 w-11" />
            <div className="min-w-0 text-xs">
              <p className="truncate text-sm font-black text-slate-900">{header.title || t('companySite.project.empty')}</p>
              {header.subtitle && <p className="truncate font-semibold text-slate-700">{header.subtitle}</p>}
              {header.companyLines.map(line => <p key={line} className="truncate text-slate-500">{line}</p>)}
              {header.projectLine && <p className="truncate text-slate-500">{header.projectLine}</p>}
            </div>
          </div>
        </Section>

        {plan && (
          <Section
            icon={Sparkles}
            title={t('companySite.plan.title', { plan: planName })}
            subtitle={quota}
            action={plan.canCreate && (
              <button type="button" onClick={onCreateChantier}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${plan.locked ? 'border border-slate-200 text-slate-500 hover:bg-slate-50' : 'bg-slate-900 text-white hover:bg-slate-700'}`}>
                {plan.locked ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                {t('companySite.plan.newChantier')}
              </button>
            )}
          >
            {plan.locked ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                <p className="text-xs text-amber-900">{t('companySite.plan.locked', { limit: plan.limit })}</p>
                {onUpgrade && (
                  <button type="button" onClick={onUpgrade} className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-400">
                    {t('companySite.plan.upgrade')}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-600">{t(plan.limit != null ? 'companySite.plan.essentielHint' : 'companySite.plan.proHint')}</p>
            )}
          </Section>
        )}
        </div>
      </div>

      <Section
        icon={FolderKanban}
        title={t('companySite.projects.title')}
        subtitle={t('companySite.projects.subtitle', { count: projects.length })}
      >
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
