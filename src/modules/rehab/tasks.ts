import { newId, type Logement, type TsScope } from './types';

export function assignTs(logements: Logement[], ids: Set<string>, titre: string, porteeTs: TsScope): Logement[] {
  const nom = titre.trim();
  const disponibles = new Set(logements.map((logement) => logement.id));
  if (!nom) throw new Error('Saisissez le titre de la tâche TS.');
  if (!ids.size || [...ids].some((id) => !disponibles.has(id))) {
    throw new Error('Sélectionnez au moins un logement valide.');
  }
  if ((porteeTs === 'logement' && ids.size !== 1) || (porteeTs === 'tous' && ids.size !== logements.length)) {
    throw new Error('La sélection ne correspond pas à la portée choisie.');
  }
  return logements.map((logement) => ids.has(logement.id)
    ? { ...logement, taches: [...logement.taches, { id: newId(), titre: nom, type: 'ts', porteeTs, sousEtapes: [], faite: false }] }
    : logement);
}
