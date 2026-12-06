import { useState } from 'react';
import { importMigration, normalizeRehabProjectCode, previewMigration, type MigrationItem, type RehabLists, type SharedRehabStore } from './persistence';

interface Props {
  projectCode: string;
  canManage: boolean;
  readLocal: () => RehabLists;
  shared: SharedRehabStore;
}

export default function RehabMigration({ projectCode, canManage, readLocal, shared }: Props) {
  const [preview, setPreview] = useState<{ local: RehabLists; items: MigrationItem[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const inspect = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    setPreview(null);
    try {
      const code = normalizeRehabProjectCode(projectCode);
      const local = readLocal();
      const remote = await shared.read(code);
      setPreview({ local, items: previewMigration(local, remote) });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de comparer les données du chantier.');
    } finally {
      setBusy(false);
    }
  };
  const migrate = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      const result = await importMigration(projectCode, preview.local, shared);
      setPreview(null);
      setMessage(`${result.imported} élément(s) importé(s), ${result.conflicts} conflit(s) conservé(s) sans modification. Actualisez l’aperçu pour vérifier le résultat.`);
    } catch (reason) {
      setPreview(null);
      setError(`Import interrompu : ${reason instanceof Error ? reason.message : 'erreur inconnue'}. Certains éléments peuvent déjà être importés ; actualisez l’aperçu avant de réessayer.`);
    } finally {
      setBusy(false);
    }
  };
  return <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
    <h3 className="text-sm font-bold text-blue-900">Importer les données locales vers le chantier partagé</h3>
    <p className="text-xs text-blue-900">La comparaison nécessite une connexion. Aucun élément existant ne sera remplacé. Les tâches comprennent leurs brouillons, photos et signatures ; les conflits restent sur cet appareil.</p>
    <p className="text-xs text-blue-900">L’import est une copie ponctuelle : les modifications ultérieures dans Réhab restent locales et ne sont pas synchronisées automatiquement.</p>
    {canManage ? <button type="button" disabled={busy} onClick={() => { void inspect(); }} className="min-h-10 rounded-lg border border-blue-300 bg-white px-3 text-xs font-bold text-blue-800 disabled:opacity-50">{busy ? 'Opération en cours…' : 'Comparer avec le chantier'}</button> : <p className="text-xs font-semibold text-blue-900">La migration est réservée aux gestionnaires du chantier.</p>}
    {preview && <>
      <p className="text-xs font-bold text-blue-900">{preview.items.filter((item) => item.status === 'new').length} nouveau(x) · {preview.items.filter((item) => item.status === 'identical').length} déjà présent(s) · {preview.items.filter((item) => item.status === 'conflict').length} conflit(s)</p>
      <ul className="max-h-80 space-y-1 overflow-auto rounded-lg bg-white p-3 text-xs" aria-label="Aperçu de la migration">{preview.items.map((item, index) => <li key={`${item.kind}:${item.logementId ?? ''}:${item.id}:${index}`}><strong>{item.status === 'new' ? 'Nouveau' : item.status === 'identical' ? 'Identique' : 'Conflit'}</strong> · {item.kind} · {item.label}{item.reason ? ` — ${item.reason}` : ''}</li>)}</ul>
      <button type="button" disabled={busy || !preview.items.some((item) => item.status === 'new')} onClick={() => { void migrate(); }} className="min-h-10 rounded-lg bg-blue-700 px-3 text-xs font-bold text-white disabled:opacity-50">Importer uniquement les nouveaux éléments</button>
    </>}
    {message && <p role="status" className="text-xs font-semibold text-blue-900">{message}</p>}
    {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
  </section>;
}
