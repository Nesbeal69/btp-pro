import { useState } from 'react';
import { accessErrorKey } from '../utils/accessDecision';
import { smsHref } from '../utils/phone';
import { FOCUS, SECONDARY_BUTTON } from './ui/focus';

// Fiche d'un membre : lien pour choisir un nouveau mot de passe, à lui remettre s'il n'a pas accès à ses e-mails.
// `onCreate` renvoie le lien (Cloud Function createPasswordLink). Rien n'est conservé à la fermeture.
export default function PasswordLinkSection({ t, name, phone, onCreate }) {
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const text = t('passwordLink.message', { name, link });

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      setLink(await onCreate());
    } catch (error) {
      console.error('Lien de mot de passe :', error);
      setMessage(accessErrorKey(error, 'passwordLink.failed'));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('passwordLink.copied');
    } catch {
      setMessage('passwordLink.copyFailed');
    }
  };
  // Fenêtre de partage fermée sans envoi : rien à signaler.
  const share = () => navigator.share({ text }).catch(() => {});

  return (
    <section className="space-y-2 border-t border-slate-100 pt-3" aria-labelledby="password-link-title">
      <h4 id="password-link-title" className="text-xs font-bold text-slate-800">{t('passwordLink.title')}</h4>
      <p className="text-xs text-slate-600">{t('passwordLink.description')}</p>
      {!link ? (
        <button type="button" onClick={create} disabled={busy} className={SECONDARY_BUTTON}>{t(busy ? 'passwordLink.busy' : 'passwordLink.create')}</button>
      ) : (
        <>
          <input readOnly value={link} aria-label={t('passwordLink.title')} onFocus={event => event.target.select()}
            className={`app-field w-full px-2.5 py-2 text-base md:text-[13px] ${FOCUS}`} />
          <div className="flex flex-wrap gap-2">
            <a href={smsHref(phone, text)} className={SECONDARY_BUTTON}>{t('passwordLink.sms')}</a>
            {typeof navigator.share === 'function' && <button type="button" onClick={share} className={SECONDARY_BUTTON}>{t('passwordLink.share')}</button>}
            <button type="button" onClick={copy} className={SECONDARY_BUTTON}>{t('passwordLink.copy')}</button>
          </div>
          <p className="text-xs font-semibold text-amber-800">{t('passwordLink.warning')}</p>
        </>
      )}
      <p role="status" className="text-xs font-medium text-slate-800">{message && t(message)}</p>
    </section>
  );
}
