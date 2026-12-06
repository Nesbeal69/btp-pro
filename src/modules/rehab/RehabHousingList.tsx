import { ArrowUpRight, KeyRound, Phone, QrCode, Search, UserRound } from 'lucide-react';
import { housingHasEvidence, housingHasUnsignedQuitus, housingProgress, housingStatus, STATUS_LABELS, type HousingStatus } from './housing';
import { hasTaskEvidence } from './quitus';
import { TASK_BADGE } from './taskStyles';
import { logementLabel, type Logement } from './types';

interface Props {
  logements: Logement[];
  selection: Set<string>;
  onSelection: (ids: Set<string>) => void;
  onOpen: (id: string) => void;
  onQr: (id: string) => void;
  recherche: string;
  onRecherche: (value: string) => void;
  batiment: string;
  onBatiment: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  aleasOnly: boolean;
  onAleasOnly: (value: boolean) => void;
  photosOnly: boolean;
  onPhotosOnly: (value: boolean) => void;
  unsignedOnly: boolean;
  onUnsignedOnly: (value: boolean) => void;
}

export default function RehabHousingList(props: Props) {
  const { logements, selection, onSelection, onOpen, onQr, recherche, onRecherche, batiment, onBatiment, status, onStatus, aleasOnly, onAleasOnly, photosOnly, onPhotosOnly, unsignedOnly, onUnsignedOnly } = props;
  const batiments = [...new Set(logements.map((logement) => logement.batiment))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const query = recherche.trim().toLocaleLowerCase('fr');
  const filtres = logements.filter((logement) =>
    (!query || `${logement.numero} ${logement.locataire} ${logement.batiment} ${logement.cage} ${logement.etage}`.toLocaleLowerCase('fr').includes(query))
    && (!batiment || logement.batiment === batiment)
    && (!status || housingStatus(logement) === status)
    && (!aleasOnly || logement.taches.some((tache) => tache.type !== 'standard'))
    && (!photosOnly || housingHasEvidence(logement))
    && (!unsignedOnly || housingHasUnsignedQuitus(logement)),
  );
  const allSelected = filtres.length > 0 && filtres.every((logement) => selection.has(logement.id));

  const toggleVisible = () => {
    const next = new Set(selection);
    filtres.forEach((logement) => allSelected ? next.delete(logement.id) : next.add(logement.id));
    onSelection(next);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-slate-900">Parc des logements</h3>
            <p className="mt-1 text-xs text-slate-500">{filtres.length} logement{filtres.length > 1 ? 's' : ''} affiché{filtres.length > 1 ? 's' : ''} · {selection.size} sélectionné{selection.size > 1 ? 's' : ''}</p>
          </div>
          {filtres.length > 0 && <button type="button" onClick={toggleVisible} className="min-h-10 text-xs font-bold text-blue-700 hover:text-blue-900">{allSelected ? 'Désélectionner les logements affichés' : 'Sélectionner les logements affichés'}</button>}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_auto_auto]">
          <label className="relative">
            <span className="sr-only">Rechercher un logement</span>
            <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input value={recherche} onChange={(event) => onRecherche(event.target.value)} placeholder="N°, locataire, bâtiment…" className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-blue-500" />
          </label>
          <select aria-label="Filtrer par bâtiment" value={batiment} onChange={(event) => onBatiment(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            <option value="">Tous les bâtiments</option>
            {batiments.map((value) => <option key={value} value={value}>Bâtiment {value}</option>)}
          </select>
          <select aria-label="Filtrer par statut" value={status} onChange={(event) => onStatus(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            <option value="">Tous les statuts</option>
            {(Object.keys(STATUS_LABELS) as HousingStatus[]).map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}
          </select>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={aleasOnly} onClick={() => onAleasOnly(!aleasOnly)} className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${aleasOnly ? 'border-orange-400 bg-orange-50 text-orange-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>Imprévus / TS</button>
          <button type="button" aria-pressed={unsignedOnly} onClick={() => onUnsignedOnly(!unsignedOnly)} className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${unsignedOnly ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>Quitus à signer</button>
          <button type="button" aria-pressed={photosOnly} onClick={() => onPhotosOnly(!photosOnly)} className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${photosOnly ? 'border-violet-400 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>Avec photos / preuves</button>
        </div>
      </div>
      {filtres.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate-500">{logements.length ? 'Aucun logement ne correspond aux filtres.' : 'Aucun logement pour le moment. Importez un fichier ou générez un lot.'}</p>
      ) : (
        <ul className="grid gap-3 bg-slate-50/60 p-3 md:grid-cols-2 xl:grid-cols-3">
          {filtres.map((logement) => {
            const pct = housingProgress(logement);
            const marche = logement.taches.filter((tache) => tache.type === 'standard').length;
            const imprevus = logement.taches.filter((tache) => tache.type === 'imprevu').length;
            const ts = logement.taches.filter((tache) => tache.type === 'ts').length;
            const signes = logement.taches.filter((tache) => tache.quitus).length;
            const preuves = logement.taches.filter(hasTaskEvidence).length;
            const etat = housingStatus(logement);
            return (
              <li key={logement.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start gap-3">
                  <input type="checkbox" aria-label={`Sélectionner ${logementLabel(logement)}`} checked={selection.has(logement.id)} onChange={() => {
                    const next = new Set(selection);
                    if (!next.delete(logement.id)) next.add(logement.id);
                    onSelection(next);
                  }} className="mt-1 h-4 w-4 shrink-0 accent-blue-600" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900">Logement {logement.numero}{logement.typologie && ` · ${logement.typologie}`}</p>
                        <p className="mt-1 text-xs text-slate-500">Bât. {logement.batiment}{logement.cage && ` · Cage ${logement.cage}`} · Étage {logement.etage || '—'}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${etat === 'termine' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{STATUS_LABELS[etat]}</span>
                    </div>
                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <p className="flex items-center gap-2"><UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />{logement.locataire || 'Locataire non renseigné'}</p>
                      <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />{logement.telephone || 'Téléphone non renseigné'}</p>
                      <p className={`flex items-center gap-2 ${logement.consignes.trim() ? 'font-semibold text-amber-700' : 'text-slate-400'}`}><KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{logement.consignes.trim() ? 'Consignes d’accès renseignées' : 'Aucune consigne d’accès'}</p>
                    </div>
                    <div className="mt-3 flex justify-between text-xs font-semibold text-slate-600"><span>Avancement</span><span>{pct} %</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold">
                      {marche > 0 && <span className={`rounded-md px-2 py-1 ${TASK_BADGE.standard}`}>{marche} Marché</span>}
                      {imprevus > 0 && <span className={`rounded-md px-2 py-1 ${TASK_BADGE.imprevu}`}>{imprevus} imprévu{imprevus > 1 ? 's' : ''}</span>}
                      {ts > 0 && <span className={`rounded-md px-2 py-1 ${TASK_BADGE.ts}`}>{ts} TS</span>}
                      <span className={`rounded-md px-2 py-1 ${signes === logement.taches.length && signes > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{signes} / {logement.taches.length} quitus signés</span>
                      {preuves > 0 && <span className="rounded-md bg-violet-100 px-2 py-1 text-violet-800">{preuves} avec photo</span>}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <button type="button" onClick={() => onOpen(logement.id)} className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900">Ouvrir la fiche <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>
                      <button type="button" onClick={() => onQr(logement.id)} aria-label={`Afficher le QR code de ${logementLabel(logement)}`} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-bold text-slate-600 hover:bg-slate-100"><QrCode className="h-4 w-4" aria-hidden="true" /> QR</button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
