import { Sheet } from './ui/Sheet';

// Confirmation d'une action importante, à la place de window.confirm.
// `danger` : bouton rouge pour une suppression ou un retrait ; `busy` : action en cours.
export default function ConfirmSheet({ t, title, body, confirmLabel, danger = false, busy = false, onConfirm, onCancel }) {
  return (
    <Sheet
      placement="center"
      title={title}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onCancel(); }}
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-60 ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {busy ? t('common.saving') : confirmLabel}
          </button>
        </div>
      )}
    >
      {body && <p className="text-sm leading-relaxed text-slate-700">{body}</p>}
    </Sheet>
  );
}
