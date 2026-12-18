import { useId } from 'react';
import {
  Building2,
  CalendarDays,
  Check,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  AlertTriangle,
} from 'lucide-react';
import LanguageSelector from '../i18n/LanguageSelector';
import PrivacyFooter from './PrivacyFooter';

// Écran de connexion / inscription. Purement visuel : l'état et les actions (authentification,
// inscription, choix de formule) restent dans App.jsx et arrivent par les props.

const inputClass = 'block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';

function Field({ label, children, action = null }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={labelClass}>{label}</label>
        {action}
      </div>
      {children(id)}
    </div>
  );
}

function PasswordInput({ id, value, onChange, visible, onToggle, t, autoComplete }) {
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder="••••••••"
        autoComplete={autoComplete}
        className={`${inputClass} pr-11`}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-400 transition hover:text-slate-700 focus:outline-none focus-visible:text-blue-600"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

// Carte sélectionnable (type d'inscription, formule).
function ChoiceCard({ selected, onSelect, children, className = '' }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`relative flex w-full flex-col rounded-2xl border p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 ${
        selected
          ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`absolute right-3.5 top-3.5 flex h-4 w-4 items-center justify-center rounded-full border ${
          selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white'
        }`}
      >
        {selected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
      </span>
      {children}
    </button>
  );
}

function Highlights({ t }) {
  const items = [
    { Icon: CalendarDays, key: 'planning' },
    { Icon: Clock, key: 'pointage' },
    { Icon: ClipboardCheck, key: 'tracking' },
    { Icon: Languages, key: 'languages' },
  ];
  return (
    <ul className="space-y-3.5">
      {items.map(({ Icon, key }) => (
        <li key={key} className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
            <Icon className="h-4 w-4 text-blue-200" aria-hidden="true" />
          </span>
          <span className="pt-1.5 text-sm leading-snug text-slate-200">{t(`auth.highlights.${key}`)}</span>
        </li>
      ))}
    </ul>
  );
}

function BrandPanel({ t }) {
  return (
    // Panneau translucide : l'illustration du fond de page reste visible derrière, sous un voile sombre.
    <aside className="relative bg-slate-950/70 px-6 py-7 text-white backdrop-blur-sm sm:px-8 lg:px-10 lg:py-10">

      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-lg shadow-black/20">
          <img src="/logo-off.png" alt="" className="h-full w-full object-contain" />
        </span>
        <span className="text-xl font-black leading-none tracking-wide">
          BÂTIR+ <span className="font-light text-blue-300">PRO</span>
        </span>
      </div>

      <p className="mt-5 max-w-sm text-sm leading-relaxed text-slate-300">{t('auth.tagline')}</p>

      <div className="mt-8 hidden lg:block">
        <Highlights t={t} />
      </div>
    </aside>
  );
}

function ModeTabs({ t, mode, onSelectMode }) {
  return (
    <div role="group" aria-label={t('auth.chooseAction')} className="flex rounded-xl bg-slate-100 p-1">
      {['login', 'register'].map(value => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onSelectMode(value)}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
            mode === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          {t(value === 'login' ? 'auth.login' : 'auth.register')}
        </button>
      ))}
    </div>
  );
}

function LoginForm({ t, login }) {
  return (
    <form onSubmit={login.onSubmit} className="space-y-4">
      <Field label={t('auth.email')}>
        {id => (
          <input
            id={id}
            type="email"
            required
            autoComplete="email"
            value={login.email}
            onChange={event => login.onEmail(event.target.value)}
            placeholder={t('auth.emailPlaceholder')}
            className={inputClass}
          />
        )}
      </Field>
      <Field
        label={t('auth.password')}
        action={(
          <button type="button" onClick={login.onForgot} className="mb-1.5 text-xs font-semibold text-blue-700 hover:underline">
            {t('auth.forgotPassword')}
          </button>
        )}
      >
        {id => (
          <PasswordInput
            id={id}
            t={t}
            value={login.password}
            onChange={login.onPassword}
            visible={login.showPassword}
            onToggle={login.onTogglePassword}
            autoComplete="current-password"
          />
        )}
      </Field>
      <button type="submit" className="w-full rounded-xl bg-blue-700 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800">
        {t('auth.signIn')}
      </button>
    </form>
  );
}

function PlanChoice({ t, value, onChange }) {
  const plans = [
    { id: 'essentiel', scope: ['s1', 's2', 's3'] },
    { id: 'pro', scope: ['s1', 's2', 's3'] },
  ];
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-xs font-semibold text-slate-700">{t('billing.planChoice')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {plans.map(plan => (
          <ChoiceCard key={plan.id} selected={value === plan.id} onSelect={() => onChange(plan.id)}>
            <span className="pr-6 text-sm font-bold text-slate-900">{t(`billing.plans.${plan.id}.name`)}</span>
            <ul className="mt-2.5 space-y-1.5">
              {plan.scope.map(key => (
                <li key={key} className="flex items-center gap-2 text-xs text-slate-600">
                  <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
                  {t(`billing.plans.${plan.id}.scope.${key}`)}
                </li>
              ))}
            </ul>
          </ChoiceCard>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-200">
        {['allTools', 'noPayment', 'upgradeLater'].map(key => (
          <li key={key} className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            {t(`billing.signup.${key}`)}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function SectionTitle({ children }) {
  return <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{children}</h3>;
}

function RegisterForm({ t, register, onOpenLegal }) {
  const isCreate = register.type === 'create';
  const choices = [
    { value: 'join', Icon: KeyRound, title: 'auth.joinProject', hint: 'auth.enterProjectCode' },
    { value: 'create', Icon: Building2, title: 'auth.createProject', hint: 'auth.createProjectHint' },
  ];

  return (
    <form onSubmit={register.onSubmit} className="space-y-6">
      <section className="space-y-3">
        <SectionTitle>{t('auth.chooseAction')}</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {choices.map(({ value, Icon, title, hint }) => (
            <ChoiceCard key={value} selected={register.type === value} onSelect={() => register.onType(value)}>
              <Icon className={`h-5 w-5 ${register.type === value ? 'text-blue-700' : 'text-slate-400'}`} aria-hidden="true" />
              <span className="mt-2.5 pr-6 text-sm font-bold text-slate-900">{t(title)}</span>
              <span className="mt-1 text-xs leading-snug text-slate-500">{t(hint)}</span>
            </ChoiceCard>
          ))}
        </div>

        {isCreate ? (
          <PlanChoice t={t} value={register.billingPlan} onChange={register.onBillingPlan} />
        ) : (
          <Field label={t('auth.projectCode')}>
            {id => (
              <input
                id={id}
                type="text"
                required
                value={register.projectCode}
                onChange={event => register.onProjectCode(event.target.value)}
                placeholder="CHT-XXXXXX"
                autoComplete="off"
                className={`${inputClass} font-mono uppercase tracking-wider`}
              />
            )}
          </Field>
        )}
      </section>

      <section className="space-y-4">
        <SectionTitle>{t('auth.yourDetails')}</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.lastName')}>
            {id => <input id={id} type="text" required autoComplete="family-name" value={register.lastName} onChange={event => register.onLastName(event.target.value)} className={inputClass} />}
          </Field>
          <Field label={t('auth.firstName')}>
            {id => <input id={id} type="text" required autoComplete="given-name" value={register.firstName} onChange={event => register.onFirstName(event.target.value)} className={inputClass} />}
          </Field>
        </div>
        <Field label={t('auth.email')}>
          {id => <input id={id} type="email" required autoComplete="email" value={register.email} onChange={event => register.onEmail(event.target.value)} placeholder={t('auth.emailPlaceholder')} className={inputClass} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.phone')}>
            {id => <input id={id} type="tel" required autoComplete="tel" value={register.phone} onChange={event => register.onPhone(event.target.value)} placeholder="06 12 34 56 78" className={inputClass} />}
          </Field>
          <Field label={t('auth.password')}>
            {id => (
              <PasswordInput
                id={id}
                t={t}
                value={register.password}
                onChange={register.onPassword}
                visible={register.showPassword}
                onToggle={register.onTogglePassword}
                autoComplete="new-password"
              />
            )}
          </Field>
        </div>
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 px-3.5 py-3">
          <span>
            <span className="block text-xs font-semibold text-slate-800">{t('auth.sharePhone')}</span>
            <span className="mt-0.5 block text-xs text-slate-500">{t('auth.sharePhoneHint')}</span>
          </span>
          <input
            type="checkbox"
            checked={register.sharePhone}
            onChange={event => register.onSharePhone(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
        </label>
      </section>

      <section className="space-y-4">
        <div>
          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              required
              checked={register.acceptTerms}
              onChange={event => register.onAcceptTerms(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-xs font-medium text-slate-800">{t('auth.acceptTerms')}</span>
          </label>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 pl-6.5">
            <button type="button" onClick={() => onOpenLegal('cgu')} className="text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
              {t('auth.readTerms')}
            </button>
            <button type="button" onClick={() => onOpenLegal('privacy')} className="text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
              {t('auth.readPrivacy')}
            </button>
          </div>
        </div>
        <button type="submit" className="w-full rounded-xl bg-blue-700 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800">
          {t(isCreate ? 'auth.createProjectSubmit' : 'auth.registerButton')}
        </button>
      </section>
    </form>
  );
}

export default function AuthScreen({
  t,
  mode,
  onSelectMode,
  error,
  resetSent,
  login,
  register,
  onOpenLegal,
  onBackToLogin,
  onOpenLanding,
}) {
  const isPending = mode === 'pending';

  return (
    <div className="relative isolate flex min-h-screen flex-col bg-slate-950 text-slate-900">
      {/* Fond : illustration locale de chantier (public/auth-bg.svg), fixe, sous un voile de contraste. */}
      <div aria-hidden="true" className="fixed inset-0 -z-10 bg-[url('/auth-bg.svg')] bg-cover bg-bottom" />
      <div aria-hidden="true" className="fixed inset-0 -z-10 bg-gradient-to-b from-slate-950/70 via-slate-950/35 to-slate-950/60" />

      <main className="flex flex-1 items-start justify-center px-3 py-5 sm:px-6 sm:py-10 lg:items-center">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40 ring-1 ring-white/10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <BrandPanel t={t} />

          <section className="bg-white px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {isPending ? <span /> : <ModeTabs t={t} mode={mode} onSelectMode={onSelectMode} />}
              <LanguageSelector alignEnd />
            </div>

            <h2 className="mt-6 text-xl font-bold tracking-tight text-slate-900">
              {t(isPending ? 'auth.pendingTitle' : mode === 'login' ? 'auth.loginTitle' : 'auth.registerTitle')}
            </h2>

            {isPending ? (
              <div className="mt-4 space-y-5">
                <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
                  <p className="text-sm leading-relaxed text-amber-900">{t('auth.pendingText')}</p>
                </div>
                <button type="button" onClick={onBackToLogin} className="w-full rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50">
                  {t('auth.backToLogin')}
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {error && (
                  <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-red-50 px-3.5 py-3 text-sm font-medium text-red-800 ring-1 ring-red-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}
                {resetSent && (
                  <div role="status" className="flex items-start gap-2.5 rounded-xl bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
                    <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('auth.resetSent')}</span>
                  </div>
                )}
                {mode === 'login'
                  ? <LoginForm t={t} login={login} />
                  : <RegisterForm t={t} register={register} onOpenLegal={onOpenLegal} />}
              </div>
            )}
          </section>
        </div>
      </main>

      <div className="pb-4 text-center">
        <button type="button" onClick={onOpenLanding} className="text-xs font-medium text-slate-300 underline underline-offset-4 transition hover:text-white">
          {t('auth.landingPage')}
        </button>
      </div>
      <PrivacyFooter />
    </div>
  );
}
