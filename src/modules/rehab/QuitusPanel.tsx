import { CheckCircle2, Clock, PenLine } from 'lucide-react';
import QuitusDownloadButton from './QuitusDownloadButton';
import { fieldValue, lineStatus, quitusDocument } from './quitus';
import type { Logement, RehabContext, Tache } from './types';

interface Props {
  tache: Tache;
  logement: Logement;
  ctx: RehabContext;
  onOpen: (mode: 'config' | 'signer') => void;
  canConfigure?: boolean;
}

export default function QuitusPanel({ tache, logement, ctx, onOpen, canConfigure = true }: Props) {
  const { content, legacy } = quitusDocument(tache, logement, ctx);
  return (
    <section aria-label={`Quitus : ${tache.titre}`} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="flex items-center gap-2 text-xs font-bold text-slate-800"><PenLine className="h-4 w-4 text-slate-500" aria-hidden="true" />Quitus</h5>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${tache.quitus ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {tache.quitus ? <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> : <Clock className="h-3 w-3" aria-hidden="true" />}{tache.quitus ? 'Signé' : 'À signer'}
        </span>
      </div>
      <div className="mt-3 space-y-2 text-xs text-slate-600">
        {legacy && <p className="font-semibold text-amber-800">Ancien quitus : détail signé indisponible, données actuelles reconstituées.</p>}
        {tache.quitusBrouillon && <p className="font-semibold text-blue-700">Un brouillon de quitus est enregistré{tache.quitus ? ' ; le PDF affiche le quitus signé.' : '.'}</p>}
        <p className="font-bold text-slate-800">{content.titre}</p>
        {content.intervention && <p className="whitespace-pre-wrap">Adresse : {content.intervention.adresse || 'Non renseignée'} · Allée : {content.intervention.allee || 'Non renseignée'} · Intervention : {content.intervention.dateIntervention ? new Date(content.intervention.dateIntervention).toLocaleString('fr-FR') : 'Non renseignée'} · Intervenants : {content.intervention.intervenants || 'Non renseignés'}</p>}
        {content.lignes.length ? <ul className="space-y-1">{content.lignes.map((ligne) => <li key={ligne.id}>{ligne.libelle || 'Ligne sans intitulé'} · {lineStatus(ligne)}</li>)}</ul> : <p>Aucune ligne de prestation · Intervention {content.interventionFaite ? 'terminée' : 'à faire'}.</p>}
        <p className="whitespace-pre-wrap">Observations : {content.observations || 'Aucune.'}</p>
        {(content.sections ?? []).map((section) => <div key={section.id} className="rounded-lg border border-slate-200 bg-white p-2"><p className="font-bold">{section.titre}</p>{section.champs.map((champ) => <div key={champ.id}><p className="whitespace-pre-wrap">{champ.libelle} : {fieldValue(champ)}</p>{champ.type === 'signature' && champ.valeur && <img src={champ.valeur} alt={`Signature : ${champ.libelle}`} className="h-20 max-w-32 rounded-lg border border-slate-200 object-contain" />}{champ.type === 'photo' && <div className="mt-1 flex flex-wrap gap-2">{champ.valeur.map((photo, index) => <img key={photo.id} src={photo.dataUrl} alt={`${champ.libelle} : photo ${index + 1}`} className="h-20 max-w-32 rounded-lg border border-slate-200 object-contain" />)}</div>}</div>)}<div className="mt-1 flex flex-wrap gap-2">{section.photos.map((photo, index) => <img key={photo.id} src={photo.dataUrl} alt={`${section.titre} : photo ${index + 1}`} className="h-20 max-w-32 rounded-lg border border-slate-200 object-contain" />)}</div></div>)}
        {content.photos.length > 0 && <div className="flex flex-wrap gap-2">{content.photos.map((photo, index) => <img key={photo.id} src={photo.dataUrl} alt={`Photo du quitus ${index + 1}`} className="h-20 max-w-32 rounded-lg border border-slate-200 object-contain" />)}</div>}
        {tache.quitus && <div>{content.attestation && <p>{content.attestation}</p>}<p>Signé par <strong>{tache.quitus.signePar}</strong> le {new Date(tache.quitus.date).toLocaleString('fr-FR')}</p><img src={tache.quitus.signatureDataUrl} alt="Signature du quitus" className="mt-2 h-20 max-w-full rounded-lg border border-slate-200 bg-white object-contain" /></div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onOpen('config')} className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">{tache.type === 'standard' || !canConfigure ? 'Remplir le quitus' : 'Paramétrer le quitus'}</button>
          <button type="button" onClick={() => onOpen('signer')} className="min-h-10 rounded-lg border border-blue-200 bg-white px-3 text-xs font-bold text-blue-700">{tache.quitus ? 'Refaire signer le quitus' : 'Faire signer quitus'}</button>
          <QuitusDownloadButton tache={tache} logement={logement} ctx={ctx} />
        </div>
      </div>
    </section>
  );
}
