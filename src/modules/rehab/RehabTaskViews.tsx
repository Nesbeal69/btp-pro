import { useMemo, useState, type ReactNode } from 'react';
import { taskProgress } from './housing';
import QuitusPanel from './QuitusPanel';
import { TASK_BADGE } from './taskStyles';
import { filterTs, taskRows, taskStatus } from './taskViews';
import { TS_SCOPE_LABELS, type Logement, type RehabContext } from './types';

interface Props {
  logements: Logement[];
  onOpen: (id: string) => void;
  ctx: RehabContext;
  onOpenQuitus: (logementId: string, tacheId: string, mode: 'config' | 'signer') => void;
  canConfigureQuitus?: boolean;
}

const inputClass = 'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700';
const actionClass = 'min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700';
const statusLabels = { 'a-faire': 'À faire', 'en-cours': 'En cours', termine: 'Terminé' };

function useTaskFilters(logements: Logement[]) {
  const [recherche, setRecherche] = useState('');
  const [batiment, setBatiment] = useState('');
  const [statut, setStatut] = useState('');
  const rows = useMemo(() => taskRows(logements), [logements]);
  const batiments = useMemo(() => [...new Set(logements.map((logement) => logement.batiment).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })), [logements]);
  return { recherche, setRecherche, batiment, setBatiment, statut, setStatut, rows, batiments };
}

function Location({ logement }: { logement: Logement }) {
  return <p className="text-sm text-slate-600">Bâtiment {logement.batiment || '—'} · Cage {logement.cage || '—'} · Étage {logement.etage || '—'} · Logement {logement.numero || '—'} · {logement.locataire || 'Locataire non renseigné'}</p>;
}

function Filters({ recherche, onRecherche, batiment, onBatiment, batiments, children }: {
  recherche: string;
  onRecherche: (value: string) => void;
  batiment: string;
  onBatiment: (value: string) => void;
  batiments: string[];
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <input aria-label="Rechercher" value={recherche} onChange={(event) => onRecherche(event.target.value)} placeholder="Rechercher un logement, une tâche..." className={inputClass} />
      <select aria-label="Filtrer par bâtiment" value={batiment} onChange={(event) => onBatiment(event.target.value)} className={inputClass}>
        <option value="">Tous les bâtiments</option>{batiments.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
      {children}
    </div>
  );
}

export function RehabTsView({ logements, onOpen, onOpenQuitus, ctx, canConfigureQuitus = false }: Props) {
  const { recherche, setRecherche, batiment, setBatiment, statut, setStatut, rows, batiments } = useTaskFilters(logements);
  const [selected, setSelected] = useState<{ logementId: string; tacheId: string } | null>(null);
  const filtered = filterTs(rows, { recherche, batiment, statut });
  return (
    <section className="space-y-3">
      <div><h2 className="text-lg font-black text-slate-900">Travaux supplémentaires (TS)</h2><p className="text-xs text-slate-500">Tâches TS du chantier · {filtered.length} résultat{filtered.length > 1 ? 's' : ''}</p></div>
      <Filters recherche={recherche} onRecherche={setRecherche} batiment={batiment} onBatiment={setBatiment} batiments={batiments}>
        <select aria-label="Filtrer par avancement" value={statut} onChange={(event) => setStatut(event.target.value)} className={inputClass}>
          <option value="">Tous les avancements</option><option value="a-faire">À faire</option><option value="en-cours">En cours</option><option value="termine">Terminé</option>
        </select>
      </Filters>
      {filtered.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">Aucune tâche TS ne correspond à ces filtres.</p>}
      {filtered.map(({ logement, tache }) => {
        const isSelected = selected?.logementId === logement.id && selected.tacheId === tache.id;
        return <article key={`${logement.id}:${tache.id}`} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h3 className="font-bold text-slate-900">{tache.titre} <span className={`rounded-md px-2 py-1 text-xs font-bold ${TASK_BADGE.ts}`}>TS</span></h3>
              <Location logement={logement} />
              <p className="text-xs text-slate-600">Portée : {tache.porteeTs ? TS_SCOPE_LABELS[tache.porteeTs] : 'Non renseignée'}</p>
              <p className={`text-xs font-semibold ${tache.quitus ? 'text-emerald-700' : 'text-slate-600'}`}>Quitus : {tache.quitus ? `Signé le ${new Date(tache.quitus.date).toLocaleString('fr-FR')}` : 'À signer'}</p>
            </div>
            <div className="flex flex-wrap gap-2"><button type="button" aria-expanded={isSelected} onClick={() => setSelected(isSelected ? null : { logementId: logement.id, tacheId: tache.id })} className={actionClass}>{isSelected ? 'Fermer le quitus' : 'Ouvrir le quitus'}</button><button type="button" onClick={() => onOpen(logement.id)} className={actionClass}>Fiche logement</button></div>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold text-slate-600">
            <span className={taskStatus(tache) === 'termine' ? 'text-emerald-700' : 'text-orange-800'}>{statusLabels[taskStatus(tache)]} · {taskProgress(tache)} %</span>
            <progress aria-label={`Avancement : ${tache.titre}`} value={taskProgress(tache)} max={100} className={`h-2 w-32 max-w-full ${taskStatus(tache) === 'termine' ? 'accent-emerald-600' : 'accent-orange-600'}`} />
          </div>
          {isSelected && <QuitusPanel key={`${logement.id}:${tache.id}`} tache={tache} logement={logement} ctx={ctx} canConfigure={canConfigureQuitus} onOpen={(mode) => onOpenQuitus(logement.id, tache.id, mode)} />}
        </article>;
      })}
    </section>
  );
}
