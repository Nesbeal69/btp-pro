import { newId, type SousEtape } from './types';
import { lineStatus } from './quitus';

interface Props {
  lignes: SousEtape[];
  onChange: (lignes: SousEtape[]) => void;
  label: string;
}

export default function PrestationLines({ lignes, onChange, label }: Props) {
  return (
    <div className="space-y-2">
      {lignes.map((ligne, index) => (
        <div key={ligne.id} className="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white p-2">
          <input aria-label={`${label} : ligne ${index + 1}`} value={ligne.libelle} onChange={(event) => onChange(lignes.map((item) => item.id === ligne.id ? { ...item, libelle: event.target.value } : item))} placeholder="Prestation ou point de contrôle" className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-sm" />
          <select aria-label={`${label} : état ligne ${index + 1}`} value={lineStatus(ligne)} onChange={(event) => {
            const value = event.target.value;
            onChange(lignes.map((item) => item.id === ligne.id ? { ...item, faite: value === 'Validé', reserve: value === 'Réserve' } : item));
          }} className="min-h-10 rounded-lg border border-slate-200 bg-white px-2 text-xs">
            <option>À faire</option><option>Validé</option><option>Réserve</option>
          </select>
          <button type="button" aria-label={`${label} : supprimer ligne ${index + 1}`} onClick={() => onChange(lignes.filter((item) => item.id !== ligne.id))} className="min-h-10 rounded-lg px-2 text-xs font-bold text-red-700 hover:bg-red-50">Supprimer</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...lignes, { id: newId(), libelle: '', faite: false }])} className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">+ Ajouter une ligne</button>
    </div>
  );
}
