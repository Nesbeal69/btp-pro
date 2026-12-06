import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import PrestationLines from './PrestationLines';
import QuitusDownloadButton from './QuitusDownloadButton';
import QuitusPanel from './QuitusPanel';
import QuitusSections from './QuitusSections';
import SignaturePad, { type SignaturePadHandle } from './SignaturePad';
import { DEFAULT_QUITUS_MODELE, duplicateSectionStructure, QUITUS_ATTESTATION, quitusContent, quitusDraft, taskPhotos, validateQuitusDraft } from './quitus';
import { logementLabel, type Logement, type QuitusBrouillon, type RehabContext, type Tache } from './types';

interface Props {
  mode: 'config' | 'remplir' | 'signer' | 'consulter';
  backLabel: string;
  tache: Tache;
  logement: Logement;
  logements: Logement[];
  ctx: RehabContext;
  canConfigure: boolean;
  onChange: (fn: (tache: Tache) => Tache, requireSave?: boolean) => boolean;
  onBack: () => void;
  onSigner: () => void;
  onConfigure: () => void;
  onSigned: () => void;
}

const buttonClass = 'min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50';

export default function QuitusWorkspace({ mode, backLabel, tache, logement, logements, ctx, canConfigure, onChange, onBack, onSigner, onConfigure, onSigned }: Props) {
  const draft = quitusDraft(tache);
  const padRef = useRef<SignaturePadHandle>(null);
  const [nom, setNom] = useState('');
  const [error, setError] = useState('');
  const [sourceId, setSourceId] = useState('');
  const sources = logements.flatMap((sourceLogement) => sourceLogement.taches.flatMap((sourceTache) => {
    if (sourceLogement.id === logement.id && sourceTache.id === tache.id) return [];
    const versions = [
      { kind: 'brouillon', label: 'Brouillon', sections: sourceTache.quitusBrouillon?.sections },
      { kind: 'signe', label: 'Signé', sections: sourceTache.quitus?.contenu?.sections },
    ];
    return versions.filter((version) => version.sections?.length).map((version) => ({
      id: JSON.stringify([sourceLogement.id, sourceTache.id, version.kind]),
      label: `${logementLabel(sourceLogement)} · ${sourceTache.titre} · ${version.label}`,
      sections: version.sections ?? [],
    }));
  }));
  const source = sources.find((item) => item.id === sourceId);
  const updateDraft = (fn: (draft: QuitusBrouillon) => QuitusBrouillon) => {
    try {
      onChange((current) => ({ ...current, quitusModele: current.quitus && !current.quitusBrouillon ? current.quitus.contenu?.modele : current.quitusModele ?? (!current.quitus && !current.quitusBrouillon && current.type === 'standard' ? { id: DEFAULT_QUITUS_MODELE.id, nom: DEFAULT_QUITUS_MODELE.nom } : undefined), quitusBrouillon: fn(quitusDraft(current)) }));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Impossible d’enregistrer le brouillon.');
    }
  };
  const checkDraft = () => {
    const message = validateQuitusDraft(draft);
    setError(message);
    return !message;
  };
  const sign = () => {
    if (!checkDraft()) return;
    if (!nom.trim()) { setError('Saisissez le nom du signataire.'); return; }
    if (!padRef.current || padRef.current.isEmpty()) { setError('Signature requise.'); return; }
    const signatureDataUrl = padRef.current.toDataUrl();
    try {
      const saved = onChange((current) => {
        const modele = current.quitus && !current.quitusBrouillon ? current.quitus.contenu?.modele : current.quitusModele ?? (!current.quitus && !current.quitusBrouillon && current.type === 'standard' ? { id: DEFAULT_QUITUS_MODELE.id, nom: DEFAULT_QUITUS_MODELE.nom } : undefined);
        const contenu = { ...quitusContent({ ...current, quitusModele: modele, quitusBrouillon: quitusDraft(current) }, logement, ctx), attestation: QUITUS_ATTESTATION };
        return { ...current, quitusBrouillon: undefined, quitus: { signePar: nom.trim(), date: new Date().toISOString(), signatureDataUrl, contenu } };
      }, true);
      if (!saved) { setError('Le quitus n’a pas pu être enregistré. Libérez de l’espace puis réessayez.'); return; }
      onSigned();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Impossible de signer le quitus.');
    }
  };
  const photos = taskPhotos(tache);
  if (mode === 'consulter') return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-2 text-xs font-bold text-slate-600"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{backLabel}</button>
      <h2 className="text-xl font-black text-slate-900">Quitus signé</h2>
      <p className="text-sm text-slate-600">{logementLabel(logement)} · {tache.titre}</p>
      <QuitusPanel tache={tache} logement={logement} ctx={ctx} canConfigure={canConfigure} onOpen={(next) => next === 'config' ? onConfigure() : onSigner()} />
    </div>
  );
  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-2 text-xs font-bold text-slate-600"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{backLabel}</button>
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-bold uppercase text-blue-700">{ctx.chantier} · {logementLabel(logement)}</p>
        <h2 className="mt-1 text-xl font-black text-slate-900">{mode === 'config' ? 'Quitus · Paramétrage' : mode === 'remplir' ? 'Quitus · Formulaire' : 'Faire signer quitus'}</h2>
        <p className="mt-1 text-sm text-slate-600">{tache.titre} · {logement.locataire || 'Locataire non renseigné'}</p>
        {tache.type === 'standard' && <p className="mt-1 text-xs font-bold text-blue-700">Modèle : {tache.quitusModele?.nom ?? (tache.quitusBrouillon || tache.quitus ? 'Quitus existant' : 'Quitus standard')} · {tache.quitusBrouillon ? 'Brouillon en cours' : 'Non rempli'}</p>}
        <p className="mt-2 text-xs text-slate-500">Brouillon et signatures des champs enregistrés localement au fil de la saisie. Le nom et la signature finale du locataire ne sont enregistrés qu’à la validation.</p>
        {tache.quitus && <p className="mt-2 text-xs font-bold text-amber-800">Le quitus signé actuel reste inchangé jusqu’à une nouvelle signature ; celle-ci le remplacera.</p>}
      </header>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">Informations d’intervention</h3>
        <p className="text-xs text-slate-500">Facultatives ; ces informations figureront dans le quitus et son PDF.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['adresse', 'Adresse de la résidence', 'text'],
            ['allee', 'Allée', 'text'],
            ['dateIntervention', 'Date et heure d’intervention', 'datetime-local'],
            ['intervenants', 'Nom des intervenants', 'text'],
          ] as const).map(([key, label, type]) => <label key={key} className="block text-xs font-bold text-slate-700">{label}
            <input type={type} value={draft.intervention?.[key] ?? ''} onChange={(event) => {
              const value = event.target.value;
              updateDraft((current) => ({ ...current, intervention: { adresse: '', allee: '', dateIntervention: '', intervenants: '', ...current.intervention, [key]: value } }));
            }} className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" />
          </label>)}
        </div>
      </section>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">Prestations et observations du quitus</h3>
        <PrestationLines label={`Quitus ${tache.titre}`} lignes={draft.lignes} onChange={(lignes) => updateDraft((current) => ({ ...current, lignes }))} />
        <label className="block text-xs font-bold text-slate-700">Remarques du quitus<textarea value={draft.observations} onChange={(event) => updateDraft((current) => ({ ...current, observations: event.target.value }))} rows={3} className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label>
      </section>
      <section className="space-y-3">
        <div><h3 className="text-base font-black text-slate-900">Sections du quitus</h3><p className="text-xs text-slate-500">{mode === 'config' ? 'Ajoutez des pièces, des champs et leurs photos.' : 'Renseignez les champs et vérifiez les photos avec le locataire.'}</p></div>
        {mode === 'config' && <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
          <label className="block text-xs font-bold text-blue-900">Réutiliser les sections d’un autre quitus
            <select value={sourceId} onChange={(event) => setSourceId(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-blue-200 bg-white px-3 text-sm font-normal text-slate-700">
              <option value="">Choisir un quitus</option>{sources.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <p className="mt-2 text-xs text-blue-800">{sources.length ? 'Les sections et champs sont ajoutés sans réponses ni photos ; les sections existantes sont conservées.' : 'Aucun autre quitus avec des sections sur cet appareil.'}</p>
          <button type="button" disabled={!source} onClick={() => {
            if (!source) { setError('Choisissez un quitus source valide.'); return; }
            const sections = duplicateSectionStructure(source.sections);
            updateDraft((current) => ({ ...current, sections: [...(current.sections ?? []), ...sections] }));
            setSourceId('');
          }} className={`${buttonClass} mt-2 border-blue-200 text-blue-800 disabled:opacity-50`}>Ajouter cette structure</button>
        </div>}
        <QuitusSections sections={draft.sections ?? []} mode={mode === 'config' ? 'config' : 'signer'} logement={logement} ctx={ctx} onChange={(fn) => updateDraft((current) => ({ ...current, sections: fn(current.sections ?? []) }))} />
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">Photos de la tâche · {photos.length}</h3>
        <div className="mt-2 flex flex-wrap gap-2">{photos.map((photo, index) => <img key={photo.id} src={photo.dataUrl} alt={`Photo de tâche ${index + 1}`} className="h-28 max-w-48 rounded-lg border border-slate-200 object-contain" />)}</div>
      </section>
      {mode === 'signer' && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">Signature du locataire</h3>
        <p className="text-sm text-slate-700">{QUITUS_ATTESTATION}</p>
        <label className="block text-xs font-bold text-slate-700">Nom du signataire<input value={nom} onChange={(event) => setNom(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" /></label>
        <p className="text-xs text-slate-500">Signez dans le cadre ci-dessous.</p>
        <SignaturePad ref={padRef} />
        <button type="button" onClick={() => padRef.current?.clear()} className={buttonClass}>Effacer la signature</button>
      </section>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {mode !== 'signer' ? <button type="button" onClick={() => { if (checkDraft()) onSigner(); }} className="min-h-11 rounded-xl bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800">Faire signer quitus</button> : <button type="button" onClick={sign} className="min-h-11 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800">Enregistrer le quitus signé</button>}
        <QuitusDownloadButton tache={tache} logement={logement} ctx={ctx} />
      </div>
      {mode === 'signer' && tache.quitus && <p className="text-xs text-slate-500">Le PDF reste celui du quitus signé actuel jusqu’à la validation de la nouvelle signature.</p>}
    </div>
  );
}
