import { useState } from 'react';
import { newId, type PresetTache } from './types';

interface Props {
  models: PresetTache[];
  customModels: PresetTache[];
  selectedId: string;
  selectedCount: number;
  onSelect: (id: string) => void;
  onApply: () => void;
  onSave: (model: PresetTache) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export default function RehabMarketModels({ models, customModels, selectedId, selectedCount, onSelect, onApply, onSave, onDelete, onClose }: Props) {
  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [titre, setTitre] = useState('');
  const [etapes, setEtapes] = useState('');
  const [error, setError] = useState('');
  const selectedCustom = customModels.find((model) => model.id === selectedId);

  const edit = (model?: PresetTache) => {
    setEditId(model?.id ?? null);
    setTitre(model?.titre ?? '');
    setEtapes(model?.sousEtapes.join('\n') ?? '');
    setError('');
    setEditing(true);
  };

  return (
    <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-sm font-bold text-slate-900">Modèles de tâches Marché</h2><p className="mt-1 text-xs text-slate-600">Sélectionnez les logements dans le parc avant d’appliquer un modèle. Les doublons sont ignorés.</p></div>
        <button type="button" onClick={onClose} className="min-h-10 px-2 text-xs font-bold text-slate-500">Fermer</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <select aria-label="Modèle de tâches Marché" value={selectedId} onChange={(event) => onSelect(event.target.value)} className="min-h-11 min-w-48 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">{models.map((model) => <option key={model.id} value={model.id}>{model.titre}</option>)}</select>
        <button type="button" disabled={!selectedCount} onClick={onApply} className="min-h-11 rounded-xl bg-blue-700 px-4 text-xs font-bold text-white disabled:opacity-40">Appliquer à {selectedCount} logement{selectedCount > 1 ? 's' : ''}</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => edit()} className="min-h-10 rounded-lg px-2 text-xs font-bold text-blue-700 hover:bg-blue-100">+ Nouveau modèle</button>
        {selectedCustom && <>
          <button type="button" onClick={() => edit(selectedCustom)} className="min-h-10 rounded-lg px-2 text-xs font-bold text-blue-700 hover:bg-blue-100">Modifier le modèle</button>
          <button type="button" onClick={() => {
            if (window.confirm('Supprimer ce modèle ? Les tâches déjà attribuées seront conservées.')) {
              onDelete(selectedCustom.id);
              setEditing(false);
            }
          }} className="min-h-10 rounded-lg px-2 text-xs font-bold text-red-700 hover:bg-red-50">Supprimer le modèle</button>
        </>}
      </div>
      {editing && (
        <form onSubmit={(event) => {
          event.preventDefault();
          if (!titre.trim()) return setError('Saisissez le titre du modèle.');
          try {
            onSave({ id: editId ?? newId(), titre: titre.trim(), sousEtapes: etapes.split(/\r?\n/).map((etape) => etape.trim()).filter(Boolean) });
            setEditing(false);
            setError('');
          } catch (error) {
            setError(error instanceof Error ? error.message : 'Impossible d’enregistrer le modèle.');
          }
        }} className="mt-3 space-y-3 rounded-xl border border-blue-200 bg-white p-3">
          <h3 className="text-xs font-bold text-slate-900">{editId ? 'Modifier le modèle' : 'Nouveau modèle Marché'}</h3>
          <label className="block text-xs font-bold text-slate-700">Titre du modèle<input value={titre} onChange={(event) => setTitre(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" placeholder="Ex. Réfection des sols" /></label>
          <label className="block text-xs font-bold text-slate-700">Étapes facultatives · une par ligne<textarea value={etapes} onChange={(event) => setEtapes(event.target.value)} rows={4} className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-sm font-normal" placeholder={'Dépose\nPréparation\nPose'} /></label>
          <p className="text-xs text-slate-500">Les modifications s’appliquent aux futures attributions ; les tâches déjà créées restent inchangées.</p>
          {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2"><button type="submit" className="min-h-10 rounded-lg bg-blue-700 px-3 text-xs font-bold text-white">Enregistrer le modèle</button><button type="button" onClick={() => setEditing(false)} className="min-h-10 px-3 text-xs font-bold text-slate-600">Annuler</button></div>
        </form>
      )}
    </section>
  );
}
