import { useId, useRef, useState } from 'react';
import { AlertTriangle, Building2, Check, Hash, ImagePlus, Loader2, Lock, Mail, MapPin, Pencil, Phone, Trash2 } from 'lucide-react';
import { Field } from '../ChantierDetailsFields';
import { fieldErrors } from '../../utils/chantierDetails';
import {
  PROFILE_LIMITS, companyInitials, companyProfileFromCompany, formatSiret, identityChanges, identityIsFallback, identityLocked,
  parseCompanyProfile,
} from '../../utils/companyProfile';
import { CANCEL_BUTTON } from '../ui/focus';
import { InfoValue, Logo } from '../ui/InfoValue';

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

// Profil de l'entreprise (nom, SIRET, contact, logo), repris sur tous ses chantiers. Identité verrouillée après
// l'accueil : déverrouillage confirmé. Enregistrement par la Cloud Function updateCompanyProfile.
export default function CompanyProfileForm({ t, company, onSave, onClose, onNotify }) {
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
    if (busy) return;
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
      await onSave(parsed.values, { unlockIdentity });
      setValues(parsed.values);
      setDirty(false);
      onNotify?.(t('companySite.company.saved'), 'success');
      onClose();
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

  const identityError = errorText(t, errors.name) || errorText(t, errors.siret);

  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-5">
      <fieldset disabled={busy} className="space-y-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-black text-slate-800">
              <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> {t('companySite.identity.title')}
            </p>
            {locked && identityMode === 'locked' && (
              <button type="button" onClick={() => setIdentityMode('confirming')}
                className="app-key inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-bold">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {t('companySite.identity.unlock')}
              </button>
            )}
            {locked && identityMode === 'unlocked' && (
              <button type="button" onClick={relock}
                className="inline-flex min-h-9 items-center gap-1.5 app-key px-3 text-xs font-bold">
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
                  className="app-cta px-3 py-2 text-xs font-bold">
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
              <InfoValue label={t('companySite.company.name')} value={stored.name} empty={t('companySite.project.empty')} />
              <InfoValue label={t('companySite.company.siret')} value={stored.siret ? formatSiret(stored.siret) : ''} empty={t('companySite.project.empty')} />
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
            <Logo logo={values.logo} initials={companyInitials(values.name)} size="h-20 w-20" />
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickLogo} />
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-9 items-center gap-1.5 app-key px-3 text-xs font-bold">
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
        <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onClose} disabled={busy} className={CANCEL_BUTTON}>{t('common.cancel')}</button>
        <button type="submit" disabled={busy || !dirty || identityMode === 'confirming'}
          className="app-cta inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold transition-colors md:min-h-9">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
          {busy ? t('common.saving') : t('common.save')}
        </button>
      </div>
      </div>
    </form>
  );
}
