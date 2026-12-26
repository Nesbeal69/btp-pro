import { useState } from 'react';
import { CANCEL_BUTTON, DANGER_BUTTON, FOCUS } from './ui/focus';

// Suppression de son propre compte, dans la fenêtre du profil. `onDelete(motDePasse)` renvoie une clé d'erreur, ou rien.
// `google` : compte sans mot de passe, confirmé dans la fenêtre Google (préparée par `onOpen`).
export default function DeleteAccountSection({ t, onDelete, google = false, onOpen }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => { setOpen(false); setPassword(''); setError(''); };
  const confirm = async () => {
    if (busy) return;
    if (!google && !password) { setError('deleteAccount.passwordRequired'); return; }
    setBusy(true);
    setError('');
    const failure = await onDelete(password);
    if (failure) { setError(failure); setBusy(false); }
  };

  return (
    <section className="space-y-2 border-t border-slate-100 pt-3" aria-labelledby="delete-account-title">
      <h4 id="delete-account-title" className="text-xs font-bold text-slate-800">{t('deleteAccount.title')}</h4>
      <p className="text-xs text-slate-600">{t('deleteAccount.description')}</p>
      {!open ? (
        <button type="button" onClick={() => { onOpen?.(); setOpen(true); }} className={DANGER_BUTTON}>{t('deleteAccount.open')}</button>
      ) : (
        <div className="space-y-2">
          {google ? <p className="text-xs font-semibold text-slate-700">{t('deleteAccount.googleHint')}</p> : <>
          <label htmlFor="delete-account-password" className="block text-xs font-semibold text-slate-700">{t('deleteAccount.password')}</label>
          <input
            id="delete-account-password"
            type="password"
            autoComplete="current-password"
            value={password}
            disabled={busy}
            onChange={event => setPassword(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); confirm(); } }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'delete-account-error' : undefined}
            className={`app-field w-full px-2.5 py-2 text-base md:text-[13px] ${FOCUS}`}
          />
          </>}
          {error && <p id="delete-account-error" role="alert" className="text-xs font-medium text-red-700">{t(error)}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={close} disabled={busy} className={CANCEL_BUTTON}>{t('common.cancel')}</button>
            <button type="button" onClick={confirm} disabled={busy} className={DANGER_BUTTON}>{t(busy ? 'deleteAccount.busy' : 'deleteAccount.confirm')}</button>
          </div>
        </div>
      )}
    </section>
  );
}
