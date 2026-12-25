import { useEffect, useRef, useState } from 'react';
import { MailWarning } from 'lucide-react';
import { SECONDARY_BUTTON } from './ui/focus';

// Bandeau du créateur dont l'adresse n'est pas confirmée. `onSend` renvoie le lien ; `onCheck` dit si l'adresse
// est confirmée. Vérifié aussi au retour sur l'onglet : le lien s'ouvre souvent ailleurs.
export default function EmailConfirmationBanner({ t, onSend, onCheck }) {
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const checkRef = useRef(onCheck);
  useEffect(() => { checkRef.current = onCheck; });

  useEffect(() => {
    if (confirmed) return undefined;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      checkRef.current().then(done => { if (done) setConfirmed(true); }).catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [confirmed]);

  if (confirmed) return null;

  const run = async (action, after) => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      after(await action());
    } catch (error) {
      console.error("Confirmation de l'e-mail :", error?.code || error);
      setMessage(error?.code === 'auth/too-many-requests' ? 'emailCheck.tooMany' : 'emailCheck.failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={t('emailCheck.title')} className="flex flex-col gap-3 border-b border-amber-300 bg-amber-50 px-3 py-3 sm:px-4 md:flex-row md:items-center lg:px-6">
      <MailWarning className="hidden h-5 w-5 shrink-0 text-amber-700 md:block" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm text-slate-800">
        <p className="font-bold text-slate-950">{t('emailCheck.title')}</p>
        <p>{t('emailCheck.body')}</p>
        <p role="status" className="font-semibold text-amber-800">{message && t(message)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={SECONDARY_BUTTON} onClick={() => run(onSend, () => setMessage('emailCheck.sent'))}>
          {t('emailCheck.resend')}
        </button>
        <button type="button" disabled={busy} className={SECONDARY_BUTTON}
          onClick={() => run(onCheck, done => { if (done) setConfirmed(true); else setMessage('emailCheck.notYet'); })}>
          {t('emailCheck.check')}
        </button>
      </div>
    </section>
  );
}
