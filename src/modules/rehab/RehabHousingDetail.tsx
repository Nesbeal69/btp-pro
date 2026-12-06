import { useState } from 'react';
import { ArrowLeft, KeyRound, ListPlus, Phone, UserRound } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { logementUrl, housingProgress } from './housing';
import RehabTsForm from './RehabTsForm';
import TacheCard from './TacheCard';
import { type Logement, type QuitusModele, type RehabContext, type Tache, type TsScope } from './types';

interface Props {
  logement: Logement;
  ctx: RehabContext;
  quitusModels: QuitusModele[];
  canConfigureQuitus: boolean;
  onBack: () => void;
  backLabel: string;
  onChange: (fn: (logement: Logement) => Logement) => void;
  logements: Logement[];
  showTs: boolean;
  onShowTs: (show: boolean) => void;
  onCreateTs: (titre: string, ids: Set<string>, scope: TsScope) => void;
  onMarketModels: () => void;
  onOpenQuitus: (tacheId: string, mode: 'config' | 'remplir' | 'signer' | 'consulter') => void;
}

export default function RehabHousingDetail({ logement, ctx, quitusModels, canConfigureQuitus, onBack, backLabel, onChange, logements, showTs, onShowTs, onCreateTs, onMarketModels, onOpenQuitus }: Props) {
  const [editConsignes, setEditConsignes] = useState(false);
  const marche = logement.taches.filter((tache) => tache.type === 'standard');
  const ts = logement.taches.filter((tache) => tache.type === 'ts');
  const imprevus = logement.taches.filter((tache) => tache.type === 'imprevu');
  const renderTasks = (tasks: Tache[]) => tasks.map((tache) => (
    <TacheCard key={tache.id} tache={tache} logement={logement} ctx={ctx} quitusModels={quitusModels} canConfigureQuitus={canConfigureQuitus}
      onChange={(fn) => onChange((current) => ({ ...current, taches: current.taches.map((item) => item.id === tache.id ? fn(item) : item) }))}
      onDelete={() => onChange((current) => ({ ...current, taches: current.taches.filter((item) => item.id !== tache.id) }))}
      onOpenQuitus={(mode) => onOpenQuitus(tache.id, mode)}
    />
  ));

  return (
    <div className="space-y-4">
      <nav aria-label="Fil d’Ariane" className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-400">
        <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-1 text-slate-600 hover:text-blue-700"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}</button>
        <span aria-hidden="true">/</span><span className="text-slate-900">Logement {logement.numero}</span>
      </nav>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Fiche logement · {ctx.chantier}</p>
            <h2 className="mt-1 text-xl font-black text-slate-900">Logement {logement.numero}{logement.typologie && ` · ${logement.typologie}`}</h2>
            <p className="mt-1 text-sm text-slate-500">Bâtiment {logement.batiment}{logement.cage && ` · Cage ${logement.cage}`} · Étage {logement.etage || '—'}</p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-2"><UserRound className="h-4 w-4 text-slate-400" aria-hidden="true" />{logement.locataire || 'Locataire non renseigné'}</span>
              <span className="inline-flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />{logement.telephone ? <a href={`tel:${logement.telephone}`} className="font-semibold text-blue-700 underline">{logement.telephone}</a> : 'Téléphone non renseigné'}</span>
            </div>
            <p className="mt-3 text-xs font-bold text-emerald-700">Avancement du logement : {housingProgress(logement)} %</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-2 text-center">
            <QRCodeSVG value={logementUrl(logement.id)} size={92} level="M" aria-label={`QR code du logement ${logement.numero}`} />
            <p className="mt-1 text-[10px] font-bold text-slate-500">QR LOGEMENT</p>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/60 p-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-xs font-bold text-amber-900"><KeyRound className="h-4 w-4" aria-hidden="true" />Consignes d’accès</h3>
            <button type="button" onClick={() => setEditConsignes(!editConsignes)} className="min-h-9 rounded-lg px-2 text-xs font-bold text-amber-800 hover:bg-amber-100">{editConsignes ? 'Terminer' : 'Modifier'}</button>
          </div>
          {editConsignes ? (
            <textarea aria-label="Consignes d’accès" value={logement.consignes} onChange={(event) => onChange((current) => ({ ...current, consignes: event.target.value }))} rows={3} className="mt-2 w-full rounded-lg border border-amber-200 bg-white p-2 text-sm outline-none focus:border-amber-500" />
          ) : <p className="mt-1 whitespace-pre-wrap text-sm text-amber-900">{logement.consignes || 'Aucune consigne renseignée.'}</p>}
        </div>
      </section>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-base font-black text-slate-900">Tâches Marché</h3><p className="mt-1 text-xs text-slate-500">{marche.length} tâche{marche.length > 1 ? 's' : ''} prévue{marche.length > 1 ? 's' : ''} au marché</p></div>
          <button type="button" onClick={onMarketModels} className="min-h-11 rounded-xl border border-blue-200 bg-white px-4 text-xs font-bold text-blue-700 hover:bg-blue-50">Gérer / appliquer les modèles Marché</button>
        </div>
        {marche.length ? <div className="mt-3 space-y-3">{renderTasks(marche)}</div> : <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">Aucune tâche Marché attribuée à ce logement.</p>}
      </section>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-base font-black text-slate-900">Travaux supplémentaires (TS)</h3><p className="mt-1 text-xs text-slate-500">{ts.length} tâche{ts.length > 1 ? 's' : ''} TS sur ce logement</p></div>
          <button type="button" onClick={() => onShowTs(!showTs)} aria-expanded={showTs} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-orange-700 px-4 text-xs font-bold text-white hover:bg-orange-800"><ListPlus className="h-4 w-4" aria-hidden="true" />+ Tâche TS</button>
        </div>
        {showTs && <div className="mt-3"><RehabTsForm logements={logements} currentId={logement.id} onCreate={onCreateTs} onClose={() => onShowTs(false)} /></div>}
        {ts.length ? <div className="mt-3 space-y-3">{renderTasks(ts)}</div> : <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">Aucune tâche TS sur ce logement.</p>}
      </section>
      {imprevus.length > 0 && <section><h3 className="text-base font-black text-slate-900">Imprévus existants</h3><div className="mt-3 space-y-3">{renderTasks(imprevus)}</div></section>}
    </div>
  );
}
