import { useId, useRef, useState } from 'react';
import { Camera, ChevronDown, Trash2 } from 'lucide-react';
import PrestationLines from './PrestationLines';
import QuitusDownloadButton from './QuitusDownloadButton';
import QuitusPanel from './QuitusPanel';
import { taskProgress } from './housing';
import { assignQuitusModel, DEFAULT_QUITUS_MODELE, taskPhotos } from './quitus';
import { TASK_BADGE } from './taskStyles';
import { stampPhoto } from './watermark';
import { newId, TYPE_LABELS, type Logement, type QuitusModele, type RehabContext, type SousEtape, type Tache } from './types';

interface Props {
  tache: Tache;
  logement: Logement;
  ctx: RehabContext;
  quitusModels: QuitusModele[];
  canConfigureQuitus: boolean;
  onChange: (fn: (tache: Tache) => Tache) => void;
  onDelete: () => void;
  onOpenQuitus: (mode: 'config' | 'remplir' | 'signer' | 'consulter') => void;
}

export default function TacheCard({ tache, logement, ctx, quitusModels, canConfigureQuitus, onChange, onDelete, onOpenQuitus }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const contentId = useId();
  const [expanded, setExpanded] = useState(tache.type !== 'standard');
  const [error, setError] = useState('');
  const [titre, setTitre] = useState(tache.titre);
  const [editingTitle, setEditingTitle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modelId, setModelId] = useState(tache.quitusModele?.id ?? DEFAULT_QUITUS_MODELE.id);
  const pct = taskProgress(tache);
  const photos = taskPhotos(tache);

  const onPhoto = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try {
      setError('');
      for (const file of files) {
        const { dataUrl, meta } = await stampPhoto(file, logement, ctx);
        const photo = { id: newId(), dataUrl, meta };
        onChange((current) => ({ ...current, photos: [...(current.photos ?? []), photo] }));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Impossible d’ajouter la photo.');
    } finally {
      setBusy(false);
    }
  };
  const updateLines = (sousEtapes: SousEtape[]) => onChange((current) => ({
    ...current,
    sousEtapes,
    faite: sousEtapes.length > 0 && sousEtapes.every((item) => item.faite),
  }));

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-1 text-[10px] font-black uppercase tracking-wide ${TASK_BADGE[tache.type]}`}>{TYPE_LABELS[tache.type]}</span>{tache.type === 'ts' && <span className="text-[11px] text-orange-800">Travail supplémentaire</span>}</div>
          {editingTitle ? (
            <form className="mt-2 flex flex-wrap gap-2" onSubmit={(event) => {
              event.preventDefault();
              if (!titre.trim()) { setError('Saisissez le titre de la tâche.'); return; }
              onChange((current) => ({ ...current, titre: titre.trim() }));
              setEditingTitle(false);
              setError('');
            }}>
              <input aria-label="Titre de la tâche" value={titre} onChange={(event) => setTitre(event.target.value)} className="min-h-10 rounded-lg border border-slate-200 px-2 text-sm" />
              <button type="submit" className="min-h-10 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white">Enregistrer</button>
              <button type="button" onClick={() => { setTitre(tache.titre); setEditingTitle(false); setError(''); }} className="min-h-10 px-2 text-xs">Annuler</button>
            </form>
          ) : <div className="mt-2 flex flex-wrap items-center gap-2"><h4 className="text-sm font-bold text-slate-900">{tache.titre}</h4><button type="button" onClick={() => { setTitre(tache.titre); setEditingTitle(true); }} className="min-h-9 text-xs font-bold text-blue-700">Modifier le titre</button></div>}
          {tache.type === 'standard' && <button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded(!expanded)} className="mt-1 inline-flex min-h-10 items-center gap-2 text-xs font-bold text-blue-700"><ChevronDown className={`h-4 w-4 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />{expanded ? 'Replier les prestations' : `Voir les prestations · ${tache.sousEtapes.length} · ${pct} %`}</button>}
        </div>
        <button type="button" aria-label={`Supprimer ${tache.titre}`} onClick={() => window.confirm('Supprimer cette tâche ?') && onDelete()} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
      </header>
      <div id={contentId} hidden={!expanded} className={expanded ? 'grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.8fr)]' : ''}>
        <div>
          <div className="flex justify-between text-xs font-bold text-slate-600"><span>Progression</span><span>{pct} %</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
          {!tache.sousEtapes.length && (
            <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-3 px-2 text-sm text-slate-700"><input type="checkbox" checked={tache.faite} onChange={() => onChange((current) => ({ ...current, faite: !current.faite }))} className="h-4 w-4 accent-emerald-600" />Intervention terminée</label>
          )}
          <div className="mt-3"><h5 className="mb-2 text-xs font-bold text-slate-800">Prestations / points de contrôle</h5><PrestationLines lignes={tache.sousEtapes} onChange={updateLines} label={`Tâche ${tache.titre}`} /></div>
          <label className="mt-4 block text-xs font-bold text-slate-800">Commentaires / observations terrain
            <textarea value={tache.observations ?? ''} onChange={(event) => onChange((current) => ({ ...current, observations: event.target.value }))} rows={3} className="mt-2 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" />
          </label>
        </div>
        <div className="space-y-3">
          <section className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2"><h5 className="flex items-center gap-2 text-xs font-bold text-slate-800"><Camera className="h-4 w-4 text-slate-500" aria-hidden="true" /> Photos / preuves</h5><span className="text-[10px] font-semibold text-slate-500">{photos.length} photo{photos.length > 1 ? 's' : ''}</span></div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(event) => { void onPhoto(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
            {photos.map((photo, index) => <div key={photo.id} className="mt-3"><img src={photo.dataUrl} alt={`Photo filigranée ${index + 1} : ${tache.titre}`} className="max-h-80 w-full rounded-lg bg-slate-100 object-contain" /><div className="flex flex-wrap gap-3"><a href={photo.dataUrl} download={`preuve-${tache.id}-${index + 1}.jpg`} className="mt-2 inline-block text-xs font-bold text-blue-700 underline">Télécharger la photo</a><button type="button" onClick={() => onChange((current) => photo.id === 'legacy' ? { ...current, photoDataUrl: undefined, photoMeta: undefined } : { ...current, photos: (current.photos ?? []).filter((item) => item.id !== photo.id) })} className="mt-2 text-xs font-bold text-red-700">Supprimer la photo</button></div></div>)}
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Camera className="h-4 w-4" aria-hidden="true" />{busy ? 'Ajout en cours…' : 'Ajouter des photos'}</button>
            <p className="mt-2 text-[11px] text-slate-500">Stockage local limité et non synchronisé. Téléchargez vos preuves et quitus.</p>
          </section>
          {tache.type !== 'standard' && <QuitusPanel tache={tache} logement={logement} ctx={ctx} canConfigure={canConfigureQuitus} onOpen={onOpenQuitus} />}
        </div>
      </div>
      {tache.type === 'standard' && <section aria-label={`Quitus : ${tache.titre}`} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
        <div><p className="text-xs font-bold text-slate-700">Quitus <span className={`ml-1 rounded-full px-2 py-1 ${tache.quitus ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{tache.quitus ? 'Signé' : 'Non signé'}</span></p>
          <p className="mt-2 text-xs text-slate-600">{tache.quitus && tache.quitusBrouillon ? 'Modèle du nouveau brouillon' : 'Modèle'} : {tache.quitusModele?.nom ?? (tache.quitusBrouillon || tache.quitus ? 'Quitus existant' : DEFAULT_QUITUS_MODELE.nom)}{tache.quitus && tache.quitusBrouillon ? ' · Quitus signé conservé' : ''}</p>
          <div className="mt-2 flex flex-wrap gap-2"><select aria-label={`Modèle de quitus : ${tache.titre}`} value={modelId} onChange={(event) => setModelId(event.target.value)} className="min-h-10 rounded-lg border border-slate-200 bg-white px-2 text-xs">
            {[DEFAULT_QUITUS_MODELE, ...quitusModels].map((model) => <option key={model.id} value={model.id}>{model.nom}</option>)}
            {tache.quitusModele && ![DEFAULT_QUITUS_MODELE, ...quitusModels].some((model) => model.id === tache.quitusModele?.id) && <option value={tache.quitusModele.id}>{tache.quitusModele.nom} (supprimé)</option>}
          </select><button type="button" className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700" onClick={() => {
            const model = [DEFAULT_QUITUS_MODELE, ...quitusModels].find((item) => item.id === modelId);
            if (!model) { setError('Ce modèle n’existe plus. Choisissez un modèle disponible.'); return; }
            if ((tache.quitusBrouillon || tache.quitus) && !window.confirm('Remplacer les sections et réponses du brouillon par ce modèle ? Le quitus signé actuel sera conservé jusqu’à une nouvelle signature.')) return;
            onChange((current) => assignQuitusModel(current, model));
            setError('');
          }}>Assigner le modèle</button></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onOpenQuitus(tache.quitus ? 'consulter' : 'remplir')} className="min-h-10 rounded-lg border border-blue-200 bg-white px-3 text-xs font-bold text-blue-700 hover:bg-blue-50">Quitus</button>
          <QuitusDownloadButton tache={tache} logement={logement} ctx={ctx} label="Télécharger PDF" />
        </div>
      </section>}
      {error && <p role="alert" className="mx-4 mb-4 rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-700">{error}</p>}
    </article>
  );
}
