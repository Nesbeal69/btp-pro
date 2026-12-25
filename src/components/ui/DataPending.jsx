// À la place d'une liste ou d'un message « rien à afficher » : chargement en cours, ou lecture impossible.
export default function DataPending({ t, status = 'loading' }) {
  return (
    <p role="status" className={`app-well mt-3 px-4 py-6 text-center text-sm font-semibold ${status === 'error' ? 'text-red-800' : 'text-slate-700'}`}>
      {t(status === 'error' ? 'common.dataLoadFailed' : 'common.dataLoading')}
    </p>
  );
}
