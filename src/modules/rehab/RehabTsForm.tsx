import { useState } from 'react';
import { logementLabel, type Logement, type TsScope } from './types';

interface Props {
  logements: Logement[];
  currentId?: string;
  onCreate: (titre: string, ids: Set<string>, scope: TsScope) => void;
  onClose: () => void;
}

export default function RehabTsForm({ logements, currentId, onCreate, onClose }: Props) {
  const [titre, setTitre] = useState('');
  const [scope, setScope] = useState<TsScope | ''>('');
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const ids = scope === 'tous'
    ? new Set(logements.map((logement) => logement.id))
    : scope === 'logement' && currentId ? new Set([currentId])
      : scope === 'certains' ? selection : new Set<string>();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!titre.trim()) return setError('Saisissez le titre de la tâche TS.');
    if (!scope) return setError('Choisissez la portée de la tâche TS.');
    if (!ids.size) return setError('Sélectionnez au moins un logement.');
    try {
      onCreate(titre, ids, scope);
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Impossible de créer la tâche TS.');
    }
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-orange-200 bg-orange-50/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="text-sm font-bold text-slate-900">Créer une tâche TS</h3><p className="mt-1 text-xs text-slate-600">Une tâche et un quitus distincts seront créés pour chaque logement choisi.</p></div>
        <button type="button" onClick={onClose} className="min-h-10 px-2 text-xs font-bold text-slate-500">Fermer</button>
      </div>
      <label className="mt-3 block text-xs font-bold text-slate-700">Titre de la tâche TS
        <input value={titre} onChange={(event) => setTitre(event.target.value)} placeholder="Ex. Réparation d’une fuite" className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal" />
      </label>
      <fieldset className="mt-4">
        <legend className="text-xs font-bold text-slate-700">Portée obligatoire</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {([
            ['tous', 'Tous les logements'],
            ['logement', 'Ce logement uniquement'],
            ['certains', 'Certains logements'],
          ] as const).map(([value, label]) => (
            <label key={value} className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${scope === value ? 'border-orange-400 bg-white text-orange-800' : 'border-slate-200 bg-white text-slate-700'} ${value === 'logement' && !currentId ? 'opacity-50' : ''}`}>
              <input type="radio" name="ts-scope" value={value} checked={scope === value} disabled={value === 'logement' && !currentId} onChange={() => { setScope(value); setError(''); }} className="accent-orange-600" />{label}
            </label>
          ))}
        </div>
      </fieldset>
      {scope === 'certains' && (
        <fieldset className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
          <legend className="px-1 text-xs font-bold text-slate-700">Logements concernés</legend>
          <div className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">
            {logements.map((logement) => (
              <label key={logement.id} className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-xs text-slate-700 hover:bg-slate-50">
                <input type="checkbox" checked={selection.has(logement.id)} onChange={() => setSelection((previous) => {
                  const next = new Set(previous);
                  if (!next.delete(logement.id)) next.add(logement.id);
                  return next;
                })} className="h-4 w-4 accent-orange-600" />{logementLabel(logement)}
              </label>
            ))}
            {!logements.length && <p className="text-xs text-slate-500">Aucun logement disponible.</p>}
          </div>
        </fieldset>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" className="min-h-11 rounded-xl bg-orange-700 px-4 text-xs font-bold text-white hover:bg-orange-800">Créer la tâche TS</button>
        <span className="text-xs text-slate-600">{ids.size} logement{ids.size > 1 ? 's' : ''} concerné{ids.size > 1 ? 's' : ''}</span>
      </div>
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{error}</p>}
    </form>
  );
}
