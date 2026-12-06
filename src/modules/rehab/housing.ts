import { progression, type Logement, type Tache } from './types';
import { hasTaskEvidence } from './quitus';

export type HousingStatus = 'sans-tache' | 'a-faire' | 'en-cours' | 'termine';

export const taskComplete = (tache: Tache): boolean =>
  tache.sousEtapes.length ? tache.sousEtapes.every((etape) => etape.faite) : tache.faite;

export const taskProgress = (tache: Tache): number =>
  taskComplete(tache) ? 100 : Math.min(99, progression(tache));

export const housingProgress = (logement: Logement): number =>
  logement.taches.length
    ? Math.min(logement.taches.every(taskComplete) ? 100 : 99, Math.round(logement.taches.reduce((total, tache) => total + taskProgress(tache), 0) / logement.taches.length))
    : 0;

export const housingStatus = (logement: Logement): HousingStatus => {
  if (!logement.taches.length) return 'sans-tache';
  if (logement.taches.every(taskComplete)) return 'termine';
  if (logement.taches.some((tache) => taskComplete(tache) || tache.sousEtapes.some((etape) => etape.faite || etape.reserve))) return 'en-cours';
  return 'a-faire';
};

export const housingHasEvidence = (logement: Logement): boolean => logement.taches.some(hasTaskEvidence);
export const housingHasUnsignedQuitus = (logement: Logement): boolean => logement.taches.some((tache) => !tache.quitus);

export const STATUS_LABELS: Record<HousingStatus, string> = {
  'sans-tache': 'Sans tâche',
  'a-faire': 'À faire',
  'en-cours': 'En cours',
  termine: 'Terminé',
};

export const logementUrl = (id: string): string => {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}#rehab=${encodeURIComponent(id)}`;
};
