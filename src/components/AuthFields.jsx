import { useId } from 'react';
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
