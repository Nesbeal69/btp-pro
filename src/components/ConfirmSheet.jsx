import { CircleHelp, Loader2, TriangleAlert } from 'lucide-react';
import { Sheet } from './ui/Sheet';

// Confirmation d'une action importante, à la place de window.confirm.
// `danger` : bouton rouge pour une suppression ou un retrait ; `busy` : action en cours.
export default function ConfirmSheet({ t, title, body, confirmLabel, danger = false, busy = false, onConfirm, onCancel }) {
  const Icon = danger ? TriangleAlert : CircleHelp;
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
            className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 disabled:opacity-60"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-60 ${
              danger ? 'bg-red-600 hover:bg-red-700 shadow-red-600/20' : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
            }`}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {busy ? t('common.saving') : confirmLabel}
          </button>
        </div>
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${
            danger ? 'bg-red-50 text-red-600 ring-red-100' : 'bg-indigo-50 text-indigo-600 ring-indigo-100'
          }`}
        >
          <Icon className="h-5 w-5" />
        </span>
        {body && <p className="pt-2 text-sm leading-relaxed text-slate-700">{body}</p>}
      </div>
    </Sheet>
  );
}
