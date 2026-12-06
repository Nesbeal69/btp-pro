import { newId, type PresetTache, type Tache } from './types';

export const PRESETS: PresetTache[] = [
  {
    id: 'radiateurs',
    titre: 'Changement radiateurs',
    sousEtapes: [
      'Vidange du circuit / isolement',
      'Dépose ancien radiateur',
      'Pose nouveau radiateur',
      'Raccordement et purge',
      'Test de chauffe',
      'Nettoyage et évacuation',
    ],
  },
  {
    id: 'sdb',
    titre: 'Remplacement SDB',
    sousEtapes: [
      'Protection des sols et accès',
      'Dépose sanitaires et revêtements',
      'Plomberie / évacuations',
      'Étanchéité',
      'Carrelage et faïence',
      'Pose sanitaires et robinetterie',
      'Électricité et ventilation',
      'Nettoyage et réception',
    ],
  },
];

export const createTacheFromPreset = (preset: PresetTache): Tache => ({
  id: newId(),
  titre: preset.titre,
  type: 'standard',
  presetId: preset.id,
  faite: false,
  sousEtapes: preset.sousEtapes.map((libelle) => ({ id: newId(), libelle, faite: false })),
});

/** Applique un preset aux logements ciblés, sans doublon (même presetId). */
export const applyPresetToLogements = <T extends { id: string; taches: Tache[] }>(
  logements: T[],
  ids: Set<string>,
  preset: PresetTache,
): T[] =>
  logements.map((l) =>
    ids.has(l.id) && !l.taches.some((t) => t.presetId === preset.id)
      ? { ...l, taches: [...l.taches, createTacheFromPreset(preset)] }
      : l,
  );
