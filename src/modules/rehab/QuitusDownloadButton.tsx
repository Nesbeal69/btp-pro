import { useState } from 'react';
import { quitusDocument } from './quitus';
import type { Logement, RehabContext, Tache } from './types';

export default function QuitusDownloadButton({ tache, logement, ctx, label = 'Télécharger en PDF' }: { tache: Tache; logement: Logement; ctx: RehabContext; label?: string }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const download = async () => {
    setDownloading(true);
    setError('');
    try {
      const { content, legacy } = quitusDocument(tache, logement, ctx);
      const { downloadQuitusPdf } = await import('./quitusPdf');
      await downloadQuitusPdf(content, tache.quitus, legacy);
    } catch (error) {
      setError(error instanceof Error ? `Export PDF impossible : ${error.message}` : 'Export PDF impossible.');
    } finally {
      setDownloading(false);
    }
  };
  return <div><button type="button" disabled={downloading} onClick={() => { void download(); }} className="min-h-10 rounded-lg border border-blue-200 bg-white px-3 text-xs font-bold text-blue-700 disabled:opacity-50">{downloading ? 'Préparation…' : label}</button>{error && <p role="alert" className="mt-1 text-xs font-semibold text-red-700">{error}</p>}</div>;
}
