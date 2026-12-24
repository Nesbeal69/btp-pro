// PDF déjà joints à la feuille en cours de saisie (création et modification), retirables un par un.
export default function PlanAttachedFiles({ t, files, onRemove }) {
  if (!files?.length) return null;
  return (
    <ul className="mt-2 space-y-1.5">
      {files.map((file, index) => (
        <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1">
          <span className="min-w-0 truncate text-sm font-semibold text-slate-800">{file.name || 'Document.pdf'}</span>
          <button
            type="button"
            onClick={() => onRemove(index)}
            aria-label={t('planning.removeFile', { name: file.name || 'Document.pdf' })}
            className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-bold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            {t('planning.removeFileShort')}
          </button>
        </li>
      ))}
    </ul>
  );
}
