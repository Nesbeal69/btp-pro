import { taskComplete } from './housing';
import type { Logement, Tache } from './types';

export interface TaskRow {
  logement: Logement;
  tache: Tache;
}

export type TaskStatus = 'a-faire' | 'en-cours' | 'termine';

export const taskStatus = (tache: Tache): TaskStatus => {
  if (taskComplete(tache)) return 'termine';
  return tache.sousEtapes.some((etape) => etape.faite || etape.reserve) ? 'en-cours' : 'a-faire';
};

export const taskRows = (logements: Logement[]): TaskRow[] =>
  logements.flatMap((logement) => logement.taches.map((tache) => ({ logement, tache })));

interface BaseFilters {
  recherche: string;
  batiment: string;
}

export interface QuitusFilters extends BaseFilters {
  marche: string;
  ts?: string;
  type?: string;
  statut: string;
}

export interface TsFilters extends BaseFilters {
  statut: string;
}

const matchesBase = ({ logement, tache }: TaskRow, { recherche, batiment }: BaseFilters): boolean => {
  const terms = [logement.numero, logement.batiment, logement.cage, logement.etage, logement.locataire, tache.titre, tache.quitus?.signePar ?? ''];
  return (!batiment || logement.batiment === batiment)
    && terms.join(' ').toLocaleLowerCase('fr').includes(recherche.trim().toLocaleLowerCase('fr'));
};

export const filterQuitus = (rows: TaskRow[], filters: QuitusFilters): TaskRow[] =>
  rows.filter((row) => matchesBase(row, filters)
    && (!filters.marche || (row.tache.type === 'standard' && row.tache.titre === filters.marche))
    && (!filters.ts || (row.tache.type === 'ts' && row.tache.titre === filters.ts))
    && (!filters.type || row.tache.type === filters.type)
    && (!filters.statut || (row.tache.quitus ? 'signe' : 'a-signer') === filters.statut));

export const filterTs = (rows: TaskRow[], filters: TsFilters): TaskRow[] =>
  rows.filter((row) => row.tache.type === 'ts' && matchesBase(row, filters)
    && (!filters.statut || taskStatus(row.tache) === filters.statut));
