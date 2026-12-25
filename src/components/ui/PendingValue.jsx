// À la place d'un chiffre : barre grise tant que la donnée n'est pas arrivée, « — » si elle n'a pas pu être lue.
// Un 0 affiché est donc toujours un vrai 0.
export default function PendingValue({ t, status = 'loading' }) {
  if (status === 'error') return <span title={t('common.dataLoadFailed')}>—</span>;
  return (
    <span data-pending className="inline-block">
      <span aria-hidden="true" className="inline-block h-[0.8em] w-[1.3em] animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
      <span className="sr-only">{t('common.dataLoading')}</span>
    </span>
  );
}
