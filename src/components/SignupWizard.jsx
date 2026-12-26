import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Check, CircleCheck, HardHat, KeyRound, Users } from 'lucide-react';
import { DETAIL_LIMITS, PROJECT_TYPES } from '../utils/chantierDetails';
import { COMPANY_LIMITS } from '../utils/onboarding';
import {
  SIGNUP_ROLES, isValidSignupCode, normalizeSignupCode, passwordStrength, signupStepErrors, signupSteps,
} from '../utils/signupWizard';
import { formatMobile, mobileFromEvent } from '../utils/phone';
import { EmailInput, Field, GoogleButton, PasswordInput, SubmitButton } from './AuthFields';
import { checkboxClass, focusClass, inputClass, linkClass } from './authStyles';

// Inscription guidée, une question par écran. Purement visuel : les réponses, l'étape et l'envoi à
// Firebase restent dans App.jsx.

const CHOICES = [
  { value: 'join', Icon: KeyRound, title: 'auth.joinProject', hint: 'signup.path.joinHint' },
  { value: 'create', Icon: HardHat, title: 'auth.createProject', hint: 'signup.path.createHint' },
];

const USAGES = [
  { value: 'solo', Icon: Users, title: 'onboarding.paths.solo.title', hint: 'onboarding.paths.solo.tagline' },
  { value: 'company', Icon: Building2, title: 'onboarding.paths.company.title', hint: 'onboarding.paths.company.tagline' },
];

const STRENGTH_COLORS = ['bg-red-500', 'bg-red-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600'];

function Progress({ t, step, total }) {
  const percent = Math.round((step / total) * 100);
  return (
    <div>
      <div className="flex items-center justify-between text-sm tabular-nums">
        <span className="font-semibold text-slate-900">{t('signup.step', { current: step, total })}</span>
        <span className="font-medium text-slate-600">{percent} %</span>
      </div>
      <div
        role="progressbar"
        aria-label={t('signup.progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

// Grandes cartes à choix unique (boutons radio : flèches, Espace et Entrée au clavier). `details` : contenu ajouté.
function ChoiceCards({ t, name, choices, value: current, onSelect, titleId, details = null }) {
  return (
    <div role="radiogroup" aria-labelledby={titleId} className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      {choices.map(({ value, Icon, title, hint }) => {
        const selected = current === value;
        return (
          <label
            key={value}
            className={`relative flex cursor-pointer items-start gap-3.5 rounded-xl border-2 p-4 transition has-focus-visible:ring-2 has-focus-visible:ring-blue-600 has-focus-visible:ring-offset-2 sm:min-h-48 sm:flex-col sm:gap-4 sm:p-5 ${
              selected ? 'border-[#1D4ED8] bg-blue-50 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-400'
            }`}
          >
            <input type="radio" name={name} value={value} checked={selected} onChange={() => onSelect(value)} className="sr-only" />
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition ${selected ? 'bg-[#1D4ED8] text-white' : 'bg-slate-100 text-slate-600'}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 pr-7 sm:pr-0">
              <span className="block text-base font-bold text-slate-900">{t(title)}</span>
              <span className="mt-1 block text-sm leading-snug text-slate-600">{t(hint)}</span>
              {details?.(value)}
            </span>
            <span aria-hidden="true" className={`absolute right-4 top-4 flex h-5.5 w-5.5 items-center justify-center rounded-full border-2 ${selected ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white' : 'border-slate-300 bg-white'}`}>
              {selected && <Check className="h-3 w-3" strokeWidth={3.5} />}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function PathStep({ t, form, update, titleId }) {
  return (
    <>
      <ChoiceCards t={t} name="signup-path" choices={CHOICES} value={form.type} onSelect={type => update({ type })} titleId={titleId} />
      {form.type === 'create' && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
          {['allTools', 'noPayment', 'upgradeLater'].map(key => (
            <li key={key} className="flex items-start gap-1.5 text-[0.8125rem] text-slate-700">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              {t(`billing.signup.${key}`)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function UsageStep({ t, form, update, errorOf, titleId }) {
  return (
    <>
      <ChoiceCards
        t={t} name="signup-usage" choices={USAGES} value={form.usage} onSelect={usage => update({ usage })} titleId={titleId}
        details={usage => (
          <>
            <span className="mt-2.5 block text-[0.8125rem] font-semibold leading-snug text-blue-800">{t(`onboarding.paths.${usage}.plan`)}</span>
            <span className="mt-2.5 block space-y-1.5">
              {['f1', 'f2', 'f3'].map(feature => (
                <span key={feature} className="flex items-start gap-1.5 text-[0.8125rem] leading-snug text-slate-700">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{t(`onboarding.paths.${usage}.${feature}`)}</span>
                </span>
              ))}
            </span>
          </>
        )}
      />
      {form.usage === 'company' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('onboarding.company.legalName')} error={errorOf('legalName')}>
            {field => <input {...field} type="text" autoComplete="organization" maxLength={COMPANY_LIMITS.legalName} value={form.legalName} onChange={event => update({ legalName: event.target.value })} placeholder={t('onboarding.company.legalNamePlaceholder')} className={inputClass} />}
          </Field>
          <Field label={t('onboarding.company.siret')} error={errorOf('siret')} hint={t('onboarding.company.siretHint')}>
            {field => <input {...field} type="text" inputMode="numeric" autoComplete="off" maxLength={20} value={form.siret} onChange={event => update({ siret: event.target.value })} placeholder={t('onboarding.company.siretPlaceholder')} className={inputClass} />}
          </Field>
        </div>
      )}
    </>
  );
}

// `refused` : code que le serveur vient de refuser, donc plus de message « format correct ».
function JoinStep({ t, form, update, errorOf, refused }) {
  const valid = !refused && isValidSignupCode(form.projectCode);
  return (
    <>
      <Field label={t('auth.projectCode')} error={errorOf('projectCode')} hint={valid ? '' : t('signup.join.hint')}>
        {field => (
          <input
            {...field}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={24}
            value={form.projectCode}
            onChange={event => update({ projectCode: event.target.value.toUpperCase() })}
            onBlur={() => update({ projectCode: normalizeSignupCode(form.projectCode) })}
            placeholder="CHT-XXXXXX"
            className={`${inputClass} h-13 font-mono text-lg tracking-widest sm:text-lg`}
          />
        )}
      </Field>
      <div role="status">
        {valid && (
          <p className="flex items-start gap-2.5 rounded-lg bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
            <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{t('signup.join.valid', { code: normalizeSignupCode(form.projectCode) })}</span>
          </p>
        )}
      </div>
    </>
  );
}

function SiteStep({ t, form, update, errorOf }) {
  const text = key => event => update({ [key]: event.target.value });
  return (
    <>
      <Field label={t('projectForm.fields.name')} error={errorOf('siteName')}>
        {field => <input {...field} type="text" autoComplete="off" maxLength={DETAIL_LIMITS.name} value={form.siteName} onChange={text('siteName')} placeholder={t('projectForm.fields.namePlaceholder')} className={inputClass} />}
      </Field>
      <Field label={t('signup.site.role')} error={errorOf('siteRole')} hint={t('signup.site.roleHint')}>
        {field => (
          <select {...field} value={form.siteRole} onChange={text('siteRole')} className={`${inputClass} cursor-pointer`}>
            <option value="" disabled>{t('signup.site.rolePlaceholder')}</option>
            {SIGNUP_ROLES.map(role => <option key={role.id} value={role.id}>{t(role.label)}</option>)}
          </select>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('signup.site.city')} error={errorOf('siteCity')}>
          {field => <input {...field} type="text" autoComplete="off" maxLength={DETAIL_LIMITS.city} value={form.siteCity} onChange={text('siteCity')} placeholder={t('projectForm.fields.cityPlaceholder')} className={inputClass} />}
        </Field>
        <Field label={t('signup.site.trade')} error={errorOf('siteType')}>
          {field => (
            <select {...field} value={form.siteType} onChange={text('siteType')} className={`${inputClass} cursor-pointer`}>
              <option value="">{t('projectForm.fields.projectTypeNone')}</option>
              {PROJECT_TYPES.map(type => <option key={type} value={type}>{t(`projectForm.types.${type}`)}</option>)}
            </select>
          )}
        </Field>
      </div>
    </>
  );
}

function ContactStep({ t, form, update, errorOf }) {
  const text = key => event => update({ [key]: event.target.value });
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('auth.firstName')} error={errorOf('firstName')}>
          {field => <input {...field} type="text" autoComplete="given-name" maxLength={80} value={form.firstName} onChange={text('firstName')} className={inputClass} />}
        </Field>
        <Field label={t('auth.lastName')} error={errorOf('lastName')}>
          {field => <input {...field} type="text" autoComplete="family-name" maxLength={80} value={form.lastName} onChange={text('lastName')} className={inputClass} />}
        </Field>
      </div>
      <Field label={t('signup.contact.phone')} error={errorOf('phone')}>
        {field => (
          <input {...field} type="tel" autoComplete="tel" maxLength={24} value={form.phone} onChange={event => update({ phone: mobileFromEvent(event) })}
            onBlur={() => update({ phone: formatMobile(form.phone) })} placeholder="06 12 34 56 78" className={inputClass} />
        )}
      </Field>
      {form.phone.trim() && (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3">
          <input type="checkbox" checked={form.sharePhone} onChange={event => update({ sharePhone: event.target.checked })} className={`mt-0.5 ${checkboxClass}`} />
          <span>
            <span className="block text-sm font-medium text-slate-900">{t('auth.sharePhone')}</span>
            <span className="mt-0.5 block text-[0.8125rem] text-slate-600">{t('auth.sharePhoneHint')}</span>
          </span>
        </label>
      )}
      {/* Compte Google : l'adresse est celle du compte ouvert, elle ne se modifie pas ici. */}
      {!form.google && (
        <Field label={t('auth.email')} error={errorOf('email')}>
          {field => <EmailInput {...field} t={t} value={form.email} onChange={email => update({ email })} />}
        </Field>
      )}
    </>
  );
}

function SecurityStep({ t, form, update, errorOf, showPassword, onTogglePassword, onOpenLegal }) {
  const strength = passwordStrength(form.password);
  return (
    <>
      <div>
        <Field label={t('auth.password')} error={errorOf('password')} hint={form.password ? '' : t('signup.password.hint')}>
          {field => (
            <PasswordInput {...field} t={t} autoComplete="new-password" value={form.password} onChange={password => update({ password })}
              visible={showPassword} onToggle={onTogglePassword} />
          )}
        </Field>
        {form.password && (
          <div className="mt-2.5">
            <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map(level => (
                <span key={level} className={`h-1.5 rounded-full transition-colors ${level <= Math.max(strength, 1) ? STRENGTH_COLORS[strength] : 'bg-slate-200'}`} />
              ))}
            </div>
            <p role="status" className="mt-1.5 text-[0.8125rem] text-slate-700">
              {t('signup.password.strength')} <strong className="font-semibold text-slate-900">{t(`signup.password.levels.${strength}`)}</strong>
              {strength < 3 && <span className="block text-slate-600">{t('signup.password.tip')}</span>}
            </p>
          </div>
        )}
      </div>
      <TermsField t={t} form={form} update={update} errorOf={errorOf} onOpenLegal={onOpenLegal} />
    </>
  );
}

function TermsField({ t, form, update, errorOf, onOpenLegal }) {
  const termsError = errorOf('acceptTerms');
  return (
    <div>
      <label className="flex min-h-10 cursor-pointer items-start gap-2.5 text-sm text-slate-900">
        <input
          type="checkbox"
          checked={form.acceptTerms}
          onChange={event => update({ acceptTerms: event.target.checked })}
          aria-invalid={termsError ? true : undefined}
          aria-describedby={termsError ? 'signup-terms-error' : undefined}
          className={`mt-0.5 ${checkboxClass}`}
        />
        <span>{t('auth.acceptTerms')}</span>
      </label>
      {termsError && <p id="signup-terms-error" className="pl-6.5 text-[0.8125rem] font-medium text-red-700">{termsError}</p>}
      <div className="flex flex-wrap gap-x-4 pl-6.5">
        <button type="button" onClick={() => onOpenLegal('cgu')} className={`min-h-10 ${linkClass}`}>{t('auth.readTerms')}</button>
        <button type="button" onClick={() => onOpenLegal('privacy')} className={`min-h-10 ${linkClass}`}>{t('auth.readPrivacy')}</button>
      </div>
    </div>
  );
}

// `notice` : message d'erreur du serveur, affiché sous le titre de l'étape.
export default function SignupWizard({ t, register, google, notice, onOpenLegal }) {
  const { form, step, submitting } = register;
  const steps = signupSteps(form.type, form.google);
  const stepId = steps[step - 1];
  // Erreurs montrées seulement après un essai de passage à l'étape suivante, puis à jour à chaque saisie.
  const [checkedStep, setCheckedStep] = useState(0);
  const formRef = useRef(null);
  const titleRef = useRef(null);
  const shownStepRef = useRef(step);

  // Changement d'étape : curseur dans le premier champ à la souris ; au doigt, sur le titre (pas de clavier imposé).
  useEffect(() => {
    if (shownStepRef.current === step) return;
    shownStepRef.current = step;
    const field = window.matchMedia('(pointer: fine)').matches && formRef.current?.querySelector('input:checked, input:not([type=radio]), select');
    (field || titleRef.current)?.focus();
  }, [step]);

  const errors = checkedStep === step ? signupStepErrors(step, form) : {};
  const errorOf = key => (errors[key] ? t(`signup.errors.${errors[key]}`) : '');

  const handleSubmit = event => {
    event.preventDefault();
    if (submitting) return;
    if (Object.keys(signupStepErrors(step, form)).length) {
      setCheckedStep(step);
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid=true]')?.focus());
      return;
    }
    setCheckedStep(0);
    if (step < steps.length) register.onStep(step + 1);
    else register.onSubmit();
  };

  const titleId = 'signup-step-title';
  const stepProps = { t, form, update: register.onChange, errorOf };

  return (
    <div>
      <Progress t={t} step={step} total={steps.length} />
      <form ref={formRef} noValidate onSubmit={handleSubmit} aria-labelledby={titleId} className="mt-7">
        <h1 id={titleId} ref={titleRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-900 outline-none sm:text-[1.75rem] sm:leading-9">{t(`signup.${stepId}.title`)}</h1>
        <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-slate-600">{t(`signup.${stepId}.subtitle`)}</p>
        {notice && <div className="mt-5">{notice}</div>}
        {form.google && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 rounded-lg bg-blue-50 px-3.5 py-2 text-sm text-slate-900 ring-1 ring-blue-200">
            <span className="min-w-0 flex-1 wrap-anywhere">{t('auth.google.signedInAs', { email: form.email })}</span>
            <button type="button" onClick={google.onCancel} disabled={submitting} className={`min-h-10 ${linkClass}`}>{t('auth.google.change')}</button>
          </div>
        )}
        <fieldset disabled={submitting} className="mt-6 min-w-0 space-y-5">
          {stepId === 'path' && <PathStep {...stepProps} titleId={titleId} />}
          {stepId === 'usage' && <UsageStep {...stepProps} titleId={titleId} />}
          {stepId === 'join' && <JoinStep {...stepProps} refused={Boolean(notice)} />}
          {stepId === 'site' && <SiteStep {...stepProps} />}
          {stepId === 'contact' && <ContactStep {...stepProps} />}
          {stepId === 'password' && (
            <SecurityStep {...stepProps} showPassword={register.showPassword} onTogglePassword={register.onTogglePassword} onOpenLegal={onOpenLegal} />
          )}
          {stepId === 'terms' && <TermsField {...stepProps} onOpenLegal={onOpenLegal} />}
        </fieldset>
        <div className="mt-7 flex gap-3">
          {step > 1 && (
            <button type="button" onClick={register.onBack} disabled={submitting} className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-base font-medium text-slate-800 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 ${focusClass}`}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t('signup.back')}
            </button>
          )}
          <SubmitButton submitting={submitting} royal>
            {step < steps.length
              ? <>{t('signup.next')} <ArrowRight className="h-4 w-4" aria-hidden="true" /></>
              : t(submitting ? 'signup.creating' : 'signup.finish')}
          </SubmitButton>
        </div>
        {stepId === 'path' && !form.google && <div className="mt-5"><GoogleButton t={t} ready={google.ready} onClick={google.onContinue} disabled={submitting} /></div>}
      </form>
    </div>
  );
}
