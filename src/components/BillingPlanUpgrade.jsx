import { useState } from 'react';
import { Sheet } from './ui/Sheet';

// Passage de la formule Essentiel à Pro pour le chantier actif. Aucun paiement : la formule est
// seulement enregistrée sur le chantier. `reason` : limite atteinte qui a ouvert la fenêtre (facultatif).
export default function BillingPlanUpgrade({ t, reason = '', onUpgrade, onClose, onNotify }) {
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onUpgrade();
      onNotify?.(t('billing.upgrade.done'), 'success');
      onClose();
    } catch (error) {
      console.error('Erreur passage en formule Pro :', error);
      onNotify?.(t('billing.upgrade.failed'), 'error');
      setBusy(false);
    }
  };

  return (
    <Sheet
      placement="center"
      title={t('billing.upgrade.title')}
      subtitle={t('billing.upgrade.subtitle')}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={confirm}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {busy ? t('billing.upgrade.saving') : t('billing.upgrade.confirm')}
          </button>
        </div>
      )}
    >
      {reason && (
        <p role="alert" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{reason}</p>
      )}
      <ul className="space-y-1.5 text-xs text-slate-700">
        <li>{t('billing.plans.pro.projects')}</li>
        <li>{t('billing.plans.pro.teams')}</li>
        <li>{t('billing.plans.allTools')}</li>
      </ul>
      <p className="mt-3 text-[11px] font-medium text-slate-500">{t('billing.noPayment')}</p>
    </Sheet>
  );
}
