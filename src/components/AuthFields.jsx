import { useId, useState } from 'react';
import { Eye, EyeOff, LoaderCircle, Mail } from 'lucide-react';
import { focusClass, inputClass } from './authStyles';

// Champs communs à la connexion et à l'inscription guidée. `children` reçoit les attributs du champ
// (id, et le lien vers l'erreur ou l'aide pour les lecteurs d'écran).
export function Field({ label, children, action = null, error = '', hint = '' }) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-900">{label}</label>
        {action}
      </div>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error || hint ? noteId : undefined,
      })}
      {(error || hint) && (
        <p id={noteId} className={`mt-1.5 text-[0.8125rem] leading-snug ${error ? 'font-medium text-red-700' : 'text-slate-600'}`}>{error || hint}</p>
      )}
    </div>
  );
}

export function EmailInput({ value, onChange, t, ...field }) {
  return (
    <div className="relative">
      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      <input
        {...field}
        type="email"
        required
        autoComplete="email"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={t('auth.emailPlaceholder')}
        className={`${inputClass} pl-10`}
      />
    </div>
  );
}

export function PasswordInput({ value, onChange, visible, onToggle, t, ...field }) {
  return (
    <div className="relative">
      <input
        {...field}
        type={visible ? 'text' : 'password'}
        required
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder="••••••••"
        className={`${inputClass} pr-11`}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={t(visible ? 'auth.hidePassword' : 'auth.showPassword')}
        className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-lg text-slate-500 transition hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

// Logo « G » officiel : ses couleurs sont imposées par Google.
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

// `ready` : application chargée. La fenêtre Google doit s'ouvrir dès le clic, sinon le navigateur la bloque.
export function GoogleButton({ t, ready, onClick, disabled = false }) {
  const [busy, setBusy] = useState(false);
  const handleClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onClick();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-sm text-slate-600">
        <span aria-hidden="true" className="h-px flex-1 bg-slate-300" />{t('auth.google.or')}<span aria-hidden="true" className="h-px flex-1 bg-slate-300" />
      </div>
      <button
        type="button"
        onClick={handleClick}
        disabled={!ready || busy || disabled}
        aria-busy={busy}
        className={`flex min-h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-medium text-slate-900 shadow-xs transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-70 ${focusClass}`}
      >
        {busy ? <LoaderCircle className="h-5 w-5 animate-spin text-slate-600" aria-hidden="true" /> : <GoogleLogo />}
        {t('auth.google.continue')}
      </button>
    </div>
  );
}

// `royal` : bleu #1D4ED8 de l'inscription guidée, comme sa barre de progression et ses cartes.
export function SubmitButton({ submitting = false, royal = false, children }) {
  return (
    <button
      type="submit"
      disabled={submitting}
      aria-busy={submitting}
      className={`flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-base font-semibold text-white shadow-sm transition disabled:cursor-wait ${
        royal ? 'bg-[#1D4ED8] hover:bg-blue-800 disabled:bg-blue-800' : 'bg-blue-600 hover:bg-blue-700 disabled:bg-blue-700'
      } ${focusClass}`}
    >
      {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
