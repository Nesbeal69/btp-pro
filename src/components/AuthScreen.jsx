import { useState } from 'react';
import { AlertTriangle, ArrowRight, Calendar, Check, Clock, Globe, ShieldCheck } from 'lucide-react';
import LanguageSelector from '../i18n/LanguageSelector';
import { BuildingBackdrop, CraneBackdrop } from './AuthBackdrops';
import { EmailInput, Field, GoogleButton, PasswordInput, SubmitButton } from './AuthFields';
import { checkboxClass, focusClass } from './authStyles';
import PrivacyFooter from './PrivacyFooter';
import SignupWizard from './SignupWizard';

// Écran de connexion / inscription. Purement visuel : l'état et les actions (authentification,
// inscription) restent dans App.jsx et arrivent par les props. Inscription guidée : SignupWizard.

function Highlights({ t }) {
  const items = [
    { Icon: Calendar, key: 'planning' },
    { Icon: Clock, key: 'pointage' },
    { Icon: ShieldCheck, key: 'tracking' },
    { Icon: Globe, key: 'languages' },
  ];
  return (
    <ul className="space-y-4.5">
      {items.map(({ Icon, key }) => (
        <li key={key} className="flex items-start gap-3">
          <Icon className="h-5 w-5 shrink-0 text-cyan-400" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[0.9375rem] leading-5 text-slate-200">{t(`auth.highlights.${key}`)}</span>
        </li>
      ))}
    </ul>
  );
}

// Sur mobile et tablette, le panneau se réduit au logo et à l'accroche : le formulaire reste visible d'emblée.
function BrandPanel({ t }) {
  return (
    <aside className="relative bg-[#0b1528] text-white lg:col-span-5">
      <div className="relative flex flex-col justify-center px-5 py-6 sm:px-8 lg:sticky lg:top-0 lg:min-h-screen lg:px-9 lg:py-10 xl:px-12">
        <CraneBackdrop />
        <div className="relative flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white lg:h-12 lg:w-12">
              <img src="/logo-128.png" alt="" className="h-full w-full object-contain" />
            </span>
            <span className="whitespace-nowrap text-2xl font-bold leading-none tracking-tight lg:text-[1.625rem]">
              BÂTIR+ <span className="font-light">PRO</span>
            </span>
          </div>
          <span className="rounded-full border border-slate-500/60 bg-slate-700/40 px-3 py-1 text-xs text-slate-100 sm:text-[0.8125rem]">
            {t('auth.badge')}
          </span>
        </div>

        <p className="relative mt-4 max-w-md text-base leading-relaxed text-slate-100 lg:mt-6 lg:text-xl lg:leading-7">{t('auth.tagline')}</p>

        <div className="relative mt-8 hidden lg:block">
          <Highlights t={t} />
        </div>
      </div>
    </aside>
  );
}

function ModeTabs({ t, mode, onSelectMode }) {
  return (
    <div role="group" aria-label={`${t('auth.login')} / ${t('auth.register')}`} className="flex rounded-lg bg-slate-100 p-1">
      {['login', 'register'].map(value => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onSelectMode(value)}
          className={`min-h-10 cursor-pointer rounded-md px-3 text-sm transition lg:min-h-7 ${focusClass} ${
            mode === value ? 'bg-white font-semibold text-blue-700 shadow-sm' : 'font-medium text-slate-600 hover:text-slate-900'
          }`}
        >
          {t(value === 'login' ? 'auth.login' : 'auth.register')}
        </button>
      ))}
    </div>
  );
}

function LoginForm({ t, login }) {
  // Le bouton reste bloqué pendant l'envoi, pour éviter une double connexion.
  const [submitting, setSubmitting] = useState(false);
  const handleSubmit = async event => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await login.onSubmit(event);
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Field label={t('auth.email')}>
        {field => <EmailInput {...field} t={t} value={login.email} onChange={login.onEmail} />}
      </Field>
      <Field
        label={t('auth.password')}
        action={(
          <button type="button" onClick={login.onForgot} className={`-mb-1.25 -mt-2.75 min-h-10 cursor-pointer rounded text-right text-sm font-medium text-blue-700 hover:underline ${focusClass}`}>
            {t('auth.forgotPassword')}
          </button>
        )}
      >
        {field => (
          <PasswordInput
            {...field}
            t={t}
            value={login.password}
            onChange={login.onPassword}
            visible={login.showPassword}
            onToggle={login.onTogglePassword}
            autoComplete="current-password"
          />
        )}
      </Field>
      <label className="-mt-2 mb-3 flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm text-slate-800">
        <input
          type="checkbox"
          checked={login.stayConnected}
          onChange={event => login.onStayConnected(event.target.checked)}
          className={checkboxClass}
        />
        {t('auth.stayConnected')}
      </label>
      <SubmitButton submitting={submitting}>{t('auth.signIn')}</SubmitButton>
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
  google,
  onOpenLegal,
  onBackToLogin,
  onOpenLanding,
}) {
  const isPending = mode === 'pending';
  const errorNotice = error && (
    <div role="alert" className="flex items-start gap-2.5 rounded-lg bg-red-50 px-3.5 py-3 text-sm font-medium text-red-800 ring-1 ring-red-200">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{error}</span>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900 lg:grid lg:grid-cols-12">
      <BrandPanel t={t} />

      <div className="flex min-w-0 flex-1 flex-col lg:col-span-7">
        <header className="relative z-10 flex min-h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-8 lg:min-h-19 lg:justify-end">
          {!isPending && <ModeTabs t={t} mode={mode} onSelectMode={onSelectMode} />}
          <LanguageSelector alignEnd plain className="ml-auto lg:ml-0" />
        </header>

        <main className="relative isolate flex flex-1 items-start justify-center overflow-hidden bg-linear-to-br from-white via-[#f8fbff] to-[#eaf2fb] px-5 py-8 sm:px-8 sm:py-12 lg:items-center">
          <div aria-hidden="true" className="absolute inset-0 -z-10"><BuildingBackdrop /></div>
          <div className={`w-full ${mode === 'register' ? 'max-w-xl' : 'max-w-sm'}`}>
            {mode === 'register' ? (
              <SignupWizard t={t} register={register} google={google} notice={errorNotice} onOpenLegal={onOpenLegal} />
            ) : (
              <>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[1.75rem] sm:leading-9">
                  {t(isPending ? 'auth.pendingTitle' : 'auth.loginTitle')}
                </h1>
                {isPending ? (
                  <div className="mt-5 space-y-5">
                    <div className="flex items-start gap-3 rounded-lg bg-amber-50 p-4 ring-1 ring-amber-200">
                      <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
                      <p className="text-sm leading-relaxed text-amber-900">{t('auth.pendingText')}</p>
                    </div>
                    <button type="button" onClick={onBackToLogin} className={`h-11 w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 transition hover:bg-slate-50 ${focusClass}`}>
                      {t('auth.backToLogin')}
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-slate-600">{t('auth.loginSubtitle')}</p>
                    <div className="mt-6 space-y-5">
                      {errorNotice}
                      {resetSent && (
                        <div role="status" className="flex items-start gap-2.5 rounded-lg bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
                          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{t('auth.resetSent')}</span>
                        </div>
                      )}
                      <LoginForm t={t} login={login} />
                      <GoogleButton t={t} ready={google.ready} onClick={google.onContinue} />
                    </div>
                  </>
                )}
              </>
            )}

            <button type="button" onClick={onOpenLanding} className={`mx-auto mt-3 flex min-h-10 cursor-pointer items-center gap-1.5 rounded px-2 text-sm text-slate-600 transition hover:text-blue-700 ${focusClass}`}>
              {t('auth.landingPage')} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </main>

        <PrivacyFooter slim />
      </div>
    </div>
  );
}
